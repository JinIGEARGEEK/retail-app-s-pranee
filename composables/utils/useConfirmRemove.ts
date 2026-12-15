// Asks before removing something that is not an API delete: a row in a form
// (transfer account, delivery area, break), a cart line, a photo. The
// component renders
//   <ConfirmDeleteModal v-model:open="open" :name="targetName" @confirm="confirm" />
// `request(item)` opens it, `confirm` runs `remove(item)` and closes it.
// Without a `name` the dialog falls back to its generic question. For a
// record deleted through the API, use `useDeleteConfirm` instead.
export const useConfirmRemove = <T = true>(options: {
  remove: (item: T) => unknown
  name?: (item: T) => string
}) => {
  const open = ref(false)
  const target = ref<T | null>(null) as Ref<T | null>

  const request = (item: T = true as T) => {
    target.value = item
    open.value = true
  }

  // Keeps `target` so the dialog's text doesn't change while it fades out.
  const targetName = computed(() => (target.value !== null && options.name ? options.name(target.value) : ''))

  const confirm = () => {
    const item = target.value
    open.value = false
    if (item !== null) options.remove(item)
  }

  return { open, target, targetName, request, confirm }
}
