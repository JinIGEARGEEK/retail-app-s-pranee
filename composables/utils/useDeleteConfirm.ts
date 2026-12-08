import { useI18n } from 'vue-i18n'

// Every delete asks first. A list's Delete action calls `requestDelete(row)`;
// the page renders
//   <ConfirmDeleteModal v-model:open="open" :name="targetName" @confirm="confirmDelete" />
// and `confirmDelete` runs `remove`, closes the dialog, toasts `deletedMessage`
// and calls `onDeleted`. A refusal (422 `id: <code>`, e.g. the record is on
// past orders) is toasted in words from `global.apiFieldError.<code>`.
export const useDeleteConfirm = <T>(options?: {
  remove: (item: T) => Promise<unknown>
  name?: (item: T) => string
  deletedMessage?: (item: T) => string
  onDeleted?: (item: T) => unknown
}) => {
  const { t, te } = useI18n()
  const { success, error } = useNotify()
  const open = ref(false)
  const target = ref<T | null>(null) as Ref<T | null>

  const requestDelete = (item: T) => {
    target.value = item
    open.value = true
  }

  // Keeps `target` so the dialog's text doesn't change while it fades out.
  const closeDelete = () => {
    open.value = false
  }

  const targetName = computed(() => (target.value && options?.name ? options.name(target.value) : ''))

  const confirmDelete = async () => {
    const item = target.value
    if (!item || !options) return
    try {
      await options.remove(item)
      closeDelete()
      if (options.deletedMessage) success(options.deletedMessage(item))
      await options.onDeleted?.(item)
    } catch (err) {
      closeDelete()
      const code = getApiErrorFields(err)?.id?.[0]
      error(code ? apiFieldErrorMessage(code, t, te) : getApiErrorMessage(err, t('global.genericError')))
    }
  }

  return {
    open,
    target,
    targetName,
    requestDelete,
    closeDelete,
    confirmDelete,
  }
}
