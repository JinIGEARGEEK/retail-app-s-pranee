<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-medium">{{ t('staff.heading') }}</h2>
        <p class="text-sm text-(--color-gray)">{{ t('staff.description') }}</p>
      </div>
      <ButtonPrimary icon="material-symbols:person-add-outline" :label="t('staff.add')" :loading-auto="false" data-cy="staff-add" @click="openCreate" />
    </div>

    <!-- Same shape as the other back-office lists: search + role / branch
    on top (role and branch fold behind "Filters" on phones), account status
    as quick-filter tiles at the top of the table card. Filtered here: the
    team is small and already loaded whole. -->
    <UCard class="mb-4" :ui="FILTER_PANEL_UI">
      <div class="flex flex-wrap items-center gap-2">
        <InputText
          v-model="search"
          size="lg"
          class="min-w-0 flex-1 basis-48 md:max-w-sm"
          :placeholder="t('staff.searchPlaceholder')"
          name="search"
          type="search"
          icon="material-symbols:search"
          data-cy="staff-search"
        />
        <MoreFilters :count="secondaryFilterCount">
          <InputSelect v-model="roleFilter" size="lg" class="w-full md:w-40" :options="roleFilterOptions" name="role" data-cy="staff-role-filter" />
          <InputSelect v-model="branchFilter" size="lg" class="w-full md:w-48" :options="branchFilterOptions" name="branch" data-cy="staff-branch-filter" />
        </MoreFilters>
        <ClearFiltersButton v-if="hasActiveFilters" @click="clearFilters" />
      </div>
    </UCard>

    <TableData
      even-gaps
      :row-click="(r) => openEdit(asMember(r))"
      :columns="columns"
      :rows="filteredMembers"
      :per-page="Math.max(filteredMembers.length, 1)"
      :loading="loading"
      :empty-title="t('staff.emptyTitle')"
      :empty-description="t('staff.emptyDescription')"
      empty-icon="material-symbols:badge-outline"
      :filtered="hasActiveFilters"
      data-cy="staff-list"
      @clear-filters="clearFilters"
      @edit="(r) => openEdit(asMember(r))"
      @delete="(r) => requestDelete(asMember(r))"
    >
      <template #toolbar>
        <FilterTiles
          v-model="statusFilter"
          class="p-2 sm:p-2.5"
          :items="statusTiles"
          :label="t('staff.statusFilter')"
          cy-prefix="staff-status-tile"
          data-cy="staff-status-filter"
        />
      </template>
      <!-- Who: name (+ "You"), then email and phone on one line. The row
      opens the edit dialog; the pencil is its keyboard / screen-reader way. -->
      <template #cell-name="{ row: r, isMobile }">
        <div class="flex min-w-0 items-center gap-2.5 md:max-w-80" :class="{ 'opacity-60': !asMember(r).is_active }" :data-cy="isMobile ? undefined : `staff-row-${asMember(r).id}`">
          <UAvatar :text="nameInitials(asMember(r).first_name, asMember(r).last_name)" class="shrink-0 bg-(--color-primary-bg) text-(--color-primary)" />
          <div class="min-w-0">
            <p class="flex flex-wrap items-center gap-1.5">
              <span class="font-medium">{{ asMember(r).first_name }} {{ asMember(r).last_name }}</span>
              <UBadge v-if="asMember(r).id === userStore.id" color="neutral" variant="subtle" size="sm">{{ t('staff.you') }}</UBadge>
            </p>
            <p class="truncate text-xs text-(--color-gray)">{{ asMember(r).email }} · <span class="tabular-nums">{{ phoneFormat(asMember(r).tel) }}</span></p>
          </div>
        </div>
      </template>
      <template #cell-role="{ row: r, isMobile }">
        <UBadge :color="asMember(r).role === 'Admin' ? 'primary' : 'secondary'" variant="subtle" :data-cy="isMobile ? undefined : `staff-role-${asMember(r).id}`">{{ roleLabel(asMember(r).role) }}</UBadge>
      </template>
      <template #cell-branches="{ row: r }">
        <span class="block text-sm md:max-w-64" :class="asMember(r).role === 'Admin' ? 'text-(--color-gray)' : ''">{{ branchesText(asMember(r)) }}</span>
      </template>
      <template #cell-status="{ row: r, isMobile }">
        <UBadge :color="STATUS_TONE[statusOf(asMember(r))]" variant="subtle" size="sm" :data-cy="isMobile ? undefined : `staff-status-${asMember(r).id}`">{{ t(`staff.tiles.${statusOf(asMember(r))}`) }}</UBadge>
      </template>
    </TableData>

    <!-- Create / edit -->
    <UModal v-model:open="formOpen" :title="editing ? t('staff.form.editTitle', { name: `${editing.first_name} ${editing.last_name}` }) : t('staff.form.createTitle')">
      <template #body>
        <Form id="staff-form" @submit="onSubmit">
          <div class="grid gap-4 sm:grid-cols-2">
            <InputText v-model="form.first_name" :label="t('staff.form.firstName')" name="first_name" rules="required|max:60" data-cy="staff-first-name" />
            <InputText v-model="form.last_name" :label="t('staff.form.lastName')" name="last_name" rules="required|max:60" data-cy="staff-last-name" />
            <InputText v-model="form.email" :label="t('staff.form.email')" name="email" type="email" rules="required|email" data-cy="staff-email" />
            <InputText v-model="form.tel" :label="t('staff.form.tel')" name="tel" type="tel" inputmode="tel" rules="required|phone" data-cy="staff-tel" />
          </div>

          <fieldset class="mt-4">
            <legend class="mb-2 text-sm">{{ t('staff.form.role') }}</legend>
            <URadioGroup
              v-model="form.role"
              :items="roleOptions"
              variant="card"
              :ui="{ fieldset: 'grid gap-2', item: 'w-full rounded-lg py-2.5 has-data-[state=checked]:ring-2 has-data-[state=checked]:ring-(--color-primary) has-data-[state=checked]:bg-(--color-primary-bg)' }"
              data-cy="staff-role"
            />
            <p v-if="roleError" class="mt-1 text-xs text-(--color-danger-text)">{{ roleError }}</p>
          </fieldset>

          <fieldset v-if="form.role === 'Staff'" class="mt-4">
            <legend class="text-sm">{{ t('staff.form.branches') }}</legend>
            <p class="mb-2 text-xs text-(--color-gray)">{{ t('staff.form.branchesHint') }}</p>
            <div class="flex flex-col gap-2">
              <UCheckbox
                v-for="branch in branchStore.items"
                :key="branch.id"
                :model-value="form.branch_ids.includes(branch.id)"
                :label="branch.name"
                :data-cy="`staff-branch-${branch.id}`"
                @update:model-value="toggleBranch(branch.id, !!$event)"
              />
            </div>
            <p v-if="branchesError" class="mt-1 text-xs text-(--color-danger-text)" data-cy="staff-branches-error">{{ branchesError }}</p>
          </fieldset>

          <div v-if="editing" class="mt-4 flex items-start justify-between gap-3 border-t border-(--color-light-gray-2) pt-4">
            <div>
              <p class="text-sm">{{ t('staff.form.active') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('staff.form.activeHint') }}</p>
              <p v-if="activeError" class="mt-1 text-xs text-(--color-danger-text)">{{ activeError }}</p>
            </div>
            <USwitch v-model="form.is_active" :disabled="editing.id === userStore.id" :aria-label="t('staff.form.active')" data-cy="staff-active" />
          </div>

          <UButton
            v-if="editing"
            class="mt-4 rounded-lg"
            color="warning"
            variant="outline"
            icon="material-symbols:lock-reset"
            :label="t('staff.form.resetPassword')"
            :loading="resetting"
            data-cy="staff-reset-password"
            @click="onResetPassword"
          />
        </Form>
      </template>
      <template #footer>
        <div class="grid w-full grid-cols-2 gap-3">
          <ButtonPrimary cancel block :label="t('staff.form.cancel')" :loading-auto="false" @click="formOpen = false" />
          <ButtonPrimary type="submit" form="staff-form" block :label="editing ? t('staff.form.save') : t('staff.form.create')" :loading="saving" :loading-auto="false" data-cy="staff-save" />
        </div>
      </template>
    </UModal>

    <ConfirmDeleteModal v-model:open="deleteOpen" :name="deleteName" @confirm="confirmDelete" />

    <!-- One-time temporary password -->
    <UModal v-model:open="passwordOpen" :title="t('staff.password.title')" :description="issued ? t('staff.password.body', { name: issued.staff.first_name }) : undefined" :dismissible="false">
      <template #body>
        <div v-if="issued" class="flex items-center justify-between gap-3 rounded-lg bg-(--color-light-gray-1) px-4 py-3">
          <span class="font-mono text-lg tracking-wider" data-cy="staff-temp-password">{{ issued.temporary_password }}</span>
          <UButton color="primary" variant="outline" class="rounded-lg" icon="material-symbols:content-copy-outline" :label="t('staff.password.copy')" @click="copyPassword" />
        </div>
      </template>
      <template #footer>
        <ButtonPrimary block :label="t('staff.password.done')" :loading-auto="false" data-cy="staff-password-done" @click="passwordOpen = false" />
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { nameInitials } from '~/composables/utils/useInitials'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { FILTER_PANEL_UI } from '~/constants/ui'
import type { FilterTile } from '~/components/FilterTiles.vue'
import type { BadgeColor } from '~/composables/utils/useBadgeColor'

// Admin: back-office accounts. New accounts get a one-time temporary
// password; the person sets their own at first sign-in.
const { t } = useI18n()

definePageMeta({ adminOnly: true })
useHead({ title: t('staff.pageTitle') })

const { phoneFormat } = useFormatter()
const { roleLabel } = useRole()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFieldErrors = useApiFieldErrors()
const staffStore = useStaffStore()
const branchStore = useBranchStore()
const userStore = useUserStore()

const members = ref<StaffMember[]>([])
const loading = ref(true)

const load = async () => {
  try {
    members.value = await staffStore.fetchAll()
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

const branchesText = (member: StaffMember) => member.role === 'Admin'
  ? t('staff.allBranches')
  : member.branch_ids.map(id => branchStore.items.find(b => b.id === id)?.name).filter(Boolean).join(', ')

// ── List: search, role / branch, status tiles ──
type StaffStatus = 'active' | 'pending' | 'inactive'
const STATUS_TONE = { active: 'success', pending: 'warning', inactive: 'neutral' } as const satisfies Record<StaffStatus, BadgeColor>
const statusOf = (member: StaffMember): StaffStatus =>
  !member.is_active ? 'inactive' : member.must_change_password ? 'pending' : 'active'
const asMember = (row: TableRowData) => row as unknown as StaffMember

const search = useQuerySyncedRef('search', '', 200)
const roleFilter = useQuerySyncedRef('role')
const branchFilter = useQuerySyncedRef('branch')
const statusFilter = useQuerySyncedRef('status')

const roleFilterOptions = computed(() => [
  { label: t('staff.allRoles'), value: 'all' },
  ...(['Admin', 'Staff'] as const).map(value => ({ label: roleLabel(value), value })),
])
const branchFilterOptions = computed(() => [
  { label: t('staff.allBranches'), value: 'all' },
  ...branchStore.items.map(b => ({ label: b.name, value: String(b.id) })),
])

const { secondaryCount: secondaryFilterCount, hasActive: hasActiveFilters, clear: clearFilters } = useListFilters({
  search,
  filters: [
    { ref: roleFilter, secondary: true },
    { ref: branchFilter, secondary: true },
    { ref: statusFilter },
  ],
})

// Search, role and branch first; the tiles count within that.
const narrowed = computed(() => {
  const q = search.value.trim().toLowerCase()
  const digits = q.replace(/\D/g, '')
  return members.value.filter((m) => {
    if (roleFilter.value !== 'all' && m.role !== roleFilter.value) return false
    // Admins work across every branch.
    if (branchFilter.value !== 'all' && m.role !== 'Admin' && !m.branch_ids.includes(Number(branchFilter.value))) return false
    if (!q) return true
    return `${m.first_name} ${m.last_name}`.toLowerCase().includes(q)
      || m.email.toLowerCase().includes(q)
      || (digits.length > 0 && m.tel.includes(digits))
  })
})
const filteredMembers = computed(() =>
  (statusFilter.value === 'all' ? narrowed.value : narrowed.value.filter(m => statusOf(m) === statusFilter.value)) as unknown as TableRowData[])

const statusTiles = computed<FilterTile[]>(() => {
  const count = (s: StaffStatus) => narrowed.value.filter(m => statusOf(m) === s).length
  return [
    { value: 'all', label: t('staff.tiles.all'), count: narrowed.value.length, tone: 'plain' },
    { value: 'active', label: t('staff.tiles.active'), count: count('active'), tone: STATUS_TONE.active },
    { value: 'pending', label: t('staff.tiles.pending'), title: t('staff.mustChange'), count: count('pending'), tone: STATUS_TONE.pending, urgent: count('pending') > 0 },
    { value: 'inactive', label: t('staff.tiles.inactive'), count: count('inactive'), tone: STATUS_TONE.inactive },
  ]
})

const columns = computed<TableDataColumn[]>(() => [
  { label: t('staff.columns.name'), align: 'left', field: 'name', wrap: true },
  { label: t('staff.columns.role'), align: 'left', field: 'role' },
  { label: t('staff.columns.branches'), align: 'left', field: 'branches', wrap: true },
  { label: t('staff.columns.status'), align: 'left', field: 'status' },
  {
    label: t('global.table.actions'),
    field: 'actions',
    type: TABLE_CARD_TYPE.ACTION,
    rowName: r => `${asMember(r).first_name} ${asMember(r).last_name}`,
    actions: [
      { label: t('global.table.rowActions.edit'), emitName: 'edit', icon: 'material-symbols:edit-outline', color: 'primary' },
      // Not your own account (the server refuses it too).
      { label: t('global.table.rowActions.delete'), emitName: 'delete', icon: 'material-symbols:delete-outline', color: 'error', hideIf: r => asMember(r).id === userStore.id },
    ],
  },
])

// ── Delete: never yourself or the last active Admin (422) ──
const { open: deleteOpen, targetName: deleteName, requestDelete, confirmDelete } = useDeleteConfirm<StaffMember>({
  remove: member => staffStore.remove(member.id),
  name: member => `${member.first_name} ${member.last_name}`,
  deletedMessage: member => t('global.table.rowActions.deleted', { name: `${member.first_name} ${member.last_name}` }),
  onDeleted: (member) => {
    members.value = members.value.filter(m => m.id !== member.id)
  },
})

const roleOptions = computed(() => (['Staff', 'Admin'] as const).map(value => ({ value, label: roleLabel(value), description: t(`staff.roles.${value}`) })))

// ── Form ──
const formOpen = ref(false)
const editing = ref<StaffMember | null>(null)
const saving = ref(false)
const emptyForm = (): StaffSavePayload => ({ first_name: '', last_name: '', email: '', tel: '', role: 'Staff', branch_ids: [], is_active: true })
const form = reactive<StaffSavePayload>(emptyForm())
const branchesError = ref('')
const roleError = ref('')
const activeError = ref('')

const resetErrors = () => {
  branchesError.value = ''
  roleError.value = ''
  activeError.value = ''
}
const openCreate = () => {
  editing.value = null
  Object.assign(form, emptyForm())
  resetErrors()
  formOpen.value = true
}
const openEdit = (member: StaffMember) => {
  editing.value = member
  Object.assign(form, { ...member, branch_ids: [...member.branch_ids] })
  resetErrors()
  formOpen.value = true
}
const toggleBranch = (id: number, on: boolean) => {
  form.branch_ids = on ? [...new Set([...form.branch_ids, id])] : form.branch_ids.filter(b => b !== id)
  branchesError.value = ''
}

const upsert = (member: StaffMember) => {
  const index = members.value.findIndex(m => m.id === member.id)
  if (index >= 0) members.value[index] = member
  else members.value.push(member)
}

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  if (form.role === 'Staff' && !form.branch_ids.length) {
    branchesError.value = t('staff.form.branchesRequired')
    return
  }
  saving.value = true
  resetErrors()
  const payload: StaffSavePayload = {
    ...form,
    first_name: form.first_name.trim(),
    last_name: form.last_name.trim(),
    email: form.email.trim(),
    tel: form.tel.replace(/\D/g, ''),
    branch_ids: form.role === 'Admin' ? [] : form.branch_ids,
  }
  try {
    if (editing.value) {
      const saved = await staffStore.update(editing.value.id, payload)
      upsert(saved)
      // Changing your own role/branches: refresh what the UI lets you do.
      if (saved.id === userStore.id) userStore.$patch({ role: saved.role, branch_ids: saved.branch_ids })
      success(t('staff.form.updated', { name: saved.first_name }))
    } else {
      const created = await staffStore.create(payload)
      upsert(created.staff)
      issued.value = created
      passwordOpen.value = true
      success(t('staff.form.created', { name: created.staff.first_name }))
    }
    formOpen.value = false
  } catch (err) {
    const fields = getApiErrorFields(err) ?? {}
    const fieldMessage = (code?: string) => (code ? t(`global.apiFieldError.${code}`) : '')
    branchesError.value = fieldMessage(fields.branch_ids?.[0])
    roleError.value = fieldMessage(fields.role?.[0])
    activeError.value = fieldMessage(fields.is_active?.[0])
    const shown = showFieldErrors(err, context.setErrors, values)
    if (!shown && !branchesError.value && !roleError.value && !activeError.value) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}

// ── Temporary password ──
const passwordOpen = ref(false)
const issued = ref<StaffCreated | null>(null)
const resetting = ref(false)

const onResetPassword = async () => {
  if (!editing.value || resetting.value) return
  resetting.value = true
  try {
    issued.value = await staffStore.resetPassword(editing.value.id)
    upsert(issued.value.staff)
    formOpen.value = false
    passwordOpen.value = true
    success(t('staff.password.resetDone', { name: issued.value.staff.first_name }))
  } catch (err) {
    notifyApiError(err)
  } finally {
    resetting.value = false
  }
}

const copyPassword = async () => {
  if (!issued.value) return
  try {
    await navigator.clipboard.writeText(issued.value.temporary_password)
    success(t('staff.password.copied'))
  } catch {
    error(t('global.genericError'))
  }
}
</script>
