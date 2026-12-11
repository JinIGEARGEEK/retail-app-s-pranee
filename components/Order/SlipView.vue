<template>
  <div>
    <button
      type="button"
      class="block cursor-zoom-in overflow-hidden rounded-lg ring ring-(--color-card-border)"
      :aria-label="t('orders.detail.viewSlip')"
      :data-cy="compact ? 'slip-thumbnail-earlier' : 'slip-thumbnail'"
      @click="open = true"
    >
      <img :src="slip.url" :alt="t('orders.detail.slipAlt')" class="w-auto object-contain" :class="compact ? 'max-h-24' : 'max-h-56'">
    </button>
    <p class="mt-1 text-xs text-(--color-gray)">{{ t('orders.detail.slipUploaded', { at: dateTimeFormat(slip.uploaded_at) }) }}</p>
    <UModal v-model:open="open" :title="t('orders.detail.slip')" :ui="{ content: 'max-w-xl' }">
      <template #body>
        <img :src="slip.url" :alt="t('orders.detail.slipAlt')" class="mx-auto max-h-[75vh] object-contain">
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// `compact`: a small thumbnail, for earlier slips listed beside the current one.
defineProps<{ slip: PaymentSlip, compact?: boolean }>()

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const open = ref(false)
</script>
