<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('items.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('items.description') }}</p>
      </div>
      <ButtonPrimary icon="material-symbols:add" :label="t('items.add')" to="/items/new" :loading-auto="false" data-cy="items-add" />
    </div>

    <UCard class="mb-4" :ui="GLASS_PANEL_UI">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_12rem]">
        <InputText
          v-model="search"
          class="sm:col-span-2 lg:col-span-1"
          :placeholder="t('items.searchPlaceholder')"
          name="search"
          type="search"
          data-cy="items-search"
        />
        <InputSelect v-model="categoryFilter" :options="categoryFilterOptions" name="category" data-cy="items-category-filter" />
        <InputSelect v-model="statusFilter" :options="statusFilterOptions" name="status" data-cy="items-status-filter" />
        <InputSelect v-model="stockFilter" :options="stockFilterOptions" name="stock" data-cy="items-stock-filter" />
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
      :empty-title="t('items.emptyTitle')"
      :empty-description="t('items.emptyDescription')"
      empty-icon="material-symbols:inventory-2-outline"
      :empty-action-label="t('items.add')"
      empty-action-to="/items/new"
      :filtered="hasActiveFilters"
      :sort-field="sortField"
      :sort-dir="sortDir"
      @clear-filters="clearFilters"
      @change-page="onChangePage"
      @change-per-page="onChangePerPage"
      @sort="onSort"
    >
      <template #cell-item="{ row }">
        <NuxtLink :to="`/items/${asProduct(row).id}`" class="group flex min-w-0 items-center gap-3" :data-cy="`item-link-${asProduct(row).id}`">
          <span class="size-11 shrink-0 overflow-hidden rounded-lg ring ring-(--color-card-border)">
            <ShopProductImage :src="asProduct(row).image_url" :alt="asProduct(row).name" :icon="categoryIcon(asProduct(row).category_id)" />
          </span>
          <span class="min-w-0">
            <span class="line-clamp-2 text-sm text-(--color-primary) group-hover:underline">{{ asProduct(row).name }}</span>
            <span class="mt-0.5 inline-flex items-center gap-1 rounded bg-(--color-light-gray-1) px-1.5 py-0.5 text-[11px] leading-none tracking-wide text-(--color-dark-gray) ring ring-(--color-light-gray-2)">
              <UIcon name="material-symbols:barcode" class="size-3" aria-hidden="true" />
              {{ asProduct(row).sku }}
            </span>
          </span>
        </NuxtLink>
      </template>

      <template #cell-priceText="{ row }">
        <span class="whitespace-nowrap">{{ asProduct(row).priceText }}</span>
        <span class="ml-1 text-xs text-(--color-gray)">{{ t('items.perUnit', { unit: asProduct(row).unit }) }}</span>
      </template>

      <template v-for="branch in branchStore.items" :key="branch.id" #[`cell-stock-${branch.id}`]="{ row }">
        <button
          type="button"
          class="inline-flex min-w-16 cursor-pointer items-center justify-between gap-1.5 rounded-lg px-2.5 py-1 text-sm tabular-nums ring transition-colors hover:ring-(--color-primary)"
          :class="stockChipClass(stockOf(asProduct(row), branch.id))"
          :aria-label="t('items.stock.adjustLabel', { name: asProduct(row).name, branch: branch.name, count: stockOf(asProduct(row), branch.id) })"
          :data-cy="`item-stock-${asProduct(row).id}-${branch.id}`"
          @click="openAdjust(asProduct(row), branch)"
        >
          {{ stockOf(asProduct(row), branch.id) === 0 ? t('items.stock.out') : number(stockOf(asProduct(row), branch.id)) }}
          <UIcon name="material-symbols:edit-outline" class="size-3.5 opacity-60" aria-hidden="true" />
        </button>
      </template>
    </TableData>

    <!-- Quick stock adjust for one branch -->
    <UModal v-model:open="adjustOpen" :title="t('items.adjust.title')" :description="adjustTarget ? `${adjustTarget.product.name} · ${adjustTarget.branch.name}` : undefined">
      <template #body>
        <Form v-if="adjustTarget" id="stock-adjust-form" @submit="saveAdjust">
          <div class="mb-4 flex items-center justify-between rounded-lg bg-(--color-light-gray-1) px-3.5 py-2.5 text-sm">
            <span class="text-(--color-gray)">{{ t('items.adjust.current') }}</span>
            <span class="font-medium tabular-nums">{{ number(stockOf(adjustTarget.product, adjustTarget.branch.id)) }} {{ adjustTarget.product.unit }}</span>
          </div>
          <InputText
            v-model="adjustQuantity"
            :label="t('items.adjust.quantity')"
            name="quantity"
            rules="required|stock_quantity"
            thousands
            size="lg"
            autofocus
            data-cy="stock-adjust-quantity"
          />
          <p class="mt-2 text-xs text-(--color-gray)">{{ t('items.adjust.hint') }}</p>
        </Form>
      </template>
      <template #footer>
        <div class="grid w-full grid-cols-2 gap-3">
          <ButtonPrimary cancel block :label="t('items.form.cancel')" :loading-auto="false" @click="adjustOpen = false" />
          <ButtonPrimary type="submit" form="stock-adjust-form" block :label="t('items.adjust.save')" :loading="adjusting" :loading-auto="false" data-cy="stock-adjust-save" />
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { GLASS_PANEL_UI } from '~/constants/ui'

// Staff: every item with its price, visibility and per-branch stock — the
// numbers the shop lets customers buy against.
const { t } = useI18n()

useHead({ title: t('items.pageTitle') })

const { currency } = useFormatter()
const { activeBadge } = useActiveStatusBadge()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const itemsStore = useItemsStore()
const branchStore = useBranchStore()
const catalogStore = useCatalogStore()

const LOW_STOCK = 10
const number = (n: number) => n.toLocaleString('en-US')

const search = useQuerySyncedRef('search', '', 400)
const categoryFilter = useQuerySyncedRef('category')
const statusFilter = useQuerySyncedRef('status')
const stockFilter = useQuerySyncedRef('stock')

const { hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [{ ref: categoryFilter }, { ref: statusFilter }, { ref: stockFilter }],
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
  stock_status: stockFilter.value !== 'all' ? stockFilter.value : undefined,
  sort: sortField.value ? `${sortDir.value === 'desc' ? '-' : ''}${SORT_FIELD_MAP[sortField.value] || sortField.value}` : 'name',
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
} = useServerListPage<ManagedProduct>(params => itemsStore.fetchList(params), buildParams, 20, { syncQuery: true })

onMounted(() => {
  fetch()
  branchStore.ensureLoaded().catch(notifyApiError)
  catalogStore.fetchCategories().catch(notifyApiError)
})
watch(search, () => refetchDebounced())
watch([categoryFilter, statusFilter, stockFilter], () => refetchFromStart())

// TableData slots hand back the row untyped; these rows are ManagedProducts.
const asProduct = (row: TableRowData) => row as unknown as ManagedProduct & { priceText: string }

const categoryName = (id: number) => catalogStore.categories.find(c => c.id === id)?.name ?? '-'
const categoryIcon = (id: number) => catalogStore.categories.find(c => c.id === id)?.icon
const stockOf = (product: ManagedProduct, branchId: number) => product.stock.find(s => s.branch_id === branchId)?.quantity ?? 0

const stockChipClass = (qty: number) => {
  if (qty === 0) return 'bg-(--color-danger-toast-bg) text-(--color-danger-text) ring-(--color-danger-toast)/40'
  if (qty <= LOW_STOCK) return 'bg-(--color-warning-bg) text-(--color-black) ring-(--color-brand-yellow)'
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
  { label: t('items.columns.item'), align: 'left', field: 'item', isSort: true },
  { label: t('items.columns.category'), align: 'left', field: 'categoryText', width: 150 },
  { label: t('items.columns.price'), align: 'right', field: 'priceText', isSort: true, width: 150 },
  ...branchStore.items.map(b => ({ label: b.name, align: 'left' as const, field: `stock-${b.id}`, width: 130 })),
  { label: t('items.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 130 },
])

// --- Stock adjust ---
const adjustOpen = ref(false)
const adjustTarget = ref<{ product: ManagedProduct, branch: Branch } | null>(null)
const adjustQuantity = ref<number | string>('')
const adjusting = ref(false)

const openAdjust = (product: ManagedProduct, branch: Branch) => {
  adjustTarget.value = { product, branch }
  adjustQuantity.value = stockOf(product, branch.id)
  adjustOpen.value = true
}

const saveAdjust = async () => {
  if (!adjustTarget.value || adjusting.value) return
  adjusting.value = true
  try {
    const { product, branch } = adjustTarget.value
    const updated = await itemsStore.setStock(product.id, branch.id, Number(String(adjustQuantity.value).replace(/,/g, '')))
    const index = rows.value.findIndex(r => r.id === updated.id)
    if (index >= 0) rows.value[index] = updated
    success(t('items.adjust.saved', { name: updated.name }))
    adjustOpen.value = false
  } catch (err) {
    notifyApiError(err)
  } finally {
    adjusting.value = false
  }
}
</script>
