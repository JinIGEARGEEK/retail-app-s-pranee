<template>
  <UCard :ui="{ body: 'p-4 sm:p-4' }" data-cy="capacity-example">
    <h3 class="font-medium">{{ t('trips.vehicles.example.title') }}</h3>
    <p class="mb-3 text-sm text-(--color-gray)">{{ t('trips.vehicles.example.description') }}</p>

    <div class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <InputSelect v-model="itemId" :label="t('trips.vehicles.example.item')" :placeholder="t('trips.vehicles.example.itemPlaceholder')" :options="itemOptions" name="example_item" size="lg" data-cy="capacity-item" />
      <InputText v-model="quantity" :label="t('trips.vehicles.example.quantity', { unit: item?.unit ?? '' })" name="example_quantity" inputmode="numeric" thousands size="lg" data-cy="capacity-quantity" />
    </div>

    <p v-if="!item" class="mt-3 text-sm text-(--color-gray)" data-cy="capacity-empty">{{ t('trips.vehicles.example.pick') }}</p>
    <template v-else>
      <p class="mt-3 text-xs text-(--color-gray)" data-cy="capacity-item-size">{{ sizeText }}</p>
      <div class="mt-3 grid gap-3 lg:grid-cols-2">
        <div v-for="r in results" :key="r.type.id" class="rounded-xl border border-(--color-light-gray-2) p-3" :data-cy="`capacity-type-${r.type.id}`">
          <p class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-medium">{{ r.type.name }}</span>
            <span class="text-sm" :class="r.fit.units === 0 ? 'text-(--color-danger-text)' : 'text-(--color-dark-gray)'" :data-cy="`capacity-fit-${r.type.id}`">{{ fitText(r) }}</span>
          </p>
          <div class="mt-2 grid gap-2">
            <TripLoadBar :label="t('trips.load.weight')" :used="r.load.weight_kg" :max="r.type.max_weight_kg" :text="t('trips.load.kg', { used: num(r.load.weight_kg), max: num(r.type.max_weight_kg) })" />
            <TripLoadBar v-if="r.type.max_volume_m3" :label="t('trips.load.volume')" :used="r.load.volume_m3" :max="r.type.max_volume_m3" :text="t('trips.load.m3', { used: num(r.load.volume_m3), max: num(r.type.max_volume_m3) })" />
          </div>
          <p v-for="w in r.warnings" :key="w" class="mt-2 rounded-lg bg-(--color-danger-toast-bg) px-3 py-2 text-sm text-(--color-danger-text)" :data-cy="`capacity-warning-${r.type.id}-${w}`">{{ t(`trips.warnings.${w}`) }}</p>
        </div>
      </div>
    </template>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { lineLoad, maxUnitsFit, tripWarnings } from '~/composables/utils/useTrips'
import type { FitLimit } from '~/composables/utils/useTrips'

// Admin help on the vehicle types page: pick an item and a quantity and see,
// for every vehicle type, how many of it fit and how full it would be. The same
// load maths as a real trip (lineLoad, tripWarnings), so the two agree.
const props = defineProps<{ types: VehicleType[] }>()

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const itemsStore = useItemsStore()

const items = ref<ManagedProduct[]>([])
const itemId = ref<string | null>(null)
const quantity = ref<string | number>('1')

onMounted(async () => {
  try {
    const { items: list } = await itemsStore.fetchList({ per_page: 200 })
    items.value = list.filter(i => i.is_active)
  } catch (err) {
    notifyApiError(err)
  }
})

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const itemOptions = computed(() => items.value.map(i => ({ label: i.name, value: String(i.id) })))
const item = computed(() => items.value.find(i => String(i.id) === itemId.value) ?? null)
const units = computed(() => {
  const n = Number(String(quantity.value).replace(/,/g, ''))
  return Number.isFinite(n) && n > 0 ? n : 0
})

const sizeText = computed(() => {
  const i = item.value
  if (!i) return ''
  const parts = [
    i.weight_kg != null ? t('trips.vehicles.example.weightEach', { weight: num(i.weight_kg) }) : t('trips.vehicles.example.noWeight'),
    i.length_cm != null && i.width_cm != null && i.height_cm != null ? t('trips.vehicles.example.sizeEach', { l: num(i.length_cm), w: num(i.width_cm), h: num(i.height_cm) }) : t('trips.vehicles.example.noSize'),
  ]
  if (i.needs_crane) parts.push(t('trips.vehicles.example.crane'))
  return parts.join(' · ')
})

const results = computed(() => {
  const i = item.value
  if (!i) return []
  return props.types.filter(v => v.count > 0).map((type) => {
    const load = lineLoad(i, units.value)
    return { type, load, fit: maxUnitsFit(i, type), warnings: tripWarnings(load, type) }
  })
})

const LIMIT_KEY: Record<FitLimit, string> = { weight: 'byWeight', volume: 'byVolume', length: 'tooLong', crane: 'needsCrane', unknown: 'unknown' }
const fitText = (r: { fit: { units: number | null, limit: FitLimit } }) => {
  const key = LIMIT_KEY[r.fit.limit]
  return r.fit.units === null || r.fit.units === 0 ? t(`trips.vehicles.example.${key}`) : t(`trips.vehicles.example.${key}`, { units: num(r.fit.units), unit: item.value?.unit ?? '' })
}
</script>
