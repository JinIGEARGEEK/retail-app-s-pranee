<template>
  <div>
    <div class="mb-4">
      <h2 class="text-xl font-medium">{{ t('dashboard.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ userStore.isAdmin ? t('dashboard.description') : t('dashboard.descriptionScoped') }}</p>
    </div>

    <!-- Filters: one row above everything they control, all 36px tall
    (p-0.5 + py-1.5 pills = the inputs' size "lg"). -->
    <div class="mb-4 flex flex-wrap items-center gap-2 md:gap-3">
      <div class="flex h-9 max-w-full overflow-x-auto rounded-lg bg-white p-0.5 ring ring-(--color-card-border)" role="radiogroup" :aria-label="t('dashboard.rangeLabel')" data-cy="dashboard-range">
        <button
          v-for="r in RANGES"
          :key="r"
          type="button"
          role="radio"
          :aria-checked="range === r"
          class="shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-sm whitespace-nowrap transition-colors"
          :class="range === r ? 'bg-(--color-primary) text-white' : 'text-(--color-dark-gray) hover:bg-(--color-light-gray-1)'"
          :data-cy="`dashboard-range-${r}`"
          @click="range = r"
        >
          {{ t(`dashboard.ranges.${r}`) }}
        </button>
      </div>
      <!-- Phones: the dates in words, with the date picker and branch behind
      "More filters". md+: everything in this one row. -->
      <p class="min-w-0 flex-1 truncate text-sm text-(--color-dark-gray) md:hidden" data-cy="dashboard-period-summary">{{ periodSummary }}</p>
      <MoreFilters :count="(range === 'custom' ? 1 : 0) + (branchId ? 1 : 0)">
        <!-- Any period: pick a start and end day (shown with the preset's
        dates otherwise). Max 366 days, nothing after today. -->
        <InputDateRangePicker
          v-model="pickedRange"
          class="w-full md:w-64"
          size="lg"
          name="period"
          :max="todayYmd"
          :number-of-months="2"
          :aria-label="t('dashboard.customRange')"
          data-cy="dashboard-period"
        />
        <InputSelect v-if="myBranches.length > 1" v-model="branchFilter" class="w-full md:w-48" size="lg" :options="branchOptions" name="branch" data-cy="dashboard-branch" />
      </MoreFilters>
    </div>

    <DashboardSkeleton v-if="!report" />

    <div v-else class="flex flex-col gap-4 transition-opacity" :class="{ 'opacity-60': loading }">
      <!-- What needs a person right now (not tied to the period below). -->
      <section :aria-label="t('dashboard.todo.title')" data-cy="dashboard-todo">
        <h3 class="mb-2 text-lg font-medium">{{ t('dashboard.todo.title') }}</h3>
        <div class="grid grid-cols-2 gap-3" :class="userStore.isAdmin ? 'xl:grid-cols-5' : 'xl:grid-cols-4'">
          <!-- Admin only: special orders held until they approve or decline. -->
          <DashboardStatTile
            v-if="userStore.isAdmin && todoReady"
            :label="t('dashboard.todo.approval')"
            :value="numberFormat(alertsStore.pendingApproval)"
            :hint="t('dashboard.todo.approvalHint')"
            to="/orders?status=pending_approval"
            :tone="alertsStore.pendingApproval ? 'warning' : 'default'"
            data-cy="tile-approval"
          />
          <DashboardStatTile
            :label="t('dashboard.tiles.awaiting')"
            :value="numberFormat(report.awaiting.orders)"
            :hint="t('dashboard.tiles.awaitingHint', { amount: currency(report.awaiting.amount) })"
            to="/payments?state=to_check"
            :tone="report.awaiting.orders ? 'warning' : 'default'"
            data-cy="tile-awaiting"
          />
          <template v-if="todoReady">
            <DashboardStatTile
              :label="t('dashboard.todo.unpaid')"
              :value="numberFormat(alertsStore.orderCounts.awaiting_payment ?? 0)"
              :hint="t('dashboard.todo.unpaidHint')"
              to="/payments?state=awaiting"
              data-cy="tile-unpaid"
            />
            <DashboardStatTile
              :label="t('dashboard.todo.prepare')"
              :value="numberFormat(alertsStore.orderCounts.confirmed ?? 0)"
              :hint="t('dashboard.todo.prepareHint')"
              to="/orders?status=confirmed"
              data-cy="tile-prepare"
            />
            <DashboardStatTile
              :label="t('dashboard.todo.stock')"
              :value="numberFormat(alertsStore.stockAttention)"
              :hint="t('dashboard.todo.stockHint', { out: alertsStore.stock.out, low: alertsStore.stock.low })"
              :to="alertsStore.stock.out ? '/items?stock=out' : '/items?stock=low'"
              :tone="alertsStore.stockAttention ? 'warning' : 'default'"
              data-cy="tile-stock"
            />
          </template>
          <template v-else>
            <USkeleton v-for="n in 3" :key="n" class="h-28 rounded-xl" />
          </template>
        </div>
      </section>

      <!-- What the slip check did for the team (all time, from the payments summary). -->
      <section v-if="paymentSummary && autoCheck" :aria-label="t('dashboard.saved.title')" data-cy="dashboard-saved">
        <h3 class="mb-2 text-lg font-medium">{{ t('dashboard.saved.title') }}</h3>
        <div class="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <DashboardStatTile :label="t('dashboard.saved.checked')" :value="numberFormat(paymentSummary.slips_checked)" :hint="t('dashboard.saved.checkedHint')" data-cy="saved-checked" />
          <DashboardStatTile :label="t('dashboard.saved.verified')" :value="numberFormat(paymentSummary.slips_verified)" :hint="t('dashboard.saved.verifiedHint')" data-cy="saved-verified" />
          <DashboardStatTile class="col-span-2 lg:col-span-1" :label="t('dashboard.saved.time')" :value="timeSaved" :hint="t('dashboard.saved.timeHint', { min: MINUTES_PER_SLIP })" data-cy="saved-time" />
        </div>
      </section>

      <!-- Headline figures for the period -->
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <DashboardStatTile :label="t('dashboard.tiles.sales')" :value="currency(report.sales)" :trend="trend(report.sales, report.previous.sales)" data-cy="tile-sales" />
        <DashboardStatTile :label="t('dashboard.tiles.orders')" :value="numberFormat(report.orders)" :trend="trend(report.orders, report.previous.orders)" data-cy="tile-orders" />
        <DashboardStatTile class="col-span-2 lg:col-span-1" :label="t('dashboard.tiles.average')" :value="currency(report.average)" :trend="trend(report.average, previousAverage)" data-cy="tile-average" />
      </div>

      <!-- Two views of the period, one at a time: sales, then customers. -->
      <div class="flex h-9 w-fit max-w-full overflow-x-auto rounded-lg bg-white p-0.5 ring ring-(--color-card-border)" role="tablist" :aria-label="t('dashboard.tabs.label')" data-cy="dashboard-tabs">
        <button
          v-for="tab in TABS"
          :key="tab"
          type="button"
          role="tab"
          :aria-selected="view === tab"
          class="shrink-0 cursor-pointer rounded-lg px-4 py-1.5 text-sm whitespace-nowrap transition-colors"
          :class="view === tab ? 'bg-(--color-primary) text-white' : 'text-(--color-dark-gray) hover:bg-(--color-light-gray-1)'"
          :data-cy="`dashboard-tab-${tab}`"
          @click="view = tab"
        >
          {{ t(`dashboard.tabs.${tab}`) }}
        </button>
      </div>

      <template v-if="view === 'sales'">
      <!-- Daily sales -->
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-medium">{{ t('dashboard.chart.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('dashboard.chart.hint') }}</p>
            </div>
            <UButton
              color="primary"
              variant="soft"
              size="sm"
              class="rounded-lg"
              :label="asTable ? t('dashboard.chart.showChart') : t('dashboard.chart.showTable')"
              data-cy="sales-chart-toggle"
              @click="() => { asTable = !asTable }"
            />
          </div>
        </template>
        <DashboardSalesChart :days="report.by_day" :previous="report.previous_by_day" :as-table="asTable" />
      </UCard>

      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <!-- Sales mix: three two-part splits, each read beside its figures -->
          <UCard>
            <template #header>
              <p class="font-medium">{{ t('dashboard.mix.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('dashboard.mix.hint') }}</p>
            </template>
            <div class="flex flex-col gap-5" data-cy="dashboard-mix">
              <div>
                <DashboardSplitBar
                  :title="t('dashboard.fulfillment.title')"
                  :parts="[
                    { label: t('dashboard.fulfillment.pickup'), value: report.by_fulfillment.pickup.sales, hint: t('dashboard.branches.orders', { count: report.by_fulfillment.pickup.orders }) },
                    { label: t('dashboard.fulfillment.delivery'), value: report.by_fulfillment.delivery.sales, hint: t('dashboard.branches.orders', { count: report.by_fulfillment.delivery.orders }) },
                  ]"
                  :format="currency"
                  data-cy="dashboard-fulfillment"
                />
                <p class="mt-1 text-xs text-(--color-gray)">{{ t('dashboard.fulfillment.fees', { amount: currency(report.delivery_fees) }) }}</p>
              </div>
              <DashboardSplitBar
                :title="t('dashboard.mix.tier')"
                :parts="[
                  { label: t('global.priceTier.general'), value: report.by_tier.general.sales, hint: t('dashboard.branches.orders', { count: report.by_tier.general.orders }) },
                  { label: t('global.priceTier.contractor'), value: report.by_tier.contractor.sales, hint: t('dashboard.branches.orders', { count: report.by_tier.contractor.orders }) },
                ]"
                :format="currency"
                data-cy="dashboard-mix-tier"
              />
              <DashboardSplitBar
                v-if="customers"
                :title="t('dashboard.mix.customers')"
                :parts="[
                  { label: t('dashboard.mix.new'), value: customers.by_customer_type.new.sales, hint: t('dashboard.mix.people', { count: customers.by_customer_type.new.customers }) },
                  { label: t('dashboard.mix.returning'), value: customers.by_customer_type.returning.sales, hint: t('dashboard.mix.people', { count: customers.by_customer_type.returning.customers }) },
                ]"
                :format="currency"
                data-cy="dashboard-mix-customers"
              />
            </div>
          </UCard>
        <div class="flex min-w-0 flex-col gap-4">
          <!-- Branches: ranked bars, one hue -->
          <UCard v-if="report.by_branch.length > 1">
            <template #header>
              <p class="font-medium">{{ t('dashboard.branches.title') }}</p>
            </template>
            <ul class="flex flex-col gap-4" data-cy="dashboard-branches">
              <li v-for="b in report.by_branch" :key="b.branch_id">
                <div class="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                  <span class="truncate">{{ b.branch_name }}</span>
                  <span class="shrink-0 font-medium tabular-nums">{{ currency(b.sales) }}</span>
                </div>
                <div class="h-2 overflow-hidden rounded-full bg-(--color-light-gray-1)">
                  <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${share(b.sales)}%` }" />
                </div>
                <p class="mt-1 text-xs text-(--color-gray)">
                  {{ t('dashboard.branches.orders', { count: b.orders }) }} · {{ t('dashboard.branches.share', { pct: share(b.sales) }) }}
                </p>
              </li>
            </ul>

          </UCard>
          <!-- Best sellers -->
          <UCard>
            <template #header>
              <p class="font-medium">{{ t('dashboard.products.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('dashboard.products.hint') }}</p>
            </template>
            <p v-if="!report.top_products.length" class="py-8 text-center text-sm text-(--color-gray)">{{ t('dashboard.products.empty') }}</p>
            <ol v-else class="flex flex-col gap-3" data-cy="dashboard-products">
              <li v-for="(p, i) in report.top_products" :key="p.product_id" class="flex items-center gap-3">
                <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--color-light-gray-1) text-xs text-(--color-dark-gray) tabular-nums">{{ i + 1 }}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex items-baseline justify-between gap-3 text-sm">
                    <NuxtLink :to="`/items/${p.product_id}`" class="truncate text-(--color-primary) hover:underline">{{ p.name }}</NuxtLink>
                    <span class="shrink-0 font-medium tabular-nums">{{ currency(p.sales) }}</span>
                  </div>
                  <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
                    <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${(p.sales / report.top_products[0]!.sales) * 100}%` }" />
                  </div>
                  <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('dashboard.products.sold', { quantity: numberFormat(p.quantity), unit: p.unit }) }}</p>
                </div>
              </li>
            </ol>
          </UCard>
        </div>
      </div>

      <p v-if="report.cancelled" class="text-xs text-(--color-gray)" data-cy="dashboard-cancelled">{{ t('dashboard.cancelled', { count: report.cancelled }) }}</p>
      </template>

      <!-- Customers: who bought in the same period -->
      <section v-else-if="customers" class="flex flex-col gap-4" data-cy="dashboard-customers">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 class="text-lg font-medium">{{ t('dashboard.customers.heading') }}</h3>
            <p class="text-sm text-(--color-gray)">{{ t('dashboard.customers.description') }}</p>
          </div>
          <UButton
            :to="branchId ? `/customers?branch=${branchId}` : '/customers'"
            color="primary"
            variant="soft"
            class="rounded-lg"
            trailing-icon="material-symbols:arrow-forward"
            :label="t('dashboard.customers.open')"
          />
        </div>

        <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.buyers')"
            :value="numberFormat(customers.customers)"
            :trend="trend(customers.customers, customers.previous.customers)"
            data-cy="tile-buyers"
          />
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.newBuyers')"
            :value="numberFormat(customers.new_customers)"
            :hint="t('dashboard.customers.tiles.newHint')"
            data-cy="tile-new-buyers"
          />
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.repeat')"
            :value="`${customers.repeat_rate}%`"
            :hint="t('dashboard.customers.tiles.repeatHint')"
            data-cy="tile-repeat"
          />
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.perCustomer')"
            :value="currency(customers.per_customer)"
            :trend="trend(customers.per_customer, previousPerCustomer)"
            data-cy="tile-per-customer"
          />
        </div>

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <UCard>
            <template #header>
              <p class="font-medium">{{ t('dashboard.customers.top.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('dashboard.customers.top.hint') }}</p>
            </template>
            <CustomerTopCustomers :rows="customers.top_customers" />
          </UCard>

          <div class="flex min-w-0 flex-col gap-4">
            <UCard>
              <template #header>
                <p class="font-medium">{{ t('customers.segments.title') }}</p>
                <p class="text-xs text-(--color-gray)">{{ t('customers.segments.hint') }}</p>
              </template>
              <CustomerSegmentBreakdown :segments="customers.segments" :link-to="segmentLink" />
            </UCard>

            <UCard v-if="customers.by_branch.length > 1" :ui="{ body: 'p-0 sm:p-0' }">
              <template #header>
                <p class="font-medium">{{ t('dashboard.customers.branches.title') }}</p>
                <p class="text-xs text-(--color-gray)">{{ t('dashboard.customers.branches.hint') }}</p>
              </template>
              <div class="overflow-x-auto">
                <table class="w-full text-sm" data-cy="dashboard-customer-branches">
                  <thead>
                    <tr class="border-b border-(--color-light-gray-2) text-xs text-(--color-gray)">
                      <th class="px-4 py-2 text-left font-normal">{{ t('dashboard.customers.branches.branch') }}</th>
                      <th class="px-2 py-2 text-right font-normal">{{ t('dashboard.customers.branches.customers') }}</th>
                      <th class="px-2 py-2 text-right font-normal">{{ t('dashboard.customers.branches.newBuyers') }}</th>
                      <th class="px-2 py-2 text-right font-normal">{{ t('dashboard.customers.branches.repeat') }}</th>
                      <th class="px-4 py-2 text-right font-normal">{{ t('dashboard.customers.branches.perCustomer') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="b in customers.by_branch" :key="b.branch_id" class="border-b border-(--color-light-gray-1) last:border-0">
                      <td class="px-4 py-2">
                        <NuxtLink :to="`/customers?branch=${b.branch_id}`" class="text-(--color-primary) hover:underline">{{ b.branch_name }}</NuxtLink>
                      </td>
                      <td class="px-2 py-2 text-right tabular-nums">{{ numberFormat(b.customers) }}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{{ numberFormat(b.new_customers) }}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{{ b.repeat_rate }}%</td>
                      <td class="px-4 py-2 text-right tabular-nums">{{ currency(b.per_customer) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </UCard>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import type { StatTrend } from '~/components/Dashboard/StatTile.vue'

// Staff (their branches) + Admin (all): how the business is doing — sales,
// orders, best sellers and customers for a period, per branch, against the
// period before.
const { t } = useI18n()
const autoCheck = useRuntimeConfig().public.SLIP_AUTOCHECK

useHead({ title: t('dashboard.pageTitle') })

const { currency, numberFormat } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const reportsStore = useReportsStore()
const branchStore = useBranchStore()
const userStore = useUserStore()
const alertsStore = useAlertsStore()

const RANGES = ['today', '7d', '30d', 'thisMonth', 'lastMonth'] as const
type RangeKey = typeof RANGES[number] | 'custom'
const MAX_DAYS = 366

// ?range=<preset>, or ?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD.
const rangeQuery = useQuerySyncedRef('range', '7d')
const fromQuery = useQuerySyncedRef('from', '')
const toQuery = useQuerySyncedRef('to', '')
const YMD = /^\d{4}-\d{2}-\d{2}$/
const customValid = computed(() => YMD.test(fromQuery.value) && YMD.test(toQuery.value) && fromQuery.value <= toQuery.value)
const range = computed<RangeKey>({
  get: () => {
    if (rangeQuery.value === 'custom' && customValid.value) return 'custom'
    return (RANGES as readonly string[]).includes(rangeQuery.value) ? rangeQuery.value as RangeKey : '7d'
  },
  set: (value) => {
    rangeQuery.value = value
    if (value !== 'custom') {
      fromQuery.value = ''
      toQuery.value = ''
    }
  },
})
const branchFilter = useQuerySyncedRef('branch')
const branchId = computed(() => (branchFilter.value && branchFilter.value !== 'all' ? Number(branchFilter.value) : null))
const myBranches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const branchOptions = computed(() => [
  { label: userStore.isAdmin ? t('dashboard.allBranches') : t('dashboard.allMyBranches'), value: 'all' },
  ...myBranches.value.map(b => ({ label: b.name, value: String(b.id) })),
])

const ymd = (d: dayjs.Dayjs) => d.format('YYYY-MM-DD')
const todayYmd = ymd(dayjs())
const period = computed(() => {
  const today = dayjs()
  switch (range.value) {
    case 'custom': return { from: fromQuery.value, to: toQuery.value }
    case 'today': return { from: ymd(today), to: ymd(today) }
    case '30d': return { from: ymd(today.subtract(29, 'day')), to: ymd(today) }
    case 'thisMonth': return { from: ymd(today.startOf('month')), to: ymd(today) }
    case 'lastMonth': {
      const last = today.subtract(1, 'month')
      return { from: ymd(last.startOf('month')), to: ymd(last.endOf('month')) }
    }
    default: return { from: ymd(today.subtract(6, 'day')), to: ymd(today) }
  }
})
const periodDays = computed(() => dayjs(period.value.to).diff(dayjs(period.value.from), 'day') + 1)
// "02/12/2569 - 08/12/2569 · สาขาบ้านพลับ": what the collapsed filters are set to.
const periodSummary = computed(() => {
  const fmt = (d: string) => dayjs(d).format('DD/MM/BBBB')
  const dates = period.value.from === period.value.to ? fmt(period.value.from) : `${fmt(period.value.from)} - ${fmt(period.value.to)}`
  const branch = branchId.value ? myBranches.value.find(b => b.id === branchId.value)?.name : null
  return branch ? `${dates} · ${branch}` : dates
})

// The picker shows the current period; picking one makes it a custom range
// (kept to the last MAX_DAYS days of it, like the API).
const { warning } = useNotify()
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

// Sales and customers are two views of the same period, one shown at a time.
const TABS = ['sales', 'customers'] as const
const viewQuery = useQuerySyncedRef('tab', 'sales')
const view = computed<typeof TABS[number]>({
  get: () => (viewQuery.value === 'customers' ? 'customers' : 'sales'),
  set: (value) => { viewQuery.value = value },
})

// "Needs doing now" counts come from the alerts the layout already polls.
const todoReady = ref(false)
const paymentsStore = usePaymentsStore()
const paymentSummary = computed(() => paymentsStore.summary)
const loadTodo = async () => {
  await Promise.allSettled([alertsStore.fetchOrderCounts(), alertsStore.fetchStockAlerts(), paymentsStore.fetchSummary()])
  todoReady.value = true
}

// An estimate, not a measurement: what a person would spend comparing each slip by eye.
const MINUTES_PER_SLIP = 2
const timeSaved = computed(() => {
  const minutes = (paymentSummary.value?.slips_checked ?? 0) * MINUTES_PER_SLIP
  const hours = Math.floor(minutes / 60)
  return hours ? t('dashboard.saved.hoursMin', { h: hours, m: minutes % 60 }) : t('dashboard.saved.min', { m: minutes })
})

const report = ref<SalesReport | null>(null)
const customers = ref<CustomerReport | null>(null)
const loading = ref(false)
const asTable = ref(false)

const load = async () => {
  loading.value = true
  try {
    const params = { ...period.value, ...(branchId.value ? { branch_id: branchId.value } : {}) }
    const [sales, buyers] = await Promise.all([reportsStore.fetchSales(params), reportsStore.fetchCustomers(params)])
    report.value = sales
    customers.value = buyers
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  loadTodo()
  branchStore.ensureLoaded().catch(notifyApiError)
})
watch([period, branchId], () => load())

const previousPerCustomer = computed(() => (customers.value?.previous.customers ? customers.value.previous.sales / customers.value.previous.customers : 0))
const segmentLink = (segment: number) => ({ path: '/customers', query: { segment: String(segment), ...(branchId.value ? { branch: String(branchId.value) } : {}) } })
const previousAverage = computed(() => (report.value?.previous.orders ? report.value.previous.sales / report.value.previous.orders : 0))

// "+12% vs previous 7 days" — arrow and words, so it never relies on colour.
const trend = (current: number, previous: number): StatTrend => {
  const single = periodDays.value === 1
  const days = periodDays.value
  if (!previous) return { direction: 'flat', text: t(single ? 'dashboard.compare.noneDay' : 'dashboard.compare.none', { days }) }
  const pct = Math.round(((current - previous) / previous) * 100)
  if (pct === 0) return { direction: 'flat', text: t(single ? 'dashboard.compare.sameDay' : 'dashboard.compare.same', { days }) }
  return {
    direction: pct > 0 ? 'up' : 'down',
    delta: `${pct > 0 ? '+' : ''}${pct}%`,
    text: t(single ? 'dashboard.compare.vsDay' : 'dashboard.compare.vs', { days }),
  }
}

const share = (sales: number) => (report.value?.sales ? Math.round((sales / report.value.sales) * 100) : 0)
</script>
