<template>
  <UModal v-model:open="open" :title="t('items.adjust.title')" :description="product && branch ? `${product.name} · ${branch.name}` : undefined">
    <template #body>
      <Form v-if="product && branch" id="stock-adjust-form" @submit="save">
        <div class="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-(--color-light-gray-1) p-1" role="radiogroup" :aria-label="t('items.adjust.title')">
          <button
            v-for="m in modes"
            :key="m.value"
            type="button"
            role="radio"
            :aria-checked="mode === m.value"
            class="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm transition-colors"
            :class="mode === m.value ? 'bg-white text-(--color-primary) shadow-sm' : 'text-(--color-dark-gray) hover:text-(--color-black)'"
            :data-cy="`stock-adjust-mode-${m.value}`"
            @click="setMode(m.value)"
          >
            <UIcon :name="m.icon" class="size-4" />
            {{ m.label }}
          </button>
        </div>

        <div class="mb-4 grid grid-cols-2 gap-2 text-sm">
          <div class="rounded-lg bg-(--color-light-gray-1) px-3.5 py-2.5">
            <p class="text-xs text-(--color-gray)">{{ t('items.adjust.current') }}</p>
            <p class="font-medium tabular-nums">{{ number(current) }} {{ product.unit }}</p>
          </div>
          <div class="rounded-lg bg-(--color-primary-bg) px-3.5 py-2.5">
            <p class="text-xs text-(--color-gray)">{{ t('items.adjust.after') }}</p>
            <p class="font-medium text-(--color-primary) tabular-nums" data-cy="stock-adjust-after">{{ after === null ? '–' : `${number(after)} ${product.unit}` }}</p>
          </div>
        </div>

        <InputText
          :key="mode"
          v-model="quantity"
          :label="mode === 'add' ? t('items.adjust.receiveQuantity') : t('items.adjust.countQuantity')"
          name="quantity"
          :rules="mode === 'add' ? 'required|stock_quantity|positive_amount' : 'required|stock_quantity'"
          thousands
          size="lg"
          autofocus
          data-cy="stock-adjust-quantity"
        />
        <p class="mt-1 mb-4 text-xs text-(--color-gray)">{{ mode === 'add' ? t('items.adjust.receiveHint') : t('items.adjust.countHint') }}</p>
        <InputText
          v-model="note"
          :label="t('items.adjust.note')"
          :placeholder="t('items.adjust.notePlaceholder')"
          name="note"
          rules="max:200"
          maxlength="200"
          data-cy="stock-adjust-note"
        />
      </Form>
    </template>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-3">
        <ButtonPrimary cancel block :label="t('items.form.cancel')" :loading-auto="false" @click="open = false" />
        <ButtonPrimary type="submit" form="stock-adjust-form" block :label="t('items.adjust.save')" :loading="saving" :loading-auto="false" data-cy="stock-adjust-save" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
// One branch's stock: "goods received" adds, "stock count" replaces. Both
// land in the item's stock history with the note.
const props = withDefaults(defineProps<{ product: ManagedProduct | null, branch: Branch | null, initialMode?: 'add' | 'set' }>(), { initialMode: 'add' })
const emit = defineEmits<{ saved: [product: ManagedProduct] }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const itemsStore = useItemsStore()

const mode = ref<'add' | 'set'>('add')
const quantity = ref<number | string>('')
const note = ref('')
const saving = ref(false)

const modes = computed(() => [
  { value: 'add' as const, label: t('items.adjust.modes.receive'), icon: 'material-symbols:local-shipping-outline' },
  { value: 'set' as const, label: t('items.adjust.modes.count'), icon: 'material-symbols:fact-check-outline' },
])

const number = (n: number) => n.toLocaleString('en-US')
const current = computed(() => props.product?.stock.find(s => s.branch_id === props.branch?.id)?.quantity ?? 0)
const parsed = computed(() => {
  const text = String(quantity.value ?? '').replace(/,/g, '').trim()
  return /^\d+$/.test(text) ? Number(text) : null
})
const after = computed(() => (parsed.value === null ? null : mode.value === 'add' ? current.value + parsed.value : parsed.value))

const setMode = (value: 'add' | 'set') => {
  mode.value = value
  quantity.value = value === 'set' ? current.value : ''
}

watch(open, (value) => {
  if (!value) return
  note.value = ''
  setMode(props.initialMode)
})

const save = async () => {
  if (!props.product || !props.branch || saving.value || parsed.value === null) return
  saving.value = true
  try {
    const updated = await itemsStore.adjustStock(props.product.id, {
      branch_id: props.branch.id,
      mode: mode.value,
      quantity: parsed.value,
      note: note.value.trim(),
    })
    success(t('items.adjust.saved', { name: updated.name }))
    emit('saved', updated)
    open.value = false
  } catch (err) {
    notifyApiError(err)
  } finally {
    saving.value = false
  }
}
</script>
