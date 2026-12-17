<template>
  <UCard data-cy="branch-approval-rules">
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="font-medium">{{ t('branches.manage.form.approval.rules.heading') }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('branches.manage.form.approval.rules.hint') }}</p>
        </div>
        <ButtonPrimary
          v-if="rules.length < MAX_APPROVAL_RULES"
          small
          soft
          icon="material-symbols:add"
          :label="t('branches.manage.form.approval.rules.add')"
          :loading-auto="false"
          data-cy="branch-rule-add"
          @click="add"
        />
      </div>
    </template>

    <p v-if="!rules.length" class="text-sm text-(--color-gray)" data-cy="branch-rule-empty">{{ t('branches.manage.form.approval.rules.empty') }}</p>
    <ul v-else class="flex flex-col gap-3">
      <li
        v-for="(rule, index) in rules"
        :key="rule.id"
        class="grid gap-4 rounded-xl border border-(--ui-border) p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_10rem_auto] md:items-start"
        :data-cy="`branch-rule-${index}`"
      >
        <InputText
          v-model="rule.name"
          :label="t('branches.manage.form.approval.rules.name')"
          :placeholder="t('branches.manage.form.approval.rules.namePlaceholder')"
          :name="`approval.item_rules.${index}.name`"
          rules="required|max:60"
          size="lg"
          :data-cy="`branch-rule-name-${index}`"
        />
        <div>
          <p class="mb-1 text-sm">{{ t('branches.manage.form.approval.rules.items') }}</p>
          <USelectMenu
            v-model="rule.product_ids"
            :items="catalog"
            value-key="value"
            multiple
            :placeholder="t('branches.manage.form.approval.rules.itemsPlaceholder')"
            :search-input="{ placeholder: t('branches.manage.form.approval.rules.search') }"
            class="w-full"
            size="lg"
            :data-cy="`branch-rule-items-${index}`"
          >
            <template #default="{ modelValue }">
              <span v-if="!modelValue?.length" class="truncate text-(--color-gray)">{{ t('branches.manage.form.approval.rules.itemsPlaceholder') }}</span>
              <span v-else class="flex flex-wrap gap-1">
                <UBadge v-for="id in modelValue" :key="id" color="neutral" variant="subtle" size="sm" class="rounded-lg">{{ itemName(id) }}</UBadge>
              </span>
            </template>
          </USelectMenu>
          <p v-if="!rule.product_ids.length" class="mt-1 text-sm text-(--color-danger-text)" role="alert" :data-cy="`branch-rule-items-error-${index}`">{{ t('branches.manage.form.approval.rules.itemsRequired') }}</p>
        </div>
        <InputText
          v-model="rule.min_quantity"
          :label="t('branches.manage.form.approval.rules.quantity')"
          :placeholder="t('branches.manage.form.approval.rules.quantityPlaceholder')"
          :name="`approval.item_rules.${index}.min_quantity`"
          rules="required|stock_quantity|min_value:1"
          inputmode="numeric"
          size="lg"
          :data-cy="`branch-rule-quantity-${index}`"
        />
        <UButton
          color="error"
          variant="outline"
          class="rounded-lg md:mt-6"
          icon="material-symbols:delete-outline"
          :aria-label="t('branches.manage.form.approval.rules.remove', { name: rule.name || t('branches.manage.form.approval.rules.unnamed') })"
          :data-cy="`branch-rule-remove-${index}`"
          @click="emit('remove', index)"
        />
      </li>
    </ul>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MAX_APPROVAL_RULES } from '~/composables/utils/useOrderApproval'

// Item rules of the special-orders tab: "these items, together, reach this
// quantity" (e.g. rebar of every size, 1,000 pieces). Nothing is saved until
// the branch form is.
export interface RuleForm {
  id: number
  name: string
  product_ids: number[]
  min_quantity: number | string
}

const rules = defineModel<RuleForm[]>({ required: true })
const emit = defineEmits<{ remove: [index: number] }>()

const { t } = useI18n()
const itemsStore = useItemsStore()

const catalog = ref<{ value: number, label: string }[]>([])
const itemName = (id: number) => catalog.value.find(i => i.value === id)?.label ?? `#${id}`
const loadItems = async () => {
  try {
    const { items } = await itemsStore.fetchList({ per_page: 200, sort: 'name' })
    catalog.value = items.map(i => ({ value: i.id, label: `${i.name} (${i.unit})` }))
  }
  catch {
    catalog.value = []
  }
}
onMounted(loadItems)

const add = () => {
  rules.value = [...rules.value, { id: Math.max(0, ...rules.value.map(r => r.id)) + 1, name: '', product_ids: [], min_quantity: '' }]
}
</script>
