<template>
  <div>
    <div class="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('customers.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ userStore.isAdmin ? t('customers.description') : t('customers.descriptionScoped') }}</p>
      </div>
      <UButton
        color="neutral"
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

    <!-- Mini dashboard: the last 30 days + segments, for the branch filter. -->
    <section v-if="showOverview" class="mb-4 grid gap-4 lg:grid-cols-5" data-cy="customers-overview">
      <div class="flex flex-col gap-3 lg:col-span-3">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="text-sm font-medium">{{ t('customers.overview.title') }} <span class="font-normal text-(--color-gray)">· {{ overviewBranchName }}</span></p>
          <NuxtLink :to="branchId ? `/dashboard?range=30d&branch=${branchId}` : '/dashboard?range=30d'" class="text-sm text-(--color-primary) hover:underline">
            {{ t('customers.overview.fullDashboard') }}
          </NuxtLink>
        </div>
        <div v-if="!overview" class="grid grid-cols-2 gap-3">
          <USkeleton v-for="n in 4" :key="n" class="h-24 rounded-xl" />
        </div>
        <div v-else class="grid grid-cols-2 gap-3 transition-opacity" :class="{ 'opacity-60': overviewLoading }">
          <DashboardStatTile
            :label="t('customers.overview.buyers')"
            :value="numberFormat(overview.customers)"
            icon="material-symbols:group-outline"
            :trend="trend(overview.customers, overview.previous.customers)"
            data-cy="overview-buyers"
          />
          <DashboardStatTile
            :label="t('customers.overview.newBuyers')"
            :value="numberFormat(overview.new_customers)"
            icon="material-symbols:person-add-outline"
            :hint="t('customers.overview.newHint')"
            data-cy="overview-new"
          />
          <DashboardStatTile
            :label="t('customers.overview.repeat')"
            :value="`${overview.repeat_rate}%`"
            icon="material-symbols:repeat"
            :hint="t('customers.overview.repeatHint')"
            data-cy="overview-repeat"
          />
          <DashboardStatTile
            :label="t('customers.overview.perCustomer')"
            :value="currency(overview.per_customer)"
            icon="material-symbols:payments-outline"
            :hint="t('customers.overview.perCustomerHint', { orders: overview.orders_per_customer })"
            data-cy="overview-per-customer"
          />
        </div>
      </div>
      <UCard class="lg:col-span-2" :ui="{ body: 'p-2 sm:p-3' }">
        <template #header>
          <p class="font-medium">{{ t('customers.segments.title') }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('customers.segments.hint') }}</p>
        </template>
        <div v-if="!overview" class="flex flex-col gap-2">
          <USkeleton v-for="n in 7" :key="n" class="h-10 rounded-lg" />
        </div>
        <CustomerSegmentBreakdown v-else :segments="overview.segments" :link-to="segmentLink" :active="segmentFilter !== 'all' ? segmentFilter : null" />
      </UCard>
    </section>

    <UCard class="mb-4" :ui="GLASS_PANEL_UI">
      <div class="flex flex-col gap-3 lg:flex-row">
        <InputText
          v-model="search"
          class="flex-1"
          :placeholder="t('customers.searchPlaceholder')"
          name="search"
          type="search"
          data-cy="customers-search"
        />
        <div class="grid grid-cols-2 gap-3 sm:flex">
          <InputSelect v-if="myBranches.length > 1" v-model="branchFilter" class="sm:w-44" :options="branchOptions" name="branch" data-cy="customers-branch-filter" />
          <InputSelect v-model="segmentFilter" class="sm:w-44" :options="segmentOptions" name="segment" data-cy="customers-segment-filter" />
          <InputSelect v-model="tierFilter" class="sm:w-40" :options="tierOptions" name="price_tier" data-cy="customers-tier-filter" />
          <InputSelect v-model="statusFilter" class="sm:w-36" :options="statusOptions" name="status" data-cy="customers-status-filter" />
        </div>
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
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { GLASS_PANEL_UI } from '~/constants/ui'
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
const { label: segmentLabel } = useSegmentText()

const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const tierFilter = useQuerySyncedRef('tier')
const segmentFilter = useQuerySyncedRef('segment')
const branchFilter = useQuerySyncedRef('branch')
const branchId = computed(() => (branchFilter.value && branchFilter.value !== 'all' ? Number(branchFilter.value) : null))

const { hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: statusFilter }, { ref: tierFilter }, { ref: segmentFilter }, { ref: branchFilter }],
})

const myBranches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const branchOptions = computed(() => [
  { label: userStore.isAdmin ? t('customers.allBranches') : t('customers.allMyBranches'), value: 'all' },
  ...myBranches.value.map(b => ({ label: b.name, value: String(b.id) })),
])
const segmentOptions = computed(() => [
  { label: t('customers.allSegments'), value: 'all' },
  ...CUSTOMER_SEGMENTS.map(s => ({ label: segmentLabel(s), value: s })),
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

// ── Overview: last 30 days (open/closed is remembered on this device) ──
const OVERVIEW_KEY = 'spranee-customers-overview'
const showOverview = ref(true)
const overview = ref<CustomerReport | null>(null)
const overviewLoading = ref(false)
const overviewBranchName = computed(() => (branchId.value
  ? branchStore.items.find(b => b.id === branchId.value)?.name ?? ''
  : branchOptions.value[0]!.label))

const loadOverview = async () => {
  if (!showOverview.value) return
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
  loadOverview()
}
onMounted(() => {
  // No choice yet: open on wide screens, collapsed on phones (list first).
  const saved = localStorage.getItem(OVERVIEW_KEY)
  showOverview.value = saved ? saved === '1' : window.matchMedia('(min-width: 1024px)').matches
  loadOverview()
})
watch(branchId, loadOverview)

// Segment rows filter the list (keeping the other filters).
const route = useRoute()
const segmentLink = (segment: CustomerSegment) => ({ query: { ...route.query, segment, page: undefined } })

const trend = (current: number, previous: number): StatTrend => {
  const vs = t('customers.overview.vsPrevious')
  if (!previous) return { direction: 'flat', text: vs }
  const pct = Math.round(((current - previous) / previous) * 100)
  return { direction: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat', text: `${pct > 0 ? '+' : ''}${pct}% ${vs}` }
}

const displayRows = computed(() => rows.value.map(c => ({
  ...c,
  nameLink: { path: `/customers/${c.id}`, label: `${c.first_name} ${c.last_name}`.trim() },
  contact: { title: phoneFormat(c.tel), description: c.email, isNoData: false },
  ordersText: {
    title: t('customers.ordersCount', { count: c.orders }, c.orders),
    description: c.open_orders ? t('customers.openOrders', { count: c.open_orders }) : '',
    isNoData: false,
  },
  spentText: currency(c.total_spent),
  segmentBadge: {
    title: segmentLabel(c.segment),
    color: SEGMENT_STYLE[c.segment].color,
    isNoData: false,
  },
  tierBadge: {
    title: t(`global.priceTier.${c.price_tier}Short`),
    color: c.price_tier === 'contractor' ? 'primary' : 'neutral',
    isNoData: false,
  },
  lastOrderText: c.last_order_at ? dateFormat(c.last_order_at) : t('customers.never'),
  statusBadge: {
    title: t(`customers.status.${c.is_active ? 'active' : 'inactive'}`),
    color: c.is_active ? 'success' : 'neutral',
    isNoData: false,
  },
})))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('customers.columns.name'), align: 'left', field: 'nameLink', type: TABLE_CARD_TYPE.LINK, isSort: true },
  { label: t('customers.columns.contact'), align: 'left', field: 'contact', type: TABLE_CARD_TYPE.MULTI_LINE },
  { label: t('customers.columns.orders'), align: 'left', field: 'ordersText', type: TABLE_CARD_TYPE.MULTI_LINE, isSort: true, width: 150 },
  { label: t('customers.columns.spent'), align: 'right', field: 'spentText', isSort: true, width: 140 },
  { label: t('customers.columns.lastOrder'), align: 'left', field: 'lastOrderText', isSort: true, width: 150 },
  { label: t('customers.columns.segment'), align: 'left', field: 'segmentBadge', type: TABLE_CARD_TYPE.STATUS, width: 150 },
  { label: t('customers.columns.tier'), align: 'left', field: 'tierBadge', type: TABLE_CARD_TYPE.STATUS, width: 120 },
  { label: t('customers.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 120 },
])
</script>
