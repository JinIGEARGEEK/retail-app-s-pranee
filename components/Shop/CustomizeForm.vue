<template>
  <div class="flex flex-col gap-4" data-cy="customize-form">
    <!-- Sizes the customer types in (cm). -->
    <div v-if="spec.sizes.length" class="grid gap-3 sm:grid-cols-2">
      <label v-for="size in spec.sizes" :key="size.key" class="flex flex-col gap-1.5">
        <span class="text-sm text-(--color-brand-ink)">{{ SIZE_LABEL[size.key] }} ({{ t('shop.custom.cm') }})</span>
        <UInput
          :model-value="sizeText[size.key] ?? ''"
          inputmode="decimal"
          size="xl"
          class="w-full"
          :placeholder="`${size.min}-${size.max}`"
          :aria-invalid="sizeBad(size) || undefined"
          :data-cy="`customize-size-${size.key}`"
          @update:model-value="setSize(size.key, String($event))"
        >
          <template #trailing><span class="text-sm text-(--color-gray)">{{ t('shop.custom.cm') }}</span></template>
        </UInput>
        <span class="text-xs" :class="sizeBad(size) ? 'text-(--color-danger-text)' : 'text-(--color-gray)'">{{ t('shop.custom.sizeRange', { min: size.min, max: size.max }) }}</span>
      </label>
    </div>

    <!-- Choices: big buttons, one picked per option. -->
    <fieldset v-for="option in spec.options" :key="option.id" class="flex flex-col gap-2" :data-cy="`customize-option-${option.id}`">
      <legend class="mb-2 text-sm text-(--color-brand-ink)">
        {{ option.name }}
        <span v-if="!option.required" class="text-(--color-gray)">({{ t('shop.custom.optional') }})</span>
      </legend>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="choice in option.choices"
          :key="choice.id"
          type="button"
          class="min-h-11 cursor-pointer rounded-full px-4 py-2 text-left text-sm ring-1 transition-colors"
          :class="model.options[option.id] === choice.id ? 'bg-(--color-primary) text-white ring-(--color-primary)' : 'bg-white text-(--color-brand-ink) ring-(--color-light-gray-2) hover:ring-(--color-primary)'"
          :aria-pressed="model.options[option.id] === choice.id"
          :data-cy="`customize-choice-${option.id}-${choice.id}`"
          @click="pick(option, choice)"
        >
          {{ choice.label }}
          <span v-if="choice.add > 0" class="text-xs opacity-80">+{{ currency(choice.add) }}{{ choice.per_basis && spec.basis !== 'each' ? ` / ${BASIS_UNIT[spec.basis]}` : '' }}</span>
        </button>
      </div>
    </fieldset>

    <!-- The price of one piece for this pick. -->
    <div class="rounded-2xl bg-(--color-primary-bg) p-4" data-cy="customize-price-box">
      <p v-if="price != null" class="flex flex-wrap items-baseline justify-between gap-2">
        <span class="text-sm text-(--color-gray)">{{ t('shop.custom.pricePerPiece', { unit }) }}</span>
        <span class="text-xl font-medium text-(--color-brand-ink)" data-cy="customize-price">{{ currency(price) }}</span>
      </p>
      <p v-else class="text-sm text-(--color-gray)" data-cy="customize-price-hint">{{ t('shop.custom.fillIn') }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { BASIS_UNIT, SIZE_LABEL, configProblem, customUnitPrice } from '~/composables/utils/useMadeToOrder'

// The questions of a made-to-order item: its sizes and options, with the
// price of one piece worked out as they are answered. Used in the shop's
// dialog, the staff order form and the item form's "try it" preview.
const props = defineProps<{ spec: MadeToOrderSpec, rate: number, unit: string }>()
const model = defineModel<LineConfig>({ required: true })

const { t } = useI18n()
const { currency } = useFormatter()

// What is typed (text), kept apart from the numbers in the model.
const sizeText = reactive<Record<string, string>>(Object.fromEntries(Object.entries(model.value.sizes).map(([k, v]) => [k, String(v)])))
const setSize = (key: CustomSizeKey, text: string) => {
  sizeText[key] = text
  const n = Number(text.replace(/,/g, ''))
  const sizes = Object.fromEntries(Object.entries(model.value.sizes).filter(([k]) => k !== key)) as LineConfig['sizes']
  if (text.trim() !== '' && Number.isFinite(n)) sizes[key] = n
  model.value = { ...model.value, sizes }
}
const sizeBad = (size: CustomSize) => {
  const value = model.value.sizes[size.key]
  return value != null && (value < size.min || value > size.max)
}
const pick = (option: CustomOption, choice: CustomChoice) => {
  // An optional choice can be taken back by pressing it again.
  const takeBack = model.value.options[option.id] === choice.id && !option.required
  const options = Object.fromEntries(Object.entries(model.value.options).filter(([id]) => Number(id) !== option.id)) as LineConfig['options']
  if (!takeBack) options[option.id] = choice.id
  model.value = { ...model.value, options }
}

const price = computed(() => (configProblem(props.spec, model.value) ? null : customUnitPrice(props.spec, props.rate, model.value)))
</script>
