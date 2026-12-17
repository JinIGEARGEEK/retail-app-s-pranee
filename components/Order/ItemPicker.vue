<template>
  <div class="flex flex-col gap-3" data-cy="item-picker">
    <!-- Chosen lines: catalog items (price and quantity editable) and
    manual ones (everything editable). -->
    <ul v-if="lines.length" class="divide-y divide-(--color-light-gray-2) rounded-lg border border-(--color-light-gray-2)" data-cy="item-picker-lines">
      <li v-for="(line, i) in lines" :key="i" class="flex flex-wrap items-end gap-x-3 gap-y-2 px-3 py-2.5" :data-cy="line.product_id ? `item-line-${line.product_id}` : `item-line-manual-${i}`">
        <div class="size-12 shrink-0 self-center overflow-hidden rounded-lg bg-(--color-light-gray-1)" :data-cy="line.product_id ? `item-image-${line.product_id}` : undefined">
          <ShopProductImage v-if="line.product_id" :src="imageOf(line.product_id)" :alt="line.name" />
        </div>
        <div class="min-w-0 flex-1 basis-48">
          <template v-if="line.product_id">
            <p class="truncate text-sm">{{ line.name }}</p>
            <p v-if="line.spec?.length" class="text-xs text-(--color-gray)" :data-cy="`item-spec-${i}`">{{ line.spec.map(r => `${r.label} ${r.value}`).join(' · ') }}</p>
            <p class="text-xs text-(--color-gray)">{{ line.unit }}<template v-if="limitOf(line.product_id) != null"> · {{ t('orders.itemPicker.available', { count: limitOf(line.product_id) }) }}</template></p>
          </template>
          <div v-else class="grid grid-cols-[1fr_5.5rem] gap-2">
            <UInput v-model="line.name" size="sm" maxlength="120" :placeholder="t('orders.itemPicker.manualName')" :color="line.name.trim() ? undefined : 'error'" :aria-label="t('orders.itemPicker.manualName')" :data-cy="`item-name-${i}`" />
            <UInput v-model="line.unit" size="sm" maxlength="20" :placeholder="t('orders.itemPicker.manualUnit')" :color="line.unit.trim() ? undefined : 'error'" :aria-label="t('orders.itemPicker.manualUnit')" :data-cy="`item-unit-${i}`" />
          </div>
        </div>
        <label class="flex flex-col gap-0.5 text-xs text-(--color-gray)">
          {{ t('orders.itemPicker.price') }}
          <UInputNumber
            :model-value="line.unit_price"
            :min="0"
            :max="9999999"
            :step="1"
            :format-options="{ minimumFractionDigits: 0, maximumFractionDigits: 2 }"
            size="sm"
            class="w-32"
            :data-cy="line.product_id ? `item-price-${line.product_id}` : `item-price-${i}`"
            @update:model-value="(v: number | undefined) => { line.unit_price = v ?? 0 }"
          />
        </label>
        <label class="flex flex-col gap-0.5 text-xs text-(--color-gray)">
          {{ t('orders.itemPicker.quantity') }}
          <UInputNumber
            :model-value="line.quantity"
            :min="1"
            :max="limitOf(line.product_id) ?? undefined"
            size="sm"
            class="w-28"
            :data-cy="line.product_id ? `item-qty-${line.product_id}` : `item-qty-${i}`"
            @update:model-value="(v: number | undefined) => { line.quantity = Math.max(1, Math.floor(v ?? 1)) }"
          />
        </label>
        <span class="w-24 pb-1.5 text-right text-sm font-medium tabular-nums">{{ currency(roundSatang(line.unit_price * line.quantity)) }}</span>
        <UButton color="error" variant="ghost" size="sm" class="mb-0.5 rounded-lg" :label="t('orders.itemPicker.remove')" :data-cy="line.product_id ? `item-remove-${line.product_id}` : `item-remove-${i}`" @click="removeAt(i)" />
      </li>
    </ul>
    <p v-else class="rounded-lg border border-dashed border-(--color-light-gray-2) py-4 text-center text-sm text-(--color-gray)" data-cy="item-picker-empty">{{ t('orders.itemPicker.empty') }}</p>

    <UButton color="primary" variant="outline" size="sm" class="self-start rounded-lg" :label="t('orders.itemPicker.addManual')" data-cy="item-add-manual" @click="addManual" />

    <!-- Add from the branch's catalog -->
    <InputText v-model="search" :placeholder="t('orders.itemPicker.search')" name="item_search" type="search" icon="material-symbols:search" size="lg" data-cy="item-picker-search" />
    <p v-if="loading" class="text-center text-sm text-(--color-gray)">{{ t('orders.itemPicker.loading') }}</p>
    <ul v-else class="max-h-56 divide-y divide-(--color-light-gray-2) overflow-y-auto rounded-lg border border-(--color-light-gray-2)" data-cy="item-picker-results">
      <li v-for="p in matches" :key="p.id" class="flex items-center gap-3 px-3 py-2">
        <div class="size-12 shrink-0 overflow-hidden rounded-lg bg-(--color-light-gray-1)">
          <ShopProductImage :src="p.image_url" :alt="p.name" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm">{{ p.name }}</p>
          <p v-if="p.kind === 'custom'" class="text-xs text-(--color-gray)">{{ p.sku }} · {{ currency(p.price) }} / {{ p.custom ? rateUnit(p.custom, p.unit) : p.unit }} · {{ t('shop.custom.badge') }}</p>
          <p v-else class="text-xs text-(--color-gray)">{{ p.sku }} · {{ currency(p.price) }} / {{ p.unit }} · {{ p.stock > 0 ? t('orders.itemPicker.inStock', { count: p.stock }) : t('orders.itemPicker.outOfStock') }}</p>
        </div>
        <UButton v-if="p.kind === 'custom'" color="primary" variant="outline" size="sm" class="rounded-lg" :label="t('shop.custom.choose')" :data-cy="`item-add-${p.id}`" @click="customTarget = p; customOpen = true" />
        <UButton v-else color="primary" variant="outline" size="sm" class="rounded-lg" :label="t('orders.itemPicker.add')" :disabled="p.stock + heldOf(p.id) <= quantityOf(p.id)" :data-cy="`item-add-${p.id}`" @click="add(p)" />
      </li>
      <li v-if="!matches.length" class="px-3 py-3 text-center text-sm text-(--color-gray)">{{ t('orders.itemPicker.noResults') }}</li>
    </ul>
    <ShopCustomizeModal v-model:open="customOpen" :product="customTarget" :confirm-label="t('orders.itemPicker.add')" @confirm="addCustom" />
  </div>
</template>

<script setup lang="ts">
// Staff → the items of an order: catalog items (priced for the customer's
// price list; price and quantity editable, quantity capped by stock) and
// manual lines typed in by hand (`product_id` 0: name, unit, price, no stock). `held` is what
// the order already holds (editing an order), which counts as available.
export interface OrderDraftLine {
  product_id: number
  sku: string
  name: string
  unit: string
  unit_price: number
  quantity: number
  // Made to order: what was picked, and the rows describing it.
  config?: LineConfig | null
  spec?: SpecRow[]
}

const props = defineProps<{ branchId: number, priceTier: PriceTier, held?: Record<number, number> }>()
const lines = defineModel<OrderDraftLine[]>({ required: true })

const { t } = useI18n()
const { currency } = useFormatter()
const catalog = useCatalogStore()
const { notifyApiError } = useApiErrorNotifier()

const products = ref<Product[]>([])
const loading = ref(false)
const search = ref('')

const load = async () => {
  loading.value = true
  try {
    products.value = await catalog.fetchProducts(props.branchId, { price_tier: props.priceTier })
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(() => [props.branchId, props.priceTier], load)

const matches = computed(() => {
  const q = search.value.trim().toLowerCase()
  return products.value.filter(p => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)).slice(0, 50)
})

const imageOf = (id: number) => products.value.find(x => x.id === id)?.image_url ?? ''
const heldOf = (id: number) => props.held?.[id] ?? 0
const quantityOf = (id: number) => lines.value.find(l => l.product_id === id && !l.config)?.quantity ?? 0
// Most that can be ordered of a product; unknown until the catalog loads.
const limitOf = (id: number) => {
  if (!id) return null
  const p = products.value.find(x => x.id === id)
  // Made to order has no stock to run out of.
  return p && p.kind !== 'custom' ? p.stock + heldOf(id) : null
}

const add = (p: Product) => {
  const existing = lines.value.find(l => l.product_id === p.id && !l.config)
  if (existing) existing.quantity++
  else lines.value = [...lines.value, { product_id: p.id, sku: p.sku, name: p.name, unit: p.unit, unit_price: p.price, quantity: 1 }]
}
// Made to order: sized in a dialog; each pick is its own line.
const customOpen = ref(false)
const customTarget = ref<Product | null>(null)
const addCustom = (config: LineConfig, quantity: number) => {
  const p = customTarget.value
  if (!p?.custom) return
  const unitPrice = customUnitPrice(p.custom, p.price, config)
  if (unitPrice == null) return
  const key = configKey(config)
  const same = lines.value.find(l => l.product_id === p.id && configKey(l.config) === key)
  if (same) same.quantity += quantity
  else lines.value = [...lines.value, { product_id: p.id, sku: p.sku, name: p.name, unit: p.unit, unit_price: unitPrice, quantity, config, spec: specRows(p.custom, config) }]
}
const addManual = () => {
  lines.value = [...lines.value, { product_id: 0, sku: '', name: '', unit: t('orders.itemPicker.defaultUnit'), unit_price: 0, quantity: 1 }]
}
const removeAt = (index: number) => {
  lines.value = lines.value.filter((_, i) => i !== index)
}
</script>
