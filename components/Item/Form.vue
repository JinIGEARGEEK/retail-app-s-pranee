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
            <p class="font-medium">{{ t('items.form.sections.pricing') }}</p>
          </template>
          <InputText
            v-model="form.price"
            class="sm:max-w-xs"
            :label="t('items.form.fields.price')"
            name="price"
            rules="required|positive_amount"
            thousands
            :decimals="2"
            size="lg"
            data-cy="item-price"
          />
        </UCard>

        <!-- Stock per branch -->
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('items.form.sections.stock') }}</p>
            <p class="text-xs text-(--color-gray)">{{ product ? t('items.form.fields.stockEditHint') : t('items.form.fields.stockHint') }}</p>
          </template>
          <!-- Editing: stock changes through the stock panel (received / counted,
          saved straight away with a note), never by retyping numbers here. -->
          <slot v-if="product" name="stock" />
          <div v-else class="grid gap-4 sm:grid-cols-2">
            <InputText
              v-for="branch in branchStore.items"
              :key="branch.id"
              v-model="form.stock[branch.id]"
              :label="form.unit ? `${branch.name} (${form.unit})` : branch.name"
              :name="`stock_${branch.id}`"
              rules="required|stock_quantity"
              thousands
              size="lg"
              :data-cy="`item-stock-${branch.id}`"
            />
          </div>
          <p v-if="stockError && !product" class="mt-2 text-xs text-(--color-danger-text)">{{ stockError }}</p>
          <div class="mt-4 border-t border-(--color-light-gray-2) pt-4 sm:max-w-[calc(50%-0.5rem)]">
            <InputText
              v-model="form.low_stock_at"
              :label="t('items.form.fields.lowStockAt')"
              name="low_stock_at"
              rules="required|stock_quantity"
              thousands
              size="lg"
              data-cy="item-low-stock-at"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('items.form.fields.lowStockAtHint') }}</p>
          </div>
        </UCard>
      </div>

      <div class="flex flex-col gap-4 lg:sticky lg:top-[calc(var(--layout-header-height)+5rem)] lg:self-start">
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

// Create/edit an item: details, price, stock per branch, photo and
// whether the shop shows it. Saves itself and returns to the list.
const props = defineProps<{ product?: ManagedProduct | null, title: string }>()

const { t } = useI18n()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFieldErrors = useApiFieldErrors()
const itemsStore = useItemsStore()
const branchStore = useBranchStore()
const catalogStore = useCatalogStore()

const toNumber = (value: unknown) => Number(String(value ?? '').replace(/,/g, ''))

const form = reactive({
  name: props.product?.name ?? '',
  sku: props.product?.sku ?? '',
  category_id: props.product ? String(props.product.category_id) : null as string | null,
  unit: props.product?.unit ?? '',
  description: props.product?.description ?? '',
  price: (props.product?.price ?? '') as number | string,
  stock: Object.fromEntries((props.product?.stock ?? []).map(s => [s.branch_id, s.quantity])) as Record<number, number | string>,
  is_active: props.product?.is_active ?? true,
  low_stock_at: (props.product?.low_stock_at ?? 10) as number | string,
})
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

const categoryOptions = computed(() => catalogStore.categories.map(c => ({ label: c.name, value: String(c.id) })))

// New items start at 0 in every branch.
const fillStock = () => {
  for (const b of branchStore.items) {
    if (form.stock[b.id] === undefined) form.stock[b.id] = 0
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
  saving.value = true
  stockError.value = ''
  const payload: ProductSavePayload = {
    sku: form.sku.trim().toUpperCase(),
    name: form.name.trim(),
    description: form.description.trim(),
    category_id: Number(form.category_id),
    unit: form.unit.trim(),
    price: toNumber(form.price),
    is_active: form.is_active,
    low_stock_at: toNumber(form.low_stock_at),
    // Opening stock on create only; an edit leaves stock alone.
    ...(props.product ? {} : { stock: branchStore.items.map(b => ({ branch_id: b.id, quantity: toNumber(form.stock[b.id]) })) }),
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
    if (fields.stock) stockError.value = t('global.apiFieldError.invalid')
    const { image: _image, stock: _stock, ...rest } = fields
    const shown = Object.keys(rest).length ? showFieldErrors(err, context.setErrors, values) : true
    if (!shown || (!fields.image && !fields.stock && !Object.keys(rest).length)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
