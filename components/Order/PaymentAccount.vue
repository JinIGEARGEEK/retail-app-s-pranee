<template>
  <div class="rounded-xl bg-(--color-primary-bg) p-4 text-sm" data-cy="payment-account">
    <p class="mb-2 font-medium">{{ t('checkout.payment.transferTo') }}</p>
    <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
      <dt class="text-(--color-gray)">{{ t('checkout.payment.bank') }}</dt>
      <dd>{{ account.bank_name }}</dd>
      <dt class="text-(--color-gray)">{{ t('checkout.payment.accountName') }}</dt>
      <dd>{{ account.account_name }}</dd>
      <dt class="text-(--color-gray)">{{ t('checkout.payment.accountNumber') }}</dt>
      <dd class="flex items-center gap-1">
        <span class="font-medium tracking-wide">{{ account.account_number }}</span>
        <UButton icon="material-symbols:content-copy-outline" size="xs" variant="ghost" color="neutral" :aria-label="t('checkout.payment.copy')" @click="copy(account.account_number)" />
      </dd>
      <template v-if="account.promptpay_id">
        <dt class="text-(--color-gray)">{{ t('checkout.payment.promptpay') }}</dt>
        <dd class="flex items-center gap-1">
          <span class="font-medium tracking-wide">{{ account.promptpay_id }}</span>
          <UButton icon="material-symbols:content-copy-outline" size="xs" variant="ghost" color="neutral" :aria-label="t('checkout.payment.copy')" @click="copy(account.promptpay_id)" />
        </dd>
      </template>
    </dl>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ account: BranchPaymentAccount }>()

const { t } = useI18n()
const { success } = useNotify()

const copy = async (value: string) => {
  await navigator.clipboard?.writeText(value.replace(/\D/g, ''))
  success(t('checkout.payment.copied'))
}
</script>
