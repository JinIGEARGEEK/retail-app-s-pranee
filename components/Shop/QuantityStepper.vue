<template>
  <div class="inline-flex items-center bg-white ring ring-(--color-card-border)" :class="pill ? 'rounded-full p-0.5' : 'rounded-lg'" :data-cy="dataCy">
    <UButton
      icon="material-symbols:remove"
      variant="ghost"
      color="neutral"
      :size="pill ? 'lg' : 'xs'"
      :class="pill ? 'size-10 justify-center rounded-full' : 'rounded-md'"
      :disabled="disabled || (!allowZero && modelValue <= 1)"
      :aria-label="t('shop.decrease')"
      @click="update(modelValue - 1)"
    />
    <input
      :value="modelValue"
      type="number"
      inputmode="numeric"
      min="1"
      :max="upper"
      :disabled="disabled"
      class="[appearance:textfield] self-stretch bg-transparent text-center outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      :class="[pill ? 'text-base font-medium' : 'text-sm', compact ? (pill ? 'w-11' : 'w-9') : (pill ? 'w-14' : 'w-12')]"
      :aria-label="t('shop.quantity')"
      @change="update(Number(($event.target as HTMLInputElement).value))"
    >
    <UButton
      icon="material-symbols:add"
      variant="ghost"
      color="neutral"
      :size="pill ? 'lg' : 'xs'"
      :class="pill ? 'size-10 justify-center rounded-full' : 'rounded-md'"
      :disabled="disabled || modelValue >= upper"
      :aria-label="t('shop.increase')"
      @click="update(modelValue + 1)"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  modelValue: number
  disabled?: boolean
  // In the cart, stepping below 1 means "remove the line".
  allowZero?: boolean
  dataCy?: string
  // Narrower number box, for the product card's tight row.
  compact?: boolean
  // Upper bound (e.g. the stock still available); defaults to the cart cap.
  max?: number
  // Customer app style: round ends and round − / + buttons.
  pill?: boolean
}>(), { disabled: false, allowZero: false, dataCy: undefined, compact: false, max: undefined, pill: false })

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()
const { t } = useI18n()

const upper = computed(() => Math.max(props.allowZero ? 0 : 1, Math.min(MAX_LINE_QUANTITY, props.max ?? MAX_LINE_QUANTITY)))

const update = (value: number) => {
  const qty = Math.floor(Number.isFinite(value) ? value : 1)
  emit('update:modelValue', Math.min(upper.value, Math.max(props.allowZero ? 0 : 1, qty)))
}
</script>
