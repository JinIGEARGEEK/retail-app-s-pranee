<template>
  <VeeForm v-slot="{ meta }" @submit="onSubmit">
    <FormStickyHeader
      :title="title"
      back-to="/items"
      :cancel-label="t('items.form.cancel')"
      :save-label="product ? t('items.form.save') : t('items.form.create')"
      :saving="saving"
      :invalid="meta.touched && !meta.valid"
      data-cy="item"
    />
    <div class="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <div class="flex min-w-0 flex-col gap-4">
        <!-- Details -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('items.form.sections.details') }}</p>
          </template>
          <div class="grid gap-4 sm:grid-cols-2">
            <InputText
              v-model="form.name"
              class="sm:col-span-2"
              :label="t('items.form.fields.name')"
              :placeholder="t('items.form.fields.namePlaceholder')"
              name="name"
              rules="required|max:120"
              size="lg"
              data-cy="item-name"
            />
            <div>
              <InputText
                v-model="form.sku"
                :label="t('items.form.fields.sku')"
                placeholder="CEM-50"
                name="sku"
                rules="required|max:30"
                size="lg"
                maxlength="30"
                data-cy="item-sku"
              />
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.form.fields.skuHint') }}</p>
            </div>
            <InputSelect
              v-model="form.category_id"
              :label="t('items.form.fields.category')"
              :options="categoryOptions"
              name="category_id"
              rules="required"
              size="lg"
              data-cy="item-category"
            />
            <InputText
              v-model="form.unit"
              :label="t('items.form.fields.unit')"
              :placeholder="t('items.form.fields.unitPlaceholder')"
              name="unit"
              rules="required|max:20"
              size="lg"
              data-cy="item-unit"
            />
            <InputTextarea
              v-model="form.description"
              class="sm:col-span-2"
              :label="t('items.form.fields.description')"
              :placeholder="t('items.form.fields.descriptionPlaceholder')"
              name="description"
              rules="max:300"
              rows="2"
              maxlength="300"
              counter
              data-cy="item-description"
            />
          </div>
        </UCard>

        <!-- Pricing -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ isCustom ? t('items.custom.pricing.heading') : t('items.form.sections.pricing') }}</p>
            <p class="text-xs text-(--color-gray)">{{ isCustom ? t('items.custom.pricing.hint') : t('items.form.fields.pricingHint') }}</p>
          </template>
          <!-- Two price lists: general, and contractor (optional, never above). -->
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <InputText
                v-model="form.price"
                :label="t('items.form.fields.price')"
                name="price"
                rules="required|positive_amount"
                thousands
                :decimals="2"
                size="lg"
                data-cy="item-price"
              >
                <template v-if="priceUnit" #trailing>
                  <span class="text-sm text-(--color-gray)">/ {{ priceUnit }}</span>
                </template>
              </InputText>
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.form.fields.priceHint') }}</p>
            </div>
            <div>
              <InputText
                v-model="form.contractor_price"
                :label="t('items.form.fields.contractorPrice')"
                :placeholder="t('items.form.fields.contractorPricePlaceholder')"
                name="contractor_price"
                :rules="isBlank(form.contractor_price) ? '' : 'positive_amount'"
                thousands
                :decimals="2"
                size="lg"
                data-cy="item-contractor-price"
              >
                <template v-if="priceUnit" #trailing>
                  <span class="text-sm text-(--color-gray)">/ {{ priceUnit }}</span>
                </template>
              </InputText>
              <p class="mt-1 text-xs" :class="contractorAbove ? 'text-(--color-danger-text)' : 'text-(--color-gray)'" data-cy="item-contractor-hint">
                {{ contractorHint }}
              </p>
            </div>
          </div>
        </UCard>

        <!-- Made to order: how it is sized, priced and optioned. -->
        <ItemCustomSpecEditor v-if="isCustom && form.custom" v-model="form.custom" :rate="toNumber(form.price)" :unit="form.unit" />

        <!-- Weight and size of one unit: what the delivery trips plan their loads with. -->
        <UCard v-if="!isCustom" data-cy="item-load-card">
          <template #header>
            <p class="font-medium">{{ t('items.form.sections.load') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('items.form.fields.loadHint') }}</p>
          </template>
          <div class="grid gap-4 sm:grid-cols-2">
            <InputText
              v-model="form.weight_kg"
              class="sm:col-span-2"
              :label="t('items.form.fields.weight')"
              :placeholder="t('items.form.fields.weightPlaceholder')"
              name="weight_kg"
              :rules="isBlank(form.weight_kg) ? '' : 'positive_amount'"
              inputmode="decimal"
              thousands
              :decimals="3"
              size="lg"
              data-cy="item-weight"
            >
              <template #trailing>
                <span class="text-sm text-(--color-gray)">{{ t('items.form.fields.kgPerUnit', { unit: form.unit || t('items.form.fields.unitFallback') }) }}</span>
              </template>
            </InputText>
            <InputText
              v-for="side in SIZE_SIDES"
              :key="side.key"
              v-model="form[side.key]"
              :label="t(`items.form.fields.${side.label}`)"
              :name="side.key"
              :rules="isBlank(form[side.key]) ? '' : 'positive_amount'"
              inputmode="decimal"
              thousands
              :decimals="2"
              size="lg"
              :data-cy="`item-${side.key.replace('_cm', '').replace('_', '-')}`"
            >
              <template #trailing>
                <span class="text-sm text-(--color-gray)">{{ t('items.form.fields.cm') }}</span>
              </template>
            </InputText>
            <div class="flex items-start justify-between gap-3 sm:col-span-2">
              <div>
                <p class="text-sm">{{ t('items.form.fields.needsCrane') }}</p>
                <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('items.form.fields.needsCraneHint') }}</p>
              </div>
              <USwitch v-model="form.needs_crane" :aria-label="t('items.form.fields.needsCrane')" data-cy="item-needs-crane" />
            </div>
          </div>
        </UCard>

        <!-- Stock per branch: one block per branch, each with its own numbers.
        Made-to-order items have none. -->
        <UCard v-if="!isCustom">
          <template #header>
            <p class="font-medium">{{ t('items.form.sections.stock') }}</p>
            <p class="text-xs text-(--color-gray)">{{ product ? t('items.form.fields.stockEditHint') : t('items.form.fields.stockHint') }}</p>
          </template>

          <!-- Editing: quantities change through the stock panel (received /
          counted, saved straight away with a note); the alert level per
          branch saves with the form. -->
          <ItemStockPanel v-if="product" :product="product" :branches="branchStore.items" @adjust="(branch, mode) => emit('adjust', branch, mode)">
            <template #settings="{ branch }">
              <div class="flex flex-wrap items-end gap-x-3 gap-y-1">
                <InputText
                  v-model="form.stock[branch.id]!.low_stock_at"
                  class="w-full sm:w-56"
                  :label="t('items.form.fields.lowStockAt')"
                  :name="`low_stock_${branch.id}`"
                  rules="required|stock_quantity"
                  thousands
                  :data-cy="`item-low-stock-${branch.id}`"
                >
                  <template v-if="form.unit" #trailing>
                    <span class="text-sm text-(--color-gray)">{{ form.unit }}</span>
                  </template>
                </InputText>
                <UButton
                  v-if="branch.id === firstBranchId && branchStore.items.length > 1"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  class="mb-1 rounded-lg"
                  icon="material-symbols:content-copy-outline"
                  :label="t('items.form.fields.applyToAll')"
                  data-cy="item-low-stock-apply-all"
                  @click="applyAlertToAll(branch.id)"
                />
              </div>
              <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.form.fields.lowStockAtHint') }}</p>
            </template>
          </ItemStockPanel>

          <!-- Creating: opening stock and alert level, branch by branch. -->
          <ul v-else class="flex flex-col gap-3">
            <li
              v-for="branch in branchStore.items"
              :key="branch.id"
              class="rounded-lg ring ring-(--color-light-gray-2)"
              :data-cy="`item-branch-stock-${branch.id}`"
            >
              <div class="flex items-center gap-2 border-b border-(--color-light-gray-2) px-4 py-2.5">
                <UIcon name="material-symbols:storefront-outline" class="size-5 text-(--color-primary)" aria-hidden="true" />
                <p class="flex-1 font-medium">{{ branch.name }}</p>
                <UBadge v-if="!branch.is_active" color="neutral" variant="outline" size="sm">{{ t('items.form.branchClosed') }}</UBadge>
              </div>
              <div v-if="form.stock[branch.id]" class="grid gap-4 p-4 sm:grid-cols-2">
                <div>
                  <InputText
                    v-model="form.stock[branch.id]!.quantity"
                    :label="t('items.form.fields.openingStock')"
                    :name="`stock_${branch.id}`"
                    rules="required|stock_quantity"
                    thousands
                    size="lg"
                    :data-cy="`item-stock-${branch.id}`"
                  >
                    <template v-if="form.unit" #trailing>
                      <span class="text-sm text-(--color-gray)">{{ form.unit }}</span>
                    </template>
                  </InputText>
                  <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.form.fields.openingStockHint') }}</p>
                </div>
                <div>
                  <InputText
                    v-model="form.stock[branch.id]!.low_stock_at"
                    :label="t('items.form.fields.lowStockAt')"
                    :name="`low_stock_${branch.id}`"
                    rules="required|stock_quantity"
                    thousands
                    size="lg"
                    :data-cy="`item-low-stock-${branch.id}`"
                  >
                    <template v-if="form.unit" #trailing>
                      <span class="text-sm text-(--color-gray)">{{ form.unit }}</span>
                    </template>
                  </InputText>
                  <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.form.fields.lowStockAtHint') }}</p>
                  <UButton
                    v-if="branch.id === firstBranchId && branchStore.items.length > 1"
                    color="neutral"
                    variant="link"
                    size="sm"
                    class="mt-1 px-0"
                    icon="material-symbols:content-copy-outline"
                    :label="t('items.form.fields.applyToAll')"
                    data-cy="item-low-stock-apply-all"
                    @click="applyAlertToAll(branch.id)"
                  />
                </div>
              </div>
            </li>
          </ul>
          <p v-if="stockError" class="mt-2 text-xs text-(--color-danger-text)">{{ stockError }}</p>
        </UCard>
      </div>

      <div class="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--sticky-top)+4.75rem)] lg:self-start">
        <!-- Photo -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('items.form.sections.photo') }}</p>
          </template>
          <ItemPhotoUpload
            v-model="photo"
            v-model:removed="removePhoto"
            :current-url="product?.image_url ?? null"
            :error="photoError"
            @update:model-value="photoError = ''"
            @invalid="photoError = $event"
          />
        </UCard>

        <!-- Visibility -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('items.form.sections.visibility') }}</p>
          </template>
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-sm">{{ t('items.form.fields.active') }}</p>
              <p class="mt-0.5 text-xs text-(--color-gray)">{{ t('items.form.fields.activeHint') }}</p>
            </div>
            <USwitch v-model="form.is_active" :aria-label="t('items.form.fields.active')" data-cy="item-active" />
          </div>
        </UCard>

      </div>
    </div>
    <div class="h-24 lg:hidden" aria-hidden="true" />
  </VeeForm>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
// Aliased: inside a file named Form.vue, <Form> would mean this component.
import { Form as VeeForm } from 'vee-validate'
import type { SubmissionContext } from 'vee-validate'
import { emptySpec, rateUnit } from '~/composables/utils/useMadeToOrder'

// Create/edit an item: details, price, stock per branch, photo and
// whether the shop shows it. Saves itself and returns to the list.
const props = defineProps<{ product?: ManagedProduct | null, title: string, kind?: 'stock' | 'custom' }>()
// Editing: Receive / Edit quantity on a branch (the page opens the modal).
const emit = defineEmits<{ adjust: [branch: Branch, mode: 'add' | 'set'] }>()

const { t } = useI18n()
const { currency } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFieldErrors = useApiFieldErrors()
const itemsStore = useItemsStore()
const branchStore = useBranchStore()
const catalogStore = useCatalogStore()

const toNumber = (value: unknown) => Number(String(value ?? '').replace(/,/g, ''))

// Made to order (สินค้าสั่งผลิต): chosen when it is created, never changed.
const isCustom = (props.product?.kind ?? props.kind) === 'custom'

const form = reactive({
  custom: (isCustom ? (props.product?.custom ? JSON.parse(JSON.stringify(props.product.custom)) : emptySpec()) : null) as MadeToOrderSpec | null,
  name: props.product?.name ?? '',
  sku: props.product?.sku ?? '',
  category_id: props.product ? String(props.product.category_id) : null as string | null,
  unit: props.product?.unit ?? '',
  description: props.product?.description ?? '',
  price: (props.product?.price ?? '') as number | string,
  contractor_price: (props.product?.contractor_price ?? '') as number | string,
  // Per unit, for delivery trips (empty = not set).
  weight_kg: (props.product?.weight_kg ?? '') as number | string,
  length_cm: (props.product?.length_cm ?? '') as number | string,
  width_cm: (props.product?.width_cm ?? '') as number | string,
  height_cm: (props.product?.height_cm ?? '') as number | string,
  needs_crane: props.product?.needs_crane ?? false,
  // Per branch: opening quantity (create only) and the alert level.
  stock: Object.fromEntries((props.product?.stock ?? []).map(s => [s.branch_id, { quantity: s.quantity, low_stock_at: s.low_stock_at }])) as Record<number, { quantity: number | string, low_stock_at: number | string }>,
  is_active: props.product?.is_active ?? true,
})
const SIZE_SIDES = [
  { key: 'length_cm', label: 'length' },
  { key: 'width_cm', label: 'width' },
  { key: 'height_cm', label: 'height' },
] as const
const photo = ref<File | null>(null)
const removePhoto = ref(false)
const photoError = ref('')
const stockError = ref('')
const saving = ref(false)

// SKUs are upper-case codes; normalise as they're typed.
watch(() => form.sku, (value) => {
  const upper = value.toUpperCase()
  if (upper !== value) form.sku = upper
})

// Contractor price: how much below the general price, live as it's typed.
const isBlank = (v: unknown) => String(v ?? '').trim() === ''
const orNull = (v: unknown) => (isBlank(v) ? null : toNumber(v))
const contractorAbove = computed(() => !isBlank(form.contractor_price) && !isBlank(form.price) && toNumber(form.contractor_price) > toNumber(form.price))
const contractorHint = computed(() => {
  if (isBlank(form.contractor_price)) return t('items.form.fields.contractorPriceEmpty')
  if (contractorAbove.value) return t('global.apiFieldError.above_price')
  const general = toNumber(form.price)
  const contractor = toNumber(form.contractor_price)
  if (!general || !contractor) return t('items.form.fields.contractorPriceHint')
  const off = general - contractor
  return off > 0
    ? t('items.form.fields.contractorSaving', { amount: currency(off), pct: Math.round((off / general) * 100) })
    : t('items.form.fields.contractorSame')
})

// What the price is "per": the item's unit, or m / m² for a sized item.
const priceUnit = computed(() => (isCustom && form.custom ? rateUnit(form.custom, form.unit) : form.unit))

const categoryOptions = computed(() => catalogStore.categories.map(c => ({ label: c.name, value: String(c.id) })))

// New items (and branches added since) start at 0, alerting at 10.
const DEFAULT_LOW_AT = 10
const fillStock = () => {
  for (const b of branchStore.items) {
    form.stock[b.id] ??= { quantity: 0, low_stock_at: DEFAULT_LOW_AT }
  }
}
const firstBranchId = computed(() => branchStore.items[0]?.id)
const applyAlertToAll = (fromBranchId: number) => {
  const value = form.stock[fromBranchId]?.low_stock_at ?? DEFAULT_LOW_AT
  for (const b of branchStore.items) {
    if (form.stock[b.id]) form.stock[b.id]!.low_stock_at = value
  }
}

const { markClean } = useUnsavedChangesGuard(() => ({ ...form, photo: photo.value?.name ?? null, removePhoto: removePhoto.value }))

onMounted(async () => {
  try {
    await Promise.all([branchStore.ensureLoaded(), catalogStore.fetchCategories()])
    fillStock()
    markClean()
  } catch (err) {
    notifyApiError(err)
  }
})

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  if (contractorAbove.value) {
    context.setErrors({ contractor_price: t('global.apiFieldError.above_price') })
    return
  }
  saving.value = true
  stockError.value = ''
  const payload: ProductSavePayload = {
    kind: isCustom ? 'custom' : 'stock',
    custom: isCustom ? form.custom : null,
    sku: form.sku.trim().toUpperCase(),
    name: form.name.trim(),
    description: form.description.trim(),
    category_id: Number(form.category_id),
    unit: form.unit.trim(),
    price: toNumber(form.price),
    contractor_price: String(form.contractor_price ?? '').trim() === '' ? null : toNumber(form.contractor_price),
    is_active: form.is_active,
    weight_kg: orNull(form.weight_kg),
    length_cm: orNull(form.length_cm),
    width_cm: orNull(form.width_cm),
    height_cm: orNull(form.height_cm),
    needs_crane: form.needs_crane,
    // Alert level per branch; the opening quantity on create only (an edit
    // never changes stock — that goes through the stock panel).
    stock: branchStore.items.map(b => ({
      branch_id: b.id,
      low_stock_at: toNumber(form.stock[b.id]?.low_stock_at),
      ...(props.product ? {} : { quantity: toNumber(form.stock[b.id]?.quantity) }),
    })),
  }
  try {
    const saved = props.product
      ? await itemsStore.update(props.product.id, payload, photo.value, removePhoto.value)
      : await itemsStore.create(payload, photo.value)
    markClean()
    success(t(props.product ? 'items.form.updated' : 'items.form.created', { name: saved.name }))
    await navigateTo('/items')
  } catch (err) {
    const fields = getApiErrorFields(err) ?? {}
    if (fields.image) photoError.value = t('items.form.photo.errors.type')
    if (Object.keys(fields).some(k => k.startsWith('custom'))) error(t('items.custom.fixErrors'))
    if (fields.stock) stockError.value = t('global.apiFieldError.invalid')
    const { image: _image, stock: _stock, ...rest } = fields
    const shown = Object.keys(rest).length ? showFieldErrors(err, context.setErrors, values) : true
    if (!shown || (!fields.image && !fields.stock && !Object.keys(rest).length)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
