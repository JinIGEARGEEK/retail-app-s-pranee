<template>
  <UCard data-cy="branch-delivery-promo">
    <template #header>
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="font-medium">{{ t('branches.manage.form.promo.heading') }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('branches.manage.form.promo.hint') }}</p>
        </div>
        <ButtonPrimary
          v-if="promos.length < MAX_DELIVERY_PROMOTIONS"
          small
          soft
          icon="material-symbols:add"
          :label="t('branches.manage.form.promo.add')"
          :loading-auto="false"
          data-cy="branch-promo-add"
          @click="openCreate"
        />
      </div>
    </template>

    <p v-if="!promos.length" class="text-sm text-(--color-gray)" data-cy="branch-promo-empty">{{ t('branches.manage.form.promo.empty') }}</p>
    <!-- The full width of the tab: on a wide screen one line per promotion in
    columns (name, the offer, the days, actions); narrower, each is a stacked card. -->
    <div v-else>
      <div class="hidden gap-4 px-4 pb-2 text-sm text-(--color-gray) lg:grid" :class="ROW" aria-hidden="true">
        <span>{{ t('branches.manage.form.promo.columns.name') }}</span>
        <span>{{ t('branches.manage.form.promo.columns.offer') }}</span>
        <span>{{ t('branches.manage.form.promo.columns.period') }}</span>
        <span class="w-9" />
      </div>
      <ul class="flex flex-col gap-3">
        <li
          v-for="(promo, index) in promos"
          :key="promo.id"
          class="grid items-center gap-x-4 gap-y-1 rounded-xl border border-(--ui-border) p-4"
          :class="ROW"
          :data-cy="`branch-promo-${index}`"
        >
          <p class="flex min-w-0 flex-wrap items-center gap-2">
            <span class="font-medium">{{ labelOf(index) }}</span>
            <UBadge :color="STATUS_COLOR[promotionStatus(promo)]" variant="subtle" size="sm" :data-cy="`branch-promo-status-${index}`">{{ t(`branches.manage.form.promo.status.${promotionStatus(promo)}`) }}</UBadge>
          </p>
          <p class="text-sm text-(--color-dark-gray)" :data-cy="`branch-promo-summary-${index}`">
            {{ summary(promo) }}
            <span v-if="excludedText(promo)" class="block text-(--color-gray)" :data-cy="`branch-promo-excluded-${index}`">{{ excludedText(promo) }}</span>
          </p>
          <p class="text-sm text-(--color-gray)">{{ period(promo) }}</p>
          <div class="absolute top-3 right-3 lg:static">
            <UDropdownMenu :items="menu(index)">
              <UButton color="neutral" variant="outline" class="rounded-lg" icon="material-symbols:more-vert" :aria-label="t('global.table.actions')" :data-cy="`branch-promo-actions-${index}`" />
            </UDropdownMenu>
          </div>
        </li>
      </ul>
    </div>
    <p class="mt-3 text-xs text-(--color-gray)">{{ t('branches.manage.form.promo.datesHint') }}</p>

    <UModal
      v-model:open="open"
      :title="draft.index === null ? t('branches.manage.form.promo.createTitle') : t('branches.manage.form.promo.editTitle', { name: labelOf(draft.index) })"
      :description="t('branches.manage.form.promo.dialogHint')"
    >
      <template #body>
        <Form id="promo-form" class="grid gap-4 sm:grid-cols-2" data-cy="branch-promo-dialog" @submit="save">
          <InputText
            v-model="draft.name"
            class="sm:col-span-2"
            :label="t('branches.manage.form.promo.name')"
            :placeholder="t('branches.manage.form.promo.namePlaceholder')"
            name="promo_name"
            rules="max:60"
            size="lg"
            data-cy="branch-promo-name"
          />
          <InputText
            v-model="draft.min_subtotal"
            :label="t('branches.manage.form.promo.minSubtotal')"
            name="promo_min_subtotal"
            rules="required|positive_amount"
            inputmode="numeric"
            thousands
            size="lg"
            data-cy="branch-promo-min"
          />
          <div v-if="pricing === 'km'">
            <InputText
              v-model="draft.free_km"
              :label="t('branches.manage.form.promo.freeKm')"
              :placeholder="t('branches.manage.form.promo.freeKmPlaceholder')"
              name="promo_free_km"
              :rules="String(draft.free_km).trim() ? 'positive_amount' : ''"
              inputmode="decimal"
              thousands
              :decimals="2"
              size="lg"
              data-cy="branch-promo-free-km"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('branches.manage.form.promo.freeKmHint') }}</p>
          </div>
          <InputDatePicker v-model="draft.starts_on" :label="t('branches.manage.form.promo.startsOn')" name="promo_starts_on" data-cy="branch-promo-starts" />
          <InputDatePicker v-model="draft.ends_on" :label="t('branches.manage.form.promo.endsOn')" name="promo_ends_on" data-cy="branch-promo-ends" />
          <div class="sm:col-span-2" data-cy="branch-promo-excluded">
            <p class="mb-1 text-sm">{{ t('branches.manage.form.promo.excluded') }}</p>
            <USelectMenu
              v-model="draft.excluded_product_ids"
              :items="catalog"
              value-key="value"
              multiple
              :placeholder="t('branches.manage.form.promo.excludedPlaceholder')"
              :search-input="{ placeholder: t('branches.manage.form.promo.excludedSearch') }"
              class="w-full"
              size="lg"
              data-cy="branch-promo-excluded-select"
            >
              <template #default="{ modelValue }">
                <span v-if="!modelValue?.length" class="truncate text-(--color-gray)">{{ t('branches.manage.form.promo.excludedPlaceholder') }}</span>
                <span v-else class="flex flex-wrap gap-1">
                  <UBadge v-for="id in modelValue" :key="id" color="neutral" variant="subtle" size="sm" class="rounded-lg">{{ itemName(id) }}</UBadge>
                </span>
              </template>
            </USelectMenu>
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('branches.manage.form.promo.excludedHint') }}</p>
          </div>
          <p v-if="problem" class="text-sm text-(--ui-error) sm:col-span-2" role="alert" data-cy="branch-promo-problem">{{ problem }}</p>
        </Form>
      </template>
      <template #footer>
        <div class="grid w-full grid-cols-2 gap-3">
          <ButtonPrimary cancel block :label="t('branches.manage.form.cancel')" :loading-auto="false" data-cy="branch-promo-cancel" @click="open = false" />
          <ButtonPrimary type="submit" form="promo-form" block :label="t('branches.manage.form.promo.done')" :loading-auto="false" data-cy="branch-promo-save" />
        </div>
      </template>
    </UModal>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BadgeColor } from '~/composables/utils/useBadgeColor'
import { MAX_DELIVERY_PROMOTIONS, promotionStatus } from '~/composables/utils/useDeliveryFee'
import type { PromotionStatus } from '~/composables/utils/useDeliveryFee'

// The branch's delivery promotions as a list. A row opens a dialog to edit;
// nothing is saved until the branch form itself is saved.
export interface PromoForm {
  id: number
  name: string
  min_subtotal: number | string
  free_km: number | string
  starts_on: string
  ends_on: string
  excluded_product_ids: number[]
}

const promos = defineModel<PromoForm[]>({ required: true })
const props = defineProps<{ pricing: 'km' | 'area' }>()
const emit = defineEmits<{ remove: [index: number] }>()

const { t } = useI18n()
const { currency, dateFormat } = useFormatter()

// Wide: name | offer | days | actions. Narrow: one stacked card, the menu in its corner.
const ROW = 'relative lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto]'
const STATUS_COLOR = { running: 'success', upcoming: 'info', ended: 'neutral' } as const satisfies Record<PromotionStatus, BadgeColor>

const labelOf = (index: number) => promos.value[index]?.name.trim() || t('branches.manage.form.promo.title', { n: index + 1 })
const toNumber = (value: unknown) => Number(String(value ?? '').replace(/,/g, '')) || 0

const summary = (p: PromoForm) => {
  const min = currency(toNumber(p.min_subtotal))
  const km = props.pricing === 'km' && String(p.free_km).trim() ? toNumber(p.free_km) : null
  return km === null ? t('branches.manage.form.promo.summaryAll', { min }) : t('branches.manage.form.promo.summaryKm', { min, km })
}
const period = (p: PromoForm) => {
  if (p.starts_on && p.ends_on) return t('branches.manage.form.promo.periodBoth', { from: dateFormat(p.starts_on), to: dateFormat(p.ends_on) })
  if (p.starts_on) return t('branches.manage.form.promo.periodFrom', { from: dateFormat(p.starts_on) })
  if (p.ends_on) return t('branches.manage.form.promo.periodTo', { to: dateFormat(p.ends_on) })
  return t('branches.manage.form.promo.periodOpen')
}

const menu = (index: number) => [[
  { label: t('global.table.rowActions.edit'), icon: 'material-symbols:edit-outline', onSelect: () => openEdit(index), 'data-cy': `branch-promo-edit-${index}` },
], [
  { label: t('global.table.rowActions.delete'), icon: 'material-symbols:delete-outline', color: 'error' as const, onSelect: () => emit('remove', index), 'data-cy': `branch-promo-remove-${index}` },
]]

// ── Items a promotion leaves out ──
// The catalog (Staff API), loaded when the dialog first opens.
const itemsStore = useItemsStore()
const catalog = ref<{ value: number, label: string }[]>([])
let loaded = false
const loadItems = async () => {
  if (loaded) return
  loaded = true
  try {
    const { items } = await itemsStore.fetchList({ per_page: 200, sort: 'name' })
    catalog.value = items.map(i => ({ value: i.id, label: i.name }))
  }
  catch {
    loaded = false
  }
}
const itemName = (id: number) => catalog.value.find(i => i.value === id)?.label ?? `#${id}`
const excludedText = (p: PromoForm) => p.excluded_product_ids.length ? t('branches.manage.form.promo.excludedCount', { items: p.excluded_product_ids.length }) : ''

// ── Dialog ──
const open = ref(false)
const problem = ref('')
const draft = reactive<PromoForm & { index: number | null }>({ index: null, id: 0, name: '', min_subtotal: '', free_km: '', starts_on: '', ends_on: '', excluded_product_ids: [] })

const openCreate = () => {
  Object.assign(draft, { index: null, id: Math.max(0, ...promos.value.map(p => p.id)) + 1, name: '', min_subtotal: '', free_km: '', starts_on: '', ends_on: '', excluded_product_ids: [] })
  problem.value = ''
  open.value = true
  void loadItems()
}
const openEdit = (index: number) => {
  Object.assign(draft, { index, ...promos.value[index]!, excluded_product_ids: [...promos.value[index]!.excluded_product_ids] })
  problem.value = ''
  open.value = true
  void loadItems()
}

const save = () => {
  const { index, ...promo } = draft
  if (promo.starts_on && promo.ends_on && promo.ends_on < promo.starts_on) {
    problem.value = t('global.apiFieldError.before_start')
    return
  }
  promos.value = index === null ? [...promos.value, promo] : promos.value.map((p, i) => (i === index ? promo : p))
  open.value = false
}
</script>
