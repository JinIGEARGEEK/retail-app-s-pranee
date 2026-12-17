<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('items.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('items.description') }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <template v-if="!isCustom">
          <ImportExportMenu kind="items" :params="exportParams" />
          <ButtonPrimary v-if="userStore.isAdmin" icon="material-symbols:upload-file-outline" :label="t('imports.button')" outline :loading-auto="false" data-cy="items-import" @click="openImport" />
        </template>
        <ButtonPrimary v-if="userStore.isAdmin" icon="material-symbols:add" :label="isCustom ? t('items.custom.add') : t('items.add')" :to="isCustom ? '/items/new?kind=custom' : '/items/new'" :loading-auto="false" data-cy="items-add" />
      </div>
    </div>

    <!-- Two kinds of item: kept in stock, and made to order (sized, no stock). -->
    <UTabs v-model="kind" :items="kindTabs" :content="false" variant="link" class="mb-3" data-cy="items-kind-tabs" />

    <!-- Restock nudge: what's out or at/below its own alert level. -->
    <div
      v-if="!isCustom && alertsStore.stockAttention > 0"
      class="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border-l-4 border-(--color-brand-yellow) bg-(--color-warning-bg) py-1.5 pr-2 pl-3 text-sm"
      data-cy="stock-alerts"
    >
      <span class="mr-1 font-medium">{{ t('items.alerts.title') }}</span>
      <button v-if="alertsStore.stock.out" type="button" class="h-6 cursor-pointer rounded-md bg-(--color-error-bg) px-2 text-xs font-medium text-(--color-danger-text) ring-1 ring-(--color-danger-text)/20 transition-colors ring-inset hover:ring-(--color-danger-text)/50" data-cy="stock-alerts-out" @click="stockFilter = 'out'">
        {{ t('items.alerts.out', { count: alertsStore.stock.out }) }}
      </button>
      <button v-if="alertsStore.stock.low" type="button" class="h-6 cursor-pointer rounded-md bg-white px-2 text-xs font-medium text-warning ring-1 ring-warning/30 transition-colors ring-inset hover:ring-warning/60" data-cy="stock-alerts-low" @click="stockFilter = 'low'">
        {{ t('items.alerts.low', { count: alertsStore.stock.low }) }}
      </button>
    </div>

    <UCard class="mb-4" :ui="FILTER_PANEL_UI">
      <!-- Search first; category / status / stock fold behind "More filters" on phones. -->
      <div class="flex flex-wrap items-center gap-2">
        <InputText
          v-model="search"
          size="lg"
          class="min-w-0 flex-1 basis-48"
          :placeholder="t('items.searchPlaceholder')"
          name="search"
          type="search"
          data-cy="items-search"
        />
        <MoreFilters :count="secondaryFilterCount">
          <InputSelect v-model="categoryFilter" size="lg" class="w-full md:w-44" :options="categoryFilterOptions" name="category" data-cy="items-category-filter" />
          <InputSelect v-model="statusFilter" size="lg" class="w-full md:w-40" :options="statusFilterOptions" name="status" data-cy="items-status-filter" />
          <InputSelect v-if="!isCustom" v-model="stockFilter" size="lg" class="w-full md:w-40" :options="stockFilterOptions" name="stock" data-cy="items-stock-filter" />
        </MoreFilters>
        <ClearFiltersButton v-if="hasActiveFilters" @click="clearFilters" />
      </div>
    </UCard>

    <TableData
      v-model:page="page"
      even-gaps
      :row-to="(r) => `/items/${asProduct(r).id}`"
      server-paginated
      :columns="columns"
      :rows="displayRows"
      :total="total"
      :total-page="totalPage"
      :per-page="perPage"
      :loading="loading"
      :empty-title="t('items.emptyTitle')"
      :empty-description="t('items.emptyDescription')"
      empty-icon="material-symbols:inventory-2-outline"
      :empty-action-label="isCustom ? t('items.custom.add') : t('items.add')"
      :empty-action-to="isCustom ? '/items/new?kind=custom' : '/items/new'"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="clearFilters"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
      @delete="(r) => requestDelete(asProduct(r))"
    >
      <template #cell-item="{ row }">
        <NuxtLink :to="`/items/${asProduct(row).id}`" class="group flex min-w-0 items-center gap-3 md:max-w-80" :data-cy="`item-link-${asProduct(row).id}`">
          <span class="size-11 shrink-0 overflow-hidden rounded-lg ring ring-(--color-card-border)">
            <ShopProductImage :src="asProduct(row).image_url" :alt="asProduct(row).name" :icon="categoryIcon(asProduct(row).category_id)" />
          </span>
          <span class="min-w-0">
            <span class="line-clamp-2 text-sm text-(--color-primary) group-hover:underline">{{ asProduct(row).name }}</span>
            <span class="mt-0.5 inline-flex items-center gap-1 rounded bg-(--color-light-gray-1) px-1.5 py-0.5 text-xs leading-none tracking-wide text-(--color-dark-gray) ring ring-(--color-light-gray-2)">
              <UIcon name="material-symbols:barcode" class="size-3" aria-hidden="true" />
              {{ asProduct(row).sku }}
            </span>
          </span>
        </NuxtLink>
      </template>

      <template #cell-priceText="{ row }">
        <!-- "฿89.00 / ชิ้น" on one line, the contractor price under it. -->
        <span class="block whitespace-nowrap">
          {{ asProduct(row).priceText }}
          <span class="text-xs text-(--color-gray)">{{ t('items.perUnit', { unit: asProduct(row).custom ? rateUnit(asProduct(row).custom!, asProduct(row).unit) : asProduct(row).unit }) }}</span>
        </span>
        <span v-if="asProduct(row).contractor_price != null" class="block text-xs whitespace-nowrap text-(--color-gray)" :data-cy="`item-contractor-price-${asProduct(row).id}`">
          {{ t('global.priceTier.contractorShort') }} {{ currency(asProduct(row).contractor_price!) }}
        </span>
      </template>

      <!-- Made to order: how it is sized, and its options. -->
      <template #cell-setup="{ row }">
        <span class="block text-sm" :data-cy="`item-setup-${asProduct(row).id}`">{{ setupText(asProduct(row)) }}</span>
      </template>

      <template v-for="branch in myBranches" :key="branch.id" #[`cell-stock-${branch.id}`]="{ row }">
        <button
          type="button"
          class="inline-flex min-w-16 cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2.5 py-1 text-sm tabular-nums ring transition-colors hover:ring-(--color-primary)"
          :class="stockChipClass(asProduct(row), branch.id)"
          :aria-label="t('items.stock.adjustLabel', { name: asProduct(row).name, branch: branch.name, count: stockOf(asProduct(row), branch.id) })"
          :data-cy="`item-stock-${asProduct(row).id}-${branch.id}`"
          @click="openAdjust(asProduct(row), branch)"
        >
          {{ stockOf(asProduct(row), branch.id) === 0 ? t('items.stock.out') : number(stockOf(asProduct(row), branch.id)) }}
          <UIcon name="material-symbols:edit-outline" class="size-3.5 opacity-60" aria-hidden="true" />
        </button>
      </template>
    </TableData>

    <ConfirmDeleteModal v-model:open="deleteOpen" :name="deleteName" @confirm="confirmDelete" />
    <ItemStockAdjustModal v-model:open="adjustOpen" :product="adjustTarget?.product ?? null" :branch="adjustTarget?.branch ?? null" @saved="onAdjusted" />
    <!-- Mounted on first use only: the import pulls in the xlsx chunk. -->
    <LazyImportModal v-if="importUsed" v-model:open="importOpen" kind="items" @imported="onImported" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { FILTER_PANEL_UI } from '~/constants/ui'
import { SIZE_LABEL, rateUnit } from '~/composables/utils/useMadeToOrder'

// Staff: every item with its price, visibility and per-branch stock — the
// numbers the shop lets customers buy against.
const { t } = useI18n()

useHead({ title: t('items.pageTitle') })

const { currency } = useFormatter()
const { activeBadge } = useActiveStatusBadge()
const { notifyApiError } = useApiErrorNotifier()
const itemsStore = useItemsStore()
const branchStore = useBranchStore()
const catalogStore = useCatalogStore()
const userStore = useUserStore()
const alertsStore = useAlertsStore()

// Staff see and adjust their own branches' stock; Admin sees every branch.
const myBranches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const number = (n: number) => n.toLocaleString('en-US')

const search = useQuerySyncedRef('search', '', 400)
const categoryFilter = useQuerySyncedRef('category')
const statusFilter = useQuerySyncedRef('status')
const stockFilter = useQuerySyncedRef('stock')
// Which kind of item the list shows (the tabs): 'stock' or 'custom'.
const kind = useQuerySyncedRef<'stock' | 'custom'>('kind', 'stock', 0, ['stock', 'custom'])
const isCustom = computed(() => kind.value === 'custom')
const kindTabs = computed(() => [
  { value: 'stock', label: t('items.kinds.stock') },
  { value: 'custom', label: t('items.kinds.custom') },
])

const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: categoryFilter, secondary: true }, { ref: statusFilter, secondary: true }, { ref: stockFilter, secondary: true }],
})

const categoryFilterOptions = computed(() => [
  { label: t('items.allCategories'), value: 'all' },
  ...catalogStore.categories.map(c => ({ label: c.name, value: String(c.id) })),
])
const statusFilterOptions = computed(() => [
  { label: t('items.allStatuses'), value: 'all' },
  { label: t('items.status.active'), value: 'active' },
  { label: t('items.status.inactive'), value: 'inactive' },
])
const stockFilterOptions = computed(() => [
  { label: t('items.stockFilter.all'), value: 'all' },
  { label: t('items.stockFilter.low'), value: 'low' },
  { label: t('items.stockFilter.out'), value: 'out' },
])

const SORT_FIELD_MAP: Record<string, string> = { priceText: 'price', item: 'name' }
const { sortField, sortDir, onSort } = useQuerySyncedSort(() => refetchFromStart())

const buildParams = () => ({
  search: search.value || undefined,
  category_id: categoryFilter.value !== 'all' ? categoryFilter.value : undefined,
  status: statusFilter.value !== 'all' ? statusFilter.value : undefined,
  stock_status: !isCustom.value && stockFilter.value !== 'all' ? stockFilter.value : undefined,
  kind: kind.value === 'custom' ? 'custom' : 'stock',
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : 'name',
})

// The filters as shown (not the page), for the export.
const exportParams = () => buildParams()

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
} = useServerListPage<ManagedProduct>(params => itemsStore.fetchList(params), buildParams, 20, { syncQuery: true })

onMounted(() => {
  fetch()
  branchStore.ensureLoaded().catch(notifyApiError)
  catalogStore.fetchCategories().catch(notifyApiError)
})
watch(search, () => refetchDebounced())
watch([categoryFilter, statusFilter, stockFilter, kind], () => refetchFromStart())

// TableData slots hand back the row untyped; these rows are ManagedProducts.
const asProduct = (row: TableRowData) => row as unknown as ManagedProduct & { priceText: string }

// "กว้าง x สูง · 2 ตัวเลือก · 3 วัน" for a made-to-order row.
const setupText = (product: ManagedProduct) => {
  const spec = product.custom
  if (!spec) return '-'
  const sizes = spec.sizes.map(s => SIZE_LABEL[s.key]).join(' x ')
  return [sizes, spec.options.length ? t('items.custom.optionCount', { n: spec.options.length }) : '', spec.lead_days != null ? t('items.custom.leadDays', { n: spec.lead_days }) : ''].filter(Boolean).join(' · ') || t('items.custom.noSizes')
}

const categoryName = (id: number) => catalogStore.categories.find(c => c.id === id)?.name ?? '-'
const categoryIcon = (id: number) => catalogStore.categories.find(c => c.id === id)?.icon
const stockOf = (product: ManagedProduct, branchId: number) => product.stock.find(s => s.branch_id === branchId)?.quantity ?? 0

const stockChipClass = (product: ManagedProduct, branchId: number) => {
  const row = product.stock.find(s => s.branch_id === branchId)
  const qty = row?.quantity ?? 0
  if (qty === 0) return 'bg-(--color-danger-toast-bg) text-(--color-danger-text) ring-(--color-danger-toast)/40'
  if (qty <= (row?.low_stock_at ?? 0)) return 'bg-(--color-warning-bg) text-(--color-black) ring-(--color-brand-yellow)'
  return 'bg-white text-(--color-black) ring-(--color-light-gray-2)'
}

const displayRows = computed(() => rows.value.map(product => ({
  ...product,
  item: product.name,
  categoryText: categoryName(product.category_id),
  priceText: currency(product.price),
  statusBadge: activeBadge(product.is_active, t('items.status.active'), t('items.status.inactive')),
})))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('items.columns.item'), align: 'left', field: 'item', isSort: true, wrap: true },
  { label: t('items.columns.category'), align: 'left', field: 'categoryText', wrap: true },
  { label: t('items.columns.price'), align: 'right', field: 'priceText', isSort: true },
  ...(isCustom.value
    ? [{ label: t('items.columns.setup'), align: 'left' as const, field: 'setup', wrap: true }]
    : myBranches.value.map(b => ({ label: b.name, align: 'left' as const, field: `stock-${b.id}` }))),
  { label: t('items.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS },
  {
    label: t('global.table.actions'),
    field: 'actions',
    type: TABLE_CARD_TYPE.ACTION,
    rowName: r => asProduct(r).name,
    // Staff only read the catalog (and count stock) on the item page.
    actions: [
      userStore.isAdmin
        ? { label: t('global.table.rowActions.edit'), emitName: 'edit', icon: 'material-symbols:edit-outline', color: 'primary' as const, to: r => `/items/${asProduct(r).id}` }
        : { label: t('global.table.rowActions.view'), emitName: 'viewDetail', icon: 'material-symbols:visibility-outline', to: r => `/items/${asProduct(r).id}` },
      { label: t('global.table.rowActions.delete'), emitName: 'delete', icon: 'material-symbols:delete-outline', color: 'error' as const, hideIf: () => !userStore.isAdmin },
    ],
  },
])

// --- Delete (Admin): an item already on orders is refused; hide it instead ---
const { open: deleteOpen, targetName: deleteName, requestDelete, confirmDelete } = useDeleteConfirm<ManagedProduct>({
  remove: product => itemsStore.remove(product.id),
  name: product => product.name,
  deletedMessage: product => t('global.table.rowActions.deleted', { name: product.name }),
  onDeleted: () => {
    fetch()
    alertsStore.fetchStockAlerts().catch(() => {})
  },
})

// --- Stock adjust ---
const adjustOpen = ref(false)
const adjustTarget = ref<{ product: ManagedProduct, branch: Branch } | null>(null)

const openAdjust = (product: ManagedProduct, branch: Branch) => {
  adjustTarget.value = { product, branch }
  adjustOpen.value = true
}

const onAdjusted = (updated: ManagedProduct) => {
  const index = rows.value.findIndex(r => r.id === updated.id)
  if (index >= 0) rows.value[index] = updated
  alertsStore.fetchStockAlerts().catch(() => {})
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
  alertsStore.fetchStockAlerts().catch(() => {})
}
</script>
