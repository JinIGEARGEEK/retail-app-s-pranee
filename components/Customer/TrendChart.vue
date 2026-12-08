<template>
  <div>
    <p v-if="!hasData" class="flex h-56 items-center justify-center text-sm text-(--color-gray)" data-cy="customer-trend-empty">{{ t('customers.insights.trend.empty') }}</p>

    <!-- Table view: the same numbers, readable without the chart. -->
    <div v-else-if="asTable" class="max-h-80 overflow-y-auto" data-cy="customer-trend-table">
      <table class="w-full text-sm">
        <thead class="sticky top-0 bg-white">
          <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
            <th class="py-2 font-normal">{{ t('customers.insights.trend.period') }}</th>
            <th class="py-2 text-right font-normal">{{ t('customers.insights.trend.orders') }}</th>
            <th class="py-2 text-right font-normal">{{ t('customers.insights.trend.revenue') }}</th>
            <th class="py-2 text-right font-normal">{{ t('customers.insights.trend.previous') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="b in buckets" :key="b.key" class="border-b border-(--color-light-gray-1)">
            <td class="py-1.5">{{ b.label }}</td>
            <td class="py-1.5 text-right tabular-nums">{{ b.orders }}</td>
            <td class="py-1.5 text-right tabular-nums">{{ currency(b.sales) }}</td>
            <td class="py-1.5 text-right text-(--color-gray) tabular-nums">{{ currency(b.previous) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-else data-cy="customer-trend">
      <!-- Two series on the revenue plot → a legend. -->
      <div class="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--color-dark-gray)">
        <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded-full bg-(--color-brand-blue)" />{{ t('customers.insights.trend.current') }}</span>
        <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 rounded-full bg-(--color-chart-context)" />{{ t('customers.insights.trend.previousLegend') }}</span>
        <span class="text-(--color-gray)">· {{ t(`customers.insights.trend.by.${grain}`) }}</span>
      </div>

      <!-- Two small multiples on one time axis: revenue (top) and number of
      orders (bottom), never two scales on one plot. -->
      <div class="flex gap-2">
        <div class="flex w-12 shrink-0 flex-col text-right text-[11px] text-(--color-gray) tabular-nums" aria-hidden="true">
          <div class="relative h-48">
            <span v-for="tick in salesTicks" :key="tick.value" class="absolute right-0 -translate-y-1/2" :style="{ top: `${tick.top}%` }">{{ currencyCompact(tick.value) }}</span>
          </div>
          <div class="relative mt-6 h-16">
            <span class="absolute top-0 right-0 -translate-y-1/2">{{ ordersTop }}</span>
            <span class="absolute right-0 bottom-0 translate-y-1/2">0</span>
          </div>
        </div>

        <div class="min-w-0 flex-1">
          <div
            class="relative rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-(--color-primary)"
            tabindex="0"
            role="img"
            :aria-label="t('customers.insights.trend.aria', { sales: currency(totalSales), orders: totalOrders })"
            @mousemove="onMove"
            @mouseleave="active = null"
            @focus="active ??= buckets.length - 1"
            @blur="active = null"
            @keydown.left.prevent="step(-1)"
            @keydown.right.prevent="step(1)"
          >
            <!-- Revenue: area + line for this period, gray line for the one before. -->
            <div class="relative h-48">
              <div v-for="tick in salesTicks" :key="tick.value" class="pointer-events-none absolute inset-x-0 border-t border-(--color-light-gray-2)" :style="{ top: `${tick.top}%` }" />
              <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
                <path v-if="buckets.length > 1" :d="areaPath(salesValues, salesTop)" class="fill-(--color-brand-blue)" fill-opacity="0.1" />
                <path :d="linePath(previousValues, salesTop)" fill="none" class="stroke-(--color-chart-context)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" data-cy="customer-trend-previous" />
                <path :d="linePath(salesValues, salesTop)" fill="none" class="stroke-(--color-brand-blue)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" data-cy="customer-trend-revenue" />
              </svg>
              <!-- Few points: show each one so single orders read as events. -->
              <template v-if="buckets.length <= 16">
                <span
                  v-for="(v, i) in salesValues"
                  :key="`s${i}`"
                  class="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-brand-blue) ring-2 ring-white"
                  :style="{ left: `${xPct(i)}%`, top: `${yPct(v, salesTop)}%` }"
                />
              </template>
            </div>

            <p class="mt-1.5 h-4 text-[11px] text-(--color-gray)" aria-hidden="true">{{ t('customers.insights.trend.ordersAxis') }}</p>

            <!-- Orders: one line on its own scale. -->
            <div class="relative mt-0.5 h-16">
              <div class="pointer-events-none absolute inset-x-0 top-0 border-t border-(--color-light-gray-1)" />
              <div class="pointer-events-none absolute inset-x-0 bottom-0 border-t border-(--color-light-gray-2)" />
              <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
                <path :d="linePath(orderValues, ordersTop)" fill="none" class="stroke-(--color-chart-1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" data-cy="customer-trend-orders" />
              </svg>
              <template v-if="buckets.length <= 16">
                <span
                  v-for="(v, i) in orderValues"
                  :key="`o${i}`"
                  class="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-chart-1) ring-2 ring-white"
                  :style="{ left: `${xPct(i)}%`, top: `${yPct(v, ordersTop)}%` }"
                />
              </template>
            </div>

            <!-- Hover / keyboard: one crosshair through both plots, markers, one tooltip. -->
            <template v-if="active != null && buckets[active]">
              <div class="pointer-events-none absolute inset-y-0 w-px bg-(--color-gray)/40" :style="{ left: `${xPct(active)}%` }" />
              <div class="pointer-events-none absolute inset-x-0 top-0 h-48">
                <span class="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-chart-context) ring-2 ring-white" :style="{ left: `${xPct(active)}%`, top: `${yPct(previousValues[active]!, salesTop)}%` }" />
                <span class="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-brand-blue) ring-2 ring-white" :style="{ left: `${xPct(active)}%`, top: `${yPct(salesValues[active]!, salesTop)}%` }" />
              </div>
              <div class="pointer-events-none absolute inset-x-0 bottom-0 h-16">
                <span class="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--color-chart-1) ring-2 ring-white" :style="{ left: `${xPct(active)}%`, top: `${yPct(orderValues[active]!, ordersTop)}%` }" />
              </div>
              <div
                class="pointer-events-none absolute top-0 z-10 w-max max-w-60 rounded-lg bg-white px-3 py-2 text-xs shadow-md ring ring-(--color-card-border)"
                :class="xPct(active) > 60 ? '-translate-x-[calc(100%+12px)]' : 'translate-x-3'"
                :style="{ left: `${xPct(active)}%` }"
                data-cy="customer-trend-tooltip"
              >
                <p class="mb-1 font-medium">{{ buckets[active]!.label }}</p>
                <p class="flex items-center gap-1.5">
                  <span class="h-0.5 w-3 rounded-full bg-(--color-brand-blue)" />
                  <span class="tabular-nums">{{ currency(buckets[active]!.sales) }}</span>
                </p>
                <p class="mt-0.5 flex items-center gap-1.5">
                  <span class="h-0.5 w-3 rounded-full bg-(--color-chart-1)" />
                  <span>{{ t('customers.insights.trend.ordersCount', { count: buckets[active]!.orders }, buckets[active]!.orders) }}</span>
                </p>
                <p class="mt-0.5 flex items-center gap-1.5 text-(--color-gray)">
                  <span class="h-0.5 w-3 rounded-full bg-(--color-chart-context)" />
                  <span class="tabular-nums">{{ currency(buckets[active]!.previous) }}</span>
                  <span>· {{ t('customers.insights.trend.previousShort') }}</span>
                </p>
              </div>
            </template>
          </div>

          <!-- x-axis: a handful of labels so they never collide. -->
          <div class="relative mt-1.5 h-4 text-[11px] text-(--color-gray)" aria-hidden="true">
            <span
              v-for="label in xLabels"
              :key="label.key"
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

// A customer's revenue and number of orders over the period as lines,
// bucketed by day (up to 31 days), week (up to 120) or month, with the
// period before as a gray line on the revenue plot. Hover or arrow keys move
// one crosshair through both plots; a table view carries the same numbers.
const props = defineProps<{
  days: CustomerInsights['by_day']
  previous: CustomerInsights['previous_by_day']
  asTable?: boolean
}>()

const { t, locale } = useI18n()
const { currency, currencyCompact } = useFormatter()

const grain = computed<'day' | 'week' | 'month'>(() => (props.days.length <= 31 ? 'day' : props.days.length <= 120 ? 'week' : 'month'))

const monthName = (date: string) =>
  new Intl.DateTimeFormat(locale.value === 'th' ? 'th-TH' : 'en-GB', { month: 'short' }).format(dayjs(date).toDate())
const dayShort = (date: string) => dayjs(date).format('D/M')
const dayLong = (date: string) => dayjs(date).format('DD/MM/BBBB')

// Index ranges over by_day; the same ranges apply to previous_by_day.
const groups = computed(() => {
  const out: { start: number, end: number }[] = []
  const n = props.days.length
  if (grain.value === 'month') {
    let start = 0
    for (let i = 1; i <= n; i++) {
      if (i === n || props.days[i]!.date.slice(0, 7) !== props.days[start]!.date.slice(0, 7)) {
        out.push({ start, end: i - 1 })
        start = i
      }
    }
  } else {
    const size = grain.value === 'week' ? 7 : 1
    for (let i = 0; i < n; i += size) out.push({ start: i, end: Math.min(n, i + size) - 1 })
  }
  return out
})

const buckets = computed(() => groups.value.map(({ start, end }) => {
  const chunk = props.days.slice(start, end + 1)
  const first = chunk[0]!.date
  const last = chunk.at(-1)!.date
  const label = grain.value === 'day'
    ? dayLong(first)
    : grain.value === 'month'
      ? `${monthName(first)} ${dayjs(first).format('BBBB')}`
      : `${dayShort(first)} - ${dayLong(last)}`
  return {
    key: first,
    label,
    axis: grain.value === 'month' ? monthName(first) : dayShort(first),
    sales: chunk.reduce((s, d) => s + d.sales, 0),
    orders: chunk.reduce((s, d) => s + d.orders, 0),
    previous: props.previous.slice(start, end + 1).reduce((s, d) => s + d.sales, 0),
  }
}))

const salesValues = computed(() => buckets.value.map(b => b.sales))
const previousValues = computed(() => buckets.value.map(b => b.previous))
const orderValues = computed(() => buckets.value.map(b => b.orders))
const totalSales = computed(() => salesValues.value.reduce((a, b) => a + b, 0))
const totalOrders = computed(() => orderValues.value.reduce((a, b) => a + b, 0))
const hasData = computed(() => buckets.value.some(b => b.sales > 0 || b.previous > 0))

// Round axis tops: 1, 2 or 5 × 10ⁿ.
const niceTop = (max: number) => {
  const power = 10 ** Math.floor(Math.log10(Math.max(max, 1)))
  return [1, 2, 5, 10].find(m => m * power >= max)! * power
}
const salesTop = computed(() => niceTop(Math.max(...salesValues.value, ...previousValues.value, 1)))
const salesTicks = computed(() => [salesTop.value, salesTop.value / 2, 0].map(value => ({ value, top: 100 - (value / salesTop.value) * 100 })))
const ordersTop = computed(() => Math.max(1, ...orderValues.value))

// x in % of the plot width (a single point sits in the middle); y in %.
const xPct = (i: number) => (buckets.value.length === 1 ? 50 : (i / (buckets.value.length - 1)) * 100)
const yPct = (v: number, top: number) => 100 - (v / top) * 100
const point = (v: number, i: number, top: number) => `${(xPct(i) * 10).toFixed(2)},${yPct(v, top).toFixed(2)}`
const linePath = (series: number[], top: number) =>
  series.length === 1
    ? `M ${point(series[0]!, 0, top)} h 0.01`
    : series.map((v, i) => `${i ? 'L' : 'M'} ${point(v, i, top)}`).join(' ')
const areaPath = (series: number[], top: number) => `${linePath(series, top)} L 1000,100 L 0,100 Z`

// The point under the pointer (nearest), or the focused one for keyboard users.
const active = ref<number | null>(null)
const onMove = (e: MouseEvent) => {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const n = buckets.value.length
  const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
  active.value = n === 1 ? 0 : Math.round(ratio * (n - 1))
}
const step = (by: number) => {
  const n = buckets.value.length
  active.value = Math.min(n - 1, Math.max(0, (active.value ?? n - 1) + by))
}
watch(() => props.days, () => { active.value = null })

const xLabels = computed(() => {
  const n = buckets.value.length
  const every = Math.max(1, Math.ceil(n / 7))
  return buckets.value
    .map((b, i) => ({ key: b.key, text: b.axis, i }))
    .filter(({ i }) => i % every === 0 || i === n - 1)
    // Drop the next-to-last label when it would sit on top of the last one.
    .filter(({ i }, index, list) => !(index === list.length - 2 && n - 1 - i < every / 2))
    .map(({ key, text, i }) => ({ key, text, left: xPct(i) }))
})
</script>
