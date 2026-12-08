<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ isStaff ? t('orders.index.staffHeading') : t('orders.index.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ isStaff ? t('orders.index.staffDescription') : t('orders.index.description') }}</p>
      </div>
      <ButtonPrimary v-if="!isStaff" icon="material-symbols:storefront-outline" :label="t('orders.index.shop')" to="/shop" :loading-auto="false" />
    </div>

    <UCard class="mb-4" :ui="FILTER_PANEL_UI">
      <!-- Staff: what's waiting at each step; a pill filters the list (replaces the status dropdown). -->
      <div
        v-if="isStaff"
        class="-mx-2.5 mb-2.5 flex items-center gap-1.5 overflow-x-auto border-b border-(--color-light-gray-2)/60 px-2.5 pb-2.5 scrollbar-hide sm:-mx-3 sm:px-3 lg:flex-wrap"
        role="group"
        :aria-label="t('orders.index.columns.status')"
        data-cy="orders-status-chips"
      >
        <template v-for="(chip, i) in statusChips" :key="chip.value">
          <span v-if="chip.value === 'completed' && i > 0" class="mx-1 h-5 w-px shrink-0 bg-(--color-light-gray-2)" aria-hidden="true" />
          <button
            type="button"
            class="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-primary)"
            :class="statusFilter === chip.value
              ? 'border-(--color-primary) bg-(--color-primary) font-medium text-white shadow-sm'
              : 'border-(--color-light-gray-2) bg-white text-(--color-dark-gray) hover:border-(--color-primary)/50 hover:bg-(--color-primary-bg) hover:text-(--color-primary)'"
            :aria-pressed="statusFilter === chip.value"
            :data-cy="`orders-chip-${chip.value}`"
            @click="statusFilter = chip.value"
          >
            <span>{{ chip.label }}</span>
            <span
              class="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-medium tabular-nums"
              :class="statusFilter === chip.value
                ? 'bg-white text-(--color-primary)'
                : chip.urgent ? 'bg-(--color-brand-orange) text-white' : 'bg-(--color-light-gray-1) text-(--color-gray)'"
            >{{ chip.count }}</span>
          </button>
        </template>
      </div>

      <!-- Search first; the other filter folds behind "More filters" on phones. -->
      <div class="flex flex-wrap items-center gap-2">
        <InputText
          v-model="search"
          size="lg"
          class="min-w-0 flex-1 basis-48"
          :placeholder="isStaff ? t('orders.index.staffSearchPlaceholder') : t('orders.index.searchPlaceholder')"
          name="search"
          type="search"
          data-cy="orders-search"
        />
        <MoreFilters v-if="!isStaff || branchFilterOptions.length > 2" :count="secondaryFilterCount">
          <InputSelect v-if="!isStaff" v-model="statusFilter" size="lg" class="w-full md:w-56" :options="statusFilterOptions" name="status" data-cy="orders-status-filter" />
          <InputSelect v-if="isStaff" v-model="branchFilter" size="lg" class="w-full md:w-56" :options="branchFilterOptions" name="branch" data-cy="orders-branch-filter" />
        </MoreFilters>
        <ClearFiltersButton v-if="hasActiveFilters" @click="clearFilters" />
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
import { FILTER_PANEL_UI } from '~/constants/ui'
import { ORDER_STATUSES, orderStatusLabel } from '~/composables/utils/useOrderStatus'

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

// Staff status pills: "All", then every status in lifecycle order (the
// finished ones — completed/cancelled — sit after a divider). Only a slip
// waiting for review is flagged as needing attention.
const statusChips = computed(() => {
  const all = ORDER_STATUSES.reduce((sum, s) => sum + (counts.value[s] ?? 0), 0)
  return [
    { value: 'all', label: t('orders.index.allStatuses'), count: all, urgent: false },
    ...ORDER_STATUSES.map(s => ({
      value: s as string,
      label: orderStatusLabel(s),
      count: counts.value[s] ?? 0,
      urgent: s === 'pending_review' && (counts.value[s] ?? 0) > 0,
    })),
  ]
})
const ordersStore = useOrdersStore()
const branchStore = useBranchStore()

const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const branchFilter = useQuerySyncedRef('branch')

// Staff: status is the chip row (primary), branch folds away on phones.
// Customers: the status dropdown is the one that folds away.
const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: statusFilter, secondary: !isStaff.value }, { ref: branchFilter, secondary: isStaff.value }],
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
