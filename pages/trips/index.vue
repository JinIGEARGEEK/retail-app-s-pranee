<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('trips.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('trips.description') }}</p>
      </div>
      <ButtonPrimary icon="material-symbols:add" :label="t('trips.create')" :loading-auto="false" data-cy="trip-create" @click="openCreate" />
    </div>

    <!-- Day and branch: one board per day. -->
    <UCard class="mb-4" :ui="FILTER_PANEL_UI">
      <div class="flex flex-wrap items-center gap-2">
        <UButton color="neutral" variant="outline" size="lg" class="rounded-lg" icon="material-symbols:chevron-left" :aria-label="t('trips.previousDay')" data-cy="trips-prev" @click="shiftDay(-1)" />
        <InputDatePicker v-model="date" name="trips_date" class="w-44" data-cy="trips-date" />
        <UButton color="neutral" variant="outline" size="lg" class="rounded-lg" icon="material-symbols:chevron-right" :aria-label="t('trips.nextDay')" data-cy="trips-next" @click="shiftDay(1)" />
        <ButtonPrimary soft :label="t('trips.today')" :loading-auto="false" data-cy="trips-today" @click="date = todayValue" />
        <InputSelect v-if="branches.length > 1" v-model="branchFilter" size="lg" class="w-full md:w-56" :options="branchOptions" name="trips_branch" data-cy="trips-branch" />
      </div>
    </UCard>

    <div class="grid gap-4 lg:grid-cols-[1fr_22rem] lg:items-start">
      <section class="flex min-w-0 flex-col gap-4" data-cy="trips-list">
        <h3 class="font-medium">{{ t('trips.tripsOn', { date: dateFormat(date) }) }}</h3>
        <TripCard
          v-for="trip in trips"
          :key="trip.id"
          :trip="trip"
          :busy="busyId === trip.id"
          :show-branch="branches.length > 1"
          @add="openAssign(trip, null)"
          @start="start"
          @finish="finish"
          @edit="openEdit"
          @delete="requestDelete"
          @remove="requestRemoveStop"
          @suggest="useSuggestedHours"
        />
        <UCard v-if="!trips.length && !loading" data-cy="trips-empty">
          <p class="font-medium">{{ t('trips.emptyTitle') }}</p>
          <p class="text-sm text-(--color-gray)">{{ t('trips.emptyDescription') }}</p>
        </UCard>
      </section>

      <!-- Delivery orders still to put on a vehicle. -->
      <section class="flex flex-col gap-3 lg:sticky lg:top-(--sticky-top)" data-cy="trips-waiting">
        <div>
          <h3 class="font-medium">{{ t('trips.waiting.title') }} <span class="text-(--color-gray)">({{ candidates.length }})</span></h3>
          <p class="text-xs text-(--color-gray)">{{ t('trips.waiting.hint') }}</p>
        </div>
        <p v-if="!candidates.length && !loading" class="rounded-xl bg-white px-4 py-3 text-sm text-(--color-gray)" data-cy="trips-waiting-empty">{{ t('trips.waiting.empty') }}</p>
        <UCard v-for="c in candidates" :key="c.order_id" :ui="{ body: 'p-3 sm:p-3' }" :data-cy="`waiting-${c.order_id}`">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="flex flex-wrap items-center gap-2 text-sm">
                <NuxtLink :to="`/orders/${c.order_id}`" class="font-medium text-(--color-primary) hover:underline">{{ c.number }}</NuxtLink>
                <OrderStatusBadge :status="c.status" size="sm" />
              </p>
              <p class="text-sm">{{ c.contact_name }}</p>
              <p class="text-xs text-(--color-gray)">{{ [c.delivery_zone, branches.length > 1 ? c.branch_name : ''].filter(Boolean).join(' · ') }}</p>
              <p v-if="c.preferred_date" class="text-xs text-(--color-gray)">{{ t('trips.waiting.wanted', { date: dateFormat(c.preferred_date) }) }}</p>
            </div>
            <span class="shrink-0 text-sm tabular-nums text-(--color-dark-gray)">{{ t('trips.load.weightOnly', { used: c.load.weight_kg.toLocaleString('en-US', { maximumFractionDigits: 2 }) }) }}</span>
          </div>
          <ul class="mt-2 text-xs text-(--color-dark-gray)">
            <li v-for="l in c.lines" :key="l.line">{{ l.name }} × {{ l.remaining }}<template v-if="l.remaining !== l.ordered"> ({{ t('trips.waiting.part') }})</template></li>
          </ul>
          <ButtonPrimary class="mt-3" small soft block :label="t('trips.waiting.add')" :loading-auto="false" :data-cy="`waiting-add-${c.order_id}`" @click="openAssign(null, c)" />
        </UCard>
      </section>
    </div>

    <TripFormModal v-model:open="formOpen" :trip="editing" :default-date="date" :default-branch-id="branchId" @saved="onTripSaved" />
    <TripAssignModal v-model:open="assignOpen" :trips="plannedTrips" :candidates="candidates" :preset-trip-id="assignTripId" :preset-order-id="assignOrderId" @saved="reload" />
    <ConfirmDeleteModal v-model:open="deleteOpen" :name="deleteName" @confirm="confirmDelete" />
    <ConfirmDeleteModal v-model:open="removeOpen" :name="removeName" @confirm="confirmRemoveStop" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { FILTER_PANEL_UI } from '~/constants/ui'

// Staff + Admin: plan the day's deliveries. Pick the vehicle, put the paid
// delivery orders on it (whole or in parts), watch the load against what it
// carries, then send it out: its orders move to "Out for delivery" and the
// customers are told. "All delivered" completes them.
const { t } = useI18n()
useHead({ title: t('trips.pageTitle') })

const { dateFormat, toDateInputValue } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const tripsStore = useTripsStore()
const branchStore = useBranchStore()
const userStore = useUserStore()

const todayValue = toDateInputValue(new Date())
// `?date=YYYY-MM-DD` opens that day's board (the contents page links to it).
const queryDate = useRoute().query.date
const date = ref(typeof queryDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(queryDate) ? queryDate : todayValue)
const branchFilter = ref('all')
const trips = ref<Trip[]>([])
const candidates = ref<TripCandidate[]>([])
const loading = ref(true)
const busyId = ref<number | null>(null)

const branches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const branchOptions = computed(() => [{ label: t('trips.allBranches'), value: 'all' }, ...branches.value.map(b => ({ label: b.name, value: String(b.id) }))])
const branchId = computed(() => (branchFilter.value === 'all' ? null : Number(branchFilter.value)))
const plannedTrips = computed(() => trips.value.filter(x => x.status === 'planned'))

const shiftDay = (days: number) => {
  const d = dateOnlyToLocalNoon(date.value)
  date.value = toDateInputValue(addDays(d, days))
}

const reload = async () => {
  try {
    const [list, waiting] = await Promise.all([
      tripsStore.fetchTrips({ date: date.value, branch_id: branchId.value }),
      tripsStore.fetchUnassigned(branchId.value),
    ])
    trips.value = list
    candidates.value = waiting
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  await branchStore.ensureLoaded().catch(notifyApiError)
  await reload()
})
watch([date, branchFilter], reload)

// ── Create / edit ──
const formOpen = ref(false)
const editing = ref<Trip | null>(null)
const openCreate = () => {
  editing.value = null
  formOpen.value = true
}
const openEdit = (trip: Trip) => {
  editing.value = trip
  formOpen.value = true
}
const onTripSaved = (trip: Trip) => {
  // A trip made for another day: go to that day.
  if (trip.date !== date.value) date.value = trip.date
  else reload()
}

// ── Put an order on a trip ──
const assignOpen = ref(false)
const assignTripId = ref<number | null>(null)
const assignOrderId = ref<number | null>(null)
const openAssign = (trip: Trip | null, candidate: TripCandidate | null) => {
  assignTripId.value = trip?.id ?? plannedTrips.value.find(x => x.branch_id === candidate?.branch_id)?.id ?? null
  assignOrderId.value = candidate?.order_id ?? null
  assignOpen.value = true
}

// ── Take an order off (asks first) ──
const { open: removeOpen, targetName: removeName, request: requestRemoveStopRaw, confirm: confirmRemoveStop } = useConfirmRemove<{ trip: Trip, stop: TripStop }>({
  name: ({ stop }) => stop.order_number,
  remove: async ({ trip, stop }) => {
    try {
      await tripsStore.setStops(trip.id, trip.stops.filter(s => s.order_id !== stop.order_id).map(s => ({ order_id: s.order_id, lines: s.lines.map(l => ({ line: l.line, quantity: l.quantity })) })))
      success(t('trips.assign.removed', { number: stop.order_number }))
      await reload()
    } catch (err) {
      notifyApiError(err)
    }
  },
})
const requestRemoveStop = (trip: Trip, stop: TripStop) => requestRemoveStopRaw({ trip, stop })

// ── Take the suggested hours (distance and stops) ──
const useSuggestedHours = async (trip: Trip) => {
  if (trip.suggested_hours === null) return
  try {
    await tripsStore.updateTrip(trip.id, {
      branch_id: trip.branch_id, date: trip.date, vehicle_type_id: trip.vehicle_type_id, plate: trip.plate, driver_name: trip.driver_name, note: trip.note, hours: trip.suggested_hours,
    })
    success(t('trips.card.hoursUpdated'))
    await reload()
  } catch (err) {
    const code = getApiErrorFields(err)?.hours?.[0]
    error(code ? t(`global.apiFieldError.${code}`) : getApiErrorMessage(err, t('global.genericError')))
  }
}

// ── Delete a trip that is still being loaded ──
const { open: deleteOpen, targetName: deleteName, requestDelete, confirmDelete } = useDeleteConfirm<Trip>({
  remove: trip => tripsStore.removeTrip(trip.id),
  name: trip => t('trips.confirm.deleteTrip', { number: trip.number }),
  deletedMessage: () => t('trips.confirm.deleted'),
  onDeleted: () => reload(),
})

// ── Send out / delivered ──
const move = async (trip: Trip, status: 'out' | 'done', message: string) => {
  if (busyId.value) return
  busyId.value = trip.id
  try {
    await tripsStore.setStatus(trip.id, status)
    success(message)
    await reload()
  } catch (err) {
    const code = getApiErrorFields(err)?.stops?.[0]
    error(code ? t(`global.apiFieldError.${code}`) : getApiErrorMessage(err, t('global.genericError')))
  } finally {
    busyId.value = null
  }
}
const start = (trip: Trip) => move(trip, 'out', t('trips.confirm.started'))
const finish = (trip: Trip) => move(trip, 'done', t('trips.confirm.finished'))
</script>
