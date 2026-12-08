<template>
  <UCard data-cy="customer-note-panel">
    <template #header>
      <div class="flex items-center gap-2">
        <UIcon name="material-symbols:sticky-note-2-outline" class="size-5 text-(--color-primary)" aria-hidden="true" />
        <p class="flex-1 font-medium">{{ t('customers.detail.note.heading') }}</p>
        <span class="inline-flex items-center gap-1 rounded bg-(--color-light-gray-1) px-1.5 py-0.5 text-[11px] leading-none text-(--color-dark-gray) ring ring-(--color-light-gray-2)">
          <UIcon name="material-symbols:lock-outline" class="size-3" aria-hidden="true" />
          {{ t('customers.detail.note.staffOnly') }}
        </span>
      </div>
    </template>

    <div v-if="editing" class="flex flex-col gap-2">
      <UTextarea
        v-model="draft"
        :rows="3"
        autoresize
        autofocus
        :maxlength="NOTE_MAX"
        :placeholder="t('customers.detail.note.placeholder')"
        :aria-label="t('customers.detail.note.heading')"
        class="w-full"
        data-cy="customer-note-input"
        @keydown.meta.enter.prevent="save"
        @keydown.ctrl.enter.prevent="save"
        @keydown.esc="editing = false"
      />
      <div class="flex justify-end gap-2">
        <UButton variant="outline" color="neutral" size="sm" class="rounded-lg" :label="t('customers.detail.note.cancel')" @click="() => { editing = false }" />
        <UButton size="sm" class="rounded-lg" :label="t('customers.detail.note.save')" :loading="saving" data-cy="customer-note-save" @click="save" />
      </div>
    </div>

    <div v-else-if="note" class="relative rounded-lg bg-(--color-warning-bg) px-3 py-2.5 pr-10 ring ring-(--color-brand-yellow)/60" data-cy="customer-note">
      <p class="text-sm whitespace-pre-line" data-cy="customer-note-body">{{ note.body }}</p>
      <p class="mt-1.5 text-[11px] text-(--color-gray)">{{ t('customers.detail.note.editedBy', { name: note.updated_by_name, time: dateTimeFormat(note.updated_at) }) }}</p>
      <UButton
        icon="material-symbols:edit-outline"
        variant="ghost"
        color="primary"
        size="xs"
        class="absolute top-1.5 right-1.5"
        :aria-label="t('customers.detail.note.edit')"
        data-cy="customer-note-edit"
        @click="startEdit"
      />
    </div>

    <div v-else>
      <p class="mb-2 text-xs text-(--color-gray)">{{ t('customers.detail.note.hint') }}</p>
      <button
        type="button"
        class="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-(--color-light-gray-2) px-3 py-2.5 text-sm text-(--color-gray) transition-colors hover:border-(--color-primary) hover:text-(--color-primary)"
        data-cy="customer-note-add"
        @click="startEdit"
      >
        <UIcon name="material-symbols:add" class="size-4" aria-hidden="true" />
        {{ t('customers.detail.note.add') }}
      </button>
    </div>
  </UCard>
</template>

<script setup lang="ts">
// A pinned note the whole team sees on a customer (preferences, special
// arrangements). Never sent to the customer. Saving it empty removes it.
const props = defineProps<{ customerId: number }>()
const note = defineModel<OrderInternalNote | null>('note', { required: true })

const NOTE_MAX = 1000

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const customersStore = useCustomersStore()

const editing = ref(false)
const draft = ref('')
const saving = ref(false)

const startEdit = () => {
  draft.value = note.value?.body ?? ''
  editing.value = true
}

const save = async () => {
  if (saving.value) return
  saving.value = true
  try {
    note.value = await customersStore.saveNote(props.customerId, draft.value.trim())
    editing.value = false
    success(t(note.value ? 'customers.detail.note.saved' : 'customers.detail.note.removed'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    saving.value = false
  }
}
</script>
