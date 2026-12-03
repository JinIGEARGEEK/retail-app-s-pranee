<template>
  <div>
    <p v-if="!hasSales" class="flex h-56 items-center justify-center text-sm text-(--color-gray)" data-cy="sales-chart-empty">{{ t('dashboard.chart.empty') }}</p>

    <!-- Table view: the same numbers, readable without the chart. -->
    <div v-else-if="asTable" class="max-h-72 overflow-y-auto" data-cy="sales-table">
      <table class="w-full text-sm">
        <thead class="sticky top-0 bg-white">
          <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
            <th class="py-2 font-normal">{{ t('dashboard.chart.date') }}</th>
            <th class="py-2 text-right font-normal">{{ t('dashboard.chart.orders') }}</th>
            <th class="py-2 text-right font-normal">{{ t('dashboard.chart.sales') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="d in days" :key="d.date" class="border-b border-(--color-light-gray-1)">
            <td class="py-1.5">{{ dateLong(d.date) }}</td>
            <td class="py-1.5 text-right tabular-nums">{{ d.orders }}</td>
            <td class="py-1.5 text-right tabular-nums">{{ currency(d.sales) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else class="flex gap-2" data-cy="sales-chart">
      <!-- y-axis: three recessive ticks -->
      <div class="relative h-56 w-12 shrink-0 text-right text-[11px] text-(--color-gray) tabular-nums" aria-hidden="true">
        <span v-for="tick in ticks" :key="tick.value" class="absolute right-0 -translate-y-1/2" :style="{ top: `${tick.top}%` }">{{ currencyCompact(tick.value) }}</span>
      </div>
      <div class="min-w-0 flex-1">
        <div class="relative h-56">
          <div v-for="tick in ticks" :key="tick.value" class="pointer-events-none absolute inset-x-0 border-t border-(--color-light-gray-2)" :class="{ 'border-dashed': tick.value > 0 }" :style="{ top: `${tick.top}%` }" />
          <div class="absolute inset-0 flex items-end gap-0.5" role="list" :aria-label="t('dashboard.chart.title')">
            <!-- The whole column is the hover target, not just the bar. -->
            <UTooltip v-for="d in days" :key="d.date" :text="tooltip(d)" :delay-duration="0">
              <div class="group flex h-full min-w-0 flex-1 cursor-default items-end" role="listitem" :aria-label="tooltip(d)" :data-cy="`sales-bar-${d.date}`">
                <div
                  class="w-full rounded-t-[4px] transition-colors"
                  :class="d.sales > 0 ? 'bg-(--color-brand-blue) group-hover:bg-(--color-primary-600)' : 'bg-(--color-light-gray-2)'"
                  :style="{ height: d.sales > 0 ? `max(${(d.sales / top) * 100}%, 3px)` : '2px' }"
                />
              </div>
            </UTooltip>
          </div>
        </div>
        <!-- x-axis: a handful of dates so labels never collide -->
        <div class="relative mt-1.5 h-4 text-[11px] text-(--color-gray)" aria-hidden="true">
          <span
            v-for="label in xLabels"
            :key="label.date"
            class="absolute -translate-x-1/2 whitespace-nowrap"
            :style="{ left: `${label.left}%` }"
          >{{ label.text }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'

// Daily sales as a single-series bar chart (brand blue; the card title
// names the series, so no legend). Every bar has a tooltip; a table view
// carries the same numbers.
const props = defineProps<{ days: SalesReport['by_day'], asTable?: boolean }>()

const { t } = useI18n()
const { currency, currencyCompact } = useFormatter()

const hasSales = computed(() => props.days.some(d => d.sales > 0))

// A round axis top: 1, 2 or 5 × 10ⁿ above the highest day.
const top = computed(() => {
  const max = Math.max(...props.days.map(d => d.sales), 1)
  const power = 10 ** Math.floor(Math.log10(max))
  const step = [1, 2, 5, 10].find(m => m * power >= max)!
  return step * power
})
const ticks = computed(() => [top.value, top.value / 2, 0].map(value => ({ value, top: 100 - (value / top.value) * 100 })))

const dateShort = (date: string) => dayjs(date).format('D/M')
const dateLong = (date: string) => dayjs(date).format('DD/MM/BBBB')
const tooltip = (d: SalesReport['by_day'][number]) =>
  t('dashboard.chart.tooltip', { date: dateLong(d.date), sales: currency(d.sales), orders: d.orders })

const xLabels = computed(() => {
  const n = props.days.length
  const every = Math.max(1, Math.ceil(n / 7))
  return props.days
    .map((d, i) => ({ date: d.date, i }))
    .filter(({ i }) => i % every === 0 || i === n - 1)
    // Drop the next-to-last label when it would sit on top of the last one.
    .filter(({ i }, index, list) => !(index === list.length - 2 && n - 1 - i < every / 2))
    .map(({ date, i }) => ({ date, text: dateShort(date), left: ((i + 0.5) / n) * 100 }))
})
</script>
