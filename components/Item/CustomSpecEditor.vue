<template>
  <div class="flex flex-col gap-4" data-cy="custom-spec">
    <UCard>
      <template #header>
        <p class="font-medium">{{ t('items.custom.basis.heading') }}</p>
        <p class="text-xs text-(--color-gray)">{{ t('items.custom.basis.hint') }}</p>
      </template>
      <div class="grid gap-2 sm:grid-cols-3" role="radiogroup" :aria-label="t('items.custom.basis.heading')">
        <button
          v-for="basis in BASES"
          :key="basis"
          type="button"
          role="radio"
          :aria-checked="spec.basis === basis"
          class="cursor-pointer rounded-lg p-3 text-left ring-1 transition-colors"
          :class="spec.basis === basis ? 'bg-(--color-primary-bg) ring-2 ring-(--color-primary)' : 'bg-white ring-(--color-light-gray-2) hover:ring-(--color-primary)'"
          :data-cy="`custom-basis-${basis}`"
          @click="setBasis(basis)"
        >
          <span class="block text-sm font-medium">{{ t(`items.custom.basis.${basis}`) }}</span>
          <span class="block text-xs text-(--color-gray)">{{ t(`items.custom.basis.${basis}Hint`) }}</span>
        </button>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <p class="font-medium">{{ t('items.custom.sizes.heading') }}</p>
        <p class="text-xs text-(--color-gray)">{{ t('items.custom.sizes.hint') }}</p>
      </template>
      <ul class="flex flex-col gap-3">
        <li v-for="key in SIZE_KEYS" :key="key" class="grid items-center gap-3 sm:grid-cols-[8rem_1fr_1fr]" :data-cy="`custom-size-${key}`">
          <div class="flex items-center gap-2">
            <USwitch
              :model-value="hasSize(key)"
              :disabled="required.includes(key)"
              :aria-label="SIZE_LABEL[key]"
              :data-cy="`custom-size-on-${key}`"
              @update:model-value="toggleSize(key, !!$event)"
            />
            <span class="text-sm">{{ SIZE_LABEL[key] }}</span>
          </div>
          <template v-if="sizeOf(key)">
            <InputText
              :model-value="sizeOf(key)!.min"
              :label="t('items.custom.sizes.min')"
              :name="`custom_${key}_min`"
              rules="required|positive_amount"
              inputmode="decimal"
              size="lg"
              :data-cy="`custom-size-min-${key}`"
              @update:model-value="sizeOf(key)!.min = toNumber($event)"
            >
              <template #trailing><span class="text-sm text-(--color-gray)">{{ t('items.custom.sizes.cm') }}</span></template>
            </InputText>
            <InputText
              :model-value="sizeOf(key)!.max"
              :label="t('items.custom.sizes.max')"
              :name="`custom_${key}_max`"
              rules="required|positive_amount"
              inputmode="decimal"
              size="lg"
              :data-cy="`custom-size-max-${key}`"
              @update:model-value="sizeOf(key)!.max = toNumber($event)"
            >
              <template #trailing><span class="text-sm text-(--color-gray)">{{ t('items.custom.sizes.cm') }}</span></template>
            </InputText>
          </template>
          <p v-else class="text-sm text-(--color-gray) sm:col-span-2">{{ t('items.custom.sizes.off') }}</p>
        </li>
      </ul>
    </UCard>

    <UCard data-cy="custom-options">
      <template #header>
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="font-medium">{{ t('items.custom.options.heading') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('items.custom.options.hint') }}</p>
          </div>
          <ButtonPrimary
            v-if="spec.options.length < MAX_CUSTOM_OPTIONS"
            small
            soft
            icon="material-symbols:add"
            :label="t('items.custom.options.add')"
            :loading-auto="false"
            data-cy="custom-option-add"
            @click="addOption"
          />
        </div>
      </template>
      <p v-if="!spec.options.length" class="text-sm text-(--color-gray)" data-cy="custom-options-empty">{{ t('items.custom.options.empty') }}</p>
      <ul v-else class="flex flex-col gap-4">
        <li v-for="(option, oi) in spec.options" :key="option.id" class="rounded-xl border border-(--ui-border) p-4" :data-cy="`custom-option-${oi}`">
          <div class="grid items-start gap-3 sm:grid-cols-[1fr_auto_auto]">
            <InputText
              v-model="option.name"
              :label="t('items.custom.options.name')"
              :placeholder="t('items.custom.options.namePlaceholder')"
              :name="`custom_option_${oi}_name`"
              rules="required|max:40"
              size="lg"
              :data-cy="`custom-option-name-${oi}`"
            />
            <div class="flex items-center gap-2 sm:mt-7">
              <USwitch v-model="option.required" :aria-label="t('items.custom.options.required')" :data-cy="`custom-option-required-${oi}`" />
              <span class="text-sm">{{ t('items.custom.options.required') }}</span>
            </div>
            <UButton
              color="error"
              variant="outline"
              class="rounded-lg sm:mt-7"
              icon="material-symbols:delete-outline"
              :aria-label="t('items.custom.options.remove', { name: option.name || t('items.custom.unnamed') })"
              :data-cy="`custom-option-remove-${oi}`"
              @click="askRemove({ option: oi, choice: null })"
            />
          </div>

          <p class="mt-3 mb-1 text-sm">{{ t('items.custom.choices.heading') }}</p>
          <ul class="flex flex-col gap-2">
            <li v-for="(choice, ci) in option.choices" :key="choice.id" class="grid items-start gap-3 sm:grid-cols-[1fr_9rem_auto_auto]" :data-cy="`custom-choice-${oi}-${ci}`">
              <InputText
                v-model="choice.label"
                :label="ci === 0 ? t('items.custom.choices.label') : undefined"
                :aria-label="t('items.custom.choices.label')"
                :placeholder="t('items.custom.choices.labelPlaceholder')"
                :name="`custom_choice_${oi}_${ci}_label`"
                rules="required|max:40"
                size="lg"
                :data-cy="`custom-choice-label-${oi}-${ci}`"
              />
              <InputText
                :model-value="choice.add"
                :label="ci === 0 ? t('items.custom.choices.add') : undefined"
                :aria-label="t('items.custom.choices.add')"
                :name="`custom_choice_${oi}_${ci}_add`"
                inputmode="decimal"
                thousands
                :decimals="2"
                size="lg"
                :data-cy="`custom-choice-add-${oi}-${ci}`"
                @update:model-value="choice.add = toNumber($event)"
              />
              <div class="flex items-center gap-2" :class="ci === 0 ? 'sm:mt-7' : ''">
                <USwitch v-if="spec.basis !== 'each'" v-model="choice.per_basis" :aria-label="t('items.custom.choices.perBasis', { unit: BASIS_UNIT[spec.basis] })" :data-cy="`custom-choice-per-${oi}-${ci}`" />
                <span v-if="spec.basis !== 'each'" class="text-sm">{{ t('items.custom.choices.perBasis', { unit: BASIS_UNIT[spec.basis] }) }}</span>
              </div>
              <UButton
                color="neutral"
                variant="outline"
                class="rounded-lg"
                :class="ci === 0 ? 'sm:mt-7' : ''"
                icon="material-symbols:close"
                :disabled="option.choices.length < 2"
                :aria-label="t('items.custom.choices.remove', { name: choice.label || t('items.custom.unnamed') })"
                :data-cy="`custom-choice-remove-${oi}-${ci}`"
                @click="askRemove({ option: oi, choice: ci })"
              />
            </li>
          </ul>
          <ButtonPrimary
            v-if="option.choices.length < MAX_CUSTOM_CHOICES"
            class="mt-3"
            small
            soft
            icon="material-symbols:add"
            :label="t('items.custom.choices.addChoice')"
            :loading-auto="false"
            :data-cy="`custom-choice-add-btn-${oi}`"
            @click="addChoice(option)"
          />
        </li>
      </ul>
    </UCard>

    <UCard>
      <template #header>
        <p class="font-medium">{{ t('items.custom.lead.heading') }}</p>
      </template>
      <InputText
        :model-value="spec.lead_days ?? ''"
        :label="t('items.custom.lead.label')"
        :placeholder="t('items.custom.lead.placeholder')"
        name="custom_lead_days"
        inputmode="numeric"
        size="lg"
        class="max-w-xs"
        data-cy="custom-lead-days"
        @update:model-value="spec.lead_days = String($event).trim() === '' ? null : toNumber($event)"
      >
        <template #trailing><span class="text-sm text-(--color-gray)">{{ t('items.custom.lead.days') }}</span></template>
      </InputText>
    </UCard>

    <!-- Try it: what a customer will see, priced with the rate typed above. -->
    <UCard data-cy="custom-try">
      <template #header>
        <p class="font-medium">{{ t('items.custom.try.heading') }}</p>
        <p class="text-xs text-(--color-gray)">{{ t('items.custom.try.hint') }}</p>
      </template>
      <ShopCustomizeForm :key="tryKey" v-model="tryConfig" :spec="spec" :rate="rate" :unit="unit || t('items.form.fields.unitFallback')" />
    </UCard>

    <ConfirmDeleteModal v-model:open="removeOpen" :name="removeName" @confirm="confirmRemove" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { BASIS_UNIT, MAX_CUSTOM_CHOICES, MAX_CUSTOM_OPTIONS, SIZE_KEYS, SIZE_LABEL, requiredSizes } from '~/composables/utils/useMadeToOrder'

// Setup of a made-to-order item: what the price follows (per piece, metre or
// m²), which sizes are asked and within what range, and the options with
// what each choice adds. Nothing is saved until the item form is.
defineProps<{ rate: number, unit: string }>()
const spec = defineModel<MadeToOrderSpec>({ required: true })

const { t } = useI18n()
const BASES: CustomBasis[] = ['area', 'length', 'each']
const toNumber = (v: unknown) => Number(String(v ?? '').replace(/,/g, '')) || 0

const required = computed(() => requiredSizes(spec.value.basis))
const sizeOf = (key: CustomSizeKey) => spec.value.sizes.find(s => s.key === key)
const hasSize = (key: CustomSizeKey) => !!sizeOf(key)
const toggleSize = (key: CustomSizeKey, on: boolean) => {
  if (on && !hasSize(key)) spec.value.sizes.push({ key, min: 10, max: 300 })
  else if (!on) spec.value.sizes = spec.value.sizes.filter(s => s.key !== key)
  spec.value.sizes.sort((a, b) => SIZE_KEYS.indexOf(a.key) - SIZE_KEYS.indexOf(b.key))
}
// Changing what the price follows keeps the sizes it needs.
const setBasis = (basis: CustomBasis) => {
  spec.value.basis = basis
  for (const key of requiredSizes(basis)) if (!hasSize(key)) toggleSize(key, true)
}

const nextId = (list: { id: number }[]) => Math.max(0, ...list.map(x => x.id)) + 1
const addOption = () => {
  spec.value.options.push({ id: nextId(spec.value.options), name: '', required: false, choices: [{ id: 1, label: '', add: 0, per_basis: spec.value.basis !== 'each' }] })
}
const addChoice = (option: CustomOption) => {
  option.choices.push({ id: nextId(option.choices), label: '', add: 0, per_basis: spec.value.basis !== 'each' })
}

// Removing an option or a choice asks first.
const { open: removeOpen, targetName: removeName, request: askRemove, confirm: confirmRemove } = useConfirmRemove<{ option: number, choice: number | null }>({
  remove: ({ option, choice }) => {
    if (choice == null) spec.value.options.splice(option, 1)
    else spec.value.options[option]?.choices.splice(choice, 1)
  },
  name: ({ option, choice }) => {
    const o = spec.value.options[option]
    return (choice == null ? o?.name : o?.choices[choice]?.label) || t('items.custom.unnamed')
  },
})

// The preview restarts when the setup changes shape, so a stale pick never lingers.
const tryConfig = ref<LineConfig>({ sizes: {}, options: {} })
const tryKey = computed(() => JSON.stringify([spec.value.basis, spec.value.sizes.map(s => s.key), spec.value.options.map(o => [o.id, o.choices.map(c => c.id)])]))
watch(tryKey, () => { tryConfig.value = { sizes: {}, options: {} } })
</script>
