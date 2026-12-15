<template>
  <UModal :open="open" :title="t('customers.segmentManage.title')" :description="t('customers.segmentManage.description')" @update:open="open = $event">
    <template #body>
      <ul v-if="store.items.length" class="mb-5 flex flex-col divide-y divide-(--color-light-gray-2) rounded-lg border border-(--color-light-gray-2)" data-cy="segment-manage-list">
        <li v-for="s in store.items" :key="s.id" class="flex items-start justify-between gap-3 px-3 py-2.5" :data-cy="`segment-manage-row-${s.id}`">
          <div class="min-w-0">
            <p class="text-sm font-medium">{{ s.name }}</p>
            <p v-if="s.description" class="text-xs text-(--color-gray)">{{ s.description }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('customers.segments.count', { count: s.customers ?? 0 }, s.customers ?? 0) }}</p>
          </div>
          <div class="flex shrink-0 gap-1">
            <UButton color="primary" variant="ghost" size="sm" class="rounded-lg" :label="t('global.table.rowActions.edit')" :data-cy="`segment-edit-${s.id}`" @click="startEdit(s)" />
            <UButton color="error" variant="ghost" size="sm" class="rounded-lg" :label="t('global.table.rowActions.delete')" :data-cy="`segment-delete-${s.id}`" @click="requestDelete(s)" />
          </div>
        </li>
      </ul>
      <p v-else class="mb-5 text-center text-sm text-(--color-gray)" data-cy="segment-manage-empty">{{ t('customers.segments.empty') }}</p>

      <Form id="segment-form" :key="editing?.id ?? 'new'" class="flex flex-col gap-3" @submit="onSubmit">
        <p class="text-sm font-medium">{{ editing ? t('customers.segmentManage.editTitle') : t('customers.segmentManage.addTitle') }}</p>
        <InputText v-model="form.name" :label="t('customers.segmentManage.name')" name="name" rules="required|max:40" maxlength="40" data-cy="segment-name" />
        <InputTextarea v-model="form.description" :label="t('customers.segmentManage.descriptionLabel')" name="description" rules="max:200" rows="2" maxlength="200" data-cy="segment-description" />
        <div class="flex justify-end gap-2">
          <ButtonPrimary v-if="editing" cancel :label="t('customers.segmentManage.cancelEdit')" :loading-auto="false" data-cy="segment-cancel-edit" @click="reset" />
          <ButtonPrimary type="submit" form="segment-form" :label="editing ? t('customers.segmentManage.save') : t('customers.segmentManage.add')" :loading="saving" :loading-auto="false" data-cy="segment-save" />
        </div>
      </Form>
    </template>
    <template #footer>
      <ButtonPrimary block cancel :label="t('customers.segmentManage.close')" :loading-auto="false" data-cy="segment-manage-close" @click="open = false" />
    </template>
  </UModal>

  <ConfirmDeleteModal v-model:open="deleteOpen" :name="deleteName" :body="t('customers.segmentManage.deleteBody', { name: deleteName })" @confirm="confirmDelete" />
</template>

<script setup lang="ts">
import type { SubmissionContext } from 'vee-validate'

// Admin: create, rename and delete the customer segments (name + short
// description). Staff then tag customers with them from the edit dialog.
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ changed: [] }>()

const { t } = useI18n()
const { success, error } = useNotify()
const showFieldErrors = useApiFieldErrors()
const store = useCustomerSegmentsStore()

const editing = ref<CustomerSegment | null>(null)
const saving = ref(false)
const form = reactive<CustomerSegmentPayload>({ name: '', description: '' })

const reset = () => {
  editing.value = null
  Object.assign(form, { name: '', description: '' })
}
const startEdit = (s: CustomerSegment) => {
  editing.value = s
  Object.assign(form, { name: s.name, description: s.description })
}
watch(open, (value) => {
  if (value) reset()
})

const onSubmit = async (values: Record<string, unknown>, context: SubmissionContext) => {
  if (saving.value) return
  saving.value = true
  try {
    const payload = { name: form.name.trim(), description: form.description.trim() }
    if (editing.value) await store.update(editing.value.id, payload)
    else await store.create(payload)
    success(t(editing.value ? 'customers.segmentManage.updated' : 'customers.segmentManage.created', { name: payload.name }))
    reset()
    emit('changed')
  } catch (err) {
    if (!showFieldErrors(err, context.setErrors, values)) error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}

const { open: deleteOpen, targetName: deleteName, requestDelete, confirmDelete } = useDeleteConfirm<CustomerSegment>({
  remove: s => store.remove(s.id),
  name: s => s.name,
  deletedMessage: s => t('global.table.rowActions.deleted', { name: s.name }),
  onDeleted: (s) => {
    if (editing.value?.id === s.id) reset()
    emit('changed')
  },
})
</script>
