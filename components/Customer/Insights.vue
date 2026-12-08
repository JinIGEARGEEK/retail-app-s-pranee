<template>
  <section class="flex flex-col gap-4" data-cy="customer-insights">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 class="text-lg font-medium">{{ t('customers.insights.heading') }}</h3>
        <p class="text-sm text-(--color-gray)">{{ t('customers.insights.description') }}</p>
      </div>

      <!-- Filters: one row above everything they control, all 36px. Phones:
      the presets, the dates in words, and the date picker + branch behind
      "More filters". -->
      <div class="flex w-full flex-wrap items-center gap-2 md:w-auto">
        <div class="flex h-9 max-w-full overflow-x-auto rounded-lg bg-white p-0.5 ring ring-(--color-card-border)" role="radiogroup" :aria-label="t('customers.insights.rangeLabel')" data-cy="customer-insights-range">
          <button
            v-for="r in RANGES"
            :key="r"
            type="button"
            role="radio"
            :aria-checked="range === r"
            class="shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-sm whitespace-nowrap transition-colors"
            :class="range === r ? 'bg-(--color-primary) text-white' : 'text-(--color-dark-gray) hover:bg-(--color-light-gray-1)'"
            :data-cy="`customer-insights-range-${r}`"
            @click="range = r"
          >
            {{ t(`customers.insights.ranges.${r}`) }}
          </button>
        </div>
        <p class="min-w-0 flex-1 truncate text-sm text-(--color-dark-gray) md:hidden" data-cy="customer-insights-summary">{{ periodSummary }}</p>
        <MoreFilters :count="(range === 'custom' ? 1 : 0) + (branchId ? 1 : 0)">
          <InputDateRangePicker
            v-model="pickedRange"
            class="w-full md:w-64"
            size="lg"
            name="insights_period"
            :max="todayYmd"
            :number-of-months="2"
            :aria-label="t('customers.insights.customRange')"
            data-cy="customer-insights-period"
          />
          <InputSelect v-if="branches.length > 1" v-model="branchFilter" class="w-full md:w-48" size="lg" :options="branchOptions" name="insights_branch" data-cy="customer-insights-branch" />
        </MoreFilters>
      </div>
    </div>

    <div v-if="!data" class="grid gap-4">
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-xl" />
      </div>
      <USkeleton class="h-80 rounded-xl" />
    </div>

    <div v-else class="flex flex-col gap-4 transition-opacity" :class="{ 'opacity-60': loading }">
      <!-- Headline figures for the period, each against the period before. -->
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <DashboardStatTile :label="t('customers.insights.tiles.revenue')" :value="currency(data.sales)" :trend="trend(data.sales, data.previous.sales)" data-cy="insights-tile-revenue" />
        <DashboardStatTile :label="t('customers.insights.tiles.orders')" :value="numberFormat(data.orders)" :trend="trend(data.orders, data.previous.orders)" data-cy="insights-tile-orders" />
        <DashboardStatTile :label="t('customers.insights.tiles.average')" :value="currency(data.average)" :trend="trend(data.average, data.previous.average)" data-cy="insights-tile-average" />
        <DashboardStatTile
          :label="t('customers.insights.tiles.frequency')"
          :value="data.rhythm.median_days == null ? '-' : t('customers.insights.rhythm.days', { value: frequencyValue }, Number.isInteger(frequencyValue) ? frequencyValue : 2)"
          :hint="t('customers.insights.tiles.frequencyHint', { per: perMonth })"
          data-cy="insights-tile-frequency"
        />
      </div>

      <!-- Revenue + orders over time -->
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-medium">{{ t('customers.insights.trend.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('customers.insights.trend.hint') }}</p>
            </div>
            <UButton
              color="primary"
              variant="ghost"
              size="sm"
              class="rounded-lg"
              :icon="asTable ? 'material-symbols:bar-chart' : 'material-symbols:table-rows-outline'"
              :label="asTable ? t('dashboard.chart.showChart') : t('dashboard.chart.showTable')"
              data-cy="customer-trend-toggle"
              @click="() => { asTable = !asTable }"
            />
          </div>
        </template>
        <CustomerTrendChart :days="data.by_day" :previous="data.previous_by_day" :as-table="asTable" />
      </UCard>

      <div class="grid gap-4 lg:grid-cols-2">
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('customers.insights.rhythm.title') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('customers.insights.rhythm.hint') }}</p>
          </template>
          <CustomerRhythm :from="data.from" :to="data.to" :timeline="data.timeline" :rhythm="data.rhythm" :weekdays="data.by_weekday" />
        </UCard>

        <UCard>
          <template #header>
            <p class="font-medium">{{ t('customers.insights.mix.title') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('customers.insights.mix.hint') }}</p>
          </template>
          <div class="flex flex-col gap-5">
            <!-- Categories: a ranking → horizontal bars, one hue. -->
            <div>
              <p class="mb-2 text-sm">{{ t('customers.insights.mix.categories') }}</p>
              <p v-if="!data.by_category.length" class="text-sm text-(--color-gray)">{{ t('customers.insights.products.empty') }}</p>
              <ul v-else class="flex flex-col gap-3" data-cy="customer-categories">
                <li v-for="c in data.by_category" :key="c.category_id">
                  <div class="flex items-baseline justify-between gap-3 text-sm">
                    <span class="truncate">{{ c.name }}</span>
                    <span class="shrink-0 tabular-nums"><span class="font-medium">{{ currency(c.sales) }}</span> <span class="text-xs text-(--color-gray)">· {{ c.share }}%</span></span>
                  </div>
                  <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
                    <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${(c.sales / data.by_category[0]!.sales) * 100}%` }" />
                  </div>
                  <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('customers.insights.mix.inOrders', { count: c.orders }, c.orders) }}</p>
                </li>
              </ul>
            </div>

            <div>
              <DashboardSplitBar
                :title="t('dashboard.fulfillment.title')"
                :parts="[
                  { label: t('dashboard.fulfillment.pickup'), value: data.by_fulfillment.pickup.sales, hint: t('dashboard.branches.orders', { count: data.by_fulfillment.pickup.orders }) },
                  { label: t('dashboard.fulfillment.delivery'), value: data.by_fulfillment.delivery.sales, hint: t('dashboard.branches.orders', { count: data.by_fulfillment.delivery.orders }) },
                ]"
                :format="currency"
                data-cy="customer-fulfillment"
              />
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('dashboard.fulfillment.fees', { amount: currency(data.delivery_fees) }) }}</p>
            </div>

            <dl class="grid grid-cols-2 gap-3 border-t border-(--color-light-gray-2) pt-4 text-sm">
              <div>
                <dt class="text-xs text-(--color-gray)">{{ t('customers.insights.mix.itemsBought') }}</dt>
                <dd class="tabular-nums" data-cy="customer-products-bought">{{ numberFormat(data.products_bought) }}</dd>
              </div>
              <div>
                <dt class="text-xs text-(--color-gray)">{{ t('customers.insights.mix.cancelled') }}</dt>
                <dd class="tabular-nums" data-cy="customer-cancelled">
                  {{ t('customers.insights.mix.cancelledValue', { count: data.cancelled.orders, amount: currency(data.cancelled.amount) }, data.cancelled.orders) }}
                </dd>
              </div>
            </dl>
          </div>
        </UCard>
      </div>

      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <template #header>
          <p class="font-medium">{{ t('customers.insights.products.title') }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('customers.insights.products.hint') }}</p>
        </template>
        <CustomerProductTable :products="data.products" :file-name="`customer-${customerId}-items-${data.from}_${data.to}.csv`" />
      </UCard>
    </div>
  </section>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'
import type { StatTrend } from '~/components/Dashboard/StatTile.vue'

// The customer page's mini dashboard: revenue and orders over a period
// (against the period before), buying rhythm, what they buy (categories,
// pickup/delivery) and every item. Period and branch live in the URL
// (?period=, ?from=&to=, ?branch=) so a view can be shared.
const props = defineProps<{
  customerId: number
  // Branches this customer bought at that the viewer can see.
  branches: { branch_id: number, branch_name: string }[]
}>()

const { t } = useI18n()
const { currency, numberFormat } = useFormatter()
const { warning } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const customersStore = useCustomersStore()

const RANGES = ['30d', '90d', '180d', '365d'] as const
type RangeKey = typeof RANGES[number] | 'custom'
const MAX_DAYS = 366
const YMD = /^\d{4}-\d{2}-\d{2}$/

const rangeQuery = useQuerySyncedRef('period', '90d')
const fromQuery = useQuerySyncedRef('from', '')
const toQuery = useQuerySyncedRef('to', '')
const customValid = computed(() => YMD.test(fromQuery.value) && YMD.test(toQuery.value) && fromQuery.value <= toQuery.value)
const range = computed<RangeKey>({
  get: () => {
    if (rangeQuery.value === 'custom' && customValid.value) return 'custom'
    return (RANGES as readonly string[]).includes(rangeQuery.value) ? rangeQuery.value as RangeKey : '90d'
  },
  set: (value) => {
    rangeQuery.value = value
    if (value !== 'custom') {
      fromQuery.value = ''
      toQuery.value = ''
    }
  },
})

const ymd = (d: dayjs.Dayjs) => d.format('YYYY-MM-DD')
const todayYmd = ymd(dayjs())
const period = computed(() => {
  if (range.value === 'custom') return { from: fromQuery.value, to: toQuery.value }
  const days = Number.parseInt(range.value, 10)
  return { from: ymd(dayjs().subtract(days - 1, 'day')), to: todayYmd }
})
const periodDays = computed(() => dayjs(period.value.to).diff(dayjs(period.value.from), 'day') + 1)

const pickedRange = computed<{ start: string, end: string } | null>({
  get: () => ({ start: period.value.from, end: period.value.to }),
  set: (value) => {
    if (!value) return
    let start = value.start
    if (dayjs(value.end).diff(dayjs(start), 'day') + 1 > MAX_DAYS) {
      start = ymd(dayjs(value.end).subtract(MAX_DAYS - 1, 'day'))
      warning(t('dashboard.rangeTooLong', { days: MAX_DAYS }))
    }
    fromQuery.value = start
    toQuery.value = value.end
    rangeQuery.value = 'custom'
  },
})

const branchFilter = useQuerySyncedRef('branch')
const branchId = computed(() => {
  const id = branchFilter.value && branchFilter.value !== 'all' ? Number(branchFilter.value) : null
  return id && props.branches.some(b => b.branch_id === id) ? id : null
})
const branchOptions = computed(() => [
  { label: t('customers.insights.allBranches'), value: 'all' },
  ...props.branches.map(b => ({ label: b.branch_name, value: String(b.branch_id) })),
])

// "10/09/2569 - 08/12/2569 · สาขาบ้านพลับ": what the collapsed filters are set to.
const periodSummary = computed(() => {
  const fmt = (d: string) => dayjs(d).format('DD/MM/BBBB')
  const branch = branchId.value ? props.branches.find(b => b.branch_id === branchId.value)?.branch_name : null
  const dates = `${fmt(period.value.from)} - ${fmt(period.value.to)}`
  return branch ? `${dates} · ${branch}` : dates
})

const data = ref<CustomerInsights | null>(null)
const loading = ref(false)
const asTable = ref(false)

let request = 0
const load = async () => {
  const mine = ++request
  loading.value = true
  try {
    const result = await customersStore.fetchInsights(props.customerId, { ...period.value, ...(branchId.value ? { branch_id: branchId.value } : {}) })
    if (mine === request) data.value = result
  } catch (err) {
    if (mine === request) notifyApiError(err)
  } finally {
    if (mine === request) loading.value = false
  }
}
onMounted(load)
watch([period, branchId, () => props.customerId], load)

// Typical gap: one decimal under 10 days (1.2 days), whole days above.
const frequencyValue = computed(() => {
  const d = data.value?.rhythm.median_days ?? 0
  return d < 10 ? Math.round(d * 10) / 10 : Math.round(d)
})
// Paid orders per 30 days in the period, to one decimal.
const perMonth = computed(() => (data.value ? String(Math.round((data.value.orders / periodDays.value) * 30 * 10) / 10) : '0'))

// A "+12%" chip, then "vs previous 90 days".
const trend = (current: number, previous: number): StatTrend => {
  const days = periodDays.value
  if (!previous) return { direction: 'flat', text: t(current ? 'customers.insights.compare.none' : 'customers.insights.compare.nothing', { days }) }
  const pct = Math.round(((current - previous) / previous) * 100)
  if (pct === 0) return { direction: 'flat', text: t('dashboard.compare.same', { days }) }
  return { direction: pct > 0 ? 'up' : 'down', delta: `${pct > 0 ? '+' : ''}${pct}%`, text: t('dashboard.compare.vs', { days }) }
}
</script>
