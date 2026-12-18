<template>
  <UModal v-model:open="open" :title="t('trips.assign.title')" :description="t('trips.assign.description')">
    <template #body>
      <p v-if="!trips.length" class="rounded-lg bg-(--color-light-gray-1) px-3 py-2 text-sm text-(--color-dark-gray)" data-cy="assign-no-trip">{{ t('trips.assign.noTrip') }}</p>
      <div v-else class="grid gap-4">
        <InputSelect
          v-model="tripId"
          :label="t('trips.assign.trip')"
          :options="trips.map(x => ({ label: `${x.number} · ${x.vehicle_type_name}${x.plate ? ` · ${x.plate}` : ''}`, value: String(x.id) }))"
          name="assign_trip"
          size="lg"
          data-cy="assign-trip"
        />
        <InputSelect
          v-model="orderId"
          :label="t('trips.assign.order')"
          :placeholder="t('trips.assign.orderPlaceholder')"
          :options="options.map(c => ({ label: `${c.number} · ${c.contact_name}`, value: String(c.order_id) }))"
          name="assign_order"
          size="lg"
          data-cy="assign-order"
        />

        <ul v-if="candidate" class="flex flex-col gap-2" data-cy="assign-lines">
          <li v-for="l in candidate.lines" :key="l.line" class="flex flex-wrap items-center justify-between gap-2 rounded-lg ring ring-(--color-light-gray-2) px-3 py-2">
            <div class="min-w-0 flex-1 basis-40">
              <p class="text-sm font-medium">{{ l.name }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('trips.assign.of', { remaining: l.remaining, unit: l.unit }) }}</p>
            </div>
            <UInputNumber v-model="quantities[l.line]" :min="0" :max="l.remaining" :aria-label="`${t('trips.assign.quantity')}: ${l.name}`" :data-cy="`assign-qty-${l.line}`" />
          </li>
        </ul>

        <!-- What the vehicle would carry after this. -->
        <div v-if="candidate && trip" class="flex flex-col gap-3 rounded-lg bg-(--color-light-gray-1) p-3" data-cy="assign-preview">
          <p class="text-sm font-medium">{{ t('trips.assign.after') }}</p>
          <TripLoadBar :label="t('trips.load.weight')" :used="after.weight_kg" :max="trip.capacity.max_weight_kg" :text="t('trips.load.kg', { used: num(after.weight_kg), max: num(trip.capacity.max_weight_kg) })" />
          <TripLoadBar v-if="trip.capacity.max_volume_m3" :label="t('trips.load.volume')" :used="after.volume_m3" :max="trip.capacity.max_volume_m3" :text="t('trips.load.m3', { used: num(after.volume_m3), max: num(trip.capacity.max_volume_m3) })" />
          <ul v-if="warnings.length" class="flex flex-col gap-1" data-cy="assign-warnings">
            <li v-for="w in warnings" :key="w" class="text-sm text-(--color-danger-text)">{{ t(`trips.warnings.${w}`) }}</li>
            <li class="text-xs text-(--color-gray)">{{ t('trips.warnings.note') }}</li>
          </ul>
        </div>
      </div>
    </template>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-3">
        <ButtonPrimary cancel block :label="t('trips.assign.cancel')" :loading-auto="false" @click="open = false" />
        <ButtonPrimary block :label="t('trips.assign.save')" :disabled="!trip || !candidate" :loading="saving" :loading-auto="false" data-cy="assign-save" @click="save" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { addLoads, tripWarnings } from '~/composables/utils/useTrips'

// Put an order, or part of it, on a trip that is still being loaded. The
// preview adds what is picked to what the trip already carries; too much is a
// warning, never a block.
const props = defineProps<{ trips: Trip[], candidates: TripCandidate[], presetTripId?: number | null, presetOrderId?: number | null }>()
const emit = defineEmits<{ saved: [trip: Trip] }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { success, error } = useNotify()
const tripsStore = useTripsStore()
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

const tripId = ref<string | null>(null)
const orderId = ref<string | null>(null)
const quantities = ref<Record<number, number>>({})
const saving = ref(false)

const trip = computed(() => props.trips.find(x => String(x.id) === tripId.value) ?? null)
// Only this trip's branch has orders it can carry.
const options = computed(() => props.candidates.filter(c => c.branch_id === trip.value?.branch_id))
const candidate = computed(() => options.value.find(c => String(c.order_id) === orderId.value) ?? null)

// A new pick starts with everything that is left on the vehicle.
const fillQuantities = () => {
  quantities.value = Object.fromEntries((candidate.value?.lines ?? []).map(l => [l.line, l.remaining]))
}
watch(candidate, fillQuantities)
watch(open, (isOpen) => {
  if (!isOpen) return
  tripId.value = String(props.presetTripId ?? props.trips[0]?.id ?? '') || null
  orderId.value = props.presetOrderId ? String(props.presetOrderId) : null
  fillQuantities()
})
watch(trip, () => {
  if (candidate.value === null) orderId.value = null
})

const picked = computed(() => (candidate.value?.lines ?? []).map(l => ({ line: l.line, quantity: Math.min(Number(quantities.value[l.line] ?? 0), l.remaining), unit: l.unit_load })))
const after = computed(() => addLoads([
  trip.value?.load ?? { weight_kg: 0, volume_m3: 0, longest_cm: 0, needs_crane: false, unknown_items: 0 },
  ...picked.value.filter(p => p.quantity > 0).map(p => ({
    weight_kg: p.unit.weight_kg * p.quantity,
    volume_m3: p.unit.volume_m3 * p.quantity,
    longest_cm: p.unit.longest_cm,
    needs_crane: p.unit.needs_crane,
    unknown_items: p.unit.unknown_items,
  })),
]))
const warnings = computed(() => (trip.value ? tripWarnings(after.value, trip.value.capacity) : []))

const save = async () => {
  if (!trip.value || !candidate.value || saving.value) return
  const lines = picked.value.filter(p => p.quantity > 0).map(p => ({ line: p.line, quantity: p.quantity }))
  if (!lines.length) {
    error(t('trips.assign.nothing'))
    return
  }
  // The trip's other stops stay; this order's quantities add to what it already has there.
  const current = trip.value.stops.map(s => ({ order_id: s.order_id, lines: s.lines.map(l => ({ line: l.line, quantity: l.quantity })) }))
  const mine = current.find(s => s.order_id === candidate.value!.order_id)
  if (mine) {
    for (const l of lines) {
      const existing = mine.lines.find(x => x.line === l.line)
      if (existing) existing.quantity += l.quantity
      else mine.lines.push(l)
    }
  } else {
    current.push({ order_id: candidate.value.order_id, lines })
  }
  saving.value = true
  try {
    const saved = await tripsStore.setStops(trip.value.id, current)
    success(t('trips.assign.added', { number: candidate.value.number }))
    emit('saved', saved)
    open.value = false
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
