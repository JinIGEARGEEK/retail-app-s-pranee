import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { makeProduct } from '../factories'

describe('useCartStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('adds, merges quantities and totals lines', () => {
    const cart = useCartStore()
    cart.add(1, makeProduct({ id: 1, price: 145 }), 2)
    cart.add(1, makeProduct({ id: 1, price: 145 }), 3)
    cart.add(1, makeProduct({ id: 2, price: 1.5 }), 3)
    expect(cart.lines).toHaveLength(2)
    expect(cart.quantityOf(1)).toBe(5)
    expect(cart.count).toBe(8)
    expect(cart.total).toBe(729.5)
  })

  it('starts a fresh cart when adding from another branch', () => {
    const cart = useCartStore()
    cart.add(1, makeProduct({ id: 1 }), 2)
    cart.add(2, makeProduct({ id: 3 }), 1)
    expect(cart.branchId).toBe(2)
    expect(cart.lines.map(l => l.product.id)).toEqual([3])
  })

  it('removes a line when its quantity drops below 1, and caps large quantities', () => {
    const cart = useCartStore()
    cart.add(1, makeProduct({ id: 1 }), 2)
    cart.setQuantity(1, 0)
    expect(cart.isEmpty).toBe(true)
    cart.add(1, makeProduct({ id: 1, stock: 1e9 }), 1)
    cart.setQuantity(1, 1e9)
    expect(cart.quantityOf(1)).toBe(MAX_LINE_QUANTITY)
  })

  it('never holds more than the branch has in stock', () => {
    const cart = useCartStore()
    cart.add(1, makeProduct({ id: 1, stock: 5 }), 3)
    cart.add(1, makeProduct({ id: 1, stock: 5 }), 3)
    expect(cart.quantityOf(1)).toBe(5)
    cart.setQuantity(1, 50)
    expect(cart.quantityOf(1)).toBe(5)
    cart.add(1, makeProduct({ id: 2, stock: 0, in_stock: false }), 1)
    expect(cart.quantityOf(2)).toBe(0)
  })

  it('syncs line snapshots with fresh products: trims to stock, drops sold-out items', () => {
    const cart = useCartStore()
    cart.add(1, makeProduct({ id: 1, stock: 10, price: 100 }), 8)
    cart.add(1, makeProduct({ id: 2, stock: 10 }), 2)
    cart.syncProducts(2, [makeProduct({ id: 1, stock: 1 })]) // another branch: ignored
    expect(cart.quantityOf(1)).toBe(8)
    cart.syncProducts(1, [makeProduct({ id: 1, stock: 3, price: 120 }), makeProduct({ id: 2, stock: 0, in_stock: false })])
    expect(cart.quantityOf(1)).toBe(3)
    expect(cart.lines[0]!.product.price).toBe(120)
    expect(cart.quantityOf(2)).toBe(0)
  })

  it('persists to localStorage and restores on a new store instance', () => {
    useCartStore().add(1, makeProduct({ id: 7 }), 4)
    setActivePinia(createPinia())
    const restored = useCartStore()
    expect(restored.branchId).toBe(1)
    expect(restored.quantityOf(7)).toBe(4)
  })
})
