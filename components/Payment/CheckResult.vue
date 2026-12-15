<template>
  <section class="flex flex-col gap-3" data-cy="slip-check">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-sm font-medium">{{ t('payments.check.heading') }}</p>
      <UButton
        color="primary"
        variant="outline"
        size="sm"
        class="rounded-lg"
        :label="verification ? t('payments.check.rerun') : t('payments.check.run')"
        :loading="checking"
        data-cy="slip-check-run"
        @click="run"
      />
    </div>

    <p v-if="!verification" class="rounded-lg bg-(--color-light-gray-1) px-3 py-2.5 text-sm text-(--color-dark-gray)" data-cy="slip-check-empty">
      {{ t('payments.check.notChecked') }}
    </p>

    <template v-else>
      <UAlert
        :color="slipCheckColor(verification.status)"
        variant="soft"
        :title="slipCheckLabel(verification.status)"
        :description="t(`payments.check.banner.${verification.status}`, { order: verification.duplicate_order_number ?? '' })"
        :data-cy="`slip-check-${verification.status}`"
      />

      <!-- Each thing the service proves, in words and colour. -->
      <ul class="grid gap-1 text-sm">
        <li v-for="row in rows" :key="row.key" class="flex items-center justify-between gap-3" :data-cy="`slip-check-row-${row.key}`">
          <span>{{ t(`payments.check.rows.${row.key}`) }}</span>
          <span class="font-medium" :class="RESULT_TEXT[row.result]">{{ t(`payments.check.result.${row.result}`) }}</span>
        </li>
      </ul>

      <dl v-if="verification.trans_ref" class="grid gap-2 border-t border-(--color-light-gray-2) pt-3 text-sm">
        <div class="flex justify-between gap-3">
          <dt class="text-(--color-gray)">{{ t('payments.check.details.amount') }}</dt>
          <dd class="font-medium tabular-nums" data-cy="slip-check-amount">{{ currency(verification.amount ?? 0) }}</dd>
        </div>
        <div class="flex justify-between gap-3">
          <dt class="text-(--color-gray)">{{ t('payments.check.details.sender') }}</dt>
          <dd class="text-right">{{ verification.sender_name }}<span class="block text-xs text-(--color-gray)">{{ verification.sender_bank }}</span></dd>
        </div>
        <div class="flex justify-between gap-3">
          <dt class="text-(--color-gray)">{{ t('payments.check.details.receiver') }}</dt>
          <dd class="text-right">{{ verification.receiver_name }}<span class="block text-xs text-(--color-gray)">{{ verification.receiver_bank }}</span></dd>
        </div>
        <div v-if="verification.paid_at" class="flex justify-between gap-3">
          <dt class="text-(--color-gray)">{{ t('payments.check.details.paidAt') }}</dt>
          <dd>{{ dateTimeFormat(verification.paid_at) }}</dd>
        </div>
        <div class="flex justify-between gap-3">
          <dt class="text-(--color-gray)">{{ t('payments.check.details.ref') }}</dt>
          <dd class="font-mono text-xs break-all">{{ verification.trans_ref }}</dd>
        </div>
      </dl>

      <p class="text-xs text-(--color-gray)">
        {{ verification.checked_by_name
          ? t('payments.check.byStaff', { name: verification.checked_by_name, at: dateTimeFormat(verification.checked_at) })
          : t('payments.check.auto', { at: dateTimeFormat(verification.checked_at) }) }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { slipCheckColor, slipCheckLabel } from '~/composables/utils/usePaymentCheck'

// The EasySlip result of one order's current slip, and a button to run it
// again. The backend makes the call (it holds the API key) and keeps the
// result on the slip; `checked` hands back the order with the new result.
const props = defineProps<{ orderId: number, verification: SlipVerification | null | undefined }>()
const emit = defineEmits<{ checked: [order: Order] }>()

const { t } = useI18n()
const { currency, dateTimeFormat } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const ordersStore = useOrdersStore()

const RESULT_TEXT = {
  pass: 'text-(--color-success-text)',
  fail: 'text-(--color-danger-text)',
  unknown: 'text-(--color-gray)',
}

const rows = computed(() => {
  const checks = props.verification?.checks
  const result = (value: boolean | null | undefined): 'pass' | 'fail' | 'unknown' => (value === true ? 'pass' : value === false ? 'fail' : 'unknown')
  return (['genuine', 'unique', 'receiver', 'amount'] as const).map(key => ({ key, result: result(checks?.[key]) }))
})

const checking = ref(false)
const run = async () => {
  if (checking.value) return
  checking.value = true
  try {
    const order = await ordersStore.verifySlip(props.orderId)
    emit('checked', order)
    success(t('payments.check.done'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    checking.value = false
  }
}
</script>
