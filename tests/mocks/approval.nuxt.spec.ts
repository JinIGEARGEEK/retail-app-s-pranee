import { describe, it, expect, beforeEach } from 'vitest'
import { handle } from '~/mocks/handlers'
import { resetDemoData } from '~/mocks/db'

// Special orders: over a branch's limits, a customer's order is held for an
// Admin to approve (or decline) before any payment.
const CUSTOMER = 'mock-token-1'
const ADMIN = 'mock-token-2'
const BRANCH_STAFF = 'mock-token-3' // Staff at branch 1 only

const call = (method: string, path: string, body: unknown = null, token: string | null = CUSTOMER, params: Record<string, string> = {}) =>
  handle({ method, path, params, body, token })
const data = <T>(result: { body: unknown }) => (result.body as { data: T }).data
const slipFile = () => new File([new Uint8Array([137, 80, 78, 71])], 'slip.png', { type: 'image/png' })

const orderForm = (items: { product_id: number, quantity: number }[], slip: File | null = null) => {
  const form = new FormData()
  const fields = { branch_id: '1', contact_name: 'Somchai', contact_tel: '0812345678', fulfillment: 'pickup', note: '', items: JSON.stringify(items) }
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  if (slip) form.append('slip', slip)
  return form
}
const place = async (items: { product_id: number, quantity: number }[], slip: File | null = null, token = CUSTOMER) =>
  data<Order>(await call('POST', '/orders', orderForm(items, slip), token))

describe('special orders (approval)', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
  })

  it('gives every demo branch limits, which customers can read', async () => {
    const branches = data<Branch[]>(await call('GET', '/branches', null, CUSTOMER))
    expect(branches[0]!.approval).toMatchObject({ min_total: 20000, min_quantity: 100 })
  })

  it('places a small order the normal way', async () => {
    const order = await place([{ product_id: 1, quantity: 2 }])
    expect(order.status).toBe('awaiting_payment')
    expect(order.approval).toBeNull()
  })

  it('holds an order with a big line for approval and ignores a slip sent with it', async () => {
    const order = await place([{ product_id: 1, quantity: 100 }], slipFile())
    expect(order.status).toBe('pending_approval')
    expect(order.approval?.reasons).toContain('quantity')
    expect(order.approval).toMatchObject({ min_total: 20000, min_quantity: 100 })
    expect(order.slip).toBeNull()
    expect(order.status_history[0]!.status).toBe('pending_approval')
  })

  it('holds an order whose total reaches the limit even with small lines', async () => {
    const branch = data<Branch>(await call('GET', '/branches/1', null, ADMIN))
    // Lower the total limit so a small basket crosses it.
    const saved = await call('PUT', '/branches/1', { ...branch, approval: { min_total: 100, min_quantity: null } }, ADMIN)
    expect(saved.status).toBe(200)
    const order = await place([{ product_id: 1, quantity: 2 }])
    expect(order.status).toBe('pending_approval')
    expect(order.approval?.reasons).toEqual(['total'])
  })

  it('holds an order when the listed items together reach an item rule', async () => {
    const branch = data<Branch>(await call('GET', '/branches/1', null, ADMIN))
    const rule = { id: 1, name: 'เหล็กเส้น', product_ids: [1, 2], min_quantity: 4 }
    const save = (item_rules: unknown[]) => call('PUT', '/branches/1', { ...branch, approval: { min_total: null, min_quantity: null, item_rules } }, ADMIN)
    expect((await save([rule])).status).toBe(200)
    // 2 + 1 = 3 of the listed items: under the rule. Other items never count.
    const small = await call('POST', '/orders', orderForm([{ product_id: 1, quantity: 2 }, { product_id: 2, quantity: 1 }, { product_id: 3, quantity: 5 }]))
    expect(JSON.stringify(small.body)).not.toContain('pending_approval')
    const heldCall = await call('POST', '/orders', orderForm([{ product_id: 1, quantity: 2 }, { product_id: 2, quantity: 2 }]))
    const held = data<Order>(heldCall)
    expect(held.status).toBe('pending_approval')
    expect(held.approval?.reasons).toEqual(['item'])
    expect(held.approval?.rules).toEqual([{ name: 'เหล็กเส้น', min_quantity: 4 }])
    // A rule needs a name, items and a whole quantity.
    const bad = (await save([{ id: 1, name: '', product_ids: [], min_quantity: 0 }])).body as { error: { fields: Record<string, string[]> } }
    expect(bad.error.fields).toMatchObject({ 'approval.item_rules.0.name': ['required'], 'approval.item_rules.0.product_ids': ['required'], 'approval.item_rules.0.min_quantity': ['invalid'] })
  })

  it('does not hold staff-placed orders', async () => {
    const form = orderForm([{ product_id: 1, quantity: 100 }])
    form.append('customer_id', '1')
    const order = data<Order>(await call('POST', '/orders', form, ADMIN))
    expect(order.status).toBe('awaiting_payment')
    expect(order.approval).toBeNull()
  })

  it('keeps the stock held, and a slip cannot be sent before approval', async () => {
    const before = data<ManagedProduct>(await call('GET', '/products/1', null, ADMIN)).stock.find(s => s.branch_id === 1)!.quantity
    const order = await place([{ product_id: 1, quantity: 100 }])
    const after = data<ManagedProduct>(await call('GET', '/products/1', null, ADMIN)).stock.find(s => s.branch_id === 1)!.quantity
    expect(after).toBe(before - 100)
    const form = new FormData()
    form.append('slip', slipFile())
    expect((await call('POST', `/orders/${order.id}/slip`, form)).status).toBe(409)
  })

  it('has no payment row until it is approved', async () => {
    const order = await place([{ product_id: 1, quantity: 100 }])
    const rows = data<PaymentRow[]>(await call('GET', '/payments', null, ADMIN, { per_page: '200' }))
    expect(rows.some(r => r.id === order.id)).toBe(false)
    await call('PATCH', `/orders/${order.id}/status`, { status: 'awaiting_payment' }, ADMIN)
    const after = data<PaymentRow[]>(await call('GET', '/payments', null, ADMIN, { per_page: '200' }))
    expect(after.find(r => r.id === order.id)?.state).toBe('awaiting')
  })

  it('lets only an Admin approve, then the customer can pay', async () => {
    const order = await place([{ product_id: 1, quantity: 100 }])
    expect((await call('PATCH', `/orders/${order.id}/status`, { status: 'awaiting_payment' }, BRANCH_STAFF)).status).toBe(403)
    expect((await call('PATCH', `/orders/${order.id}/status`, { status: 'awaiting_payment' }, CUSTOMER)).status).toBe(403)
    const approved = data<Order>(await call('PATCH', `/orders/${order.id}/status`, { status: 'awaiting_payment' }, ADMIN))
    expect(approved.status).toBe('awaiting_payment')
    // The record of why it was special stays.
    expect(approved.approval?.reasons).toContain('quantity')
    const form = new FormData()
    form.append('slip', slipFile())
    expect(data<Order>(await call('POST', `/orders/${order.id}/slip`, form)).status).toBe('pending_review')
  })

  it('lets the Admin decline with a reason, which gives the stock back', async () => {
    const before = data<ManagedProduct>(await call('GET', '/products/1', null, ADMIN)).stock.find(s => s.branch_id === 1)!.quantity
    const order = await place([{ product_id: 1, quantity: 100 }])
    expect((await call('PATCH', `/orders/${order.id}/status`, { status: 'cancelled' }, ADMIN)).status).toBe(422)
    const declined = data<Order>(await call('PATCH', `/orders/${order.id}/status`, { status: 'cancelled', note: 'Not enough stock' }, ADMIN))
    expect(declined.status).toBe('cancelled')
    const after = data<ManagedProduct>(await call('GET', '/products/1', null, ADMIN)).stock.find(s => s.branch_id === 1)!.quantity
    expect(after).toBe(before)
  })

  it('lets the customer withdraw a special order', async () => {
    const order = await place([{ product_id: 1, quantity: 100 }])
    const cancelled = await call('POST', `/orders/${order.id}/cancel`, { note: 'changed my mind' })
    expect(cancelled.status).toBe(200)
  })

  it('counts special orders in the staff summary and notifies the customer on a decision', async () => {
    const summary = data<OrderStatusCounts>(await call('GET', '/orders/summary', null, ADMIN))
    expect(summary.pending_approval).toBe(3)
    const order = await place([{ product_id: 1, quantity: 100 }])
    await call('PATCH', `/orders/${order.id}/status`, { status: 'awaiting_payment' }, ADMIN)
    const notes = data<NotificationList>(await call('GET', '/notifications', null, CUSTOMER)).items
    expect(notes.some(n => n.order_id === order.id && n.status === 'awaiting_payment')).toBe(true)
  })

  it('validates the limits when an Admin sets them', async () => {
    const branch = data<Branch>(await call('GET', '/branches/1', null, ADMIN))
    const bad = await call('PUT', '/branches/1', { ...branch, approval: { min_total: -5, min_quantity: 1.5 } }, ADMIN)
    expect(bad.status).toBe(422)
    const off = data<Branch>(await call('PUT', '/branches/1', { ...branch, approval: { min_total: '', min_quantity: '' } }, ADMIN))
    expect(off.approval).toEqual({ min_total: null, min_quantity: null, item_rules: [] })
    expect((await place([{ product_id: 1, quantity: 100 }])).status).toBe('awaiting_payment')
  })
})
