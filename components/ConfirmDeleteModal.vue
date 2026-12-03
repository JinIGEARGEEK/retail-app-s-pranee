<template>
  <!-- `title` prop (not a custom #header slot) so the dialog has an
  accessible name: Reka wires it up as DialogTitle / aria-labelledby. -->
  <UModal :open="open" :title="modalTitle" @update:open="emit('update:open', $event)">
    <template #body>
      <p class="text-center">
        <template v-if="body">{{ body }}</template>
        <i18n-t v-else-if="name" :keypath="restorable ? 'global.confirmDeleteModal.trashBody' : 'global.confirmDeleteModal.confirmBody'" tag="span">
          <template #name><strong>{{ name }}</strong></template>
        </i18n-t>
        <template v-else>{{ restorable ? t('global.confirmDeleteModal.trashBodyFallback') : t('global.confirmDeleteModal.confirmBodyFallback') }}</template>
      </p>
      <p
        v-if="restorable"
        class="mt-2 flex items-center justify-center gap-1 text-xs text-(--color-gray)"
        data-cy="confirm-delete-restorable-hint"
      >
        <UIcon name="material-symbols:restore-from-trash-outline" class="size-4 shrink-0" />
        {{ t('global.confirmDeleteModal.trashHint') }}
      </p>
      <!-- Extra inputs the confirmation needs (e.g. the Users list's
      "Reassign open records to…" picker). -->
      <div v-if="$slots.default" class="mt-4">
        <slot />
      </div>
    </template>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-3">
        <ButtonPrimary :label="cancelLabel || t('global.confirmDeleteModal.cancel')" cancel block @click="emit('update:open', false)" />
        <ButtonPrimary ref="confirmButtonRef" :label="modalConfirmLabel" :color="confirmColor" block data-cy="confirm-delete-confirm" @click="onConfirm" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const emitConfirm = useAwaitableEmit('confirm')

const props = withDefaults(defineProps<{
  open: boolean
  // Default copy asks "delete <name>?" — pass `body` to override with a
  // fully custom question for non-delete confirmations (e.g. marking done).
  name?: string
  title?: string
  body?: string
  cancelLabel?: string
  confirmLabel?: string
  confirmColor?: 'error' | 'success' | 'primary' | 'secondary' | 'info' | 'warning' | 'neutral'
  // The record is soft-deleted (any soft-deleted entity) and can
  // be restored from /admin/trash — swaps the default "cannot be undone"
  // copy for "Move to Trash" wording plus a hint that an Admin/Store
  // Manager can restore it. An explicit title/body/confirmLabel still wins.
  restorable?: boolean
}>(), {
  name: '',
  title: undefined,
  body: undefined,
  cancelLabel: undefined,
  confirmLabel: undefined,
  confirmColor: 'error',
  restorable: false,
})

const modalTitle = computed(() => props.title
  || (props.restorable ? t('global.confirmDeleteModal.trashTitle') : t('global.confirmDeleteModal.title')))
const modalConfirmLabel = computed(() => props.confirmLabel
  || (props.restorable ? t('global.confirmDeleteModal.moveToTrash') : t('global.confirmDeleteModal.delete')))

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: []
}>()

// Focus the confirm button whenever the modal opens so a keyboard/Enter-key
// user can confirm without reaching for the mouse — matches native dialog
// expectations (Enter activates the focused/default action).
const confirmButtonRef = useTemplateRef<{ $el: HTMLElement }>('confirmButtonRef')
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  nextTick(() => confirmButtonRef.value?.$el?.focus())
})

// Awaits the caller's (usually async) delete, so the button's loadingAuto
// spinner and re-click guard track it.
const onConfirm = async () => {
  await emitConfirm()
}
</script>
