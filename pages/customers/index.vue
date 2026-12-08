<template>
  <div>
    <div class="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('customers.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ userStore.isAdmin ? t('customers.description') : t('customers.descriptionScoped') }}</p>
      </div>
      <UButton
        color="primary"
        variant="ghost"
        size="sm"
        class="rounded-lg"
        :icon="showOverview ? 'material-symbols:expand-less' : 'material-symbols:insights'"
        :label="showOverview ? t('customers.overview.toggleHide') : t('customers.overview.toggleShow')"
        :aria-expanded="showOverview"
        data-cy="customers-overview-toggle"
        @click="toggleOverview"
      />
    </div>

    <!-- Last 30 days at a glance (for the branch filter). -->
    <section v-if="showOverview" class="mb-4" data-cy="customers-overview">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <p class="text-sm font-medium">{{ t('customers.overview.title') }} <span class="font-normal text-(--color-gray)">· {{ overviewBranchName }}</span></p>
        <NuxtLink :to="branchId ? `/dashboard?range=30d&branch=${branchId}` : '/dashboard?range=30d'" class="text-sm text-(--color-primary) hover:underline">
          {{ t('customers.overview.fullDashboard') }}
        </NuxtLink>
      </div>
      <div v-if="!overview" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <USkeleton v-for="n in 4" :key="n" class="h-24 rounded-xl" />
      </div>
      <div v-else class="grid grid-cols-2 gap-3 transition-opacity lg:grid-cols-4" :class="{ 'opacity-60': overviewLoading }">
        <DashboardStatTile
          :label="t('customers.overview.buyers')"
          :value="numberFormat(overview.customers)"
          :trend="trend(overview.customers, overview.previous.customers)"
          data-cy="overview-buyers"
        />
        <DashboardStatTile
          :label="t('customers.overview.newBuyers')"
          :value="numberFormat(overview.new_customers)"
          :hint="t('customers.overview.newHint')"
          data-cy="overview-new"
        />
        <DashboardStatTile
          :label="t('customers.overview.repeat')"
          :value="`${overview.repeat_rate}%`"
          :hint="t('customers.overview.repeatHint')"
          data-cy="overview-repeat"
        />
        <DashboardStatTile
          :label="t('customers.overview.perCustomer')"
          :value="currency(overview.per_customer)"
          :hint="t('customers.overview.perCustomerHint', { orders: overview.orders_per_customer })"
          data-cy="overview-per-customer"
        />
      </div>
    </section>

    <UCard class="mb-4" :ui="FILTER_PANEL_UI">
      <!-- Search first; branch / price list / account fold behind "More filters" on phones. -->
      <div class="flex flex-wrap items-center gap-2">
        <InputText
          v-model="search"
          size="lg"
          class="min-w-0 flex-1 basis-48"
          :placeholder="t('customers.searchPlaceholder')"
          name="search"
          type="search"
          data-cy="customers-search"
        />
        <MoreFilters :count="secondaryFilterCount">
          <InputSelect v-if="myBranches.length > 1" v-model="branchFilter" size="lg" class="w-full md:w-44" :options="branchOptions" name="branch" data-cy="customers-branch-filter" />
          <InputSelect v-model="tierFilter" size="lg" class="w-full md:w-40" :options="tierOptions" name="price_tier" data-cy="customers-tier-filter" />
          <InputSelect v-model="statusFilter" size="lg" class="w-full md:w-36" :options="statusOptions" name="status" data-cy="customers-status-filter" />
        </MoreFilters>
        <ClearFiltersButton v-if="hasActiveFilters" @click="clearFilters" />
      </div>

      <!-- Segment = quick filter: one tap, with how many are in each
      (customers in the branch filter, as of today). Scrolls sideways on
      phones — so borders, not rings (a ring is drawn outside the box and
      the scroll container clips it), and p-1 leaves room for focus outlines. -->
      <div
        class="-mx-1 mt-1.5 flex gap-1.5 overflow-x-auto p-1 scrollbar-hide"
        role="radiogroup"
        :aria-label="t('customers.segments.title')"
        data-cy="customers-segment-filter"
      >
        <button
          v-for="s in (['all', ...CUSTOMER_SEGMENTS] as const)"
          :key="s"
          type="button"
          role="radio"
          :aria-checked="segmentFilter === s"
          :title="s === 'all' ? undefined : segmentRule(s)"
          class="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--color-primary)"
          :class="segmentFilter === s
            ? 'border-(--color-primary) bg-(--color-primary) text-white'
            : 'border-(--color-card-border) bg-white text-(--color-dark-gray) hover:border-(--color-primary)'"
          :data-cy="`segment-${s}`"
          @click="segmentFilter = s"
        >
          <span v-if="s !== 'all'" class="size-2 shrink-0 rounded-full" :class="[SEGMENT_STYLE[s].dot, segmentFilter === s ? 'ring-2 ring-white' : '']" aria-hidden="true" />
          {{ s === 'all' ? t('customers.allSegments') : segmentLabel(s) }}
          <span
            v-if="segmentCounts"
            class="rounded-full px-1.5 text-xs tabular-nums"
            :class="segmentFilter === s ? 'bg-white/20' : 'bg-(--color-light-gray-1)'"
            :data-cy="`segment-${s}-count`"
          >{{ segmentCounts[s] }}</span>
        </button>
      </div>
    </UCard>

    <TableData
      v-model:page="page"
      server-paginated
      :columns="columns"
      :rows="displayRows"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :empty-title="t('customers.emptyTitle')"
      :empty-description="t('customers.emptyDescription')"
      empty-icon="material-symbols:group-outline"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      data-cy="customers-table"
      @clear-filters="clearFilters"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
    >
      <!-- Who: name, segment, contractor / disabled flags, phone (+ email on desktop). -->
      <template #cell-nameLink="{ row: r, isMobile }">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <NuxtLink :to="`/customers/${cust(r).id}`" class="font-medium text-(--color-primary) hover:underline">{{ fullName(cust(r)) }}</NuxtLink>
            <CustomerSegmentBadge :segment="cust(r).segment" size="sm" />
            <UBadge v-if="cust(r).price_tier === 'contractor'" color="secondary" variant="subtle" size="sm" class="rounded-lg whitespace-nowrap">{{ t('global.priceTier.contractor') }}</UBadge>
            <UBadge v-if="!cust(r).is_active" color="neutral" variant="outline" size="sm" class="rounded-lg">{{ t('customers.status.inactive') }}</UBadge>
          </div>
          <p class="text-xs text-(--color-gray)">
            {{ phoneFormat(cust(r).tel) }}<template v-if="!isMobile"> · {{ cust(r).email }}</template>
          </p>
        </div>
      </template>
      <template #cell-ordersText="{ row: r }">
        <span class="tabular-nums">{{ numberFormat(cust(r).orders) }}</span>
        <span v-if="cust(r).open_orders" class="ml-1.5 text-xs text-(--color-gray)">{{ t('customers.openOrders', { count: cust(r).open_orders }) }}</span>
      </template>
      <template #cell-spentText="{ row: r }">
        <span class="tabular-nums">{{ currency(cust(r).total_spent) }}</span>
      </template>
      <!-- How long ago matters more than the date for follow-ups. -->
      <template #cell-lastOrderText="{ row: r }">
        <template v-if="cust(r).last_order_at">
          <span class="tabular-nums">{{ dateFormat(cust(r).last_order_at!) }}</span>
          <span class="block text-xs text-(--color-gray)">{{ daysAgo(cust(r).last_order_at!) }}</span>
        </template>
        <span v-else class="text-(--color-gray)">{{ t('customers.never') }}</span>
      </template>
    </TableData>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import { FILTER_PANEL_UI } from '~/constants/ui'
import { CUSTOMER_SEGMENTS, useSegmentText } from '~/composables/utils/useCustomerSegment'
import { SEGMENT_STYLE } from '~/constants/customerSegments'
import type { StatTrend } from '~/components/Dashboard/StatTile.vue'

// Staff → customers: everyone who orders (Staff: at their branches), with
// how often and how much, their CRM segment, and a 30-day overview on top.
// A branch filter narrows both to one branch's customers and figures.
// A row opens the customer's page.
const { t } = useI18n()

useHead({ title: t('customers.pageTitle') })

const { currency, numberFormat, dateFormat, phoneFormat } = useFormatter()
const userStore = useUserStore()
const customersStore = useCustomersStore()
const reportsStore = useReportsStore()
const branchStore = useBranchStore()
const { notifyApiError } = useApiErrorNotifier()
const { label: segmentLabel, rule: segmentRule } = useSegmentText()

const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const tierFilter = useQuerySyncedRef('tier')
const segmentFilter = useQuerySyncedRef('segment')
const branchFilter = useQuerySyncedRef('branch')
const branchId = computed(() => (branchFilter.value && branchFilter.value !== 'all' ? Number(branchFilter.value) : null))

const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: statusFilter, secondary: true }, { ref: tierFilter, secondary: true }, { ref: segmentFilter }, { ref: branchFilter, secondary: true }],
})

const myBranches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const branchOptions = computed(() => [
  { label: userStore.isAdmin ? t('customers.allBranches') : t('customers.allMyBranches'), value: 'all' },
  ...myBranches.value.map(b => ({ label: b.name, value: String(b.id) })),
])

const tierOptions = computed(() => [
  { label: t('customers.allTiers'), value: 'all' },
  { label: t('global.priceTier.general'), value: 'general' },
  { label: t('global.priceTier.contractor'), value: 'contractor' },
])
const statusOptions = computed(() => [
  { label: t('customers.allStatuses'), value: 'all' },
  { label: t('customers.status.active'), value: 'active' },
  { label: t('customers.status.inactive'), value: 'inactive' },
])

const SORT_FIELD_MAP: Record<string, string> = { ordersText: 'orders', spentText: 'total_spent', lastOrderText: 'last_order_at', nameLink: 'first_name' }
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
  price_tier: tierFilter.value !== 'all' ? tierFilter.value : undefined,
  segment: segmentFilter.value !== 'all' ? segmentFilter.value : undefined,
  branch_id: branchId.value ?? undefined,
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : '-last_order_at',
})

const {
  rows,
  total,
  totalPage,
  page,
  perPage,
  loading,
  fetch,
  refetchFromStart,
  refetchDebounced,
  onChangePage,
  onChangePerPage,
} = useServerListPage<CustomerSummary>(params => customersStore.fetchList(params), buildParams, 10, { syncQuery: true })

onMounted(() => {
  fetch()
  branchStore.ensureLoaded().catch(notifyApiError)
})
watch(search, () => refetchDebounced())
watch([statusFilter, tierFilter, segmentFilter, branchFilter], () => refetchFromStart())

// ── Overview: last 30 days (open/closed is remembered on this device).
// Always loaded — the segment pills' counts come from it too. ──
const OVERVIEW_KEY = 'spranee-customers-overview'
const showOverview = ref(true)
const overview = ref<CustomerReport | null>(null)
const overviewLoading = ref(false)
const overviewBranchName = computed(() => (branchId.value
  ? branchStore.items.find(b => b.id === branchId.value)?.name ?? ''
  : branchOptions.value[0]!.label))

const loadOverview = async () => {
  overviewLoading.value = true
  try {
    const to = dayjs()
    overview.value = await reportsStore.fetchCustomers({
      from: to.subtract(29, 'day').format('YYYY-MM-DD'),
      to: to.format('YYYY-MM-DD'),
      ...(branchId.value ? { branch_id: branchId.value } : {}),
    })
  } catch (err) {
    notifyApiError(err)
  } finally {
    overviewLoading.value = false
  }
}
const toggleOverview = () => {
  showOverview.value = !showOverview.value
  localStorage.setItem(OVERVIEW_KEY, showOverview.value ? '1' : '0')
}
onMounted(() => {
  // No choice yet: open on wide screens, collapsed on phones (list first).
  const saved = localStorage.getItem(OVERVIEW_KEY)
  showOverview.value = saved ? saved === '1' : window.matchMedia('(min-width: 1024px)').matches
  loadOverview()
})
watch(branchId, loadOverview)

const segmentCounts = computed(() => {
  if (!overview.value) return null
  const counts = Object.fromEntries(CUSTOMER_SEGMENTS.map(s => [s, overview.value!.segments[s].customers])) as Record<CustomerSegment, number>
  return { all: Object.values(counts).reduce((a, b) => a + b, 0), ...counts }
})

// TableData's slot rows are untyped; these rows are CustomerSummary.
const cust = (row: unknown) => row as CustomerSummary
const fullName = (c: CustomerSummary) => `${c.first_name} ${c.last_name}`.trim()

const daysAgo = (iso: string) => {
  const days = dayjs().startOf('day').diff(dayjs(iso).startOf('day'), 'day')
  return days === 0 ? t('customers.today') : days === 1 ? t('customers.yesterday') : t('customers.daysAgo', { count: days })
}

const trend = (current: number, previous: number): StatTrend => {
  const vs = t('customers.overview.vsPrevious')
  if (!previous) return { direction: 'flat', text: vs }
  const pct = Math.round(((current - previous) / previous) * 100)
  return { direction: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat', delta: `${pct > 0 ? '+' : ''}${pct}%`, text: vs }
}

// Display fields: sorting keys off these names (SORT_FIELD_MAP); the cells
// themselves are the #cell-* slots above.
const displayRows = computed(() => rows.value.map(c => ({
  ...c,
  nameLink: '',
  ordersText: '',
  spentText: '',
  lastOrderText: '',
})))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('customers.columns.name'), align: 'left', field: 'nameLink', isSort: true },
  { label: t('customers.columns.orders'), align: 'left', field: 'ordersText', isSort: true, width: 170 },
  { label: t('customers.columns.spent'), align: 'right', field: 'spentText', isSort: true, width: 150 },
  { label: t('customers.columns.lastOrder'), align: 'left', field: 'lastOrderText', isSort: true, width: 150 },
])
</script>
