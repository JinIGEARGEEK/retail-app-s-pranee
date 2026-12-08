<template>
  <div>
    <div class="flex flex-wrap items-center gap-3 border-b border-(--color-light-gray-2) px-4 py-3">
      <UInput
        v-model="search"
        class="min-w-48 flex-1"
        type="search"
        icon="material-symbols:search"
        :placeholder="t('customers.insights.products.search')"
        :aria-label="t('customers.insights.products.search')"
        data-cy="customer-products-search"
      />
      <UButton
        color="primary"
        variant="outline"
        class="rounded-lg"
        icon="material-symbols:download"
        :label="t('customers.insights.products.export')"
        :disabled="!products.length"
        data-cy="customer-products-export"
        @click="exportCsv"
      />
    </div>

    <p v-if="!products.length" class="px-4 py-10 text-center text-sm text-(--color-gray)">{{ t('customers.insights.products.empty') }}</p>
    <p v-else-if="!sorted.length" class="px-4 py-10 text-center text-sm text-(--color-gray)">{{ t('customers.insights.products.noMatch') }}</p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[760px] text-sm" data-cy="customer-products-table">
        <thead>
          <tr class="border-b border-(--color-light-gray-2) text-xs text-(--color-gray)">
            <th class="w-8 py-2 pl-4 text-left font-normal">#</th>
            <th class="px-2 py-2 text-left font-normal">{{ t('customers.insights.products.item') }}</th>
            <th v-for="col in COLUMNS" :key="col" class="px-2 py-2 font-normal last:pr-4" :class="col === 'sales' ? 'w-52 text-left' : 'text-right'" :aria-sort="sortKey === col ? (sortDir === 1 ? 'ascending' : 'descending') : 'none'">
              <button
                type="button"
                class="inline-flex cursor-pointer items-center gap-0.5 rounded-sm hover:text-(--color-black)"
                :class="sortKey === col ? 'text-(--color-black)' : ''"
                :data-cy="`customer-products-sort-${col}`"
                @click="sortBy(col)"
              >
                {{ t(`customers.insights.products.columns.${col}`) }}
                <UIcon :name="sortKey !== col ? 'material-symbols:unfold-more' : sortDir === 1 ? 'material-symbols:arrow-upward' : 'material-symbols:arrow-downward'" class="size-3.5" aria-hidden="true" />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in visible" :key="p.product_id" class="border-b border-(--color-light-gray-1) last:border-0" :data-cy="`customer-product-${p.product_id}`">
            <td class="py-2.5 pl-4 text-xs text-(--color-gray) tabular-nums">{{ i + 1 }}</td>
            <td class="max-w-64 px-2 py-2.5">
              <NuxtLink :to="`/items/${p.product_id}`" class="block truncate text-(--color-primary) hover:underline">{{ p.name }}</NuxtLink>
              <span class="block truncate text-xs text-(--color-gray)">{{ p.sku }}<template v-if="p.category_name"> · {{ p.category_name }}</template></span>
            </td>
            <td class="px-2 py-2.5">
              <div class="flex items-baseline justify-between gap-2">
                <span class="font-medium tabular-nums">{{ currency(p.sales) }}</span>
                <span class="text-xs text-(--color-gray) tabular-nums">{{ p.share }}%</span>
              </div>
              <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
                <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${(p.sales / topSales) * 100}%` }" />
              </div>
            </td>
            <td class="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">{{ numberFormat(p.quantity) }} <span class="text-xs text-(--color-gray)">{{ p.unit }}</span></td>
            <td class="px-2 py-2.5 text-right tabular-nums">{{ numberFormat(p.orders) }}</td>
            <td class="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">{{ p.every_days == null ? '-' : t('customers.insights.products.every', { n: Math.max(1, Math.round(p.every_days)) }, Math.max(1, Math.round(p.every_days))) }}</td>
            <td class="px-2 py-2.5 text-right whitespace-nowrap">
              <span class="inline-flex items-center gap-0.5 text-xs" :class="change(p).tone">
                <UIcon :name="change(p).icon" class="size-4" aria-hidden="true" />
                {{ change(p).text }}
              </span>
            </td>
            <td class="py-2.5 pr-4 pl-2 text-right whitespace-nowrap tabular-nums">{{ dateFormat(p.last_bought_at) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="sorted.length > PAGE" class="border-t border-(--color-light-gray-2) p-3 text-center">
      <UButton
        color="primary"
        variant="ghost"
        class="rounded-lg"
        :label="showAll ? t('customers.insights.products.showLess') : t('customers.insights.products.showAll', { count: sorted.length })"
        data-cy="customer-products-more"
        @click="() => { showAll = !showAll }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
// Every item a customer bought in the period: amount and share, quantity,
// how many orders had it, how often they rebuy it, change against the period
// before and when they last bought it. Sort by any figure, search, export.
const props = defineProps<{
  products: CustomerInsightProduct[]
  fileName: string
}>()

const { t } = useI18n()
const { currency, numberFormat, dateFormat } = useFormatter()

const COLUMNS = ['sales', 'quantity', 'orders', 'every_days', 'change', 'last_bought_at'] as const
type SortKey = typeof COLUMNS[number]
const PAGE = 10

const search = ref('')
const sortKey = ref<SortKey>('sales')
const sortDir = ref<1 | -1>(-1)
const showAll = ref(false)

const sortBy = (col: SortKey) => {
  if (sortKey.value === col) sortDir.value = sortDir.value === 1 ? -1 : 1
  else {
    sortKey.value = col
    // "Buys every" reads best shortest first; everything else biggest/newest first.
    sortDir.value = col === 'every_days' ? 1 : -1
  }
}

const changePct = (p: CustomerInsightProduct) => (p.previous_sales ? ((p.sales - p.previous_sales) / p.previous_sales) * 100 : null)
const sortValue = (p: CustomerInsightProduct, key: SortKey): number | string | null => {
  if (key === 'change') return changePct(p) ?? Number.POSITIVE_INFINITY
  return p[key]
}

const sorted = computed(() => {
  const q = search.value.trim().toLowerCase()
  return props.products
    .filter(p => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.category_name.toLowerCase().includes(q))
    .slice()
    .sort((a, b) => {
      const x = sortValue(a, sortKey.value)
      const y = sortValue(b, sortKey.value)
      // Missing values (never rebought) sit at the end either way.
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
      return (x < y ? -1 : x > y ? 1 : 0) * sortDir.value || b.sales - a.sales
    })
})
const visible = computed(() => (showAll.value ? sorted.value : sorted.value.slice(0, PAGE)))
const topSales = computed(() => Math.max(1, ...props.products.map(p => p.sales)))

// Arrow + words, never colour alone.
const change = (p: CustomerInsightProduct) => {
  const pct = changePct(p)
  if (pct == null) return { icon: 'material-symbols:add-circle-outline', tone: 'text-(--color-primary)', text: t('customers.insights.products.new') }
  const r = Math.round(pct)
  if (r === 0) return { icon: 'material-symbols:trending-flat', tone: 'text-(--color-gray)', text: '0%' }
  return r > 0
    ? { icon: 'material-symbols:trending-up', tone: 'text-(--color-success-text)', text: `+${r}%` }
    : { icon: 'material-symbols:trending-down', tone: 'text-(--color-danger-text)', text: `${r}%` }
}

const BOM = String.fromCharCode(0xFEFF)

// Client-side CSV of the whole (filtered, sorted) list; BOM so Excel reads Thai.
const exportCsv = () => {
  const cell = (v: string | number | null) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = ['sku', 'name', 'category', 'unit', 'quantity', 'sales', 'share_pct', 'orders', 'every_days', 'previous_sales', 'last_bought_at']
  const rows = sorted.value.map(p => [p.sku, p.name, p.category_name, p.unit, p.quantity, p.sales, p.share, p.orders, p.every_days, p.previous_sales, p.last_bought_at])
  const csv = [header, ...rows].map(r => r.map(cell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([`${BOM}${csv}`], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = props.fileName
  a.click()
  URL.revokeObjectURL(url)
}
</script>
