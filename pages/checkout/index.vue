<template>
  <div>
    <PageHeader :title="t('checkout.heading')" @back="navigateTo('/shop')" />

    <Form v-if="branch && !cartStore.isEmpty" v-slot="{ meta }" @submit="onSubmit">
      <!-- Stock/price changed since the items were picked: say so up top and
      make "review cart" the main action. -->
      <div
        v-if="cartProblem"
        class="mb-4 rounded-2xl border border-(--color-danger-toast) bg-(--color-danger-toast-bg) px-4 py-3 text-(--color-danger-text)"
        role="alert"
        data-cy="checkout-cart-problem"
      >
        {{ cartProblem }}
      </div>

      <div class="grid gap-4 lg:grid-cols-[1fr_22rem] lg:gap-5">
        <div class="flex min-w-0 flex-col gap-4">
          <!-- Where from / how many -->
          <div class="flex items-center gap-3 rounded-3xl bg-white/90 px-4 py-3.5 shadow-soft ring-1 ring-white backdrop-blur">
            <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
              <UIcon name="material-symbols:location-on-outline" class="size-5 text-(--color-primary)" />
            </span>
            <div class="min-w-0">
              <p class="text-xs text-(--color-gray)">{{ t('checkout.orderingFrom') }}</p>
              <p class="truncate">{{ branch.name }}</p>
            </div>
            <span class="ml-auto shrink-0 text-sm text-(--color-gray)">{{ t('checkout.itemCount', { count: cartStore.lines.length }) }}</span>
          </div>

          <!-- 1. Items -->
          <UCard :ui="CUSTOMER_CARD_UI">
            <template #header>
              <div class="flex items-center justify-between">
                <p class="text-lg">{{ t('checkout.sections.items') }}</p>
                <UButton size="sm" variant="link" class="-my-2 min-h-11 px-1" :label="t('checkout.editCart')" @click="openCart" />
              </div>
            </template>
            <ul class="divide-y divide-(--color-light-gray-2)" data-cy="checkout-items">
              <li v-for="line in cartStore.lines" :key="lineKey(line)" class="flex gap-3 py-3 first:pt-0 last:pb-0">
                <div class="size-16 shrink-0 overflow-hidden rounded-2xl bg-linear-to-br from-(--color-secondary-50) via-white to-(--color-primary-50)">
                  <ShopProductImage :src="line.product.image_url" :alt="line.product.name" />
                </div>
                <div class="min-w-0 flex-1">
                  <p class="line-clamp-2">{{ line.product.name }}</p>
                  <p v-if="line.spec?.length" class="text-sm text-(--color-gray)">{{ line.spec.map(r => `${r.label} ${r.value}`).join(' · ') }}</p>
                  <p class="text-sm text-(--color-gray)">{{ line.quantity }} {{ line.product.unit }} × {{ currency(lineUnitPrice(line)) }}</p>
                </div>
                <span class="shrink-0 font-medium">{{ currency(roundSatang(lineUnitPrice(line) * line.quantity)) }}</span>
              </li>
            </ul>
          </UCard>

          <!-- 2. Contact -->
          <UCard :ui="CUSTOMER_CARD_UI">
            <template #header>
              <p class="text-lg">{{ t('checkout.sections.contact') }}</p>
            </template>
            <div class="grid gap-4 sm:grid-cols-2">
              <InputText v-model="form.contact_name" :label="t('checkout.fields.contactName')" name="contact_name" rules="required" size="lg" data-cy="checkout-contact-name" />
              <InputText v-model="form.contact_tel" :label="t('checkout.fields.contactTel')" name="contact_tel" type="tel" inputmode="tel" rules="required|phone" size="lg" data-cy="checkout-contact-tel" />
            </div>
          </UCard>

          <!-- 3. Receiving -->
          <UCard :ui="CUSTOMER_CARD_UI">
            <template #header>
              <p class="text-lg">{{ t('checkout.sections.fulfillment') }}</p>
            </template>
            <p class="mb-2 text-sm">{{ t('checkout.fields.fulfillment') }} <span class="text-(--color-danger-text)">*</span></p>
            <URadioGroup
              v-model="form.fulfillment"
              :items="fulfillmentOptions"
              variant="card"
              orientation="horizontal"
              indicator="end"
              :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2', item: 'w-full rounded-2xl has-data-[state=checked]:ring-2 has-data-[state=checked]:ring-(--color-primary) has-data-[state=checked]:bg-(--color-primary-bg)' }"
              data-cy="checkout-fulfillment"
            />

            <div class="mt-4 grid gap-4">
              <!-- Delivery goes to one of the branch's areas, at its fee. -->
              <div v-if="form.fulfillment === 'delivery'">
                <InputSelect
                  v-model="form.delivery_zone_id"
                  :label="t('checkout.fields.deliveryZone')"
                  :placeholder="t('checkout.fields.deliveryZonePlaceholder')"
                  :options="zoneOptions"
                  name="delivery_zone_id"
                  rules="required"
                  size="lg"
                  data-cy="checkout-zone"
                />
                <p class="mt-1 text-xs text-(--color-gray)">{{ t('checkout.fields.deliveryZoneHint') }}</p>
                <p v-if="deliveryPeriod" class="mt-2 rounded-lg bg-(--color-primary-bg) px-3 py-2 text-xs text-(--color-primary)" data-cy="checkout-delivery-period">{{ deliveryPeriod }}</p>
              </div>
              <InputTextarea
                v-if="form.fulfillment === 'delivery'"
                v-model="form.delivery_address"
                :label="t('checkout.fields.deliveryAddress')"
                :placeholder="t('checkout.fields.deliveryAddressPlaceholder')"
                name="delivery_address"
                rules="required"
                rows="3"
                data-cy="checkout-address"
              />
              <div>
                <InputDatePicker
                  v-model="form.preferred_date"
                  :label="form.fulfillment === 'delivery' ? t('checkout.fields.deliveryDate') : t('checkout.fields.pickupDate')"
                  name="preferred_date"
                  rules="not_past_date"
                  :placeholder="t('checkout.fields.datePlaceholder')"
                  class="sm:max-w-xs"
                  :is-date-unavailable="closedOn"
                  data-cy="checkout-date"
                />
                <p v-if="dateWindow" class="mt-1 text-xs text-(--color-gray)" data-cy="checkout-date-window">{{ t('checkout.fields.dateWindowHint', { from: dateLabel(dateWindow.from), to: dateLabel(dateWindow.to) }) }}</p>
                <p v-if="fullDays.length" class="mt-1 text-xs text-(--color-gray)" data-cy="checkout-full-days">{{ t('checkout.fields.fullDaysHint') }}</p>
                <p v-if="closedDaysText" class="mt-1 text-xs text-(--color-gray)" data-cy="checkout-closed-days">{{ closedDaysText }}</p>
              </div>
              <InputTextarea
                v-model="form.note"
                :label="t('checkout.fields.note')"
                :placeholder="t('checkout.fields.notePlaceholder')"
                name="note"
                rows="2"
                maxlength="500"
                data-cy="checkout-note"
              />

              <!-- Full tax invoice (businesses claiming VAT). -->
              <div class="rounded-2xl ring ring-(--color-light-gray-2)" :class="form.wantTaxInvoice ? 'bg-(--color-light-gray-1)/50' : ''">
                <label class="flex cursor-pointer items-start gap-3 p-3.5">
                  <UCheckbox v-model="form.wantTaxInvoice" class="mt-0.5" data-cy="checkout-tax-invoice" />
                  <span>
                    <span class="block text-sm">{{ t('checkout.taxInvoice.toggle') }}</span>
                    <span class="block text-xs text-(--color-gray)">{{ t('checkout.taxInvoice.toggleHint') }}</span>
                  </span>
                </label>
                <div v-if="form.wantTaxInvoice" class="grid gap-4 px-3.5 pb-3.5 sm:grid-cols-2">
                  <InputText v-model="form.tax.name" class="sm:col-span-2" :label="t('checkout.taxInvoice.name')" name="tax_invoice.name" rules="required|max:120" size="lg" data-cy="checkout-tax-name" />
                  <InputText v-model="form.tax.tax_id" :label="t('checkout.taxInvoice.taxId')" name="tax_invoice.tax_id" rules="required|tax_id" inputmode="numeric" maxlength="13" size="lg" data-cy="checkout-tax-id" />
                  <InputText v-model="form.tax.branch_label" :label="t('checkout.taxInvoice.branchLabel')" :placeholder="t('checkout.taxInvoice.branchLabelPlaceholder')" name="tax_invoice.branch_label" size="lg" data-cy="checkout-tax-branch" />
                  <InputTextarea v-model="form.tax.address" class="sm:col-span-2" :label="t('checkout.taxInvoice.address')" name="tax_invoice.address" rules="required|max:300" rows="2" data-cy="checkout-tax-address" />
                </div>
              </div>
            </div>
          </UCard>

          <!-- 4a. A special order (over the branch's limits): no payment yet,
          the shop approves it first. -->
          <UCard v-if="needsApproval" :ui="CUSTOMER_CARD_UI" class="ring-2 ring-(--color-primary)/30" data-cy="checkout-approval-notice">
            <template #header>
              <p class="text-lg">{{ t('checkout.approval.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('checkout.approval.reasons', { reasons: approvalText }) }}</p>
            </template>
            <ol class="flex flex-col gap-2 text-sm">
              <li v-for="step in 3" :key="step" class="flex gap-3">
                <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg) text-xs font-medium text-(--color-primary)">{{ step }}</span>
                <span>{{ t(`checkout.approval.steps.${step}`) }}</span>
              </li>
            </ol>
          </UCard>

          <!-- 4. Payment -->
          <UCard v-else :ui="CUSTOMER_CARD_UI">
            <template #header>
              <p class="text-lg">{{ t('checkout.sections.payment') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('checkout.payment.instructions') }}</p>
            </template>
            <div class="grid gap-4 md:grid-cols-2">
              <div class="flex flex-col gap-3">
                <OrderPaymentAccount :account="branch.payment" :amount="grandTotal" />
                <div class="flex items-baseline justify-between rounded-2xl bg-(--color-secondary-bg) px-4 py-3">
                  <span class="text-sm">{{ t('checkout.payment.amount') }}</span>
                  <span class="text-xl font-medium text-(--color-primary)" data-cy="checkout-amount">{{ currency(grandTotal) }}</span>
                </div>
              </div>
              <div>
                <p class="mb-2 text-sm">{{ t('checkout.slip.label') }} <span class="text-(--color-gray)">({{ t('checkout.slip.optional') }})</span></p>
                <OrderSlipUpload v-model="slip" :error="slipError" @update:model-value="slipError = ''" @invalid="slipError = $event" />
                <p v-if="!slip" class="mt-2 text-xs text-(--color-dark-gray)" data-cy="checkout-pay-later">{{ t('checkout.slip.later') }}</p>
              </div>
            </div>
          </UCard>
        </div>

        <!-- Price details + actions (sticky beside the form on desktop). -->
        <div class="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--layout-header-height)+1.25rem)] lg:self-start">
          <UCard :ui="CUSTOMER_CARD_UI">
            <template #header>
              <p class="text-lg">{{ t('checkout.sections.price') }}</p>
            </template>
            <dl class="flex flex-col gap-2" data-cy="checkout-price">
              <div class="flex justify-between gap-3">
                <dt>{{ t('checkout.price.subtotal', { count: cartStore.lineCount }) }}</dt>
                <dd>{{ currency(cartStore.total) }}</dd>
              </div>
              <p v-if="cartStore.savings > 0" class="flex items-center gap-1.5 rounded-lg bg-(--color-success-bg) px-3 py-2 text-xs text-(--color-success-text)" data-cy="checkout-contractor-savings">
                <UIcon name="material-symbols:engineering-outline" class="size-4 shrink-0" aria-hidden="true" />
                {{ t('checkout.price.contractorSavings', { amount: currency(cartStore.savings) }) }}
              </p>
              <div v-if="form.fulfillment === 'delivery'" class="flex justify-between gap-3" data-cy="checkout-delivery-fee">
                <dt>{{ t('checkout.price.delivery') }}</dt>
                <dd v-if="!zone" class="text-(--color-gray)">{{ t('checkout.price.pickZone') }}</dd>
                <dd v-else :class="deliveryFee === 0 ? 'text-(--color-success-text)' : ''">{{ deliveryFee === 0 ? t('checkout.price.free') : currency(deliveryFee) }}</dd>
              </div>
              <p v-if="form.fulfillment === 'delivery' && isPerKm(delivery) && zone" class="text-xs text-(--color-gray)" data-cy="checkout-distance">
                {{ t('checkout.price.distance', { km: zone.distance_km.toLocaleString('en-US', { maximumFractionDigits: 2 }) }) }}
              </p>
              <p v-if="form.fulfillment === 'delivery' && toFree" class="rounded-lg bg-(--color-primary-bg) px-3 py-2 text-xs text-(--color-primary)" data-cy="checkout-until-free">
                {{ promoFreeKm != null ? t('checkout.price.untilFreeKm', { amount: currency(toFree), km: promoFreeKm }) : t('checkout.price.untilFree', { amount: currency(toFree) }) }}
              </p>
              <div class="mt-2 flex items-baseline justify-between gap-3 border-t border-(--color-light-gray-2) pt-3">
                <dt class="font-medium">{{ t('checkout.price.total') }}</dt>
                <dd class="text-xl font-medium text-(--color-brand-ink)" data-cy="checkout-total">{{ currency(grandTotal) }}</dd>
              </div>
              <p class="text-right text-xs text-(--color-gray)">{{ t('cart.vatIncluded') }}</p>
            </dl>
          </UCard>

          <!-- Mobile: a fixed bottom bar with what they will pay beside the
          one button that matters; "Edit cart" stays on the items card (it
          only joins the bar when the cart needs fixing). Desktop: both
          buttons under the price card. -->
          <div class="fixed inset-x-0 bottom-0 z-20 rounded-t-3xl bg-white/85 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_30px_-10px_rgb(46_49_146/0.25)] backdrop-blur-xl lg:static lg:rounded-none lg:backdrop-blur-none lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            <p v-if="meta.touched && !meta.valid" class="mb-2 text-center text-xs text-(--color-danger-text)">{{ t('checkout.fixErrors') }}</p>
            <div class="mx-auto flex max-w-3xl items-center gap-3 lg:grid lg:grid-cols-1">
              <div v-if="!cartProblem" class="min-w-0 flex-1 lg:hidden">
                <p class="text-xs text-(--color-gray)">{{ t('checkout.price.total') }}</p>
                <p class="text-xl leading-tight font-semibold text-(--color-brand-ink) tabular-nums" data-cy="checkout-bar-total">{{ currency(grandTotal) }}</p>
              </div>
              <ButtonPrimary
                :cancel="!cartProblem"
                block
                pill
                :class="cartProblem ? 'flex-1' : 'max-lg:hidden'"
                :label="cartProblem ? t('checkout.errors.bannerAction') : t('checkout.editCart')"
                :loading-auto="false"
                data-cy="checkout-edit-cart"
                @click="openCart"
              />
              <ButtonPrimary
                type="submit"
                block
                pill
                class="flex-1 lg:order-first"
                :outline="!!cartProblem"
                :label="needsApproval ? t('checkout.approval.submit') : t('checkout.placeOrder')"
                :loading="submitting"
                :loading-auto="false"
                data-cy="checkout-submit"
              />
            </div>
          </div>
        </div>
      </div>
      <!-- Room for the fixed action bar on mobile. -->
      <div class="h-24 lg:hidden" aria-hidden="true" />
    </Form>

    <DetailSkeleton v-else-if="loading" :header="false" />
  </div>
</template>

<script setup lang="ts">
import { CUSTOMER_CARD_UI } from '~/constants/ui'
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { nextPromotion, deliveryDateWindow, deliveryFeeFor, deliveryFeeRange, deliveryOffered, deliveryZoneOf, isPerKm, untilFreeDelivery } from '~/composables/utils/useDeliveryFee'
import { isOpenOnDate } from '~/composables/utils/useOpeningHours'
import { approvalReasons, approvalRulesHit } from '~/composables/utils/useOrderApproval'

// Step 3: key in contact/fulfillment details, transfer to the branch's
// account and attach the slip, then place the order (POST /orders).
const { t } = useI18n()

definePageMeta({ hideTabBar: true })
useHead({ title: t('checkout.pageTitle') })

const { currency, dateFormat, toDateInputValue } = useFormatter()
const tripsStore = useTripsStore()
const dateLabel = (day: string) => dateFormat(day)
const { error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFieldErrors = useApiFieldErrors()
const userStore = useUserStore()
const branchStore = useBranchStore()
const cartStore = useCartStore()
const ordersStore = useOrdersStore()

// The cart's own branch is authoritative — that's where its prices came from.
const branch = computed(() => branchStore.items.find(b => b.id === cartStore.branchId) ?? null)
// Nothing in the cart on this device: back to the shop at once, not after the branch list loads.
if (cartStore.isEmpty) navigateTo('/shop', { replace: true })
const loading = ref(true)

const form = reactive({
  contact_name: userStore.fullName,
  contact_tel: userStore.tel,
  fulfillment: 'pickup' as FulfillmentMethod,
  delivery_address: '',
  delivery_zone_id: null as number | null,
  preferred_date: '',
  note: '',
  wantTaxInvoice: false,
  tax: { name: '', tax_id: '', branch_label: '', address: '' },
})
const slip = ref<File | null>(null)
const slipError = ref('')

const { dayShort } = useOpeningHours()
const delivery = computed(() => branch.value?.delivery ?? null)
const zone = computed(() => deliveryZoneOf(delivery.value, form.delivery_zone_id))
const zoneOptions = computed(() => (delivery.value?.zones ?? []).map(z => ({
  value: z.id,
  label: isPerKm(delivery.value) ? `${z.name} · ${t('checkout.price.kmShort', { km: z.distance_km })}` : `${z.name} · ${z.fee === 0 ? t('checkout.price.free') : currency(z.fee)}`,
})))
// One area only: nothing to choose.
watch(() => delivery.value?.zones, (zones) => {
  if (zones?.length === 1 && !form.delivery_zone_id) form.delivery_zone_id = zones[0]!.id
}, { immediate: true })
// What each cart line adds to a promotion's spend (a promotion can leave items out).
const spendLines = computed(() => cartStore.lines.map(l => ({ product_id: l.product.id, amount: lineUnitPrice(l) * l.quantity })))
const deliveryFee = computed(() => deliveryFeeFor(delivery.value, cartStore.total, form.fulfillment, form.delivery_zone_id, undefined, spendLines.value))
const toFree = computed(() => (zone.value ? untilFreeDelivery(delivery.value, cartStore.total, deliveryFee.value, undefined, spendLines.value) : null))
const promoFreeKm = computed(() => nextPromotion(delivery.value, cartStore.total, undefined, spendLines.value)?.free_km ?? null)
// How long delivery takes, as the branch states it (min to max days after the order).
const deliveryPeriod = computed(() => {
  const min = delivery.value?.min_days
  const max = delivery.value?.max_days
  if (min == null || max == null) return ''
  if (max === 0) return t('checkout.fields.deliveryPeriodSameDay')
  if (min === max) return t('checkout.fields.deliveryPeriodOne', { days: max })
  return t('checkout.fields.deliveryPeriod', { from: min, to: max })
})
const grandTotal = computed(() => roundSatang(cartStore.total + deliveryFee.value))

// Over the branch's limits: a special order, held for the shop to approve.
// Same rule the server applies (useOrderApproval.ts), so this is only a preview.
const approvalItems = computed(() => cartStore.lines.map(l => ({ quantity: l.quantity, product_id: l.product.id })))
const approvalWhy = computed(() => approvalReasons(branch.value?.approval, { total: grandTotal.value, items: approvalItems.value }))
const needsApproval = computed(() => approvalWhy.value.length > 0)
const describeApproval = useApprovalText()
const approvalText = computed(() => describeApproval({
  reasons: approvalWhy.value,
  min_total: branch.value?.approval.min_total ?? null,
  min_quantity: branch.value?.approval.min_quantity ?? null,
  rules: approvalRulesHit(branch.value?.approval, approvalItems.value).map(r => ({ name: r.name, min_quantity: r.min_quantity })),
}))

const deliveryHint = computed(() => {
  const d = delivery.value
  if (isPerKm(d) && deliveryOffered(d)) return t('checkout.fulfillment.deliveryPerKm', { rate: currency(d!.rate_per_km!) })
  const range = deliveryFeeRange(d)
  if (!range) return t('checkout.fulfillment.deliveryUnavailable')
  if (range.max === 0) return t('checkout.fulfillment.deliveryFree')
  if (range.min === range.max) return t('checkout.fulfillment.deliveryFee', { fee: currency(range.min) })
  return t('checkout.fulfillment.deliveryFeeRange', { min: currency(range.min), max: currency(range.max) })
})
const fulfillmentOptions = computed(() => [
  { value: 'pickup', label: t('checkout.fulfillment.pickup'), description: t('checkout.fulfillment.pickupHint') },
  { value: 'delivery', label: t('checkout.fulfillment.delivery'), description: deliveryHint.value, disabled: !deliveryOffered(delivery.value) },
])

// The branch's closed days can't be picked for pickup/delivery.
// A delivery can only be asked for inside the branch's delivery period.
const dateWindow = computed(() => (form.fulfillment === 'delivery' ? deliveryDateWindow(delivery.value) : null))
// Days when every delivery vehicle is booked (asked from the branch, for the days that can be picked).
const fullDays = ref<string[]>([])
const closedOn = (date: string) =>
  (!!branch.value && !isOpenOnDate(branch.value.opening_hours, date))
  || (!!dateWindow.value && (date < dateWindow.value.from || date > dateWindow.value.to))
  || fullDays.value.includes(date)
// A date picked earlier may fall outside the period after switching to delivery.
watch(dateWindow, (w) => {
  if (w && form.preferred_date && (form.preferred_date < w.from || form.preferred_date > w.to)) form.preferred_date = ''
})
watch([() => cartStore.branchId, () => form.fulfillment, dateWindow], async ([branchId, fulfillment]) => {
  fullDays.value = []
  if (!branchId || fulfillment !== 'delivery') return
  const from = dateWindow.value?.from ?? toDateInputValue(new Date())
  const to = dateWindow.value?.to ?? toDateInputValue(addDays(new Date(), 60))
  try {
    fullDays.value = await tripsStore.fetchFullDays(branchId, from, to)
    if (form.preferred_date && fullDays.value.includes(form.preferred_date)) form.preferred_date = ''
  } catch {
    // Not knowing the full days only means none are greyed out; the order still checks.
  }
}, { immediate: true })
const closedDaysText = computed(() => {
  const closed = (branch.value?.opening_hours ?? []).filter(d => !d.is_open).map(d => dayShort(d.day))
  return closed.length ? t('checkout.hours.closedDays', { days: closed.join(', ') }) : ''
})

// Set when the API says the cart no longer matches stock/prices; cleared
// as soon as the cart changes.
const cartProblem = ref('')
watch(() => cartStore.lines, () => { cartProblem.value = '' }, { deep: true })

const openCart = () => {
  cartStore.drawerOpen = true
}

const { markClean } = useUnsavedChangesGuard(() => ({ ...form, slip: slip.value?.name ?? null }))

onMounted(async () => {
  try {
    await branchStore.ensureLoaded()
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
  if (cartStore.isEmpty || !branch.value) navigateTo('/shop', { replace: true })
})

// The slip is optional: without one the order waits for payment (the
// customer attaches it on the order page later); stock is held meanwhile.

const submitting = ref(false)
const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (submitting.value || !branch.value) return
  submitting.value = true
  try {
    const order = await ordersStore.create({
      branch_id: branch.value.id,
      contact_name: form.contact_name.trim(),
      contact_tel: form.contact_tel.replace(/\D/g, ''),
      fulfillment: form.fulfillment,
      delivery_address: form.fulfillment === 'delivery' ? form.delivery_address.trim() : null,
      delivery_zone_id: form.fulfillment === 'delivery' ? form.delivery_zone_id : null,
      preferred_date: form.preferred_date || null,
      note: form.note.trim(),
      items: cartStore.lines.map(line => ({ product_id: line.product.id, quantity: line.quantity, ...(line.config ? { config: line.config } : {}) })),
      tax_invoice: form.wantTaxInvoice
        ? { name: form.tax.name.trim(), tax_id: form.tax.tax_id.replace(/\D/g, ''), branch_label: form.tax.branch_label.trim(), address: form.tax.address.trim() }
        : null,
    // A special order has no payment yet, so no slip goes with it.
    }, needsApproval.value ? null : slip.value)
    markClean()
    cartStore.clear()
    await navigateTo({ path: '/checkout/success', query: { order: order.id } }, { replace: true })
  } catch (err) {
    const fields = getApiErrorFields(err) ?? {}
    if (fields.slip) slipError.value = t(`checkout.slip.errors.${fields.slip[0] === 'required' ? 'required' : 'type'}`)
    if (fields.items) {
      // Stock or prices changed since the items were picked.
      cartProblem.value = t(fields.items[0] === 'out_of_stock' ? 'checkout.errors.outOfStock' : fields.items[0] === 'insufficient_stock' ? 'checkout.errors.insufficientStock' : 'checkout.errors.items')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const { slip: _slip, ...formFields } = fields
    const shown = showFieldErrors(err, context.setErrors, values)
    if (!shown && !(fields.slip && !Object.keys(formFields).length)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    submitting.value = false
  }
}
</script>
