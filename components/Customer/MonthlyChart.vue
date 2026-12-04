<template>
  <p v-if="!hasSales" class="flex h-40 items-center justify-center text-sm text-(--color-gray)">{{ t('customers.detail.monthly.empty') }}</p>
  <div v-else data-cy="customer-monthly">
    <!-- Single series in brand blue; each column has a tooltip and an
    accessible label carrying the same numbers. -->
    <div class="flex h-40 items-end gap-2" role="list" :aria-label="t('customers.detail.monthly.title')">
      <UTooltip v-for="m in months" :key="m.month" :text="tooltip(m)" :delay-duration="0">
        <div class="group flex h-full min-w-0 flex-1 cursor-default flex-col justify-end" role="listitem" :aria-label="tooltip(m)" :data-cy="`customer-month-${m.month}`">
          <span class="mb-1 truncate text-center text-[11px] text-(--color-dark-gray) tabular-nums">{{ m.sales ? currencyCompact(m.sales) : '' }}</span>
          <div
            class="w-full rounded-t-[4px] transition-colors"
            :class="m.sales > 0 ? 'bg-(--color-brand-blue) group-hover:bg-(--color-primary-600)' : 'bg-(--color-light-gray-2)'"
            :style="{ height: m.sales > 0 ? `max(${(m.sales / top) * 75}%, 3px)` : '2px' }"
          />
        </div>
      </UTooltip>
    </div>
    <div class="mt-1.5 flex gap-2 text-[11px] text-(--color-gray)" aria-hidden="true">
      <span v-for="m in months" :key="m.month" class="min-w-0 flex-1 truncate text-center">{{ monthLabel(m.month) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'

// A customer's paid spending per month (CustomerDetail.by_month).
const props = defineProps<{ months: CustomerDetail['by_month'] }>()

const { t, locale } = useI18n()
const { currency, currencyCompact } = useFormatter()

const hasSales = computed(() => props.months.some(m => m.sales > 0))
const top = computed(() => Math.max(1, ...props.months.map(m => m.sales)))
const monthLabel = (month: string) =>
  new Intl.DateTimeFormat(locale.value === 'th' ? 'th-TH' : 'en-GB', { month: 'short' }).format(dayjs(`${month}-01`).toDate())
const tooltip = (m: CustomerDetail['by_month'][number]) =>
  t('customers.detail.monthly.tooltip', { month: monthLabel(m.month), sales: currency(m.sales), orders: m.orders })
</script>
