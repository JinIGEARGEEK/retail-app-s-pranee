<template>
  <div>
    <div class="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('customers.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ userStore.isAdmin ? t('customers.description') : t('customers.descriptionScoped') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <ImportExportMenu kind="customers" small :params="buildParams" />
        <UButton
          v-if="userStore.isAdmin"
          color="primary"
          variant="outline"
          size="sm"
          class="rounded-lg"
          icon="material-symbols:upload-file-outline"
          :label="t('imports.button')"
          data-cy="customers-import"
          @click="openImport"
        />
        <UButton
          color="primary"
          variant="soft"
          size="sm"
          class="rounded-lg"
          :icon="showOverview ? 'material-symbols:expand-less' : 'material-symbols:insights'"
          :label="showOverview ? t('customers.overview.toggleHide') : t('customers.overview.toggleShow')"
          :aria-expanded="showOverview"
          data-cy="customers-overview-toggle"
          @click="toggleOverview"
        />
      </div>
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

    <!-- Same filter row as Orders: search (with its icon), then branch /
    price list / account in the same row, folding behind one Filters button
    below md; segments are the tiles on the table itself. -->
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <InputText
        v-model="search"
        size="lg"
        class="min-w-0 flex-1 basis-56 md:max-w-sm"
        :placeholder="t('customers.searchPlaceholder')"
        name="search"
        type="search"
        icon="material-symbols:search"
        data-cy="customers-search"
      />
      <MoreFilters :count="secondaryFilterCount">
        <InputSelect v-if="myBranches.length > 1" v-model="branchFilter" size="lg" class="w-full md:w-44" :options="branchOptions" name="branch" data-cy="customers-branch-filter" />
        <InputSelect v-model="statusFilter" size="lg" class="w-full md:w-36" :options="statusOptions" name="status" data-cy="customers-status-filter" />
        <!-- Phones: clear sits with the folded filters, not on a line of its own. -->
        <ClearFiltersButton v-if="hasActiveFilters" class="self-start md:hidden" @click="clearFilters" />
      </MoreFilters>
      <ClearFiltersButton v-if="hasActiveFilters" class="max-md:hidden" @click="clearFilters" />
    </div>

    <TableData
      v-model:page="page"
      even-gaps
      :row-to="(r) => `/customers/${cust(r).id}`"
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
      @edit="(r) => openEdit(cust(r))"
    >
      <!-- Segment = quick filter at the top of the table card (FilterTiles):
      every segment at once, short name and how many are in it (customers in
      the branch filter, as of today), the description as the tooltip. -->
      <template #toolbar>
        <div class="flex flex-col gap-2 p-2 sm:p-2.5">
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs text-(--color-gray)">{{ t('customers.segments.title') }}</p>
            <!-- Admin: create, rename and delete the segments. -->
            <UButton
              v-if="userStore.isAdmin"
              size="xs"
              color="neutral"
              variant="ghost"
              class="rounded-lg"
              :label="t('customers.segmentManage.open')"
              data-cy="customers-segment-manage"
              @click="openManage"
            />
          </div>
          <FilterTiles
            v-model="segmentFilter"
            :items="segmentTiles"
            :label="t('customers.segments.title')"
            cy-prefix="segment"
            one-row-at="3xl"
            data-cy="customers-segment-filter"
          />
          <!-- Price list is its own filter, separate from the segment: the two combine. -->
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-(--color-light-gray-2) pt-2">
            <p class="text-xs text-(--color-gray)">{{ t('customers.tierFilterLabel') }}</p>
            <FilterTiles
              v-model="tierFilter"
              class="min-w-0 flex-1 sm:max-w-md"
              :items="tierTiles"
              :label="t('customers.tierFilterLabel')"
              cy-prefix="tier"
              data-cy="customers-tier-filter"
            />
          </div>
        </div>
      </template>
      <!-- Who: name, segment, contractor / disabled flags, phone (+ email on desktop). -->
      <template #cell-nameLink="{ row: r, isMobile }">
        <div class="min-w-0 md:max-w-80">
          <div class="flex flex-wrap items-center gap-1.5">
            <NuxtLink :to="`/customers/${cust(r).id}`" class="font-medium text-(--color-primary) hover:underline">{{ fullName(cust(r)) }}</NuxtLink>
            <template v-for="(seg, i) in cust(r).segments" :key="seg.id">
              <CustomerSegmentBadge v-if="i < SEGMENT_BADGES_SHOWN" :segment="seg" :description="segmentDescription(seg.id)" size="sm" />
            </template>
            <UTooltip v-if="cust(r).segments.length > SEGMENT_BADGES_SHOWN" :text="cust(r).segments.slice(SEGMENT_BADGES_SHOWN).map(x => x.name).join(', ')" :delay-duration="0">
              <UBadge color="neutral" variant="outline" size="sm" class="rounded-lg">+{{ cust(r).segments.length - SEGMENT_BADGES_SHOWN }}</UBadge>
            </UTooltip>
            <UBadge v-if="cust(r).price_tier === 'contractor'" color="secondary" variant="subtle" size="sm" class="rounded-lg whitespace-nowrap">{{ t('global.priceTier.contractorShort') }}</UBadge>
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

    <CustomerSegmentManageModal v-if="userStore.isAdmin" v-model:open="manageOpen" @changed="onSegmentsChanged" />
    <CustomerEditModal v-if="editing" v-model:open="editOpen" :customer="editing" @saved="onEdited" />
    <!-- Mounted on first use only: the import pulls in the xlsx chunk. -->
    <LazyImportModal v-if="importUsed" v-model:open="importOpen" kind="customers" @imported="onImported" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import dayjs from 'dayjs'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import type { FilterTile } from '~/components/FilterTiles.vue'
import type { StatTrend } from '~/components/Dashboard/StatTile.vue'

// Staff → customers: everyone who orders (Staff: at their branches), with
// how often and how much, their segment tags, and a 30-day overview on top.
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
const segmentsStore = useCustomerSegmentsStore()

const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const tierFilter = useQuerySyncedRef('tier')
const segmentFilter = useQuerySyncedRef('segment')
const branchFilter = useQuerySyncedRef('branch')
const branchId = computed(() => (branchFilter.value && branchFilter.value !== 'all' ? Number(branchFilter.value) : null))

const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: statusFilter, secondary: true }, { ref: tierFilter }, { ref: segmentFilter }, { ref: branchFilter, secondary: true }],
})

const myBranches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const branchOptions = computed(() => [
  { label: userStore.isAdmin ? t('customers.allBranches') : t('customers.allMyBranches'), value: 'all' },
  ...myBranches.value.map(b => ({ label: b.name, value: String(b.id) })),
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
  segment_id: segmentFilter.value !== 'all' ? segmentFilter.value : undefined,
  branch_id: branchId.value ?? undefined,
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : '-last_order_at',
})

// Customers per segment for the tiles, from the list itself, so they follow
// search, branch, price list and account filters.
const segmentCounts = ref<CustomerSegmentCounts | null>(null)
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
} = useServerListPage<CustomerSummary>(async (params) => {
  const res = await customersStore.fetchList(params)
  segmentCounts.value = res.segmentCounts
  return res
}, buildParams, 10, { syncQuery: true })

onMounted(() => {
  fetch()
  segmentsStore.ensureLoaded()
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

const segmentTiles = computed<FilterTile[]>(() => [
  { value: 'all', label: t('customers.segmentTabs.all'), title: t('customers.allSegments'), count: segmentCounts.value?.all, tone: 'plain' },
  ...segmentsStore.items.map(seg => ({
    value: String(seg.id),
    label: seg.name,
    title: seg.description || seg.name,
    count: segmentCounts.value?.by_segment[seg.id] ?? 0,
    tone: 'primary' as const,
  })),
])

// Price list: general / contractor, counted among the customers the other
// filters leave. Independent of the segment.
const tierTiles = computed<FilterTile[]>(() => [
  { value: 'all', label: t('customers.segmentTabs.all'), title: t('customers.allTiers'), count: segmentCounts.value?.all, tone: 'plain' },
  { value: 'general', label: t('global.priceTier.generalShort'), title: t('global.priceTier.general'), count: segmentCounts.value?.general, tone: 'neutral' },
  { value: 'contractor', label: t('global.priceTier.contractorShort'), title: t('global.priceTier.contractor'), count: segmentCounts.value?.contractor, tone: 'secondary' },
])
const SEGMENT_BADGES_SHOWN = 2
const segmentDescription = (id: number) => segmentsStore.items.find(x => x.id === id)?.description ?? ''
const manageOpen = ref(false)
const openManage = () => {
  manageOpen.value = true
}
// Segments created, renamed or deleted: reload the list, tiles and overview,
// and drop a filter that points at a segment that no longer exists.
const onSegmentsChanged = () => {
  if (segmentFilter.value !== 'all' && !segmentsStore.items.some(x => String(x.id) === segmentFilter.value)) segmentFilter.value = 'all'
  refetchFromStart()
  loadOverview()
}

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
  { label: t('customers.columns.name'), align: 'left', field: 'nameLink', isSort: true, wrap: true },
  { label: t('customers.columns.orders'), align: 'left', field: 'ordersText', isSort: true },
  { label: t('customers.columns.spent'), align: 'right', field: 'spentText', isSort: true },
  { label: t('customers.columns.lastOrder'), align: 'left', field: 'lastOrderText', isSort: true },
  {
    label: t('global.table.actions'),
    field: 'actions',
    type: TABLE_CARD_TYPE.ACTION,
    rowName: r => fullName(cust(r)),
    // Accounts are never deleted (their orders stay): Admin disables one on
    // the customer page instead.
    actions: [
      { label: t('global.table.rowActions.view'), emitName: 'viewDetail', icon: 'material-symbols:visibility-outline', to: r => `/customers/${cust(r).id}` },
      { label: t('global.table.rowActions.edit'), emitName: 'edit', icon: 'material-symbols:edit-outline', color: 'primary' },
    ],
  },
])

// Edit name / phone / sign-in email from the list: the dialog needs the
// full record, so load it first.
const editOpen = ref(false)
const editing = ref<CustomerDetail | null>(null)
const openEdit = async (customer: CustomerSummary) => {
  try {
    editing.value = await customersStore.fetchOne(customer.id)
    editOpen.value = true
  } catch (err) {
    notifyApiError(err)
  }
}
const onEdited = () => {
  fetch()
}

// --- Import from CSV/Excel (Admin) ---
const importOpen = ref(false)
const importUsed = ref(false)
const openImport = () => {
  importUsed.value = true
  importOpen.value = true
}
const onImported = () => {
  fetch()
  if (showOverview.value) loadOverview()
}
</script>
