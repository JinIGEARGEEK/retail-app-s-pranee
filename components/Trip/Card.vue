<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }" :data-cy="`trip-${trip.id}`">
    <div class="flex flex-wrap items-start justify-between gap-3 border-b border-(--color-light-gray-2) px-4 py-3">
      <div class="min-w-0">
        <p class="flex flex-wrap items-center gap-2">
          <span class="font-medium">{{ trip.vehicle_type_name }}</span>
          <UBadge :color="STATUS_COLOR[trip.status]" variant="subtle" size="sm" :data-cy="`trip-status-${trip.id}`">{{ t(`trips.status.${trip.status}`) }}</UBadge>
        </p>
        <p class="text-xs text-(--color-gray)">
          {{ trip.number }} · {{ t('trips.card.hours', { hours: trip.hours }) }}<template v-if="trip.plate"> · {{ trip.plate }}</template><template v-if="trip.driver_name"> · {{ trip.driver_name }}</template><template v-if="showBranch"> · {{ trip.branch_name }}</template>
        </p>
        <p v-if="trip.suggested_hours !== null" class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-(--color-gray)" :data-cy="`trip-suggested-${trip.id}`">
          <span>{{ t('trips.card.farthest', { km: num(trip.distance_km ?? 0) }) }} · {{ t('trips.card.suggested', { hours: trip.suggested_hours }) }}</span>
          <ButtonPrimary v-if="trip.status === 'planned' && trip.suggested_hours !== trip.hours" small soft :label="t('trips.card.useSuggested')" :loading-auto="false" :data-cy="`trip-use-suggested-${trip.id}`" @click="emit('suggest', trip)" />
        </p>
        <p v-if="trip.note" class="mt-1 text-sm text-(--color-dark-gray)">{{ trip.note }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <ButtonPrimary v-if="trip.status === 'planned'" small soft icon="material-symbols:add" :label="t('trips.card.addOrder')" :loading-auto="false" :data-cy="`trip-add-${trip.id}`" @click="emit('add', trip)" />
        <ButtonPrimary
          v-if="trip.status === 'planned'"
          small
          :label="t('trips.card.start')"
          :disabled="!canStart"
          :loading="busy"
          :loading-auto="false"
          :data-cy="`trip-start-${trip.id}`"
          @click="emit('start', trip)"
        />
        <ButtonPrimary
          v-if="trip.status === 'out'"
          small
          color="success"
          :label="t('trips.card.finish')"
          :loading="busy"
          :loading-auto="false"
          :data-cy="`trip-finish-${trip.id}`"
          @click="emit('finish', trip)"
        />
        <UDropdownMenu v-if="trip.status === 'planned'" :items="menu">
          <UButton color="neutral" variant="outline" class="rounded-lg" icon="material-symbols:more-vert" :aria-label="t('global.table.actions')" :data-cy="`trip-actions-${trip.id}`" />
        </UDropdownMenu>
      </div>
    </div>

    <div class="grid gap-3 px-4 py-3 sm:grid-cols-2" :data-cy="`trip-load-${trip.id}`">
      <TripLoadBar :label="t('trips.load.weight')" :used="trip.load.weight_kg" :max="trip.capacity.max_weight_kg" :text="t('trips.load.kg', { used: num(trip.load.weight_kg), max: num(trip.capacity.max_weight_kg) })" />
      <TripLoadBar v-if="trip.capacity.max_volume_m3" :label="t('trips.load.volume')" :used="trip.load.volume_m3" :max="trip.capacity.max_volume_m3" :text="t('trips.load.m3', { used: num(trip.load.volume_m3), max: num(trip.capacity.max_volume_m3) })" />
      <TripLoadBar
        v-if="trip.load.longest_cm"
        :label="t('trips.load.length')"
        :used="trip.load.longest_cm"
        :max="trip.capacity.max_length_m ? trip.capacity.max_length_m * 100 : null"
        :text="trip.capacity.max_length_m ? t('trips.load.longest', { used: num(trip.load.longest_cm), max: num(trip.capacity.max_length_m) }) : t('trips.load.longestFree', { used: num(trip.load.longest_cm) })"
      />
    </div>
    <ul v-if="trip.warnings.length" class="flex flex-col gap-1 px-4 pb-3" :data-cy="`trip-warnings-${trip.id}`">
      <li v-for="w in trip.warnings" :key="w" class="flex items-start gap-2 rounded-lg bg-(--color-danger-toast-bg) px-3 py-2 text-sm text-(--color-danger-text)">{{ t(`trips.warnings.${w}`) }}</li>
      <li class="px-1 text-xs text-(--color-gray)">{{ t('trips.warnings.note') }}</li>
    </ul>
    <p v-if="trip.load.unknown_items" class="px-4 pb-3 text-xs text-(--color-gray)">{{ t('trips.card.unknownWeight', { count: trip.load.unknown_items }) }}</p>

    <ul class="border-t border-(--color-light-gray-2)">
      <li v-if="!trip.stops.length" class="px-4 py-4 text-sm text-(--color-gray)" :data-cy="`trip-empty-${trip.id}`">{{ t('trips.card.noStops') }}</li>
      <li v-for="s in trip.stops" :key="s.order_id" class="flex items-start justify-between gap-3 border-b border-(--color-light-gray-2) px-4 py-3 last:border-b-0" :data-cy="`trip-stop-${trip.id}-${s.order_id}`">
        <div class="min-w-0">
          <p class="flex flex-wrap items-center gap-2 text-sm">
            <NuxtLink :to="`/orders/${s.order_id}`" class="font-medium text-(--color-primary) hover:underline">{{ s.order_number }}</NuxtLink>
            <span>{{ s.contact_name }}</span>
            <UBadge v-if="!s.is_whole_order" color="info" variant="subtle" size="sm">{{ t('trips.card.partial') }}</UBadge>
            <UBadge v-if="trip.status === 'planned' && s.order_status === 'confirmed'" color="warning" variant="subtle" size="sm" :title="t('trips.card.notReadyHint')" :data-cy="`trip-notready-${s.order_id}`">{{ t('trips.card.notReady') }}</UBadge>
          </p>
          <p class="text-xs text-(--color-gray)">{{ [s.delivery_zone, s.delivery_address].filter(Boolean).join(' · ') }}</p>
          <p class="text-xs text-(--color-dark-gray)">{{ s.lines.map(l => `${l.name} × ${l.quantity}`).join(', ') }}</p>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <span class="text-sm tabular-nums text-(--color-dark-gray)">{{ t('trips.load.weightOnly', { used: num(s.load.weight_kg) }) }}</span>
          <UButton
            v-if="trip.status === 'planned'"
            color="error"
            variant="outline"
            size="sm"
            class="rounded-lg"
            icon="material-symbols:close"
            :aria-label="t('trips.card.removeStop', { number: s.order_number })"
            :data-cy="`trip-remove-${trip.id}-${s.order_id}`"
            @click="emit('remove', trip, s)"
          />
        </div>
      </li>
    </ul>
    <p v-if="canStart === false && trip.status === 'planned' && trip.stops.length" class="px-4 pb-3 text-xs text-(--color-gray)">{{ t('trips.card.notReadyHint') }}</p>
    <p v-if="trip.started_at" class="px-4 pb-3 text-xs text-(--color-gray)">{{ t('trips.card.started', { time: dateTimeFormat(trip.started_at) }) }}<template v-if="trip.finished_at"> · {{ t('trips.card.finished', { time: dateTimeFormat(trip.finished_at) }) }}</template></p>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BadgeColor } from '~/composables/utils/useBadgeColor'

// One trip: vehicle, load against its limits, the orders on it and the
// actions for its stage (loading → on the road → delivered).
const props = defineProps<{ trip: Trip, busy?: boolean, showBranch?: boolean }>()
const emit = defineEmits<{ add: [trip: Trip], start: [trip: Trip], finish: [trip: Trip], edit: [trip: Trip], delete: [trip: Trip], remove: [trip: Trip, stop: TripStop], suggest: [trip: Trip] }>()

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

const STATUS_COLOR = { planned: 'warning', out: 'info', done: 'success' } as const satisfies Record<TripStatus, BadgeColor>

// Leaves once it carries something and every order on it is prepared.
const canStart = computed(() => props.trip.stops.length > 0 && props.trip.stops.every(s => s.order_status !== 'confirmed'))

const menu = computed(() => [[
  { label: t('global.table.rowActions.edit'), icon: 'material-symbols:edit-outline', onSelect: () => emit('edit', props.trip), 'data-cy': `trip-edit-${props.trip.id}` },
], [
  { label: t('global.table.rowActions.delete'), icon: 'material-symbols:delete-outline', color: 'error' as const, onSelect: () => emit('delete', props.trip), 'data-cy': `trip-delete-${props.trip.id}` },
]])
</script>
