<template>
  <div>
    <PageHeader :title="t('orders.create.heading')" @back="navigateTo('/orders')" />

    <Form v-slot="{ meta }" @submit="onSubmit">
      <div class="grid gap-4 lg:grid-cols-[1fr_22rem] lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4">
          <!-- 1. Who the order is for -->
          <UCard>
            <template #header>
              <p class="text-lg">{{ t('orders.create.sections.customer') }}</p>
            </template>
            <div v-if="customer" class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-(--color-light-gray-1) px-4 py-3" data-cy="create-customer-selected">
              <div class="min-w-0">
                <p class="font-medium">{{ customer.first_name }} {{ customer.last_name }}</p>
                <p class="text-sm text-(--color-gray)">{{ phoneFormat(customer.tel) }} · {{ customer.email }}</p>
                <UBadge v-if="customer.price_tier === 'contractor'" color="secondary" variant="subtle" size="sm" class="mt-1 rounded-lg">{{ t('global.priceTier.contractor') }}</UBadge>
              </div>
              <UButton color="primary" variant="outline" size="sm" class="rounded-lg" :label="t('orders.create.changeCustomer')" data-cy="create-customer-change" @click="clearCustomer" />
            </div>
            <div v-else>
              <InputText v-model="customerSearch" :placeholder="t('orders.create.customerSearch')" name="customer_search" type="search" icon="material-symbols:search" size="lg" data-cy="create-customer-search" />
              <ul v-if="customerResults.length" class="mt-2 divide-y divide-(--color-light-gray-2) rounded-lg border border-(--color-light-gray-2)" data-cy="create-customer-results">
                <li v-for="c in customerResults" :key="c.id">
                  <button type="button" class="flex w-full flex-col px-3 py-2 text-left hover:bg-(--color-primary-bg)" :data-cy="`create-customer-${c.id}`" @click="pickCustomer(c)">
                    <span class="text-sm">{{ c.first_name }} {{ c.last_name }}</span>
                    <span class="text-xs text-(--color-gray)">{{ phoneFormat(c.tel) }} · {{ c.email }}</span>
                  </button>
                </li>
              </ul>
              <p v-else-if="customerSearch.trim().length >= 2 && !searching" class="mt-2 text-sm text-(--color-gray)" data-cy="create-customer-none">{{ t('orders.create.noCustomer') }}</p>
              <p v-if="customerError" class="mt-2 text-sm text-(--color-danger-text)" role="alert" data-cy="create-customer-error">{{ customerError }}</p>
            </div>
          </UCard>

          <!-- 2. Branch + items -->
          <UCard>
            <template #header>
              <p class="text-lg">{{ t('orders.create.sections.items') }}</p>
            </template>
            <InputSelect
              v-model="form.branch_id"
              :label="t('orders.create.branch')"
              :options="branchOptions"
              name="branch_id"
              rules="required"
              size="lg"
              class="mb-4 sm:max-w-sm"
              data-cy="create-branch"
            />
            <OrderItemPicker v-if="customer && form.branch_id" v-model="lines" :branch-id="Number(form.branch_id)" :price-tier="customer.price_tier" />
            <p v-else class="text-sm text-(--color-gray)">{{ t('orders.create.itemsNeedCustomer') }}</p>
            <p v-if="itemsError" class="mt-2 text-sm text-(--color-danger-text)" role="alert" data-cy="create-items-error">{{ itemsError }}</p>
          </UCard>

          <!-- 3. Contact + receiving -->
          <UCard>
            <template #header>
              <p class="text-lg">{{ t('orders.create.sections.receiving') }}</p>
            </template>
            <div class="grid gap-4 sm:grid-cols-2">
              <InputText v-model="form.contact_name" :label="t('checkout.fields.contactName')" name="contact_name" rules="required|max:120" size="lg" data-cy="create-contact-name" />
              <InputText v-model="form.contact_tel" :label="t('checkout.fields.contactTel')" name="contact_tel" type="tel" inputmode="tel" rules="required|phone" size="lg" data-cy="create-contact-tel" />
            </div>
            <p class="mt-4 mb-2 text-sm">{{ t('checkout.fields.fulfillment') }}</p>
            <URadioGroup
              v-model="form.fulfillment"
              :items="fulfillmentOptions"
              variant="card"
              orientation="horizontal"
              indicator="end"
              :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2', item: 'w-full rounded-lg has-data-[state=checked]:ring-2 has-data-[state=checked]:ring-(--color-primary) has-data-[state=checked]:bg-(--color-primary-bg)' }"
              data-cy="create-fulfillment"
            />
            <div class="mt-4 grid gap-4">
              <InputSelect
                v-if="form.fulfillment === 'delivery'"
                v-model="form.delivery_zone_id"
                :label="t('checkout.fields.deliveryZone')"
                :placeholder="t('checkout.fields.deliveryZonePlaceholder')"
                :options="zoneOptions"
                name="delivery_zone_id"
                rules="required"
                size="lg"
                data-cy="create-zone"
              />
              <InputTextarea
                v-if="form.fulfillment === 'delivery'"
                v-model="form.delivery_address"
                :label="t('checkout.fields.deliveryAddress')"
                :placeholder="t('checkout.fields.deliveryAddressPlaceholder')"
                name="delivery_address"
                rules="required|max:300"
                rows="3"
                data-cy="create-address"
              />
              <InputDatePicker
                v-model="form.preferred_date"
                :label="form.fulfillment === 'delivery' ? t('checkout.fields.deliveryDate') : t('checkout.fields.pickupDate')"
                name="preferred_date"
                rules="not_past_date"
                :placeholder="t('checkout.fields.datePlaceholder')"
                class="sm:max-w-xs"
                :is-date-unavailable="closedOn"
                data-cy="create-date"
              />
              <InputTextarea v-model="form.note" :label="t('checkout.fields.note')" name="note" rows="2" maxlength="500" data-cy="create-note" />
            </div>
          </UCard>

          <!-- 4. Payment -->
          <UCard>
            <template #header>
              <p class="text-lg">{{ t('orders.create.sections.payment') }}</p>
            </template>
            <URadioGroup
              v-model="form.payment"
              :items="paymentOptions"
              variant="card"
              orientation="horizontal"
              indicator="end"
              :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2', item: 'w-full rounded-lg has-data-[state=checked]:ring-2 has-data-[state=checked]:ring-(--color-primary) has-data-[state=checked]:bg-(--color-primary-bg)' }"
              data-cy="create-payment"
            />
          </UCard>
        </div>

        <!-- Summary -->
        <aside class="lg:sticky lg:top-4 lg:self-start">
          <UCard>
            <template #header>
              <p class="text-lg">{{ t('orders.create.summary') }}</p>
            </template>
            <dl class="flex flex-col gap-2 text-sm">
              <div class="flex justify-between"><dt>{{ t('orders.create.subtotal') }}</dt><dd class="tabular-nums" data-cy="create-subtotal">{{ currency(subtotal) }}</dd></div>
              <div class="flex justify-between"><dt>{{ t('orders.create.deliveryFee') }}</dt><dd class="tabular-nums" data-cy="create-delivery-fee">{{ currency(deliveryFee) }}</dd></div>
              <div class="flex justify-between border-t border-(--color-light-gray-2) pt-2 text-base font-medium"><dt>{{ t('orders.create.total') }}</dt><dd class="tabular-nums" data-cy="create-total">{{ currency(total) }}</dd></div>
            </dl>
            <ButtonPrimary class="mt-4" type="submit" block :label="t('orders.create.submit')" :loading="submitting" :loading-auto="false" :disabled="!meta.valid && meta.touched" data-cy="create-submit" />
          </UCard>
        </aside>
      </div>
    </Form>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import type { OrderDraftLine } from '~/components/Order/ItemPicker.vue'
import { deliveryFeeFor, deliveryOffered, isPerKm } from '~/composables/utils/useDeliveryFee'
import { isOpenOnDate } from '~/composables/utils/useOpeningHours'

// Staff / Admin → place an order for a customer (phone-in, walk-in): pick the
// customer, the branch and the items (priced for the customer's price list),
// how it is received, and whether it was already paid at the counter.
definePageMeta({
  middleware: () => {
    if (!useUserStore().isStaff) return navigateTo('/orders')
  },
})

const { t } = useI18n()
useHead({ title: t('orders.create.heading') })

const { currency, phoneFormat } = useFormatter()
const { error, success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFieldErrors = useApiFieldErrors()
const userStore = useUserStore()
const branchStore = useBranchStore()
const customersStore = useCustomersStore()
const ordersStore = useOrdersStore()

// ── Customer ──
const customer = ref<CustomerLookup | null>(null)
const customerSearch = ref('')
const customerResults = ref<CustomerLookup[]>([])
const customerError = ref('')
const searching = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(customerSearch, (value) => {
  clearTimeout(searchTimer)
  customerResults.value = []
  if (value.trim().length < 2) return
  searchTimer = setTimeout(async () => {
    searching.value = true
    try {
      customerResults.value = await customersStore.lookup(value.trim())
    } catch (err) {
      notifyApiError(err)
    } finally {
      searching.value = false
    }
  }, 300)
})

const form = reactive({
  branch_id: null as number | string | null,
  contact_name: '',
  contact_tel: '',
  fulfillment: 'pickup' as FulfillmentMethod,
  delivery_zone_id: null as number | null,
  delivery_address: '',
  preferred_date: '',
  note: '',
  payment: 'awaiting' as 'awaiting' | 'paid',
})
const lines = ref<OrderDraftLine[]>([])
const itemsError = ref('')

const pickCustomer = (c: CustomerLookup) => {
  customer.value = c
  customerError.value = ''
  customerResults.value = []
  customerSearch.value = ''
  form.contact_name = `${c.first_name} ${c.last_name}`.trim()
  form.contact_tel = c.tel
  // Their price list may differ: start the items again.
  lines.value = []
}
const clearCustomer = () => {
  customer.value = null
  lines.value = []
}

// ── Branch (the ones this user covers, open for orders) ──
const myBranches = computed(() => branchStore.items.filter(b => b.is_active && userStore.canAccessBranch(b.id)))
const branchOptions = computed(() => myBranches.value.map(b => ({ label: b.name, value: b.id })))
const branch = computed(() => myBranches.value.find(b => b.id === Number(form.branch_id)) ?? null)
onMounted(async () => {
  try {
    await branchStore.ensureLoaded()
  } catch (err) {
    notifyApiError(err)
  }
  if (!form.branch_id && myBranches.value.length === 1) form.branch_id = myBranches.value[0]!.id
})
watch(() => form.branch_id, () => {
  lines.value = []
  form.delivery_zone_id = null
})

// ── Receiving ──
const delivery = computed(() => branch.value?.delivery ?? null)
const zoneOptions = computed(() => (delivery.value?.zones ?? []).map(z => ({
  value: z.id,
  label: isPerKm(delivery.value) ? `${z.name} · ${t('checkout.price.kmShort', { km: z.distance_km })}` : `${z.name} · ${z.fee === 0 ? t('checkout.price.free') : currency(z.fee)}`,
})))
const fulfillmentOptions = computed(() => [
  { value: 'pickup', label: t('checkout.fulfillment.pickup'), description: t('checkout.fulfillment.pickupHint') },
  { value: 'delivery', label: t('checkout.fulfillment.delivery'), description: t('checkout.fulfillment.deliveryHint'), disabled: !deliveryOffered(delivery.value) },
])
watch(delivery, (d) => {
  if (!deliveryOffered(d)) form.fulfillment = 'pickup'
})
const closedOn = (date: string) => !!branch.value && !isOpenOnDate(branch.value.opening_hours, date)
const paymentOptions = computed(() => [
  { value: 'awaiting', label: t('orders.create.payment.awaiting'), description: t('orders.create.payment.awaitingHint') },
  { value: 'paid', label: t('orders.create.payment.paid'), description: t('orders.create.payment.paidHint') },
])

// ── Totals ──
const subtotal = computed(() => roundSatang(lines.value.reduce((t, l) => t + l.unit_price * l.quantity, 0)))
const deliveryFee = computed(() => deliveryFeeFor(delivery.value, subtotal.value, form.fulfillment, form.delivery_zone_id, undefined, lines.value.map(l => ({ product_id: l.product_id, amount: l.unit_price * l.quantity }))))
const total = computed(() => roundSatang(subtotal.value + deliveryFee.value))

// ── Submit ──
const submitting = ref(false)
const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (submitting.value) return
  customerError.value = customer.value ? '' : t('orders.create.errors.customer')
  itemsError.value = !lines.value.length ? t('orders.create.errors.items') : draftLinesComplete(lines.value) ? '' : t('orders.itemPicker.incomplete')
  if (!customer.value || !branch.value || itemsError.value) return
  submitting.value = true
  try {
    const order = await ordersStore.create({
      customer_id: customer.value.id,
      paid: form.payment === 'paid',
      branch_id: branch.value.id,
      contact_name: form.contact_name.trim(),
      contact_tel: form.contact_tel.replace(/\D/g, ''),
      fulfillment: form.fulfillment,
      delivery_address: form.fulfillment === 'delivery' ? form.delivery_address.trim() : null,
      delivery_zone_id: form.fulfillment === 'delivery' ? form.delivery_zone_id : null,
      preferred_date: form.preferred_date || null,
      note: form.note.trim(),
      items: orderLinePayload(lines.value),
      tax_invoice: null,
    }, null)
    success(t('orders.create.created', { number: order.number }))
    await navigateTo(`/orders/${order.id}`, { replace: true })
  } catch (err) {
    const fields = getApiErrorFields(err) ?? {}
    if (fields.items) itemsError.value = t(`orders.edit.itemsError.${fields.items[0]}`)
    else if (fields.customer_id) customerError.value = t('orders.create.errors.customer')
    else if (!showFieldErrors(err, context.setErrors, values)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    submitting.value = false
  }
}
</script>
