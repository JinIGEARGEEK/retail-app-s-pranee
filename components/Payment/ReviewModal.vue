<template>
  <UModal
    v-model:open="open"
    :title="t('payments.review.title', { number: row.order_number })"
    :description="queueNote ?? t('payments.review.description')"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div v-if="loading && !order" class="py-10 text-center text-sm text-(--color-gray)">{{ t('payments.check.checking') }}</div>
      <div v-else-if="order" class="grid gap-5 sm:grid-cols-[auto_1fr]" data-cy="payment-review">
        <!-- The slip beside what it must show. -->
        <div class="flex flex-col gap-3">
          <OrderSlipView v-if="order.slip" :slip="order.slip" />
          <div v-else class="flex min-h-40 w-56 items-center justify-center rounded-lg bg-(--color-light-gray-1) p-4 text-center text-sm text-(--color-dark-gray)">
            {{ t('payments.noSlip') }}
          </div>
          <div v-if="order.earlier_slips.length">
            <p class="mb-1 text-xs text-(--color-gray)">{{ t('payments.review.earlier') }}</p>
            <div class="flex flex-wrap gap-2">
              <OrderSlipView v-for="(slip, index) in order.earlier_slips" :key="index" :slip="slip" compact />
            </div>
          </div>
        </div>

        <div class="flex min-w-0 flex-col gap-4 text-sm">
          <dl class="grid gap-3">
            <div>
              <dt class="text-xs text-(--color-gray)">{{ order.amount_due ? t('payments.review.topUp') : t('payments.review.expected') }}</dt>
              <dd class="text-xl font-medium text-(--color-brand-ink)" data-cy="payment-review-expected">{{ currency(due) }}</dd>
              <dd v-if="order.amount_due" class="text-xs text-(--color-dark-gray)">{{ t('payments.review.orderTotal', { amount: currency(order.total) }) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-(--color-gray)">{{ t('payments.review.customer') }}</dt>
              <dd>{{ order.contact_name }}<span class="block text-xs text-(--color-gray)">{{ order.contact_tel }} · {{ order.branch_name }}</span></dd>
            </div>
            <div v-if="branch">
              <dt class="text-xs text-(--color-gray)">{{ t('payments.review.account') }}</dt>
              <dd>{{ branch.payment.bank_name }} {{ branch.payment.account_number }}<span class="block text-xs text-(--color-dark-gray)">{{ branch.payment.account_name }}</span></dd>
            </div>
          </dl>

          <PaymentCheckResult
            v-if="order.slip && autoCheck"
            :order-id="order.id"
            :verification="order.slip.verification"
            @checked="onChecked"
          />
          <UAlert
            v-else-if="canConfirm"
            color="neutral"
            variant="soft"
            :title="t('payments.review.noSlipTitle')"
            :description="t('payments.review.noSlipDescription')"
          />
          <p v-if="!canConfirm && !canReject" class="text-(--color-dark-gray)" data-cy="payment-review-decided">
            {{ t('payments.review.decided', { status: orderStatusLabel(order.status) }) }}
          </p>
        </div>
      </div>
    </template>

    <template v-if="order" #footer>
      <Form v-slot="{ meta }" class="flex w-full flex-col gap-3" @submit="onReject">
        <!-- Reject: the reason the customer reads, prefilled from the slip check. -->
        <div v-if="rejecting" class="flex flex-col gap-3 rounded-lg bg-(--color-light-gray-1)/60 p-3">
          <InputTextarea
            v-model="rejectForm.note"
            :label="t('payments.review.reason')"
            :placeholder="t('payments.review.reasonPlaceholder')"
            name="note"
            rules="required"
            rows="2"
            data-cy="payment-reject-note"
          />
          <p v-if="suggested" class="text-xs text-(--color-gray)">{{ t('payments.review.suggested') }}</p>
          <div class="sm:max-w-xs">
            <InputText
              v-model="rejectForm.amount_due"
              :label="t('payments.review.amountDue')"
              name="amount_due"
              :rules="rejectForm.amount_due ? 'positive_amount' : ''"
              thousands
              :decimals="2"
              inputmode="decimal"
              data-cy="payment-reject-amount"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('payments.review.amountDueHint') }}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <UButton variant="outline" color="neutral" class="rounded-lg" :label="t('payments.review.openOrder')" :to="`/orders/${order.id}`" data-cy="payment-open-order" />
          <div class="flex flex-wrap justify-end gap-2">
            <template v-if="rejecting">
              <UButton variant="outline" color="neutral" class="rounded-lg" :label="t('payments.review.back')" data-cy="payment-reject-back" @click="() => { rejecting = false }" />
              <UButton
                type="submit"
                color="error"
                class="rounded-lg"
                :label="t('payments.review.rejectConfirm')"
                :loading="deciding"
                :disabled="meta.touched && !meta.valid"
                data-cy="payment-reject-save"
              />
            </template>
            <template v-else>
              <UButton
                v-if="canReject"
                color="error"
                variant="outline"
                class="rounded-lg"
                :label="t('payments.review.reject')"
                :disabled="deciding"
                data-cy="payment-reject"
                @click="startReject"
              />
              <UButton
                v-if="canConfirm"
                color="success"
                class="rounded-lg"
                :label="problem ? t('payments.review.confirmAnyway') : t('payments.review.confirm')"
                :variant="problem ? 'outline' : 'solid'"
                :loading="deciding"
                data-cy="payment-confirm"
                @click="confirm"
              />
            </template>
          </div>
        </div>
      </Form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Form } from 'vee-validate'
import { orderAmountDue, orderStatusLabel, staffNextStatuses } from '~/composables/utils/useOrderStatus'
import { slipHasProblem } from '~/composables/utils/usePaymentCheck'

// One payment, decided without leaving the list: the slip beside the amount
// it must show, the EasySlip result, and Confirm / Reject. Confirming or
// rejecting is the order's own status move (PATCH /orders/:id/status).
// `waiting` = slips still waiting for staff (the page's count). After a
// decision the page opens the next waiting slip (a queue), or closes this.
const props = defineProps<{ row: PaymentRow, waiting?: number }>()
const emit = defineEmits<{ changed: [order: Order], decided: [order: Order] }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const autoCheck = useRuntimeConfig().public.SLIP_AUTOCHECK
const { currency } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const ordersStore = useOrdersStore()
const branchStore = useBranchStore()

const order = ref<Order | null>(null)
const loading = ref(false)
const deciding = ref(false)
const rejecting = ref(false)
const suggested = ref(false)
const rejectForm = reactive({ note: '', amount_due: undefined as number | undefined })

const branch = computed(() => branchStore.items.find(b => b.id === order.value?.branch_id) ?? null)
const due = computed(() => (order.value ? orderAmountDue(order.value) : 0))
const next = computed(() => (order.value ? staffNextStatuses(order.value) : []))
const canConfirm = computed(() => next.value.includes('confirmed'))
const canReject = computed(() => next.value.includes('payment_rejected'))
const problem = computed(() => autoCheck && slipHasProblem(order.value?.slip?.verification))

const load = async () => {
  loading.value = true
  try {
    order.value = await ordersStore.fetchOne(props.row.id)
    await branchStore.ensureLoaded()
  } catch (err) {
    notifyApiError(err)
    open.value = false
  } finally {
    loading.value = false
  }
}

const reload = () => {
  order.value = null
  rejecting.value = false
  load()
}
watch(open, (isOpen) => { if (isOpen) reload() }, { immediate: true })
// The queue moved on to the next slip.
watch(() => props.row.id, () => { if (open.value) reload() })

// "Another 3 waiting after this one": only while this slip is one of them.
const queueNote = computed(() => {
  const others = (props.waiting ?? 0) - (order.value?.status === 'pending_review' ? 1 : 0)
  return props.row.state === 'to_check' && others > 0 ? t('payments.review.queueLeft', { count: others }) : null
})

const onChecked = (checked: Order) => {
  order.value = checked
  emit('changed', checked)
}

// What a slip's check says to tell the customer, and how much is still missing.
const startReject = () => {
  const check = autoCheck ? order.value?.slip?.verification : null
  rejectForm.note = ''
  rejectForm.amount_due = undefined
  suggested.value = false
  if (check && check.status !== 'verified' && check.status !== 'unavailable') {
    rejectForm.note = t(`payments.review.reasons.${check.status}`, {
      paid: currency(check.amount ?? 0),
      expected: currency(check.expected_amount),
      order: check.duplicate_order_number ?? '',
    })
    suggested.value = true
    if (check.status === 'amount_mismatch' && check.amount != null && check.amount > 0 && check.amount < check.expected_amount) {
      rejectForm.amount_due = Math.round((check.expected_amount - check.amount) * 100) / 100
    }
  }
  rejecting.value = true
}

const decide = async (payload: OrderStatusUpdatePayload, doneText: string) => {
  if (!order.value || deciding.value) return
  deciding.value = true
  try {
    const saved = await ordersStore.updateStatus(order.value.id, payload)
    order.value = saved
    rejecting.value = false
    success(doneText)
    emit('decided', saved)
  } catch (err) {
    if (getApiErrorStatus(err) === 409) {
      error(t('payments.review.conflict'))
      await load()
    } else {
      notifyApiError(err)
    }
  } finally {
    deciding.value = false
  }
}

const confirm = () => decide({ status: 'confirmed', note: '' }, t('payments.review.confirmed'))
const onReject = () => decide(
  { status: 'payment_rejected', note: rejectForm.note.trim(), amount_due: rejectForm.amount_due ? rejectForm.amount_due : null },
  t('payments.review.rejected'),
)
</script>
