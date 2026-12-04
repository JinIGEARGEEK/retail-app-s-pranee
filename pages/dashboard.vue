<template>
  <div>
    <div class="mb-4">
      <h2 class="text-xl font-medium">{{ t('dashboard.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ userStore.isAdmin ? t('dashboard.description') : t('dashboard.descriptionScoped') }}</p>
    </div>

    <!-- Filters: one row above everything they control. -->
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <div class="flex overflow-x-auto rounded-lg bg-white p-1 ring ring-(--color-card-border)" role="radiogroup" :aria-label="t('dashboard.rangeLabel')" data-cy="dashboard-range">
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
      <!-- Any period: pick a start and end day (shown with the preset's
      dates otherwise). Max 366 days, nothing after today. -->
      <InputDateRangePicker
        v-model="pickedRange"
        class="w-64"
        name="period"
        :max="todayYmd"
        :number-of-months="2"
        :aria-label="t('dashboard.customRange')"
        data-cy="dashboard-period"
      />
      <InputSelect v-if="myBranches.length > 1" v-model="branchFilter" class="w-48" :options="branchOptions" name="branch" data-cy="dashboard-branch" />
    </div>

    <div v-if="!report" class="grid gap-4">
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <USkeleton v-for="n in 4" :key="n" class="h-28 rounded-xl" />
      </div>
      <USkeleton class="h-80 rounded-xl" />
    </div>

    <div v-else class="flex flex-col gap-4 transition-opacity" :class="{ 'opacity-60': loading }">
      <!-- Headline figures -->
      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <DashboardStatTile :label="t('dashboard.tiles.sales')" :value="currency(report.sales)" icon="material-symbols:payments-outline" :trend="trend(report.sales, report.previous.sales)" data-cy="tile-sales" />
        <DashboardStatTile :label="t('dashboard.tiles.orders')" :value="numberFormat(report.orders)" icon="material-symbols:receipt-long-outline" :trend="trend(report.orders, report.previous.orders)" data-cy="tile-orders" />
        <DashboardStatTile :label="t('dashboard.tiles.average')" :value="currency(report.average)" icon="material-symbols:shopping-basket-outline" :trend="trend(report.average, previousAverage)" data-cy="tile-average" />
        <DashboardStatTile
          :label="t('dashboard.tiles.awaiting')"
          :value="numberFormat(report.awaiting.orders)"
          icon="material-symbols:pending-actions"
          :hint="t('dashboard.tiles.awaitingHint', { amount: currency(report.awaiting.amount) })"
          :to="branchId ? `/orders?status=pending_review&branch=${branchId}` : '/orders?status=pending_review'"
          data-cy="tile-awaiting"
        />
      </div>

      <!-- Daily sales -->
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-medium">{{ t('dashboard.chart.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('dashboard.chart.hint') }}</p>
            </div>
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              class="rounded-lg"
              :icon="asTable ? 'material-symbols:bar-chart' : 'material-symbols:table-rows-outline'"
              :label="asTable ? t('dashboard.chart.showChart') : t('dashboard.chart.showTable')"
              data-cy="sales-chart-toggle"
              @click="() => { asTable = !asTable }"
            />
          </div>
        </template>
        <DashboardSalesChart :days="report.by_day" :as-table="asTable" />
      </UCard>

      <div class="grid gap-4 lg:grid-cols-2">
        <!-- Branches + pickup/delivery -->
        <UCard>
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

          <div class="mt-5 border-t border-(--color-light-gray-2) pt-4">
            <p class="mb-2 text-sm font-medium">{{ t('dashboard.fulfillment.title') }}</p>
            <dl class="grid grid-cols-2 gap-2" data-cy="dashboard-fulfillment">
              <div v-for="f in (['pickup', 'delivery'] as const)" :key="f" class="rounded-lg bg-(--color-light-gray-1) px-3 py-2.5">
                <dt class="flex items-center gap-1.5 text-xs text-(--color-gray)">
                  <UIcon :name="f === 'pickup' ? 'material-symbols:storefront-outline' : 'material-symbols:local-shipping-outline'" class="size-4" aria-hidden="true" />
                  {{ t(`dashboard.fulfillment.${f}`) }}
                </dt>
                <dd class="font-medium tabular-nums">{{ currency(report.by_fulfillment[f].sales) }}</dd>
                <dd class="text-xs text-(--color-gray)">{{ t('dashboard.branches.orders', { count: report.by_fulfillment[f].orders }) }}</dd>
              </div>
            </dl>
            <p class="mt-2 text-xs text-(--color-gray)">{{ t('dashboard.fulfillment.fees', { amount: currency(report.delivery_fees) }) }}</p>
          </div>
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

      <p v-if="report.cancelled" class="text-xs text-(--color-gray)" data-cy="dashboard-cancelled">{{ t('dashboard.cancelled', { count: report.cancelled }) }}</p>

      <!-- Customers: who bought in the same period -->
      <section v-if="customers" class="mt-2 flex flex-col gap-4" data-cy="dashboard-customers">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 class="text-lg font-medium">{{ t('dashboard.customers.heading') }}</h3>
            <p class="text-sm text-(--color-gray)">{{ t('dashboard.customers.description') }}</p>
          </div>
          <UButton
            :to="branchId ? `/customers?branch=${branchId}` : '/customers'"
            color="neutral"
            variant="ghost"
            class="rounded-lg"
            trailing-icon="material-symbols:arrow-forward"
            :label="t('dashboard.customers.open')"
          />
        </div>

        <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.buyers')"
            :value="numberFormat(customers.customers)"
            icon="material-symbols:group-outline"
            :trend="trend(customers.customers, customers.previous.customers)"
            data-cy="tile-buyers"
          />
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.newBuyers')"
            :value="numberFormat(customers.new_customers)"
            icon="material-symbols:person-add-outline"
            :hint="t('dashboard.customers.tiles.newHint')"
            data-cy="tile-new-buyers"
          />
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.repeat')"
            :value="`${customers.repeat_rate}%`"
            icon="material-symbols:repeat"
            :hint="t('dashboard.customers.tiles.repeatHint')"
            data-cy="tile-repeat"
          />
          <DashboardStatTile
            :label="t('dashboard.customers.tiles.perCustomer')"
            :value="currency(customers.per_customer)"
            icon="material-symbols:person-outline"
            :trend="trend(customers.per_customer, previousPerCustomer)"
            data-cy="tile-per-customer"
          />
        </div>

        <div class="grid gap-4 lg:grid-cols-2">
          <UCard>
            <template #header>
              <p class="font-medium">{{ t('dashboard.customers.top.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('dashboard.customers.top.hint') }}</p>
            </template>
            <CustomerTopCustomers :rows="customers.top_customers" />
          </UCard>

          <div class="flex flex-col gap-4">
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

useHead({ title: t('dashboard.pageTitle') })

const { currency, numberFormat } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const reportsStore = useReportsStore()
const branchStore = useBranchStore()
const userStore = useUserStore()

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
  branchStore.ensureLoaded().catch(notifyApiError)
})
watch([period, branchId], () => load())

const previousPerCustomer = computed(() => (customers.value?.previous.customers ? customers.value.previous.sales / customers.value.previous.customers : 0))
const segmentLink = (segment: CustomerSegment) => ({ path: '/customers', query: { segment, ...(branchId.value ? { branch: String(branchId.value) } : {}) } })
const previousAverage = computed(() => (report.value?.previous.orders ? report.value.previous.sales / report.value.previous.orders : 0))

// "+12% vs previous 7 days" — arrow and words, so it never relies on colour.
const trend = (current: number, previous: number): StatTrend => {
  const single = periodDays.value === 1
  const days = periodDays.value
  if (!previous) return { direction: 'flat', text: t(single ? 'dashboard.compare.noneDay' : 'dashboard.compare.none', { days }) }
  const pct = Math.round(((current - previous) / previous) * 100)
  if (pct === 0) return { direction: 'flat', text: t(single ? 'dashboard.compare.sameDay' : 'dashboard.compare.same', { days }) }
  const up = pct > 0
  return {
    direction: up ? 'up' : 'down',
    text: t(`dashboard.compare.${up ? 'up' : 'down'}${single ? 'Day' : ''}`, { pct: up ? `+${pct}` : pct, days }),
  }
}

const share = (sales: number) => (report.value?.sales ? Math.round((sales / report.value.sales) * 100) : 0)
</script>
