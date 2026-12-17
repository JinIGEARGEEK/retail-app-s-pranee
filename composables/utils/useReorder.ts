// "Order again": puts a past order's items back in the cart at today's
// prices and stock. Items no longer sold, or out of stock, are skipped; a
// quantity above what's left is capped. Returns what happened so the page
// can say so. The branch must still be open for orders.
export interface ReorderResult {
  added: number
  capped: number
  skipped: number
}

export const planReorder = (items: Pick<OrderItem, 'product_id' | 'quantity' | 'config'>[], products: Product[]) => {
  const result: ReorderResult = { added: 0, capped: 0, skipped: 0 }
  const lines: { product: Product, quantity: number, config: LineConfig | null }[] = []
  for (const item of items) {
    const product = products.find(p => p.id === item.product_id)
    if (!product?.in_stock) {
      result.skipped++
      continue
    }
    // Made to order: the same size and options, if the item still offers them.
    if (product.kind === 'custom' && (!item.config || !product.custom || configProblem(product.custom, item.config))) {
      result.skipped++
      continue
    }
    const quantity = Math.min(item.quantity, lineLimit(product))
    if (quantity < item.quantity) result.capped++
    lines.push({ product, quantity, config: item.config ?? null })
    result.added++
  }
  return { lines, result }
}

export const useReorder = () => {
  const cartStore = useCartStore()
  const branchStore = useBranchStore()
  const catalogStore = useCatalogStore()

  // false: the branch isn't taking orders any more.
  const reorder = async (order: Pick<Order, 'branch_id' | 'items'>): Promise<ReorderResult | false> => {
    await branchStore.ensureLoaded()
    const branch = branchStore.items.find(b => b.id === order.branch_id && b.is_active)
    if (!branch) return false
    const products = await catalogStore.fetchProducts(branch.id)
    const { lines, result } = planReorder(order.items, products)
    // A cart from another branch is replaced (the page confirmed first).
    if (cartStore.branchId !== branch.id) cartStore.clear()
    for (const line of lines) {
      // The same item (and pick) adds to its line.
      cartStore.add(branch.id, line.product, line.quantity, line.config)
    }
    branchStore.select(branch.id)
    cartStore.syncProducts(branch.id, products)
    return result
  }

  // The cart holds another branch's items that reordering would replace.
  const replacesCart = (branchId: number) => !cartStore.isEmpty && cartStore.branchId !== branchId

  return { reorder, replacesCart }
}
