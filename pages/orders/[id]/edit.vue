<template>
  <div>
    <DetailSkeleton v-if="loading" />
    <NotFoundState v-else-if="!order" :message="t('orders.detail.notFound')" back-to="/orders" />

    <template v-else>
      <PageHeader :title="t('orders.edit.title', { number: order.number })" :subtitle="t('orders.edit.description')" @back="goBack" />

      <UCard class="max-w-3xl">
        <template #default>
    <Form id="order-edit-form" @submit="onSubmit">
      <!-- Items, until the payment is confirmed. -->
      <div v-if="itemsEditable" class="mb-5 border-b border-(--color-light-gray-2) pb-5" data-cy="order-edit-items">
        <p class="mb-2 text-sm font-medium">{{ t('orders.edit.items') }}</p>
        <OrderItemPicker v-model="form.items" :branch-id="order.branch_id" :price-tier="order.price_tier" :held="held" />
        <p class="mt-2 text-sm" data-cy="order-edit-subtotal">{{ t('orders.edit.newSubtotal', { amount: currency(itemsSubtotal) }) }}</p>
        <p v-if="itemsError" class="mt-1 text-sm text-(--color-danger-text)" role="alert" data-cy="order-edit-items-error">{{ itemsError }}</p>
        <p class="mt-1 text-xs text-(--color-gray)">{{ t('orders.edit.itemsEditHint') }}</p>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <InputText v-model="form.contact_name" :label="t('orders.edit.contactName')" name="contact_name" rules="required|max:120" data-cy="order-edit-contact-name" />
        <InputText v-model="form.contact_tel" :label="t('orders.edit.contactTel')" name="contact_tel" type="tel" inputmode="tel" rules="required|phone" data-cy="order-edit-contact-tel" />
        <InputTextarea
          v-if="order.fulfillment === 'delivery'"
          v-model="form.delivery_address"
          class="sm:col-span-2"
          :label="t('orders.edit.deliveryAddress')"
          name="delivery_address"
          rules="required|max:300"
          rows="3"
          data-cy="order-edit-address"
        />
        <div class="sm:col-span-2">
          <InputDatePicker
            v-model="form.preferred_date"
            :label="order.fulfillment === 'delivery' ? t('orders.edit.deliveryDate') : t('orders.edit.pickupDate')"
            name="preferred_date"
            :rules="form.preferred_date !== (order.preferred_date ?? '') ? 'not_past_date' : ''"
            class="sm:max-w-xs"
            :is-date-unavailable="closedOn"
            data-cy="order-edit-date"
          />
          <UButton
            v-if="form.preferred_date"
            variant="link"
            color="primary"
            size="xs"
            class="mt-1 px-0"
            :label="t('orders.edit.clearDate')"
            data-cy="order-edit-date-clear"
            @click="() => { form.preferred_date = '' }"
          />
        </div>
        <InputTextarea
          v-model="form.note"
          class="sm:col-span-2"
          :label="t('orders.edit.note')"
          name="note"
          rules="max:500"
          rows="2"
          data-cy="order-edit-note"
        />
      </div>

      <!-- Full tax invoice: fix a typo, add one the customer forgot, or drop it. -->
      <div class="mt-4 rounded-lg ring ring-(--color-light-gray-2)" :class="form.wantTaxInvoice ? 'bg-(--color-light-gray-1)/50' : ''">
        <label class="flex cursor-pointer items-start gap-3 p-3.5">
          <UCheckbox v-model="form.wantTaxInvoice" class="mt-0.5" data-cy="order-edit-tax-invoice" />
          <span>
            <span class="block text-sm">{{ t('orders.edit.taxInvoice') }}</span>
            <span class="block text-xs text-(--color-gray)">{{ t('orders.edit.taxInvoiceHint') }}</span>
          </span>
        </label>
        <div v-if="form.wantTaxInvoice" class="grid gap-4 px-3.5 pb-3.5 sm:grid-cols-2">
          <InputText v-model="form.tax.name" class="sm:col-span-2" :label="t('checkout.taxInvoice.name')" name="tax_invoice.name" rules="required|max:120" data-cy="order-edit-tax-name" />
          <InputText v-model="form.tax.tax_id" :label="t('checkout.taxInvoice.taxId')" name="tax_invoice.tax_id" rules="required|tax_id" inputmode="numeric" maxlength="13" data-cy="order-edit-tax-id" />
          <InputText v-model="form.tax.branch_label" :label="t('checkout.taxInvoice.branchLabel')" :placeholder="t('checkout.taxInvoice.branchLabelPlaceholder')" name="tax_invoice.branch_label" data-cy="order-edit-tax-branch" />
          <InputTextarea v-model="form.tax.address" class="sm:col-span-2" :label="t('checkout.taxInvoice.address')" name="tax_invoice.address" rules="required|max:300" rows="2" data-cy="order-edit-tax-address" />
        </div>
      </div>

      <p v-if="!itemsEditable" class="mt-4 flex gap-2 text-xs text-(--color-gray)">
        <UIcon name="material-symbols:info-outline" class="size-4 shrink-0" aria-hidden="true" />
        {{ t('orders.edit.itemsHint') }}
      </p>
    </Form>
        </template>
        <template #footer>
          <div class="grid grid-cols-2 gap-3 sm:ml-auto sm:max-w-sm">
            <ButtonPrimary cancel block :label="t('orders.edit.cancel')" :loading-auto="false" data-cy="order-edit-cancel" @click="goBack" />
            <ButtonPrimary type="submit" form="order-edit-form" block :label="t('orders.edit.save')" :loading="saving" :loading-auto="false" data-cy="order-edit-save" />
          </div>
        </template>
      </UCard>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { isOpenOnDate } from '~/composables/utils/useOpeningHours'
import { staffCanEditOrder, staffCanEditOrderItems } from '~/composables/utils/useOrderStatus'
import type { OrderDraftLine } from '~/components/Order/ItemPicker.vue'

// Staff → fix an order after it was placed: contact, delivery address, date,
// the customer's note and the tax-invoice details, and (until the payment is
// confirmed) its items. Prices of existing lines and how it is received stay.
definePageMeta({
  hideTabBar: true,
  middleware: () => {
    if (!useUserStore().isStaff) return navigateTo('/orders')
  },
})

const { t } = useI18n()
const route = useRoute()
const { success, error } = useNotify()
const showFieldErrors = useApiFieldErrors()
const { notifyLoadError } = useApiErrorNotifier()
const ordersStore = useOrdersStore()
const branchStore = useBranchStore()
const { currency } = useFormatter()

const orderId = computed(() => Number(route.params.id))
const goBack = useBackNavigation(`/orders/${orderId.value}`)
const order = ref<Order | null>(null)
const loading = ref(true)
const saving = ref(false)
const branch = computed(() => branchStore.items.find(b => b.id === order.value?.branch_id) ?? null)

useHead({ title: computed(() => (order.value ? t('orders.edit.title', { number: order.value.number }) : t('orders.edit.open'))) })

const itemsEditable = computed(() => !!order.value && staffCanEditOrderItems(order.value.status))
const held = computed(() => Object.fromEntries((order.value?.items ?? []).map(i => [i.product_id, i.quantity])))
const itemsError = ref('')

const fromOrder = (o: Order) => ({
  items: o.items.map(i => ({ product_id: i.product_id, sku: i.sku, name: i.name, unit: i.unit, unit_price: i.unit_price, quantity: i.quantity, config: i.config ?? null, spec: i.spec })) as OrderDraftLine[],
  contact_name: o.contact_name,
  contact_tel: o.contact_tel,
  delivery_address: o.delivery_address ?? '',
  preferred_date: o.preferred_date ?? '',
  note: o.note,
  wantTaxInvoice: !!o.tax_invoice,
  tax: { name: '', tax_id: '', branch_label: '', address: '', ...(o.tax_invoice ?? {}) },
})
const form = reactive(fromOrder({ items: [], tax_invoice: null, contact_name: '', contact_tel: '', delivery_address: null, preferred_date: null, note: '' } as unknown as Order))
const itemsSubtotal = computed(() => roundSatang(form.items.reduce((sum, l) => sum + l.unit_price * l.quantity, 0)))

// Leaving with typed-but-unsaved changes asks first.
const { markClean } = useUnsavedChangesGuard(() => form)

onMounted(async () => {
  branchStore.ensureLoaded().catch(() => {})
  try {
    const loaded = await ordersStore.fetchOne(orderId.value)
    // Finished orders can no longer be edited: back to the order.
    if (!staffCanEditOrder(loaded.status)) {
      await navigateTo(`/orders/${loaded.id}`, { replace: true })
      return
    }
    order.value = loaded
    Object.assign(form, fromOrder(loaded))
    markClean()
  } catch (err) {
    order.value = null
    if (getApiErrorStatus(err) !== 404) notifyLoadError(err, () => navigateTo(`/orders/${orderId.value}`))
  } finally {
    loading.value = false
  }
})

const closedOn = (date: string) => !!branch.value && !isOpenOnDate(branch.value.opening_hours, date)

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value || !order.value) return
  saving.value = true
  itemsError.value = ''
  if (itemsEditable.value && (!form.items.length || !draftLinesComplete(form.items))) {
    itemsError.value = form.items.length ? t('orders.itemPicker.incomplete') : t('orders.edit.itemsRequired')
    saving.value = false
    return
  }
  const payload: OrderUpdatePayload = {
    ...(itemsEditable.value ? { items: orderLinePayload(form.items) } : {}),
    contact_name: form.contact_name.trim(),
    contact_tel: form.contact_tel.replace(/\D/g, ''),
    delivery_address: order.value.fulfillment === 'delivery' ? form.delivery_address.trim() : null,
    preferred_date: form.preferred_date || null,
    note: form.note.trim(),
    tax_invoice: form.wantTaxInvoice
      ? { name: form.tax.name.trim(), tax_id: form.tax.tax_id.replace(/\D/g, ''), branch_label: form.tax.branch_label.trim(), address: form.tax.address.trim() }
      : null,
  }
  try {
    const saved = await ordersStore.update(order.value.id, payload)
    markClean()
    success(t('orders.edit.saved'))
    await navigateTo(`/orders/${saved.id}`, { replace: true })
  } catch (err) {
    const itemsCode = getApiErrorFields(err)?.items?.[0]
    if (itemsCode) {
      itemsError.value = t(`orders.edit.itemsError.${itemsCode}`)
    } else if (getApiErrorStatus(err) === 409) {
      error(t('orders.edit.locked'))
      markClean()
      await navigateTo(`/orders/${order.value.id}`, { replace: true })
    } else if (!showFieldErrors(err, context.setErrors, values)) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  } finally {
    saving.value = false
  }
}
</script>
