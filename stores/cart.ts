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
export const lineLimit = (product: Product) => (product.kind === 'custom' ? MAX_LINE_QUANTITY : Math.min(MAX_LINE_QUANTITY, product.stock ?? MAX_LINE_QUANTITY))

// A made-to-order line is its own line per size and option picked; a plain
// item is one line per product. The key tells them apart.
export const lineKey = (line: Pick<CartLine, 'product' | 'config'>): string => `${line.product.id}:${configKey(line.config)}`
// What one piece costs on this line: the worked-out price of a sized item,
// or the item's price.
export const lineUnitPrice = (line: CartLine): number => line.unit_price ?? line.product.price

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
    total: (state): number => roundSatang(state.lines.reduce((sum, line) => sum + lineUnitPrice(line) * line.quantity, 0)),
    // Contractor accounts: how much less than general prices this cart costs.
    savings: (state): number => roundSatang(state.lines.reduce((sum, line) =>
      sum + (line.config ? 0 : Math.max(0, (line.product.general_price ?? line.product.price) - line.product.price) * line.quantity), 0)),
    isEmpty: (state): boolean => state.lines.length === 0,
    // Plain items only: a made-to-order item has a line per pick.
    quantityOf: state => (productId: number): number => state.lines.find(line => line.product.id === productId && !line.config)?.quantity ?? 0,
    // How many picks of a made-to-order item are in the cart.
    pickCount: state => (productId: number): number => state.lines.filter(line => line.product.id === productId && line.config).length,
  },
  actions: {
    persist () {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ branchId: this.branchId, lines: this.lines }))
    },
    // A made-to-order item comes with the `config` picked: the same pick adds
    // to its line, another size or option is a new line.
    add (branchId: number, product: Product, quantity = 1, config: LineConfig | null = null) {
      if (this.branchId !== branchId) {
        this.lines = []
        this.branchId = branchId
      }
      const extra = config && product.custom
        ? { config, unit_price: customUnitPrice(product.custom, product.price, config) ?? undefined, spec: specRows(product.custom, config) }
        : {}
      if (config && extra.unit_price == null) return
      const key = lineKey({ product, config })
      const line = this.lines.find(l => lineKey(l) === key)
      if (line) {
        line.product = product
        Object.assign(line, extra)
        line.quantity = Math.min(lineLimit(product), line.quantity + quantity)
      } else {
        const capped = Math.min(lineLimit(product), quantity)
        if (capped < 1) return
        this.lines.push({ product, quantity: capped, ...extra })
      }
      this.persist()
    },
    // By product id: the plain line of an item.
    setQuantity (productId: number, quantity: number) {
      const line = this.lines.find(l => l.product.id === productId && !l.config)
      if (line) this.setLineQuantity(lineKey(line), quantity)
    },
    setLineQuantity (key: string, quantity: number) {
      const qty = Math.floor(quantity)
      if (!Number.isFinite(qty) || qty < 1) return this.removeLine(key)
      const line = this.lines.find(l => lineKey(l) === key)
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
        // Made to order: price the pick again with today's rate; drop it if the setup no longer fits.
        if (line.config) {
          const price = fresh.custom ? customUnitPrice(fresh.custom, fresh.price, line.config) : null
          if (price == null) this.lines = this.lines.filter(l => l !== line)
          else Object.assign(line, { unit_price: price, spec: specRows(fresh.custom!, line.config) })
          continue
        }
        if (!fresh.in_stock) this.lines = this.lines.filter(l => l !== line)
        else if (line.quantity > lineLimit(fresh)) line.quantity = lineLimit(fresh)
      }
      if (changed) this.persist()
    },
    remove (productId: number) {
      this.lines = this.lines.filter(l => l.product.id !== productId || l.config)
      this.persist()
    },
    removeLine (key: string) {
      this.lines = this.lines.filter(l => lineKey(l) !== key)
      this.persist()
    },
    clear () {
      this.lines = []
      this.branchId = null
      this.persist()
    },
  },
})
