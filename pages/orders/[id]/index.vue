<template>
  <div>
    <DetailSkeleton v-if="loading" />
    <NotFoundState v-else-if="!order" :message="t('orders.detail.notFound')" back-to="/orders" />

    <template v-else>
      <PageHeader :title="order.number" :subtitle="t('orders.detail.placedAt', { at: dateTimeFormat(order.created_at) })" @back="goBack">
        <OrderStatusBadge :status="order.status" size="lg" />
        <UBadge
          v-if="isStaff && placedOutsideHours"
          color="neutral"
          variant="subtle"
          icon="material-symbols:bedtime-outline"
          :label="t('orders.detail.outsideHours')"
          data-cy="order-outside-hours"
        />
        <template #actions>
          <UButton
            v-if="isStaff && staffCanEditOrder(order.status)"
            color="primary"
            variant="solid"
            size="md"
            class="rounded-lg"
            icon="material-symbols:edit-outline"
            :label="t('orders.edit.open')"
            :to="`/orders/${order.id}/edit`"
            data-cy="order-edit"
          />
          <UButton
            v-if="orderHasReceipt(order.status)"
            color="primary"
            :variant="isStaff && !staffCanEditOrder(order.status) ? 'solid' : 'outline'"
            size="md"
            :class="isStaff ? 'rounded-lg' : 'rounded-full'"
            icon="material-symbols:receipt-long-outline"
            :label="t('orders.detail.receipt')"
            :to="`/orders/${order.id}/receipt`"
            data-cy="order-receipt"
          />
          <ButtonPrimary
            v-if="!isStaff && customerCanReorder(order.status)"
            pill
            small
            icon="material-symbols:replay"
            :label="t('orders.detail.reorder')"
            :loading="reordering"
            :loading-auto="false"
            data-cy="order-reorder"
            @click="onReorder"
          />
        </template>
      </PageHeader>

      <div class="flex flex-col gap-4">
        <!-- A special order waiting for the shop: what put it over the limits. -->
        <UAlert
          v-if="order.status === 'pending_approval' && order.approval"
          color="primary"
          variant="subtle"
          icon="material-symbols:approval-outline"
          :title="t(`orders.detail.approval.${approvalAudience}Title`)"
          :description="t(`orders.detail.approval.${approvalAudience}Description`, { reasons: approvalReasonsText })"
          :class="{ 'rounded-2xl': !isStaff }"
          data-cy="order-approval-alert"
        />
        <UAlert
          v-if="order.status === 'payment_rejected'"
          color="error"
          variant="subtle"
          icon="material-symbols:error-outline"
          :title="t('orders.detail.rejectedTitle')"
          :description="latestNote ? t('orders.detail.reason', { reason: latestNote }) : t('orders.detail.rejectedDescription')"
          :class="{ 'rounded-2xl': !isStaff }"
          data-cy="order-rejected-alert"
        />
        <UAlert
          v-else-if="order.status === 'cancelled'"
          color="neutral"
          variant="subtle"
          icon="material-symbols:cancel-outline"
          :title="t('orders.detail.cancelledTitle')"
          :description="latestNote ? t('orders.detail.reason', { reason: latestNote }) : undefined"
          :class="{ 'rounded-2xl': !isStaff }"
        />

        <!-- Customer: pay (unpaid order) or send a new slip (rejected). This is
        the one thing to do now, so it sits above the tracker. -->
        <UCard v-if="!isStaff && customerCanSendSlip(order.status)" :ui="cardUi" data-cy="reupload-panel">
          <template #header>
            <p class="font-medium">{{ payHeading }}</p>
            <p class="text-xs text-(--color-gray)">{{ payDescription }}</p>
          </template>
          <div class="grid gap-4 md:grid-cols-2">
            <OrderPaymentAccount v-if="branch" :account="branch.payment" :amount="amountDue" />
            <div class="flex flex-col gap-3">
              <OrderSlipUpload v-model="newSlip" :error="newSlipError" @update:model-value="newSlipError = ''" @invalid="newSlipError = $event" />
              <ButtonPrimary
                pill
                :label="order.status === 'awaiting_payment' ? t('orders.detail.paySubmit') : t('orders.detail.reuploadSubmit')"
                :disabled="!newSlip"
                :loading="reuploading"
                :loading-auto="false"
                data-cy="reupload-submit"
                @click="onReupload"
              />
            </div>
          </div>
        </UCard>

        <UCard :ui="cardUi">
          <template #header>
            <div class="flex items-center justify-between gap-2">
              <p class="font-medium">{{ t('orders.detail.tracking') }}</p>
              <div class="flex items-center gap-3">
                <span v-if="!isTerminal" class="hidden items-center gap-1 text-xs text-(--color-gray) md:flex">
                  <UIcon name="material-symbols:sync" class="size-4" />{{ t('orders.detail.autoRefresh') }}
                </span>
                <!-- Staff: what the customer gets on LINE for each status change. -->
                <UButton
                  v-if="isStaff"
                  color="success"
                  variant="solid"
                  size="sm"
                  class="rounded-lg"
                  icon="material-symbols:chat-outline"
                  :label="t('line.preview.open')"
                  data-cy="order-line-preview"
                  @click="() => { linePreviewOpen = true }"
                />
              </div>
            </div>
          </template>
          <OrderStatusTracker :order="order" />
        </UCard>

        <!-- Staff: move the order along — one compact action row. The usual
        next step is one click; reject/cancel open a reason row to confirm. -->
        <section
          v-if="isStaff && nextStatuses.length"
          class="overflow-hidden rounded-xl border-l-4 border-(--color-brand-orange) bg-white ring ring-(--color-card-border)"
          data-cy="staff-status-panel"
        >
          <Form v-slot="{ meta }" @submit="onConfirmWithReason">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
              <div class="min-w-0 flex-1 basis-56">
                <p class="text-sm font-medium">{{ t('orders.staff.heading') }}</p>
                <p class="text-xs text-(--color-gray)">{{ t(`orders.staff.hints.${order.status}`) }}</p>
              </div>
              <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('orders.staff.newStatus')">
                <UButton
                  v-if="!noteOpen && !pendingReasonStatus && !dispatchOpen"
                  variant="soft"
                  color="primary"
                  icon="material-symbols:chat-outline"
                  :label="t('orders.staff.addNote')"
                  data-cy="staff-status-add-note"
                  @click="() => { noteOpen = true }"
                />
                <UButton
                  v-for="status in reasonStatuses"
                  :key="status"
                  color="error"
                  :variant="pendingReasonStatus === status ? 'soft' : 'outline'"
                  :label="actionLabel(status)"
                  :aria-pressed="pendingReasonStatus === status"
                  :disabled="updating"
                  :data-cy="`staff-status-${status}`"
                  @click="() => askReason(status)"
                />
                <UButton
                  v-for="status in forwardStatuses"
                  :key="status"
                  color="primary"
                  :trailing-icon="'material-symbols:arrow-forward'"
                  :label="actionLabel(status)"
                  :loading="updating && statusForm.status === status"
                  :disabled="updating || !!pendingReasonStatus || dispatchOpen"
                  :data-cy="`staff-status-${status}`"
                  @click="() => (status === 'out_for_delivery' ? openDispatch() : moveTo(status))"
                />
              </div>
            </div>

            <!-- Out for delivery: who's taking it (store vehicle or a carrier + tracking). -->
            <div v-if="dispatchOpen" class="flex flex-col gap-3 border-t border-(--color-light-gray-2) bg-(--color-light-gray-1)/50 px-4 py-3" data-cy="dispatch-panel">
              <URadioGroup
                v-model="dispatch.method"
                :items="dispatchMethodOptions"
                variant="card"
                orientation="horizontal"
                indicator="start"
                :legend="t('orders.shipment.howLabel')"
                :ui="{ fieldset: 'grid gap-2 sm:grid-cols-2', item: 'w-full rounded-lg bg-white py-2.5 has-data-[state=checked]:ring-2 has-data-[state=checked]:ring-(--color-primary) has-data-[state=checked]:bg-(--color-primary-bg)' }"
                data-cy="dispatch-method"
              />
              <div v-if="dispatch.method === 'store'" class="grid gap-3 sm:grid-cols-2">
                <InputText
                  v-model="dispatch.driver_name"
                  :label="t('orders.shipment.driver')"
                  :placeholder="t('orders.shipment.driverPlaceholder')"
                  name="shipment.driver_name"
                  rules="max:80"
                  data-cy="dispatch-driver"
                />
              </div>
              <div v-else class="grid gap-3 sm:grid-cols-2">
                <InputSelect
                  v-model="dispatch.carrier"
                  :label="t('orders.shipment.carrier')"
                  :placeholder="t('orders.shipment.carrierPlaceholder')"
                  :options="carrierOptions()"
                  name="shipment.carrier"
                  rules="required"
                  data-cy="dispatch-carrier"
                />
                <InputText
                  v-if="dispatch.carrier === 'other'"
                  v-model="dispatch.carrier_name"
                  :label="t('orders.shipment.carrierName')"
                  name="shipment.carrier_name"
                  rules="required|max:60"
                  data-cy="dispatch-carrier-name"
                />
                <InputText
                  v-model="dispatch.tracking_number"
                  :class="{ 'sm:col-span-2': dispatch.carrier === 'other' }"
                  :label="t('orders.shipment.tracking')"
                  :placeholder="t('orders.shipment.trackingPlaceholder')"
                  name="shipment.tracking_number"
                  rules="required|min:6|max:40"
                  data-cy="dispatch-tracking"
                />
              </div>
              <InputTextarea
                v-model="statusForm.note"
                :label="t('orders.staff.note')"
                :placeholder="t('orders.staff.notePlaceholder')"
                name="note"
                rows="2"
                data-cy="staff-status-note"
              />
              <div class="flex flex-wrap justify-end gap-2">
                <UButton variant="outline" color="neutral" :label="t('orders.staff.back')" data-cy="dispatch-dismiss" @click="closeNoteRow" />
                <UButton
                  type="submit"
                  color="primary"
                  trailing-icon="material-symbols:local-shipping-outline"
                  :label="t('orders.shipment.confirm')"
                  :loading="updating"
                  :disabled="meta.touched && !meta.valid"
                  data-cy="dispatch-save"
                />
              </div>
            </div>

            <!-- Reason (reject/cancel, required) or an optional note for the next step. -->
            <div v-else-if="pendingReasonStatus || noteOpen" class="flex flex-col gap-3 border-t border-(--color-light-gray-2) bg-(--color-light-gray-1)/50 px-4 py-3">
              <InputTextarea
                v-model="statusForm.note"
                :label="pendingReasonStatus ? (declining ? t('orders.detail.approval.declineReason') : t('orders.staff.reason')) : t('orders.staff.note')"
                :placeholder="pendingReasonStatus ? (declining ? t('orders.detail.approval.declinePlaceholder') : t('orders.staff.reasonPlaceholder')) : t('orders.staff.notePlaceholder')"
                name="note"
                :rules="pendingReasonStatus ? 'required' : ''"
                rows="2"
                data-cy="staff-status-note"
              />
              <div v-if="pendingReasonStatus === 'payment_rejected'" class="sm:max-w-xs">
                <InputText
                  v-model="statusForm.amount_due"
                  :label="t('orders.staff.amountDue')"
                  name="amount_due"
                  :rules="statusForm.amount_due ? 'positive_amount' : ''"
                  thousands
                  :decimals="2"
                  inputmode="decimal"
                  data-cy="staff-status-amount-due"
                />
                <p class="mt-1 text-xs text-(--color-gray)">{{ t('orders.staff.amountDueHint') }}</p>
              </div>
              <div class="flex flex-wrap justify-end gap-2">
                <UButton
                  variant="outline"
                  color="neutral"
                  :label="pendingReasonStatus ? t('orders.staff.back') : t('orders.staff.removeNote')"
                  data-cy="staff-status-dismiss"
                  @click="closeNoteRow"
                />
                <UButton
                  v-if="pendingReasonStatus"
                  type="submit"
                  color="error"
                  :label="t('orders.staff.confirmAction', { action: actionLabel(pendingReasonStatus) })"
                  :loading="updating"
                  :disabled="meta.touched && !meta.valid"
                  data-cy="staff-status-save"
                />
              </div>
            </div>
          </Form>
        </section>

        <!-- Staff: the slip beside the amount it must show, right under the
        action row, so checking a payment needs no scrolling. -->
        <section
          v-if="staffChecksSlip && order.slip"
          class="grid gap-4 rounded-xl bg-white p-4 ring ring-(--color-card-border) sm:grid-cols-[auto_1fr] lg:grid-cols-[auto_minmax(0,20rem)_minmax(0,30rem)]"
          data-cy="staff-slip-check"
        >
          <OrderSlipView :slip="order.slip" />
          <dl class="flex flex-col gap-3 text-sm">
            <div>
              <dt class="text-xs text-(--color-gray)">{{ order.amount_due ? t('orders.staff.check.topUp') : t('orders.staff.check.expected') }}</dt>
              <dd class="text-xl font-medium text-(--color-brand-ink)" data-cy="staff-slip-expected">{{ currency(amountDue) }}</dd>
              <dd v-if="order.amount_due" class="text-xs text-(--color-dark-gray)">{{ t('orders.staff.check.orderTotal', { amount: currency(order.total) }) }}</dd>
            </div>
            <div v-if="branch">
              <dt class="text-xs text-(--color-gray)">{{ t('orders.staff.check.account') }}</dt>
              <dd>{{ branch.payment.bank_name }} {{ branch.payment.account_number }}</dd>
              <dd class="text-xs text-(--color-dark-gray)">{{ branch.payment.account_name }}</dd>
            </div>
            <div v-if="order.earlier_slips.length">
              <dt class="text-xs text-(--color-gray)">{{ t('orders.staff.check.earlier') }}</dt>
              <dd class="mt-1 flex flex-wrap gap-3">
                <OrderSlipView v-for="(slip, index) in order.earlier_slips" :key="index" :slip="slip" compact />
              </dd>
            </div>
          </dl>
          <!-- The EasySlip result gets its own column on a wide screen. -->
          <PaymentCheckResult
            class="border-t border-(--color-light-gray-2) pt-4 sm:col-span-2 lg:col-span-1 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4"
            :order-id="order.id"
            :verification="order.slip.verification"
            @checked="(checked) => { order = checked }"
          />
        </section>

        <div class="grid items-start gap-4 lg:grid-cols-[1fr_22rem]">
          <!-- Left: what was bought, then the slip (it balances the long right column). -->
          <div class="flex min-w-0 flex-col gap-4">
            <UCard :ui="cardUi">
              <template #header>
                <p class="font-medium">{{ t('orders.detail.items') }}</p>
              </template>
              <OrderItemsList :items="order.items" :total="order.total" :subtotal="order.subtotal" :delivery-fee="order.delivery_fee" :distance-km="order.distance_km" :fulfillment="order.fulfillment" />
            </UCard>

            <OrderFoldCard v-if="order.slip && !staffChecksSlip" :title="t('orders.detail.slip')" :collapsible="!isStaff" :ui="cardUi" cy="order-slip-toggle">
              <OrderSlipView :slip="order.slip" />
              <div v-if="order.earlier_slips.length" class="mt-4">
                <p class="text-xs text-(--color-gray)">{{ t('orders.detail.earlierSlips') }}</p>
                <div class="mt-1 flex flex-wrap gap-3">
                  <OrderSlipView v-for="(slip, index) in order.earlier_slips" :key="index" :slip="slip" compact />
                </div>
              </div>
            </OrderFoldCard>
          </div>

          <div class="flex flex-col gap-4">
            <OrderInternalPanel v-if="isStaff" :order-id="order.id" />
            <OrderLinePreviewModal v-if="isStaff" v-model:open="linePreviewOpen" :order="order" />

            <UCard :ui="cardUi">
              <template #header>
                <p class="font-medium">{{ t('orders.detail.details') }}</p>
              </template>
              <dl class="grid gap-3 text-sm">
                <div>
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.branch') }}</dt>
                  <dd>{{ order.branch_name }}</dd>
                </div>
                <div v-if="order.price_tier === 'contractor'" data-cy="order-price-tier">
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.priceTier') }}</dt>
                  <dd class="flex items-center gap-1.5">
                    <UIcon name="material-symbols:engineering-outline" class="size-4 text-(--color-primary)" aria-hidden="true" />
                    {{ t('global.priceTier.contractor') }}
                  </dd>
                </div>
                <div>
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.fulfillment') }}</dt>
                  <dd>{{ t(`global.fulfillment.${order.fulfillment}`) }}<template v-if="order.preferred_date"> · {{ dateFormat(order.preferred_date) }}</template></dd>
                </div>
                <div v-if="order.shipment" data-cy="order-shipment">
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.shipment.heading') }}</dt>
                  <dd>
                    <template v-if="order.shipment.method === 'store'">
                      {{ t('orders.shipment.methods.store') }}<template v-if="order.shipment.driver_name"> · {{ order.shipment.driver_name }}</template>
                    </template>
                    <template v-else>
                      <p>{{ carrierLabel(order.shipment) }}</p>
                      <p class="mt-1 flex items-center gap-1.5">
                        <span class="rounded bg-(--color-light-gray-1) px-1.5 py-0.5 font-mono text-xs tracking-wide ring ring-(--color-light-gray-2)" data-cy="order-tracking-number">{{ order.shipment.tracking_number }}</span>
                        <UButton
                          icon="material-symbols:content-copy-outline"
                          variant="ghost"
                          color="primary"
                          size="xs"
                          :aria-label="t('orders.shipment.copy')"
                          data-cy="order-tracking-copy"
                          @click="copyTracking(order.shipment.tracking_number)"
                        />
                      </p>
                    </template>
                    <p class="text-xs text-(--color-gray)">{{ t('orders.shipment.shippedAt', { time: dateTimeFormat(order.shipment.shipped_at) }) }}</p>
                  </dd>
                </div>
                <div v-if="order.delivery_address">
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.address') }}</dt>
                  <dd v-if="order.delivery_zone" class="font-medium" data-cy="order-delivery-zone">{{ order.delivery_zone }}</dd>
                  <dd class="whitespace-pre-line">{{ order.delivery_address }}</dd>
                </div>
                <div v-if="order.trips?.length" data-cy="order-trips">
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.trips') }}</dt>
                  <dd v-for="trip in order.trips" :key="trip.number" class="flex flex-wrap items-center gap-x-2">
                    <span>{{ trip.vehicle_type_name }} · {{ dateFormat(trip.date) }}</span>
                    <UBadge color="neutral" variant="subtle" size="sm">{{ t(`trips.status.${trip.status}`) }}</UBadge>
                    <UBadge v-if="trip.is_part" color="info" variant="subtle" size="sm">{{ t('orders.detail.tripPart') }}</UBadge>
                  </dd>
                </div>
                <div v-if="deliveryPeriod" data-cy="order-delivery-period">
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.deliveryPeriod') }}</dt>
                  <dd>{{ deliveryPeriod.days }}</dd>
                  <dd class="text-xs text-(--color-dark-gray)">{{ deliveryPeriod.expected }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.contact') }}</dt>
                  <dd>
                    <NuxtLink v-if="isStaff" :to="`/customers/${order.customer_id}`" class="text-(--color-primary) hover:underline" data-cy="order-customer-link">{{ order.contact_name }}</NuxtLink>
                    <template v-else>{{ order.contact_name }}</template>
                    · <a :href="`tel:${order.contact_tel}`" class="text-(--color-primary)">{{ phoneFormat(order.contact_tel) }}</a></dd>
                </div>
                <div v-if="order.tax_invoice" data-cy="order-tax-invoice">
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.taxInvoice') }}</dt>
                  <dd>
                    {{ order.tax_invoice.name }} ({{ order.tax_invoice.branch_label }})
                    <p class="text-xs text-(--color-dark-gray)">{{ order.tax_invoice.tax_id }}</p>
                  </dd>
                </div>
                <div v-if="order.note">
                  <dt class="text-xs text-(--color-gray)">{{ t('orders.detail.note') }}</dt>
                  <dd class="whitespace-pre-line">{{ order.note }}</dd>
                </div>
              </dl>
            </UCard>

            <OrderFoldCard :title="t('orders.detail.history')" :collapsible="!isStaff" :ui="cardUi" cy="order-history-toggle">
              <ol class="flex flex-col gap-3" data-cy="order-history">
                <li v-for="(event, index) in historyNewestFirst" :key="index" class="flex gap-3 text-sm">
                  <span class="mt-1.5 size-2 shrink-0 rounded-full" :class="index === 0 ? 'bg-(--color-brand-orange)' : 'bg-(--color-light-gray-2)'" />
                  <div class="min-w-0">
                    <p>{{ orderStatusLabel(event.status) }}</p>
                    <p v-if="event.note" class="text-(--color-dark-gray)">“{{ event.note }}”</p>
                    <p class="text-xs text-(--color-gray)">{{ dateTimeFormat(event.created_at) }} · {{ event.created_by_name }}</p>
                  </div>
                </li>
              </ol>
            </OrderFoldCard>
          </div>
        </div>
      </div>

      <!-- Cancelling is rare and destructive: a quiet link at the end of the page, not a header button. -->
      <div v-if="!isStaff && customerCanCancel(order.status)" class="flex items-center justify-between gap-3 border-t border-(--color-light-gray-2) pt-4">
        <p class="text-sm text-(--color-gray)">{{ t('orders.detail.cancelHint') }}</p>
        <UButton
          color="error"
          variant="link"
          class="shrink-0"
          :label="t('orders.detail.cancel')"
          data-cy="order-cancel"
          @click="() => { cancelOpen = true }"
        />
      </div>

      <ConfirmDeleteModal
        v-model:open="cancelOpen"
        :title="t('orders.detail.cancelTitle')"
        :body="t('orders.detail.cancelBody', { number: order.number })"
        :confirm-label="t('orders.detail.cancelConfirm')"
        :cancel-label="t('orders.detail.cancelKeep')"
        @confirm="onCancel"
      />
      <ConfirmDeleteModal
        v-model:open="reorderConfirmOpen"
        :title="t('orders.detail.reorderReplaceTitle')"
        :body="t('orders.detail.reorderReplaceBody', { branch: order.branch_name })"
        :confirm-label="t('orders.detail.reorderReplaceConfirm')"
        :cancel-label="t('orders.detail.reorderKeep')"
        confirm-color="primary"
        @confirm="runReorder"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { CUSTOMER_CARD_UI } from '~/constants/ui'
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { customerCanReorder, customerCanSendSlip, orderAmountDue, orderHasReceipt, staffCanEditOrder } from '~/composables/utils/useOrderStatus'
import { openStateAt } from '~/composables/utils/useOpeningHours'

// Order tracking: progress, details and slip for the customer; Staff also
// verify the slip and move the order through its statuses here.
const { t } = useI18n()
const route = useRoute()

const { currency, dateFormat, dateTimeFormat, phoneFormat, numberFormat } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError, notifyLoadError } = useApiErrorNotifier()
const showFormErrors = useApiFormErrors()
const goBack = useBackNavigation('/orders')
const { isStaff, isAdmin, role } = storeToRefs(useUserStore())
// Customers get the customer app's soft cards; staff keep the standard ones.
const cardUi = computed(() => (isStaff.value ? undefined : CUSTOMER_CARD_UI))
const ordersStore = useOrdersStore()
const branchStore = useBranchStore()

const orderId = computed(() => Number(route.params.id))
const order = ref<Order | null>(null)
const loading = ref(true)

useHead({ title: computed(() => order.value?.number ?? t('orders.detail.pageTitle')) })

const branch = computed(() => branchStore.items.find(b => b.id === order.value?.branch_id) ?? null)
// The branch's stated delivery period, counted from the day the order was placed.
// Only while a delivery is still on its way (not finished or cancelled).
const deliveryPeriod = computed(() => {
  const o = order.value
  const d = branch.value?.delivery
  if (!o || o.fulfillment !== 'delivery' || isTerminal.value || d?.min_days == null || d.max_days == null) return null
  const placed = new Date(o.created_at)
  const day = (n: number) => dateFormat(new Date(placed.getFullYear(), placed.getMonth(), placed.getDate() + n))
  const days = d.max_days === 0
    ? t('orders.detail.deliveryPeriodSameDay')
    : d.min_days === d.max_days ? t('orders.detail.deliveryPeriodOne', { days: d.max_days }) : t('orders.detail.deliveryPeriodRange', { from: d.min_days, to: d.max_days })
  const expected = d.min_days === d.max_days ? day(d.max_days) : `${day(d.min_days)} - ${day(d.max_days)}`
  return { days, expected: t('orders.detail.deliveryExpected', { dates: expected }) }
})
const linePreviewOpen = ref(false)
const isTerminal = computed(() => !!order.value && TERMINAL_ORDER_STATUSES.includes(order.value.status))
const historyNewestFirst = computed(() => [...(order.value?.status_history ?? [])].reverse())
const latestNote = computed(() => historyNewestFirst.value[0]?.note ?? '')
const nextStatuses = computed(() => (order.value ? staffNextStatuses(order.value, role.value) : []))
// What the customer still has to transfer: a top-up after a short slip, else the total.
const amountDue = computed(() => (order.value ? orderAmountDue(order.value) : 0))
const payHeading = computed(() => (order.value?.status === 'payment_rejected'
  ? (order.value.amount_due ? t('orders.detail.topUpHeading', { amount: currency(order.value.amount_due) }) : t('orders.detail.reuploadHeading'))
  : t('orders.detail.payHeading')))
const payDescription = computed(() => (order.value?.status === 'payment_rejected'
  ? (order.value.amount_due ? t('orders.detail.topUpDescription', { amount: currency(order.value.amount_due) }) : t('orders.detail.reuploadDescription'))
  : t('orders.detail.payDescription')))
// Staff checking a slip get it beside the amount, under the action row.
const staffChecksSlip = computed(() => isStaff.value && order.value?.status === 'pending_review')
// Staff: an order that came in while the branch was closed or on a break.
const placedOutsideHours = computed(() => !!order.value && !!branch.value
  && openStateAt(branch.value.opening_hours, order.value.created_at).state !== 'open')

const load = async (silent = false) => {
  if (!silent) loading.value = true
  try {
    order.value = await ordersStore.fetchOne(orderId.value)
  } catch (err) {
    if (!silent) {
      order.value = null
      if (getApiErrorStatus(err) !== 404) notifyLoadError(err, () => load())
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  branchStore.ensureLoaded().catch(() => {})
})

// Keep the tracker live while the order is still moving.
const POLL_MS = 20_000
const poll = setInterval(() => {
  if (order.value && !isTerminal.value && document.visibilityState === 'visible' && !updating.value && !reuploading.value) load(true)
}, POLL_MS)
onBeforeUnmount(() => clearInterval(poll))

// ── Staff: status update ───────────────────────────────────────────────
// Moves that need a reason the customer reads (reject/cancel) confirm in a
// second row; every other next step is a single click.
// Declining a special order is a cancel, worded as "decline" for the one case.
const actionLabel = (status: OrderStatus) =>
  order.value?.status === 'pending_approval' && status === 'cancelled' ? t('orders.staff.actions.decline') : t(`orders.staff.actions.${status}`)
const declining = computed(() => order.value?.status === 'pending_approval' && pendingReasonStatus.value === 'cancelled')
// Who reads the alert: the Admin (who decides), Staff (who wait) or the customer.
const approvalAudience = computed(() => (!isStaff.value ? 'customer' : isAdmin.value ? 'admin' : 'staff'))
// "Total of ฿20,000 or more, one item 100 or more" for the alert.
const approvalReasonsText = computed(() => {
  const a = order.value?.approval
  if (!a) return ''
  return a.reasons.map(r => r === 'total'
    ? t('orders.detail.approval.reasonTotal', { amount: currency(a.min_total ?? 0) })
    : t('orders.detail.approval.reasonQuantity', { quantity: numberFormat(a.min_quantity ?? 0) })).join(', ')
})
const reasonStatuses = computed(() => nextStatuses.value.filter(statusRequiresNote))
const forwardStatuses = computed(() => nextStatuses.value.filter(s => !statusRequiresNote(s)))
const statusForm = reactive({ status: null as OrderStatus | null, note: '', amount_due: undefined as number | undefined })
const pendingReasonStatus = ref<OrderStatus | null>(null)
const noteOpen = ref(false)
const dispatchOpen = ref(false)
const dispatch = reactive({
  method: 'store' as ShipmentMethod,
  driver_name: '',
  carrier: null as ShippingCarrier | null,
  carrier_name: '',
  tracking_number: '',
})
const { carrierOptions, carrierLabel } = useShipment()
const dispatchMethodOptions = computed(() => [
  { value: 'store', label: t('orders.shipment.methods.store'), description: t('orders.shipment.methods.storeHint') },
  { value: 'courier', label: t('orders.shipment.methods.courier'), description: t('orders.shipment.methods.courierHint') },
])
const openDispatch = () => {
  pendingReasonStatus.value = null
  noteOpen.value = false
  dispatchOpen.value = true
}
const updating = ref(false)

const closeNoteRow = () => {
  pendingReasonStatus.value = null
  noteOpen.value = false
  dispatchOpen.value = false
  statusForm.note = ''
  statusForm.amount_due = undefined
}

watch(nextStatuses, () => {
  statusForm.status = null
  closeNoteRow()
})

const askReason = (status: OrderStatus) => {
  pendingReasonStatus.value = pendingReasonStatus.value === status ? null : status
  if (pendingReasonStatus.value) noteOpen.value = false
}

const applyStatus = async (status: OrderStatus, onFieldErrors?: (err: unknown) => void, shipment?: OrderShipmentInput) => {
  if (!order.value || updating.value) return
  updating.value = true
  statusForm.status = status
  try {
    const amountDue = status === 'payment_rejected' && statusForm.amount_due ? statusForm.amount_due : null
    order.value = await ordersStore.updateStatus(order.value.id, {
      status,
      note: statusForm.note.trim(),
      ...(status === 'payment_rejected' ? { amount_due: amountDue } : {}),
      ...(shipment ? { shipment } : {}),
    })
    success(t('orders.staff.updated', { status: orderStatusLabel(order.value.status) }))
  } catch (err) {
    if (getApiErrorStatus(err) === 409) {
      error(t('orders.staff.conflict'))
      load(true)
    } else if (onFieldErrors) {
      onFieldErrors(err)
    } else {
      notifyApiError(err)
    }
  } finally {
    updating.value = false
    statusForm.status = null
  }
}

const moveTo = (status: OrderStatus) => applyStatus(status)

const copyTracking = async (value: string | null) => {
  if (!value) return
  try {
    await navigator.clipboard.writeText(value)
    success(t('orders.shipment.copied'))
  } catch {
    error(t('orders.shipment.copyFailed'))
  }
}

const onConfirmWithReason = (values: Record<string, unknown>, context: SubmissionContext) => {
  if (dispatchOpen.value) {
    const shipment: OrderShipmentInput = dispatch.method === 'store'
      ? { method: 'store', driver_name: dispatch.driver_name.trim() || null }
      : { method: 'courier', carrier: dispatch.carrier, carrier_name: dispatch.carrier === 'other' ? dispatch.carrier_name.trim() : null, tracking_number: dispatch.tracking_number.trim() }
    return applyStatus('out_for_delivery', err => showFormErrors(err, context.setErrors, values), shipment)
  }
  if (!pendingReasonStatus.value) return
  return applyStatus(pendingReasonStatus.value, err => showFormErrors(err, context.setErrors, values))
}

// ── Customer: pay later, or a new slip after a rejection ──────────────────────────────
const newSlip = ref<File | null>(null)
const newSlipError = ref('')
const reuploading = ref(false)

const onReupload = async () => {
  if (!order.value || !newSlip.value) return
  reuploading.value = true
  try {
    const firstSlip = order.value.status === 'awaiting_payment'
    order.value = await ordersStore.uploadSlip(order.value.id, newSlip.value)
    newSlip.value = null
    success(t(firstSlip ? 'orders.detail.slipSent' : 'orders.detail.reuploaded'))
  } catch (err) {
    if (getApiErrorFields(err)?.slip) newSlipError.value = t('checkout.slip.errors.type')
    else notifyApiError(err)
  } finally {
    reuploading.value = false
  }
}

// ── Customer: order again ─────────────────────────────────────────────
const { reorder, replacesCart } = useReorder()
const cartStore = useCartStore()
const reordering = ref(false)
const reorderConfirmOpen = ref(false)
const onReorder = () => {
  if (!order.value) return
  if (replacesCart(order.value.branch_id)) reorderConfirmOpen.value = true
  else runReorder()
}
const runReorder = async () => {
  if (!order.value || reordering.value) return
  reorderConfirmOpen.value = false
  reordering.value = true
  try {
    const result = await reorder(order.value)
    if (result === false) {
      error(t('orders.detail.reorderBranchClosed'))
      return
    }
    if (!result.added) {
      error(t('orders.detail.reorderNothing'))
      return
    }
    const partial = result.skipped || result.capped
    success(t('orders.detail.reorderAdded', { count: result.added }), undefined,
      partial ? { description: t('orders.detail.reorderPartial', { skipped: result.skipped, capped: result.capped }) } : {})
    await navigateTo('/shop')
    cartStore.drawerOpen = true
  } catch (err) {
    notifyApiError(err)
  } finally {
    reordering.value = false
  }
}

// ── Customer: cancel ──────────────────────────────────────────────────
const cancelOpen = ref(false)
const onCancel = async () => {
  if (!order.value) return
  try {
    order.value = await ordersStore.cancel(order.value.id, '')
    cancelOpen.value = false
    success(t('orders.detail.cancelled'))
  } catch (err) {
    notifyApiError(err)
    load(true)
  }
}
</script>
