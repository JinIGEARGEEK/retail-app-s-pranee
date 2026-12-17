<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium" :class="{ 'text-(--color-brand-ink)': !isStaff }">{{ isStaff ? t('orders.index.staffHeading') : t('orders.index.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ isStaff ? t('orders.index.staffDescription') : t('orders.index.description') }}</p>
      </div>
      <ButtonPrimary v-if="!isStaff" pill icon="material-symbols:storefront-outline" :label="t('orders.index.shop')" to="/shop" :loading-auto="false" />
      <div class="flex flex-wrap items-center gap-2">
        <ButtonPrimary v-if="isStaff" icon="material-symbols:add" :label="t('orders.create.open')" to="/orders/new" :loading-auto="false" data-cy="orders-create" />
        <ImportExportMenu v-if="isStaff" kind="orders" :params="buildParams" />
        <ButtonPrimary v-if="userStore.isAdmin" icon="material-symbols:upload-file-outline" :label="t('imports.button')" outline :loading-auto="false" data-cy="orders-import" @click="openImport" />
      </div>
    </div>

    <!-- Top: search, then the other filters in the same row (branch for
    staff, status for customers, the day placed). Below md they fold behind
    one Filters button with a count. Staff pick a status from the tabs on
    the table itself. -->
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <InputText
        v-model="search"
        size="lg"
        class="min-w-0 flex-1 basis-56 md:max-w-sm"
        :class="{ [PILL_FIELD]: !isStaff }"
        :placeholder="isStaff ? t('orders.index.staffSearchPlaceholder') : t('orders.index.searchPlaceholder')"
        name="search"
        type="search"
        icon="material-symbols:search"
        data-cy="orders-search"
      />
      <!-- Customers: just the day placed, shown right here (the list is already
      sectioned by status, so there is no status filter). Staff: more filters
      fold behind one button on phones. -->
      <InputDateRangePicker
        v-if="!isStaff"
        v-model="placedRange"
        size="lg"
        :class="['w-full md:w-64', PILL_FIELD]"
        name="placed"
        :max="todayYmd"
        :number-of-months="2"
        :placeholder="t('orders.index.placedPlaceholder')"
        :aria-label="t('orders.index.columns.createdAt')"
        data-cy="orders-placed-filter"
      />
      <MoreFilters v-else :count="secondaryFilterCount">
        <InputSelect v-if="branchFilterOptions.length > 2" v-model="branchFilter" size="lg" class="w-full md:w-48" :options="branchFilterOptions" name="branch" data-cy="orders-branch-filter" />
        <InputDateRangePicker
          v-model="placedRange"
          size="lg"
          class="w-full md:w-64"
          name="placed"
          :max="todayYmd"
          :number-of-months="2"
          :placeholder="t('orders.index.placedPlaceholder')"
          :aria-label="t('orders.index.columns.createdAt')"
          data-cy="orders-placed-filter"
        />
        <!-- Phones: clear sits with the folded filters, not on a line of its own. -->
        <ClearFiltersButton v-if="hasActiveFilters" class="self-start md:hidden" @click="clearFilters" />
      </MoreFilters>
      <ClearFiltersButton v-if="hasActiveFilters && isStaff" class="max-md:hidden" @click="clearFilters" />
      <ClearFiltersButton v-else-if="hasActiveFilters" @click="clearFilters" />
    </div>

    <!-- Customers: one list per group (needs you, in progress, finished) with
    a heading and a count. Staff: the one table, paged, status tiles on top. -->
    <section v-for="group in groups" :key="group.key" :class="{ 'mt-5 first:mt-0': !isStaff }" :data-cy="group.key === 'all' ? undefined : `orders-group-${group.key}`">
    <div v-if="group.key !== 'all'" class="mb-2 flex items-baseline gap-2 px-1">
      <h3 class="text-base font-medium text-(--color-brand-ink)">{{ t(`orders.index.groups.${group.key}`) }}</h3>
      <span class="text-sm text-(--color-gray)" :data-cy="`orders-group-${group.key}-count`">{{ group.rows.length }}</span>
    </div>
    <TableData
      :page="isStaff ? page : 0"
      even-gaps
      :soft="!isStaff"
      :row-to="(r) => (r.numberLink as { path: string }).path"
      server-paginated
      :columns="columns"
      :rows="group.rows"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :empty-title="t('orders.index.emptyTitle')"
      :empty-description="isStaff ? t('orders.index.staffEmptyDescription') : t('orders.index.emptyDescription')"
      empty-icon="material-symbols:receipt-long-outline"
      :empty-action-label="isStaff ? undefined : t('orders.index.shop')"
      :empty-action-to="isStaff ? undefined : '/shop'"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="clearFilters"
      @update:page="(value: number) => { page = value }"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
      @edit="(r) => openEdit(r as unknown as Order)"
    >
      <!-- Customers on a phone: one compact card per order, the whole card
      opens it. Number and status on top, when and where under it, then
      what and how much. -->
      <!-- Phones: one compact card per order for both roles (number + status,
      customer for staff, when · branch, items · fulfillment + total). Staff
      keep the row's ⋮ menu beside it; customers get a chevron. -->
      <template #mobile-row="{ row }">
        <!-- Customers: status and the amount on top (what and how much), then
        the order number, when and where, what it is, and one clear next
        step. The whole card opens the order. -->
        <div v-if="!isStaff" class="min-w-0 flex-1" :data-cy="`my-order-${row.id}`">
          <div class="flex items-center justify-between gap-3">
            <OrderStatusBadge class="text-sm" :status="(row.status as OrderStatus)" size="md" />
            <span class="text-lg font-medium text-(--color-brand-ink) tabular-nums">{{ row.totalText }}</span>
          </div>
          <p class="mt-2 text-base font-medium text-(--color-brand-ink)">{{ row.number }}</p>
          <p class="mt-0.5 text-sm text-(--color-gray)">{{ row.createdAt }} · {{ row.branch_name }}</p>
          <p class="mt-0.5 text-sm text-(--color-dark-gray)">{{ row.itemsText }} · {{ row.fulfillmentText }}</p>
          <span
            v-if="customerCanSendSlip(row.status as OrderStatus)"
            class="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-linear-to-r from-(--color-brand-blue) to-(--color-chart-1) px-4 py-2.5 text-base font-medium text-white"
            :data-cy="`my-order-next-${row.id}`"
          >{{ t(`orders.index.nextAction.${row.status}`) }}</span>
          <span v-else class="mt-2 flex items-center justify-end gap-0.5 text-sm text-(--color-primary)" aria-hidden="true">
            {{ t('orders.index.viewOrder') }}<UIcon name="material-symbols:chevron-right" class="size-5" />
          </span>
        </div>
        <div v-else class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-medium text-(--color-primary)">{{ row.number }}</span>
            <OrderStatusBadge :status="(row.status as OrderStatus)" size="sm" />
          </div>
          <p class="mt-0.5 truncate text-sm">{{ row.contact_name }}</p>
          <p class="mt-0.5 text-sm text-(--color-gray)">{{ row.createdAt }} · {{ row.branch_name }}</p>
          <div class="mt-1.5 flex items-baseline justify-between gap-2 text-sm">
            <span class="text-(--color-dark-gray)">{{ row.itemsText }} · {{ row.fulfillmentText }}</span>
            <span class="font-medium text-(--color-brand-ink) tabular-nums">{{ row.totalText }}</span>
          </div>
        </div>
      </template>
      <!-- Every status at once in status colours (FilterTiles): 3 across on
      a phone, 5 on a tablet, all 10 in one row on a wide card. -->
      <template v-if="isStaff" #toolbar>
        <FilterTiles
          v-model="statusFilter"
          class="p-2 sm:p-2.5"
          :items="statusChips"
          :label="t('orders.index.columns.status')"
          cy-prefix="orders-chip"
          data-cy="orders-status-chips"
        />
      </template>
    </TableData>
    </section>

    <!-- Mounted on first use only: the import pulls in the xlsx chunk. -->
    <LazyImportModal v-if="importUsed" v-model:open="importOpen" kind="orders" @imported="onImported" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import dayjs from 'dayjs'
import type { FilterTile } from '~/components/FilterTiles.vue'
import { customerCanSendSlip, ORDER_GROUPS, ORDER_STATUSES, orderGroupOf, type OrderGroup, orderStatusLabel, orderStatusColor, staffCanEditOrder } from '~/composables/utils/useOrderStatus'

// Step 4 (tracking): the customer's own orders, or every order for Staff.
const { t } = useI18n()

// Customer app: search, status and date fields as white pills with the soft
// shadow (inputs are the date picker and search, the button is the select).
const PILL_FIELD = '[&_input]:rounded-full [&_input]:bg-white/90 [&_input]:shadow-soft [&_input]:ring-white [&_button]:rounded-full [&_button]:bg-white/90 [&_button]:shadow-soft [&_button]:ring-white'

useHead({ title: t('orders.index.pageTitle') })

const { currency, dateTimeFormat } = useFormatter()
const { statusBadge } = useOrderStatus()
const { notifyApiError } = useApiErrorNotifier()
const userStore = useUserStore()
const { isStaff } = storeToRefs(userStore)
const alertsStore = useAlertsStore()
const counts = computed(() => alertsStore.orderCounts)

// Staff status pills: "All", then every status in lifecycle order (the
// finished ones — completed/cancelled — sit after a divider). Only a slip
// waiting for review is flagged as needing attention.
const statusChips = computed<FilterTile[]>(() => {
  const all = ORDER_STATUSES.reduce((sum, s) => sum + (counts.value[s] ?? 0), 0)
  return [
    { value: 'all', label: t('orders.index.tabs.all'), title: t('orders.index.allStatuses'), count: all, tone: 'plain' },
    ...ORDER_STATUSES.map(s => ({
      value: s as string,
      label: t(`orders.index.tabs.${s}`),
      title: orderStatusLabel(s),
      count: counts.value[s] ?? 0,
      // A slip waiting for a check; for the Admin also a special order waiting for a decision.
      urgent: (s === 'pending_review' || (s === 'pending_approval' && userStore.isAdmin)) && (counts.value[s] ?? 0) > 0,
      tone: orderStatusColor(s),
    })),
  ]
})
const ordersStore = useOrdersStore()
const branchStore = useBranchStore()

const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const branchFilter = useQuerySyncedRef('branch')
// The day placed: a from/to pair in the URL, one filter for the list.
const fromQuery = useQuerySyncedRef('from', '')
const toQuery = useQuerySyncedRef('to', '')
const YMD = /^\d{4}-\d{2}-\d{2}$/
const todayYmd = dayjs().format('YYYY-MM-DD')
const placedRange = computed<{ start: string, end: string } | null>({
  get: () => (YMD.test(fromQuery.value) && YMD.test(toQuery.value) ? { start: fromQuery.value, end: toQuery.value } : null),
  set: (value) => {
    fromQuery.value = value?.start ?? ''
    toQuery.value = value?.end ?? ''
  },
})
const placedFilter = computed({
  get: () => (placedRange.value ? `${fromQuery.value}..${toQuery.value}` : ''),
  set: (value: string) => { if (!value) placedRange.value = null },
})

// Staff: status is the chip row (primary), branch folds away on phones.
// Customers: the status dropdown is the one that folds away.
const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  // Customers have no status filter (their list is sectioned by status) or branch filter.
  filters: isStaff.value
    ? [{ ref: statusFilter }, { ref: branchFilter, secondary: true }, { ref: placedFilter, default: '', secondary: true }]
    : [{ ref: placedFilter, default: '' }],
})

const branchFilterOptions = computed(() => [
  { label: t('orders.index.allBranches'), value: 'all' },
  ...branchStore.items.filter(b => userStore.canAccessBranch(b.id)).map(b => ({ label: b.name, value: String(b.id) })),
])

const SORT_FIELD_MAP: Record<string, string> = { createdAt: 'created_at', totalText: 'total' }
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  status: isStaff.value && statusFilter.value !== 'all' ? statusFilter.value : undefined,
  branch_id: isStaff.value && branchFilter.value !== 'all' ? branchFilter.value : undefined,
  from: placedRange.value?.start,
  to: placedRange.value?.end,
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : '-created_at',
})

// A customer's list is sectioned, so it loads in one go (the API's biggest page).
const MAX_CUSTOMER_ORDERS = 200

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
} = useServerListPage<Order>(params => ordersStore.fetchList(params), buildParams, isStaff.value ? 10 : MAX_CUSTOMER_ORDERS, { syncQuery: true })

onMounted(() => {
  fetch()
  if (isStaff.value) {
    branchStore.ensureLoaded().catch(notifyApiError)
    alertsStore.fetchOrderCounts().catch(() => {})
  }
})
watch(search, () => refetchDebounced())
watch([statusFilter, branchFilter, fromQuery, toQuery], () => refetchFromStart())

const displayRows = computed(() => rows.value.map(order => ({
  ...order,
  numberLink: { path: `/orders/${order.id}`, label: order.number },
  createdAt: dateTimeFormat(order.created_at),
  fulfillmentText: t(`global.fulfillment.${order.fulfillment}`),
  itemsText: t('orders.index.itemCount', { count: order.items.length }),
  totalText: currency(order.total),
  statusBadge: statusBadge(order.status),
})))

// Staff: the one table. Customers: a table per non-empty group, or the one
// (empty) table with its empty state when nothing matches.
const groups = computed<{ key: 'all' | OrderGroup, rows: typeof displayRows.value }[]>(() => {
  if (isStaff.value) return [{ key: 'all', rows: displayRows.value }]
  const sections = ORDER_GROUPS
    .map(key => ({ key, rows: displayRows.value.filter(r => orderGroupOf(r.status) === key) }))
    .filter(g => g.rows.length)
  return sections.length ? sections : [{ key: 'all', rows: [] }]
})

const columns = computed<TableDataColumn[]>(() => [
  { label: t('orders.index.columns.number'), align: 'left', field: 'numberLink', type: TABLE_CARD_TYPE.LINK },
  { label: t('orders.index.columns.createdAt'), align: 'left', field: 'createdAt', isSort: true, wrap: true },
  ...(isStaff.value ? [{ label: t('orders.index.columns.customer'), align: 'left', field: 'contact_name', wrap: true }] : []),
  { label: t('orders.index.columns.branch'), align: 'left', field: 'branch_name', wrap: true },
  { label: t('orders.index.columns.fulfillment'), align: 'left', field: 'fulfillmentText', wrap: true },
  { label: t('orders.index.columns.items'), align: 'left', field: 'itemsText' },
  { label: t('orders.index.columns.total'), align: 'right', field: 'totalText', isSort: true },
  { label: t('orders.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS },
  // Customers just tap the row to open an order: no actions column.
  ...(isStaff.value ? [{
    label: t('global.table.actions'),
    field: 'actions',
    type: TABLE_CARD_TYPE.ACTION,
    rowName: (r: TableRowData) => String(r.number),
    // Orders are never deleted: they are cancelled (on the order page).
    actions: [
      { label: t('global.table.rowActions.view'), emitName: 'viewDetail', icon: 'material-symbols:visibility-outline', to: (r: TableRowData) => `/orders/${r.id}` },
      { label: t('global.table.rowActions.edit'), emitName: 'edit', icon: 'material-symbols:edit-outline', color: 'primary' as const, hideIf: (r: TableRowData) => !staffCanEditOrder((r as unknown as Order).status) },
    ],
  } satisfies TableDataColumn] : []),
])

// Staff: fix details and items on the order's edit page.
const openEdit = (order: Order) => navigateTo(`/orders/${order.id}/edit`)

// --- Import from CSV/Excel (Admin) ---
const importOpen = ref(false)
const importUsed = ref(false)
const openImport = () => {
  importUsed.value = true
  importOpen.value = true
}
const onImported = () => {
  fetch()
  alertsStore.fetchOrderCounts().catch(() => {})
}
</script>
