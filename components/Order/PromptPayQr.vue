<template>
  <div v-if="svg" class="flex items-center gap-4 rounded-xl bg-white p-3 ring ring-(--color-card-border)" data-cy="promptpay-qr">
    <!-- eslint-disable-next-line vue/no-v-html -- SVG built locally by uqr from digits only -->
    <div class="size-32 shrink-0 [&>svg]:size-full" role="img" :aria-label="t('checkout.payment.qrAlt', { amount: currency(amount) })" v-html="svg" />
    <div class="min-w-0 text-sm">
      <p class="font-medium">{{ t('checkout.payment.qrTitle') }}</p>
      <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('checkout.payment.qrHint') }}</p>
      <p class="mt-2 text-lg font-medium text-(--color-primary) tabular-nums">{{ currency(amount) }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { renderSVG } from 'uqr'
import { promptPayPayload } from '~/composables/utils/promptpay'

// Thai QR (PromptPay) with the amount filled in: scan, confirm, attach slip.
const props = defineProps<{ promptpayId: string, amount: number }>()

const { t } = useI18n()
const { currency } = useFormatter()

const svg = computed(() => {
  const payload = promptPayPayload(props.promptpayId, props.amount)
  return payload ? renderSVG(payload, { border: 1, ecc: 'M' }) : ''
})
</script>
