<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('trips.vehicles.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('trips.vehicles.description') }}</p>
      </div>
      <ButtonPrimary icon="material-symbols:add" :label="t('trips.vehicles.add')" :loading-auto="false" data-cy="vehicle-add" @click="openCreate" />
    </div>

    <TableData
      even-gaps
      :row-click="(r) => openEdit(asType(r))"
      :columns="columns"
      :rows="rows"
      :per-page="Math.max(rows.length, 1)"
      :loading="loading"
      :empty-title="t('trips.vehicles.emptyTitle')"
      :empty-description="t('trips.vehicles.emptyDescription')"
      empty-icon="material-symbols:airport-shuttle-outline"
      data-cy="vehicle-list"
      @edit="(r) => openEdit(asType(r))"
      @delete="(r) => requestDelete(asType(r))"
    >
      <template #cell-name="{ row: r, isMobile }">
        <div class="min-w-0" :data-cy="isMobile ? undefined : `vehicle-row-${asType(r).id}`">
          <p class="flex flex-wrap items-center gap-2">
            <span class="font-medium">{{ asType(r).name }}</span>
            <UBadge v-if="asType(r).has_crane" color="secondary" variant="subtle" size="sm">{{ t('trips.vehicles.crane') }}</UBadge>
          </p>
        </div>
      </template>
      <template #cell-count="{ row: r }">{{ t('trips.vehicles.cars', { count: asType(r).count }) }}</template>
      <template #cell-perDay="{ row: r }">
        <span class="block">{{ asType(r).trips_per_day }}</span>
        <span class="block text-xs text-(--color-gray)">{{ t('trips.vehicles.dailyTrips', { total: dailyTripCapacity(asType(r)) }) }}</span>
        <span v-if="asType(r).hours_per_day" class="block text-xs text-(--color-gray)">{{ t('trips.vehicles.dailyHours', { hours: asType(r).hours_per_day }) }}</span>
      </template>
      <template #cell-capacity="{ row: r }">{{ num(asType(r).max_weight_kg) }} {{ t('trips.load.unitKg') }}</template>
      <template #cell-size="{ row: r }">
        <span class="block">{{ asType(r).max_volume_m3 ? `${num(asType(r).max_volume_m3!)} ${t('trips.load.unitM3')}` : t('trips.vehicles.unlimited') }}</span>
        <span class="block text-xs text-(--color-gray)">{{ asType(r).max_length_m ? `${num(asType(r).max_length_m!)} ${t('trips.load.unitM')}` : t('trips.vehicles.unlimited') }}</span>
      </template>
      <template #cell-branch="{ row: r }">{{ branchName(asType(r)) }}</template>
    </TableData>

    <TripCapacityExample v-if="rows.length" class="mt-6" :types="rows" />

    <UModal v-model:open="formOpen" :title="editing ? t('trips.vehicles.form.editTitle', { name: editing.name }) : t('trips.vehicles.form.createTitle')">
      <template #body>
        <Form id="vehicle-form" class="grid gap-4 sm:grid-cols-2" @submit="onSubmit">
          <InputText v-model="form.name" class="sm:col-span-2" :label="t('trips.vehicles.form.name')" :placeholder="t('trips.vehicles.form.namePlaceholder')" name="name" rules="required|max:60" size="lg" data-cy="vehicle-name" />
          <div>
            <InputText v-model="form.count" :label="t('trips.vehicles.form.count')" name="count" rules="required|stock_quantity" inputmode="numeric" size="lg" data-cy="vehicle-count" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('trips.vehicles.form.countHint') }}</p>
          </div>
          <div>
            <InputText v-model="form.trips_per_day" :label="t('trips.vehicles.form.perDay')" name="trips_per_day" rules="required|positive_amount" inputmode="numeric" size="lg" data-cy="vehicle-per-day" />
            <p class="mt-1 text-xs text-(--color-gray)" data-cy="vehicle-per-day-hint">{{ t('trips.vehicles.form.perDayHint', { total: formDailyTotal }) }}</p>
          </div>
          <div class="sm:col-span-2">
            <InputText v-model="form.hours_per_day" :label="t('trips.vehicles.form.hoursPerDay')" name="hours_per_day" :rules="blank(form.hours_per_day) ? '' : 'positive_amount'" inputmode="decimal" :decimals="1" size="lg" data-cy="vehicle-hours" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('trips.vehicles.form.hoursPerDayHint') }}</p>
          </div>
          <InputText v-model="form.max_weight_kg" :label="t('trips.vehicles.form.weight')" name="max_weight_kg" rules="required|positive_amount" inputmode="decimal" thousands :decimals="2" size="lg" data-cy="vehicle-weight" />
          <div>
            <InputText v-model="form.max_volume_m3" :label="t('trips.vehicles.form.volume')" name="max_volume_m3" :rules="blank(form.max_volume_m3) ? '' : 'positive_amount'" inputmode="decimal" thousands :decimals="2" size="lg" data-cy="vehicle-volume" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('trips.vehicles.form.volumeHint') }}</p>
          </div>
          <div class="sm:col-span-2">
            <InputText v-model="form.max_length_m" :label="t('trips.vehicles.form.length')" name="max_length_m" :rules="blank(form.max_length_m) ? '' : 'positive_amount'" inputmode="decimal" thousands :decimals="2" size="lg" data-cy="vehicle-length" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('trips.vehicles.form.lengthHint') }}</p>
          </div>
          <div class="flex items-start justify-between gap-3 sm:col-span-2">
            <div>
              <p class="text-sm">{{ t('trips.vehicles.form.crane') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('trips.vehicles.form.craneHint') }}</p>
            </div>
            <USwitch v-model="form.has_crane" :aria-label="t('trips.vehicles.form.crane')" data-cy="vehicle-crane" />
          </div>
          <div class="sm:col-span-2">
            <InputSelect v-model="form.branch_id" :label="t('trips.vehicles.form.branch')" :options="branchOptions" name="branch_id" size="lg" data-cy="vehicle-branch" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('trips.vehicles.form.branchHint') }}</p>
          </div>
        </Form>
      </template>
      <template #footer>
        <div class="grid w-full grid-cols-2 gap-3">
          <ButtonPrimary cancel block :label="t('trips.vehicles.form.cancel')" :loading-auto="false" @click="formOpen = false" />
          <ButtonPrimary type="submit" form="vehicle-form" block :label="editing ? t('trips.vehicles.form.save') : t('trips.vehicles.form.create')" :loading="saving" :loading-auto="false" data-cy="vehicle-save" />
        </div>
      </template>
    </UModal>

    <ConfirmDeleteModal v-model:open="deleteOpen" :name="deleteName" @confirm="confirmDelete" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { dailyTripCapacity } from '~/composables/utils/useTrips'

// Admin: the vehicle types the shop has. Every vehicle is shared by all
// branches for now; a type can be kept for one branch (branch_id) later on.
const { t } = useI18n()

definePageMeta({ adminOnly: true })
useHead({ title: t('trips.vehicles.pageTitle') })

const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFieldErrors = useApiFieldErrors()
const tripsStore = useTripsStore()
const branchStore = useBranchStore()

const rows = ref<VehicleType[]>([])
const loading = ref(true)
const asType = (row: TableRowData) => row as unknown as VehicleType
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

const load = async () => {
  try {
    rows.value = await tripsStore.fetchVehicleTypes()
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  load()
  branchStore.ensureLoaded().catch(notifyApiError)
})

const ALL = 'all'
const branchOptions = computed(() => [{ label: t('trips.vehicles.allBranches'), value: ALL }, ...branchStore.items.map(b => ({ label: b.name, value: String(b.id) }))])
const branchName = (type: VehicleType) => (type.branch_id === null ? t('trips.vehicles.allBranches') : branchStore.items.find(b => b.id === type.branch_id)?.name ?? '')

const columns = computed<TableDataColumn[]>(() => [
  { label: t('trips.vehicles.columns.name'), align: 'left', field: 'name', wrap: true },
  { label: t('trips.vehicles.columns.count'), align: 'left', field: 'count' },
  { label: t('trips.vehicles.columns.perDay'), align: 'left', field: 'perDay' },
  { label: t('trips.vehicles.columns.capacity'), align: 'left', field: 'capacity' },
  { label: t('trips.vehicles.columns.size'), align: 'left', field: 'size' },
  { label: t('trips.vehicles.columns.branch'), align: 'left', field: 'branch', wrap: true },
  {
    label: t('global.table.actions'),
    field: 'actions',
    type: TABLE_CARD_TYPE.ACTION,
    rowName: r => asType(r).name,
    actions: [
      { label: t('global.table.rowActions.edit'), emitName: 'edit', icon: 'material-symbols:edit-outline', color: 'primary' },
      { label: t('global.table.rowActions.delete'), emitName: 'delete', icon: 'material-symbols:delete-outline', color: 'error' },
    ],
  },
])

// ── Delete (refused while trips use it) ──
const { open: deleteOpen, targetName: deleteName, requestDelete, confirmDelete } = useDeleteConfirm<VehicleType>({
  remove: type => tripsStore.removeVehicleType(type.id),
  name: type => type.name,
  deletedMessage: type => t('trips.vehicles.deleted', { name: type.name }),
  onDeleted: (type) => {
    rows.value = rows.value.filter(v => v.id !== type.id)
  },
})

// ── Form ──
const formOpen = ref(false)
const editing = ref<VehicleType | null>(null)
const saving = ref(false)
const blank = (v: unknown) => String(v ?? '').trim() === ''
const toNumber = (v: unknown) => Number(String(v ?? '').replace(/,/g, ''))
const emptyForm = () => ({ name: '', count: '1' as number | string, trips_per_day: '3' as number | string, hours_per_day: '' as number | string, max_weight_kg: '' as number | string, max_volume_m3: '' as number | string, max_length_m: '' as number | string, has_crane: false, branch_id: ALL })
const form = reactive(emptyForm())
const formDailyTotal = computed(() => (toNumber(form.count) || 0) * (toNumber(form.trips_per_day) || 0))

const openCreate = () => {
  editing.value = null
  Object.assign(form, emptyForm())
  formOpen.value = true
}
const openEdit = (type: VehicleType) => {
  editing.value = type
  Object.assign(form, {
    name: type.name, count: type.count, trips_per_day: type.trips_per_day, hours_per_day: type.hours_per_day ?? '', max_weight_kg: type.max_weight_kg,
    max_volume_m3: type.max_volume_m3 ?? '', max_length_m: type.max_length_m ?? '', has_crane: type.has_crane, branch_id: type.branch_id === null ? ALL : String(type.branch_id),
  })
  formOpen.value = true
}

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  saving.value = true
  const payload: VehicleTypeSavePayload = {
    name: form.name.trim(),
    count: toNumber(form.count),
    trips_per_day: toNumber(form.trips_per_day),
    hours_per_day: blank(form.hours_per_day) ? null : toNumber(form.hours_per_day),
    max_weight_kg: toNumber(form.max_weight_kg),
    max_volume_m3: blank(form.max_volume_m3) ? null : toNumber(form.max_volume_m3),
    max_length_m: blank(form.max_length_m) ? null : toNumber(form.max_length_m),
    has_crane: form.has_crane,
    branch_id: form.branch_id === ALL ? null : Number(form.branch_id),
  }
  try {
    if (editing.value) {
      const saved = await tripsStore.updateVehicleType(editing.value.id, payload)
      rows.value = rows.value.map(v => (v.id === saved.id ? saved : v))
      success(t('trips.vehicles.form.updated'))
    } else {
      rows.value.push(await tripsStore.createVehicleType(payload))
      success(t('trips.vehicles.form.created'))
    }
    formOpen.value = false
  } catch (err) {
    if (!showFieldErrors(err, context.setErrors, values)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
