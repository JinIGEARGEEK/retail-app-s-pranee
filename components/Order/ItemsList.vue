<template>
  <div>
    <ul class="divide-y divide-(--color-light-gray-2)" data-cy="order-items">
      <li v-for="(item, i) in items" :key="`${item.product_id}-${i}`" class="flex items-start justify-between gap-3 py-2 text-sm">
        <div class="min-w-0">
          <p>{{ item.name }}</p>
          <p v-if="item.spec?.length" class="text-xs text-(--color-gray)" data-cy="order-item-spec">{{ item.spec.map(r => `${r.label} ${r.value}`).join(' · ') }}</p>
          <p class="text-xs text-(--color-gray)">{{ item.quantity }} {{ item.unit }} × {{ currency(item.unit_price) }}</p>
        </div>
        <span class="shrink-0">{{ currency(item.line_total) }}</span>
      </li>
    </ul>
    <dl v-if="deliveryFee != null && fulfillment === 'delivery'" class="mt-2 flex flex-col gap-1 border-t border-(--color-light-gray-2) pt-3 text-sm">
      <div class="flex justify-between gap-3">
        <dt>{{ t('orders.detail.subtotal') }}</dt>
        <dd>{{ currency(subtotal ?? total) }}</dd>
      </div>
      <div class="flex justify-between gap-3" data-cy="order-delivery-fee">
        <dt>{{ t('checkout.price.delivery') }}</dt>
        <dd>{{ deliveryFee === 0 ? t('checkout.price.free') : currency(deliveryFee) }}</dd>
      </div>
      <p v-if="distanceKm" class="text-xs text-(--color-gray)" data-cy="order-distance">{{ t('checkout.price.distance', { km: distanceKm.toLocaleString('en-US', { maximumFractionDigits: 2 }) }) }}</p>
    </dl>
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
  items: Pick<OrderItem, 'product_id' | 'name' | 'unit' | 'unit_price' | 'quantity' | 'line_total' | 'spec'>[]
  total: number
  // The saved order's breakdown; delivery orders show items + fee.
  subtotal?: number
  deliveryFee?: number | null
  // Km the fee was charged for, shown under the delivery fee when known.
  distanceKm?: number | null
  fulfillment?: FulfillmentMethod
}>()

const { t } = useI18n()
const { currency } = useFormatter()
</script>
