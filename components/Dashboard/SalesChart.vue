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
            <th class="py-2 text-right font-normal">{{ t('dashboard.chart.previousSales') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(d, i) in days" :key="d.date" class="border-b border-(--color-light-gray-1)">
            <td class="py-1.5">{{ dateLong(d.date) }}</td>
            <td class="py-1.5 text-right tabular-nums">{{ d.orders }}</td>
            <td class="py-1.5 text-right tabular-nums">{{ currency(d.sales) }}</td>
            <td class="py-1.5 text-right text-(--color-gray) tabular-nums">{{ previous[i] ? currency(previous[i]!.sales) : '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else data-cy="sales-chart">
      <!-- Two series → a legend: this period (the point) and the period
      before (gray context). -->
      <div class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--color-dark-gray)" data-cy="sales-chart-legend">
        <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded-full bg-(--color-brand-blue)" />{{ t('dashboard.chart.current') }}</span>
        <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded-full bg-(--color-chart-context)" />{{ t('dashboard.chart.previous', { days: days.length }) }}</span>
        <span v-if="size > 1" class="text-(--color-gray)" data-cy="sales-chart-weekly">· {{ t('dashboard.chart.weekly') }}</span>
      </div>

      <div class="flex gap-2">
        <!-- y-axis: three recessive ticks -->
        <div class="relative h-56 w-12 shrink-0 text-right text-[11px] text-(--color-gray) tabular-nums" aria-hidden="true">
          <span v-for="tick in ticks" :key="tick.value" class="absolute right-0 -translate-y-1/2" :style="{ top: `${tick.top}%` }">{{ currencyCompact(tick.value) }}</span>
        </div>
        <div class="min-w-0 flex-1">
          <div
            class="relative h-56 outline-none focus-visible:ring-2 focus-visible:ring-(--color-primary) rounded-sm"
            tabindex="0"
            role="img"
            :aria-label="t('dashboard.chart.aria', { from: dateLong(days[0]!.date), to: dateLong(days.at(-1)!.date), sales: currency(total) })"
            @mousemove="onMove"
            @mouseleave="active = null"
            @focus="active ??= points.length - 1"
            @blur="active = null"
            @keydown.left.prevent="step(-1)"
            @keydown.right.prevent="step(1)"
          >
            <div v-for="tick in ticks" :key="tick.value" class="pointer-events-none absolute inset-x-0 border-t border-(--color-light-gray-2)" :style="{ top: `${tick.top}%` }" />

            <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
              <path :d="areaPath" class="fill-(--color-brand-blue)" fill-opacity="0.12" />
              <path :d="linePath(previousValues)" fill="none" class="stroke-(--color-chart-context)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" data-cy="sales-line-previous" />
              <path :d="linePath(values)" fill="none" class="stroke-(--color-brand-blue)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" data-cy="sales-line" />
            </svg>

            <!-- Hover / keyboard: crosshair, a marker on each line, one tooltip. -->
            <template v-if="active != null">
              <div class="pointer-events-none absolute inset-y-0 w-px bg-(--color-gray)/40" :style="{ left: `${xPct(active)}%` }" />
              <span
                class="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-chart-context) ring-2 ring-white"
                :style="{ left: `${xPct(active)}%`, top: `${yPct(previousValues[active] ?? 0)}%` }"
              />
              <span
                class="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-brand-blue) ring-2 ring-white"
                :style="{ left: `${xPct(active)}%`, top: `${yPct(values[active] ?? 0)}%` }"
              />
              <div
                class="pointer-events-none absolute top-0 z-10 w-max max-w-56 rounded-lg bg-white px-3 py-2 text-xs shadow-md ring ring-(--color-card-border)"
                :class="xPct(active) > 60 ? '-translate-x-[calc(100%+12px)]' : 'translate-x-3'"
                :style="{ left: `${xPct(active)}%` }"
                data-cy="sales-chart-tooltip"
              >
                <p class="mb-1 font-medium">{{ points[active]!.label }}</p>
                <p class="flex items-center gap-1.5">
                  <span class="h-0.5 w-3 rounded-full bg-(--color-brand-blue)" />
                  <span class="tabular-nums">{{ currency(points[active]!.sales) }}</span>
                  <span class="text-(--color-gray)">· {{ t('dashboard.chart.ordersCount', { count: points[active]!.orders }) }}</span>
                </p>
                <p class="mt-0.5 flex items-center gap-1.5 text-(--color-gray)">
                  <span class="h-0.5 w-3 rounded-full bg-(--color-chart-context)" />
                  <span class="tabular-nums">{{ currency(points[active]!.previous) }}</span>
                  <span>· {{ points[active]!.previousLabel }}</span>
                </p>
              </div>
            </template>
          </div>
          <!-- x-axis: a handful of dates so labels never collide -->
          <div class="relative mt-1.5 h-4 text-[11px] text-(--color-gray)" aria-hidden="true">
            <span
              v-for="label in xLabels"
              :key="label.date"
              class="absolute whitespace-nowrap"
              :class="label.left === 0 ? '' : label.left === 100 ? '-translate-x-full' : '-translate-x-1/2'"
              :style="{ left: `${label.left}%` }"
            >{{ label.text }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'

// Daily sales over time: an area for this period (the point) and a gray
// line for the same number of days before (context) — one measure, one
// axis. Hover or arrow keys move a crosshair with one tooltip; a table view
// carries the same numbers.
const props = defineProps<{
  days: SalesReport['by_day']
  previous: SalesReport['previous_by_day']
  asTable?: boolean
}>()

const { t } = useI18n()
const { currency, currencyCompact } = useFormatter()

// Long ranges plot weekly totals (7-day buckets from the first day) — a
// daily line over months is all spikes and hides the trend. The table view
// always lists every day.
const WEEKLY_FROM = 63
const size = computed(() => (props.days.length >= WEEKLY_FROM ? 7 : 1))
const points = computed(() => {
  const out: { label: string, previousLabel: string, sales: number, orders: number, previous: number }[] = []
  for (let i = 0; i < props.days.length; i += size.value) {
    const chunk = props.days.slice(i, i + size.value)
    const before = props.previous.slice(i, i + size.value)
    const span = (list: { date: string }[]) => (list.length > 1 ? `${dateShort(list[0]!.date)} - ${dateLong(list.at(-1)!.date)}` : list[0] ? dateLong(list[0].date) : '')
    out.push({
      label: span(chunk),
      previousLabel: span(before),
      sales: chunk.reduce((t, d) => t + d.sales, 0),
      orders: chunk.reduce((t, d) => t + d.orders, 0),
      previous: before.reduce((t, d) => t + d.sales, 0),
    })
  }
  return out
})
const values = computed(() => points.value.map(p => p.sales))
const previousValues = computed(() => points.value.map(p => p.previous))
const total = computed(() => values.value.reduce((a, b) => a + b, 0))
const hasSales = computed(() => total.value > 0 || previousValues.value.some(v => v > 0))

// A round axis top: 1, 2 or 5 × 10ⁿ above the highest day of either series.
const top = computed(() => {
  const max = Math.max(...values.value, ...previousValues.value, 1)
  const power = 10 ** Math.floor(Math.log10(max))
  const step = [1, 2, 5, 10].find(m => m * power >= max)!
  return step * power
})
const ticks = computed(() => [top.value, top.value / 2, 0].map(value => ({ value, top: 100 - (value / top.value) * 100 })))

// Positions: x in % of the plot width (a single day sits in the middle).
const xPct = (i: number) => (points.value.length === 1 ? 50 : (i / (points.value.length - 1)) * 100)
const yPct = (v: number) => 100 - (v / top.value) * 100
const point = (v: number, i: number) => `${(xPct(i) * 10).toFixed(2)},${yPct(v).toFixed(2)}`
const linePath = (series: number[]) =>
  series.length === 1
    ? `M ${point(series[0]!, 0)} h 0.01`
    : series.map((v, i) => `${i ? 'L' : 'M'} ${point(v, i)}`).join(' ')
const areaPath = computed(() => {
  const n = values.value.length
  if (n < 2) return ''
  return `${linePath(values.value)} L 1000,100 L 0,100 Z`
})

// The day under the pointer (nearest), or the focused one for keyboard users.
const active = ref<number | null>(null)
const onMove = (e: MouseEvent) => {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const n = points.value.length
  const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
  active.value = n === 1 ? 0 : Math.round(ratio * (n - 1))
}
const step = (by: number) => {
  const n = points.value.length
  active.value = Math.min(n - 1, Math.max(0, (active.value ?? n - 1) + by))
}
watch(() => props.days, () => { active.value = null })

const dateShort = (date: string) => dayjs(date).format('D/M')
const dateLong = (date: string) => dayjs(date).format('DD/MM/BBBB')

const xLabels = computed(() => {
  const n = points.value.length
  const every = Math.max(1, Math.ceil(n / 7))
  return points.value
    .map((_, i) => ({ date: props.days[i * size.value]!.date, i }))
    .filter(({ i }) => i % every === 0 || i === n - 1)
    // Drop the next-to-last label when it would sit on top of the last one.
    .filter(({ i }, index, list) => !(index === list.length - 2 && n - 1 - i < every / 2))
    .map(({ date, i }) => ({ date, text: dateShort(date), left: xPct(i) }))
})
</script>
