// The shopping cart. A cart belongs to one branch (prices/stock are per
// branch): switching branch clears it (see pages/index.vue). Persisted to
// localStorage so a reload keeps it; cleared on logout and after checkout.
const STORAGE_KEY = 'cart'

interface CartState {
  branchId: number | null
  lines: CartLine[]
  // The header's cart slideover, opened from anywhere.
  drawerOpen: boolean
}

const readStored = (): Pick<CartState, 'branchId' | 'lines'> => {
  if (!import.meta.client) return { branchId: null, lines: [] }
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (stored && Array.isArray(stored.lines)) return { branchId: stored.branchId ?? null, lines: stored.lines }
  } catch { /* corrupt → empty cart */ }
  return { branchId: null, lines: [] }
}

export const MAX_LINE_QUANTITY = 9999

// The most of a product one cart line may hold: its branch stock (as of
// the product snapshot), never more than the line cap. Old carts saved
// before stock existed have no `stock` → only the line cap applies.
export const lineLimit = (product: Product) => Math.min(MAX_LINE_QUANTITY, product.stock ?? MAX_LINE_QUANTITY)

export const useCartStore = defineStore('cart', {
  state: (): CartState => ({
    ...readStored(),
    drawerOpen: false,
  }),
  getters: {
    count: (state): number => state.lines.reduce((sum, line) => sum + line.quantity, 0),
    // How many different items (lines): what badges show, since units mix
    // (500 bricks + 10 bags is 2 items, not 510).
    lineCount: (state): number => state.lines.length,
    total: (state): number => roundSatang(state.lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0)),
    // Total weight in kg (delivery is charged by it); items without a weight count 0.
    weightKg: (state): number => Math.round(state.lines.reduce((sum, line) => sum + (line.product.weight_kg ?? 0) * line.quantity, 0) * 1000) / 1000,
    // Contractor accounts: how much less than general prices this cart costs.
    savings: (state): number => roundSatang(state.lines.reduce((sum, line) =>
      sum + Math.max(0, (line.product.general_price ?? line.product.price) - line.product.price) * line.quantity, 0)),
    isEmpty: (state): boolean => state.lines.length === 0,
    quantityOf: state => (productId: number): number => state.lines.find(line => line.product.id === productId)?.quantity ?? 0,
  },
  actions: {
    persist () {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ branchId: this.branchId, lines: this.lines }))
    },
    add (branchId: number, product: Product, quantity = 1) {
      if (this.branchId !== branchId) {
        this.lines = []
        this.branchId = branchId
      }
      const line = this.lines.find(l => l.product.id === product.id)
      if (line) {
        line.product = product
        line.quantity = Math.min(lineLimit(product), line.quantity + quantity)
      } else {
        const capped = Math.min(lineLimit(product), quantity)
        if (capped < 1) return
        this.lines.push({ product, quantity: capped })
      }
      this.persist()
    },
    setQuantity (productId: number, quantity: number) {
      const qty = Math.floor(quantity)
      if (!Number.isFinite(qty) || qty < 1) return this.remove(productId)
      const line = this.lines.find(l => l.product.id === productId)
      if (line) line.quantity = Math.min(lineLimit(line.product), qty)
      this.persist()
    },
    // Refreshes line snapshots (price, stock) from a fresh product list of
    // the cart's branch, trimming quantities above what's left and dropping
    // items that sold out or left the shop.
    syncProducts (branchId: number, products: Product[]) {
      if (this.branchId !== branchId) return
      let changed = false
      for (const line of [...this.lines]) {
        const fresh = products.find(p => p.id === line.product.id)
        if (!fresh) continue
        line.product = fresh
        changed = true
        if (!fresh.in_stock) this.lines = this.lines.filter(l => l !== line)
        else if (line.quantity > lineLimit(fresh)) line.quantity = lineLimit(fresh)
      }
      if (changed) this.persist()
    },
    remove (productId: number) {
      this.lines = this.lines.filter(l => l.product.id !== productId)
      this.persist()
    },
    clear () {
      this.lines = []
      this.branchId = null
      this.persist()
    },
  },
})
