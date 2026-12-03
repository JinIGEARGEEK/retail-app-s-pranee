// Choosing a branch. A cart holds one branch's prices and stock, so moving
// to another branch with items in the cart asks first and then empties it.
// The caller renders the confirmation:
//   <ConfirmDeleteModal v-model:open="confirmOpen" ... @confirm="confirmSwitch" />
export const useBranchSwitch = (onSwitched?: (branch: Branch) => void) => {
  const branchStore = useBranchStore()
  const cartStore = useCartStore()

  const pending = ref<Branch | null>(null)
  const confirmOpen = ref(false)

  const apply = (branch: Branch) => {
    branchStore.select(branch.id)
    onSwitched?.(branch)
  }

  const choose = (branch: Branch) => {
    if (!cartStore.isEmpty && cartStore.branchId !== branch.id) {
      pending.value = branch
      confirmOpen.value = true
      return
    }
    apply(branch)
  }

  const confirmSwitch = () => {
    if (!pending.value) return
    cartStore.clear()
    confirmOpen.value = false
    apply(pending.value)
    pending.value = null
  }

  return { choose, confirmOpen, confirmSwitch, cartCount: computed(() => cartStore.count) }
}
