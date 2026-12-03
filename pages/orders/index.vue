<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ isStaff ? t('orders.index.staffHeading') : t('orders.index.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ isStaff ? t('orders.index.staffDescription') : t('orders.index.description') }}</p>
      </div>
      <ButtonPrimary v-if="!isStaff" icon="material-symbols:storefront-outline" :label="t('orders.index.shop')" to="/shop" :loading-auto="false" />
    </div>

    <!-- Staff: what's waiting at each step; a chip filters the list. -->
    <div v-if="isStaff" class="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" data-cy="orders-status-chips">
      <button
        v-for="status in WORK_STATUSES"
        :key="status"
        type="button"
        class="flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm ring transition-colors"
        :class="statusFilter === status ? 'bg-(--color-primary) text-white ring-(--color-primary)' : 'bg-white text-(--color-black) ring-(--color-light-gray-2) hover:ring-(--color-primary)'"
        :aria-pressed="statusFilter === status"
        :data-cy="`orders-chip-${status}`"
        @click="statusFilter = statusFilter === status ? 'all' : status"
      >
        {{ orderStatusLabel(status) }}
        <span
          class="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] leading-none tabular-nums"
          :class="statusFilter === status ? 'bg-white/20 text-white' : (status === 'pending_review' && counts[status] ? 'bg-(--color-brand-orange) text-white' : 'bg-(--color-light-gray-1) text-(--color-dark-gray)')"
        >{{ counts[status] ?? 0 }}</span>
      </button>
    </div>

    <UCard class="mb-4" :ui="GLASS_PANEL_UI">
      <div class="flex flex-col gap-3 sm:flex-row">
        <InputText
          v-model="search"
          class="flex-1"
          :placeholder="isStaff ? t('orders.index.staffSearchPlaceholder') : t('orders.index.searchPlaceholder')"
          name="search"
          type="search"
          data-cy="orders-search"
        />
        <InputSelect v-model="statusFilter" class="sm:w-56" :options="statusFilterOptions" name="status" data-cy="orders-status-filter" />
        <InputSelect v-if="isStaff" v-model="branchFilter" class="sm:w-56" :options="branchFilterOptions" name="branch" data-cy="orders-branch-filter" />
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
      :empty-title="t('orders.index.emptyTitle')"
      :empty-description="isStaff ? t('orders.index.staffEmptyDescription') : t('orders.index.emptyDescription')"
      empty-icon="material-symbols:receipt-long-outline"
      :empty-action-label="isStaff ? undefined : t('orders.index.shop')"
      :empty-action-to="isStaff ? undefined : '/shop'"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="clearFilters"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { GLASS_PANEL_UI } from '~/constants/ui'
import { orderStatusLabel } from '~/composables/utils/useOrderStatus'

// Step 4 (tracking): the customer's own orders, or every order for Staff.
const { t } = useI18n()

useHead({ title: t('orders.index.pageTitle') })

const { currency, dateTimeFormat } = useFormatter()
const { statusOptions, statusBadge } = useOrderStatus()
const { notifyApiError } = useApiErrorNotifier()
const userStore = useUserStore()
const { isStaff } = storeToRefs(userStore)
const alertsStore = useAlertsStore()
const counts = computed(() => alertsStore.orderCounts)

// The steps that still need someone to act.
const WORK_STATUSES: OrderStatus[] = ['pending_review', 'payment_rejected', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery']
const ordersStore = useOrdersStore()
const branchStore = useBranchStore()

const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const branchFilter = useQuerySyncedRef('branch')

const { hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: statusFilter }, { ref: branchFilter }],
})

const statusFilterOptions = computed(() => [{ label: t('orders.index.allStatuses'), value: 'all' }, ...statusOptions()])
const branchFilterOptions = computed(() => [
  { label: t('orders.index.allBranches'), value: 'all' },
  ...branchStore.items.filter(b => userStore.canAccessBranch(b.id)).map(b => ({ label: b.name, value: String(b.id) })),
])

const SORT_FIELD_MAP: Record<string, string> = { createdAt: 'created_at', totalText: 'total' }
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
  branch_id: branchFilter.value !== 'all' ? branchFilter.value : undefined,
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : '-created_at',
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
} = useServerListPage<Order>(params => ordersStore.fetchList(params), buildParams, 10, { syncQuery: true })

onMounted(() => {
  fetch()
  if (isStaff.value) {
    branchStore.ensureLoaded().catch(notifyApiError)
    alertsStore.fetchOrderCounts().catch(() => {})
  }
})
watch(search, () => refetchDebounced())
watch([statusFilter, branchFilter], () => refetchFromStart())

const displayRows = computed(() => rows.value.map(order => ({
  ...order,
  numberLink: { path: `/orders/${order.id}`, label: order.number },
  createdAt: dateTimeFormat(order.created_at),
  fulfillmentText: t(`global.fulfillment.${order.fulfillment}`),
  itemsText: t('orders.index.itemCount', { count: order.items.length }),
  totalText: currency(order.total),
  statusBadge: statusBadge(order.status),
})))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('orders.index.columns.number'), align: 'left', field: 'numberLink', type: TABLE_CARD_TYPE.LINK, width: 170 },
  { label: t('orders.index.columns.createdAt'), align: 'left', field: 'createdAt', isSort: true, width: 160 },
  ...(isStaff.value ? [{ label: t('orders.index.columns.customer'), align: 'left', field: 'contact_name' }] : []),
  { label: t('orders.index.columns.branch'), align: 'left', field: 'branch_name' },
  { label: t('orders.index.columns.fulfillment'), align: 'left', field: 'fulfillmentText', width: 120 },
  { label: t('orders.index.columns.items'), align: 'left', field: 'itemsText', width: 100 },
  { label: t('orders.index.columns.total'), align: 'right', field: 'totalText', isSort: true, width: 130 },
  { label: t('orders.index.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 170 },
])
</script>
