<template>
  <p v-if="!rows.length" class="py-8 text-center text-sm text-(--color-gray)">{{ t('dashboard.customers.top.empty') }}</p>
  <ol v-else class="flex flex-col gap-3" data-cy="top-customers">
    <li v-for="(c, i) in rows" :key="c.customer_id" class="flex items-center gap-3">
      <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--color-light-gray-1) text-xs text-(--color-dark-gray) tabular-nums">{{ i + 1 }}</span>
      <div class="min-w-0 flex-1">
        <div class="flex items-center justify-between gap-3 text-sm">
          <span class="flex min-w-0 items-center gap-2">
            <NuxtLink :to="`/customers/${c.customer_id}`" class="truncate text-(--color-primary) hover:underline" :data-cy="`top-customer-${c.customer_id}`">{{ c.name }}</NuxtLink>
            <CustomerSegmentBadge :segment="c.segment" size="sm" />
            <UTooltip v-if="c.price_tier === 'contractor'" :text="t('global.priceTier.contractor')">
              <UIcon name="material-symbols:engineering-outline" class="size-4 shrink-0 text-(--color-gray)" :aria-label="t('global.priceTier.contractor')" />
            </UTooltip>
          </span>
          <span class="shrink-0 font-medium tabular-nums">{{ currency(c.sales) }}</span>
        </div>
        <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
          <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${(c.sales / rows[0]!.sales) * 100}%` }" />
        </div>
        <p class="mt-0.5 text-xs text-(--color-gray)">
          {{ t('dashboard.customers.top.orders', { count: c.orders }, c.orders) }}
          · {{ t('dashboard.customers.top.share', { pct: c.share }) }}
          · {{ t('dashboard.customers.top.last', { date: dateFormat(c.last_order_at) }) }}
        </p>
      </div>
    </li>
  </ol>
</template>

<script setup lang="ts">
// The period's biggest buyers: spend, how often, share of sales.
defineProps<{ rows: CustomerReportRow[] }>()
const { t } = useI18n()
const { currency, dateFormat } = useFormatter()
</script>
