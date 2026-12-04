<template>
  <div>
    <div class="mb-4">
      <h2 class="text-xl font-medium">{{ t('customers.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ userStore.isAdmin ? t('customers.description') : t('customers.descriptionScoped') }}</p>
    </div>

    <UCard class="mb-4" :ui="GLASS_PANEL_UI">
      <div class="flex flex-col gap-3 sm:flex-row">
        <InputText
          v-model="search"
          class="flex-1"
          :placeholder="t('customers.searchPlaceholder')"
          name="search"
          type="search"
          data-cy="customers-search"
        />
        <InputSelect v-model="tierFilter" class="sm:w-48" :options="tierOptions" name="price_tier" data-cy="customers-tier-filter" />
        <InputSelect v-model="statusFilter" class="sm:w-48" :options="statusOptions" name="status" data-cy="customers-status-filter" />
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
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { GLASS_PANEL_UI } from '~/constants/ui'

// Staff → customers: everyone who orders (Staff: at their branches), with
// how often and how much. A row opens the customer's page.
const { t } = useI18n()

useHead({ title: t('customers.pageTitle') })

const { currency, dateFormat, phoneFormat } = useFormatter()
const userStore = useUserStore()
const customersStore = useCustomersStore()

const search = useQuerySyncedRef('search', '', 400)
const statusFilter = useQuerySyncedRef('status')
const tierFilter = useQuerySyncedRef('tier')

const { hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: statusFilter }, { ref: tierFilter }],
})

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

onMounted(fetch)
watch(search, () => refetchDebounced())
watch([statusFilter, tierFilter], () => refetchFromStart())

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
  { label: t('customers.columns.tier'), align: 'left', field: 'tierBadge', type: TABLE_CARD_TYPE.STATUS, width: 120 },
  { label: t('customers.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 120 },
])
</script>
