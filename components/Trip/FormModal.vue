<template>
  <UModal v-model:open="open" :title="trip ? t('trips.form.editTitle', { number: trip.number }) : t('trips.form.createTitle')">
    <template #body>
      <p v-if="!types.length && !loadingTypes" class="rounded-lg bg-(--color-light-gray-1) px-3 py-2 text-sm text-(--color-dark-gray)" data-cy="trip-no-vehicles">{{ t('trips.form.noVehicles') }}</p>
      <Form id="trip-form" class="grid gap-4 sm:grid-cols-2" @submit="onSubmit">
        <InputSelect
          v-if="!trip && branches.length > 1"
          v-model="form.branch_id"
          class="sm:col-span-2"
          :label="t('trips.form.branch')"
          :options="branches.map(b => ({ label: b.name, value: String(b.id) }))"
          name="branch_id"
          rules="required"
          size="lg"
          data-cy="trip-branch"
        />
        <InputDatePicker
          v-model="form.date"
          :label="t('trips.form.date')"
          name="date"
          rules="required|not_past_date"
          data-cy="trip-date"
        />
        <InputSelect
          v-model="form.vehicle_type_id"
          class="sm:col-span-2"
          :label="t('trips.form.vehicle')"
          :placeholder="t('trips.form.vehiclePlaceholder')"
          :options="vehicleOptions"
          name="vehicle_type_id"
          rules="required"
          size="lg"
          data-cy="trip-vehicle"
        />
        <div class="sm:col-span-2">
          <InputText v-model="form.hours" :label="t('trips.form.hours')" name="hours" rules="required|positive_amount" inputmode="decimal" :decimals="1" size="lg" data-cy="trip-hours" />
          <p class="mt-1 text-xs text-(--color-gray)" data-cy="trip-hours-hint">{{ hoursHint }}</p>
          <p class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-(--color-gray)" data-cy="trip-hours-suggestion">
            <template v-if="trip?.suggested_hours != null">
              <span>{{ t('trips.card.farthest', { km: trip.distance_km ?? 0 }) }} · {{ t('trips.card.suggested', { hours: trip.suggested_hours }) }}</span>
              <ButtonPrimary v-if="Number(form.hours) !== trip.suggested_hours" small soft :label="t('trips.card.useSuggested')" :loading-auto="false" data-cy="trip-hours-use-suggested" @click="form.hours = trip.suggested_hours" />
            </template>
            <span v-else>{{ t('trips.form.hoursSuggestionHint', { speed: AVERAGE_SPEED_KMH, minutes: MINUTES_PER_STOP }) }}</span>
          </p>
        </div>
        <InputText v-model="form.plate" :label="t('trips.form.plate')" :placeholder="t('trips.form.platePlaceholder')" name="plate" rules="max:20" size="lg" data-cy="trip-plate" />
        <InputText v-model="form.driver_name" :label="t('trips.form.driver')" name="driver_name" rules="max:60" size="lg" data-cy="trip-driver" />
        <InputTextarea v-model="form.note" class="sm:col-span-2" :label="t('trips.form.note')" name="note" rows="2" maxlength="300" data-cy="trip-note" />
      </Form>
    </template>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-3">
        <ButtonPrimary cancel block :label="t('trips.form.cancel')" :loading-auto="false" @click="open = false" />
        <ButtonPrimary type="submit" form="trip-form" block :label="trip ? t('trips.form.save') : t('trips.form.create')" :loading="saving" :loading-auto="false" data-cy="trip-save" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'

// Create a trip (branch, day, vehicle type, plate, driver) or edit one still
// being loaded. The vehicle list shows how many trips of each type are free
// that day: vehicles are shared, so other branches' trips count too.
const props = defineProps<{ trip?: Trip | null, defaultDate: string, defaultBranchId?: number | null }>()
const emit = defineEmits<{ saved: [trip: Trip] }>()
const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFieldErrors = useApiFieldErrors()
const tripsStore = useTripsStore()
const branchStore = useBranchStore()
const userStore = useUserStore()

const branches = computed(() => branchStore.items.filter(b => userStore.canAccessBranch(b.id)))
const types = ref<VehicleType[]>([])
const availability = ref<VehicleAvailability[]>([])
const loadingTypes = ref(true)
const saving = ref(false)

const form = reactive({ branch_id: '' as string, date: '', vehicle_type_id: null as string | null, hours: '2' as string | number, plate: '', driver_name: '', note: '' })
const branchId = computed(() => Number(form.branch_id) || null)

const fill = () => {
  form.branch_id = String(props.trip?.branch_id ?? props.defaultBranchId ?? branches.value[0]?.id ?? '')
  form.date = props.trip?.date ?? props.defaultDate
  form.vehicle_type_id = props.trip ? String(props.trip.vehicle_type_id) : null
  form.hours = props.trip?.hours ?? 2
  form.plate = props.trip?.plate ?? ''
  form.driver_name = props.trip?.driver_name ?? ''
  form.note = props.trip?.note ?? ''
}

const refresh = async () => {
  if (!form.date || !branchId.value) return
  try {
    availability.value = await tripsStore.fetchAvailability(form.date, branchId.value)
  } catch (err) {
    notifyApiError(err)
  }
}

watch(open, async (isOpen) => {
  if (!isOpen) return
  fill()
  loadingTypes.value = true
  try {
    await branchStore.ensureLoaded()
    types.value = await tripsStore.fetchVehicleTypes()
    if (!form.branch_id) form.branch_id = String(branches.value[0]?.id ?? '')
    await refresh()
  } catch (err) {
    notifyApiError(err)
  } finally {
    loadingTypes.value = false
  }
})
watch(() => [form.date, form.branch_id], refresh)

// A type shows its free trips; a full day's type stays listed but off.
const vehicleOptions = computed(() => types.value
  .filter(v => v.branch_id === null || v.branch_id === branchId.value)
  .map((v) => {
    const row = availability.value.find(a => a.vehicle_type_id === v.id)
    const own = props.trip?.vehicle_type_id === v.id && props.trip.date === form.date
    // Editing: the trip's own seat is not counted against it.
    const free = (row?.free ?? 0) + (own ? 1 : 0)
    const freeHours = row?.free_hours == null ? null : row.free_hours + (own ? props.trip!.hours : 0)
    const label = !row
      ? v.name
      : free <= 0 || (freeHours !== null && freeHours < 0.5)
        ? t('trips.form.vehicleFull', { name: v.name })
        : freeHours === null
          ? t('trips.form.vehicleOption', { name: v.name, free, capacity: row.capacity })
          : t('trips.form.vehicleOptionHours', { name: v.name, free, capacity: row.capacity, hours: freeHours })
    return { value: String(v.id), disabled: !!row && (free <= 0 || (freeHours !== null && freeHours < 0.5)), label }
  }))

// How many hours the picked vehicle still has that day.
const hoursHint = computed(() => {
  const row = availability.value.find(a => String(a.vehicle_type_id) === form.vehicle_type_id)
  if (!row || row.free_hours === null) return t('trips.form.hoursHint')
  const own = props.trip && String(props.trip.vehicle_type_id) === form.vehicle_type_id && props.trip.date === form.date ? props.trip.hours : 0
  return t('trips.form.hoursLeft', { free: row.free_hours + own, capacity: row.capacity_hours })
})

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  saving.value = true
  const payload: TripSavePayload = {
    branch_id: Number(form.branch_id),
    date: form.date,
    vehicle_type_id: Number(form.vehicle_type_id),
    hours: Number(String(form.hours).replace(/,/g, '')),
    plate: form.plate.trim(),
    driver_name: form.driver_name.trim(),
    note: form.note.trim(),
  }
  try {
    const saved = props.trip ? await tripsStore.updateTrip(props.trip.id, payload) : await tripsStore.createTrip(payload)
    success(t(props.trip ? 'trips.form.updated' : 'trips.form.created'))
    emit('saved', saved)
    open.value = false
  } catch (err) {
    if (!showFieldErrors(err, context.setErrors, values)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
