<template>
  <div>
    <ul class="divide-y divide-(--color-light-gray-2)">
      <li v-for="item in items" :key="item.product_id" class="flex items-start justify-between gap-3 py-2 text-sm">
        <div class="min-w-0">
          <p>{{ item.name }}</p>
          <p class="text-xs text-(--color-gray)">{{ item.quantity }} {{ item.unit }} × {{ currency(item.unit_price) }}</p>
        </div>
        <span class="shrink-0">{{ currency(item.line_total) }}</span>
      </li>
    </ul>
    <div class="mt-2 flex items-baseline justify-between border-t border-(--color-light-gray-2) pt-3">
      <span class="font-medium">{{ t('cart.total') }}</span>
      <span class="text-xl font-medium text-(--color-primary)" data-cy="order-total">{{ currency(total) }}</span>
    </div>
    <p class="text-right text-xs text-(--color-gray)">{{ t('cart.vatIncluded') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Line items + total, for the checkout summary (from the cart) and the
// order detail page (from the saved order).
defineProps<{
  items: Pick<OrderItem, 'product_id' | 'name' | 'unit' | 'unit_price' | 'quantity' | 'line_total'>[]
  total: number
}>()

const { t } = useI18n()
const { currency } = useFormatter()
</script>
