import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { makeProduct } from '../factories'

// Made-to-order items in the cart: each size and option picked is its own line.
const spec: MadeToOrderSpec = {
  basis: 'area',
  sizes: [{ key: 'width', min: 20, max: 200 }, { key: 'height', min: 20, max: 300 }],
  options: [{ id: 1, name: 'ความหนา', required: true, choices: [{ id: 1, label: '5 มม.', add: 0, per_basis: true }, { id: 2, label: '8 มม.', add: 300, per_basis: true }] }],
  lead_days: 3,
}
const glass = makeProduct({ id: 19, kind: 'custom', custom: spec, price: 600, general_price: 650, stock: 0, unit: 'แผ่น' })
const pick = (width: number, height: number, choice: number): LineConfig => ({ sizes: { width, height }, options: { 1: choice } })

describe('cart with made-to-order lines', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('prices a line from its pick, and merges the same pick', () => {
    const cart = useCartStore()
    cart.add(1, glass, 1, pick(100, 200, 1))
    cart.add(1, glass, 2, pick(100, 200, 1))
    cart.add(1, glass, 1, pick(100, 200, 2))
    expect(cart.lines).toHaveLength(2)
    expect(cart.lines.map(l => [l.quantity, lineUnitPrice(l)])).toEqual([[3, 1200], [1, 1800]])
    expect(cart.total).toBe(5400)
    expect(cart.pickCount(19)).toBe(2)
    // No plain line for it, and a made-to-order item has no stock cap.
    expect(cart.quantityOf(19)).toBe(0)
    cart.setLineQuantity(lineKey(cart.lines[0]!), 500)
    expect(cart.lines[0]!.quantity).toBe(500)
  })

  it('refuses a pick that does not fit', () => {
    const cart = useCartStore()
    cart.add(1, glass, 1, pick(5, 200, 1))
    cart.add(1, glass, 1, { sizes: { width: 100, height: 200 }, options: {} })
    expect(cart.lines).toHaveLength(0)
  })

  it('removes one pick and keeps the other', () => {
    const cart = useCartStore()
    cart.add(1, glass, 1, pick(100, 200, 1))
    cart.add(1, glass, 1, pick(100, 200, 2))
    cart.removeLine(lineKey(cart.lines[0]!))
    expect(cart.lines).toHaveLength(1)
    expect(lineUnitPrice(cart.lines[0]!)).toBe(1800)
  })

  it('prices again with the current rate when the shop refreshes, and drops a pick that no longer fits', () => {
    const cart = useCartStore()
    cart.add(1, glass, 1, pick(100, 200, 1))
    cart.syncProducts(1, [{ ...glass, price: 700 }])
    expect(lineUnitPrice(cart.lines[0]!)).toBe(1400)
    cart.syncProducts(1, [{ ...glass, custom: { ...spec, sizes: [{ key: 'width', min: 20, max: 50 }, spec.sizes[1]!] } }])
    expect(cart.lines).toHaveLength(0)
  })
})
