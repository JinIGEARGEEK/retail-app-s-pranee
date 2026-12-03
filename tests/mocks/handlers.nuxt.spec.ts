import { describe, it, expect, beforeEach } from 'vitest'
import { handle } from '~/mocks/handlers'
import { resetDemoData } from '~/mocks/db'

// The demo API (mocks/) enforces the same contract the real backend must:
// auth, scoping, validation and the order status rules.
const CUSTOMER = 'mock-token-1'
const STAFF = 'mock-token-2'

const call = (method: string, path: string, body: unknown = null, token: string | null = CUSTOMER, params: Record<string, string> = {}) =>
  handle({ method, path, params, body, token })

const slipFile = () => new File([new Uint8Array([137, 80, 78, 71])], 'slip.png', { type: 'image/png' })

const orderForm = (overrides: Record<string, string> = {}, slip: File | null = slipFile()) => {
  const form = new FormData()
  const fields = { branch_id: '1', contact_name: 'Somchai', contact_tel: '0812345678', fulfillment: 'pickup', note: '', items: JSON.stringify([{ product_id: 1, quantity: 2 }]), ...overrides }
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  if (slip) form.append('slip', slip)
  return form
}

const data = <T>(result: { body: unknown }) => (result.body as { data: T }).data
const fields = (result: { body: unknown }) => (result.body as { error: { fields: Record<string, string[]> } }).error.fields

describe('mock API', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
  })

  it('logs in a demo account and rejects a wrong password', async () => {
    const good = await call('POST', '/auth/login', { email: 'customer@spranee.demo', password: 'demo1234' }, null)
    expect(good.status).toBe(200)
    expect(data<AuthResponse>(good).user.role).toBe('Customer')
    expect((await call('POST', '/auth/login', { email: 'customer@spranee.demo', password: 'nope' }, null)).status).toBe(401)
  })

  it('seeds 4 demo orders in every status, one of each for the demo customer', async () => {
    const all = data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '200' }))
    const statuses: OrderStatus[] = ['pending_review', 'payment_rejected', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'cancelled']
    for (const status of statuses) expect(all.filter(o => o.status === status), status).toHaveLength(4)
    const mine = data<Order[]>(await call('GET', '/orders', null, CUSTOMER, { per_page: '200' }))
    expect(new Set(mine.map(o => o.status))).toEqual(new Set(statuses))
    // Every history starts with the customer placing it, in time order, in the past.
    for (const o of all) {
      expect(o.status_history[0]!.status).toBe('pending_review')
      expect(o.status_history.at(-1)!.status).toBe(o.status)
      const times = o.status_history.map(h => String(h.created_at))
      expect([...times].sort()).toEqual(times)
      expect(new Date(times.at(-1)!).getTime()).toBeLessThan(Date.now())
    }
    // Out-for-delivery orders say how they went out.
    expect(all.filter(o => o.status === 'out_for_delivery').every(o => o.shipment)).toBe(true)
  })

  it('requires a token', async () => {
    expect((await call('GET', '/branches', null, null)).status).toBe(401)
  })

  it('registers a customer and rejects a duplicate email', async () => {
    const payload = { first_name: 'A', last_name: 'B', tel: '0899999999', email: 'new@example.com', password: 'longenough' }
    expect((await call('POST', '/auth/register', payload, null)).status).toBe(201)
    const dup = await call('POST', '/auth/register', payload, null)
    expect(dup.status).toBe(422)
    expect(fields(dup).email).toEqual(['duplicate'])
  })

  it('prices an order from the catalog, not the client, and starts it under review', async () => {
    const result = await call('POST', '/orders', orderForm())
    expect(result.status).toBe(201)
    const order = data<Order>(result)
    expect(order.total).toBe(290)
    expect(order.status).toBe('pending_review')
    expect(order.slip?.url).toMatch(/^data:/)
  })

  it('rejects an order without a slip, a delivery without an address, and out-of-stock items', async () => {
    expect(fields(await call('POST', '/orders', orderForm({}, null))).slip).toEqual(['required'])
    expect(fields(await call('POST', '/orders', orderForm({ fulfillment: 'delivery' }))).delivery_address).toEqual(['required'])
    // Product 6 is out of stock at branch 1 in the seed.
    expect(fields(await call('POST', '/orders', orderForm({ items: JSON.stringify([{ product_id: 6, quantity: 1 }]) }))).items).toEqual(['out_of_stock'])
  })

  it('scopes orders to their customer', async () => {
    const order = data<Order>(await call('POST', '/orders', orderForm()))
    const other = await call('POST', '/auth/register', { first_name: 'X', last_name: 'Y', tel: '0800000000', email: 'x@example.com', password: 'longenough' }, null)
    const otherToken = data<AuthResponse>(other).access_token
    expect((await call('GET', `/orders/${order.id}`, null, otherToken)).status).toBe(404)
    expect((await call('GET', `/orders/${order.id}`, null, STAFF)).status).toBe(200)
  })

  it('walks the staff status flow and enforces transitions and reasons', async () => {
    const order = data<Order>(await call('POST', '/orders', orderForm()))
    const move = (status: OrderStatus, note = '', token = STAFF) => call('PATCH', `/orders/${order.id}/status`, { status, note }, token)

    expect((await move('confirmed', '', CUSTOMER)).status).toBe(403)
    expect((await move('completed')).status).toBe(409)
    expect(fields(await move('payment_rejected')).note).toEqual(['required'])

    expect((await move('payment_rejected', 'Amount does not match')).status).toBe(200)
    const reuploaded = await call('POST', `/orders/${order.id}/slip`, (() => { const f = new FormData(); f.append('slip', slipFile()); return f })())
    expect(data<Order>(reuploaded).status).toBe('pending_review')

    for (const status of ['confirmed', 'preparing', 'ready_for_pickup', 'completed'] as OrderStatus[]) {
      expect((await move(status)).status).toBe(200)
    }
    const final = data<Order>(await call('GET', `/orders/${order.id}`))
    expect(final.status_history.map(e => e.status)).toEqual(['pending_review', 'payment_rejected', 'pending_review', 'confirmed', 'preparing', 'ready_for_pickup', 'completed'])
  })

  it('lets a customer cancel only while the order is under review', async () => {
    const order = data<Order>(await call('POST', '/orders', orderForm()))
    await call('PATCH', `/orders/${order.id}/status`, { status: 'confirmed', note: '' }, STAFF)
    expect((await call('POST', `/orders/${order.id}/cancel`, { note: '' })).status).toBe(409)
  })

  describe('items & stock', () => {
    const itemForm = (overrides: Record<string, string> = {}) => {
      const form = new FormData()
      const values = {
        sku: 'new-01', name: 'New item', description: '', category_id: '1', unit: 'ชิ้น', price: '99.5', is_active: 'true',
        stock: JSON.stringify([{ branch_id: 1, quantity: 7 }, { branch_id: 2, quantity: 0 }]),
        ...overrides,
      }
      for (const [k, v] of Object.entries(values)) form.append(k, v)
      return form
    }
    const shopProduct = async (branchId: number, id: number) =>
      data<Product[]>(await call('GET', `/branches/${branchId}/products`, null, CUSTOMER, { per_page: '200' })).find(p => p.id === id)

    it('lets staff add an item that the shop then sells against its stock', async () => {
      expect((await call('POST', '/products', itemForm(), CUSTOMER)).status).toBe(403)
      const created = await call('POST', '/products', itemForm(), STAFF)
      expect(created.status).toBe(201)
      const item = data<ManagedProduct>(created)
      expect(item.sku).toBe('NEW-01')
      expect(item.stock).toEqual([{ branch_id: 1, quantity: 7 }, { branch_id: 2, quantity: 0 }])
      expect(await shopProduct(1, item.id)).toMatchObject({ price: 99.5, stock: 7, in_stock: true })
      expect(await shopProduct(2, item.id)).toMatchObject({ stock: 0, in_stock: false })
    })

    it('validates the item form and rejects a duplicate SKU', async () => {
      const bad = await call('POST', '/products', itemForm({ sku: 'cem-50', name: '', price: '0', category_id: '999' }), STAFF)
      expect(bad.status).toBe(422)
      expect(fields(bad)).toMatchObject({ sku: ['duplicate'], name: ['required'], price: ['invalid'], category_id: ['not_an_option'] })
    })

    it('hides an inactive item from the shop', async () => {
      const item = data<ManagedProduct>(await call('POST', '/products', itemForm(), STAFF))
      expect((await call('PUT', `/products/${item.id}`, itemForm({ is_active: 'false' }), STAFF)).status).toBe(200)
      expect(await shopProduct(1, item.id)).toBeUndefined()
    })

    it('deducts stock on order, refuses more than is left, and returns it on cancel', async () => {
      const stockAt1 = async () => (await shopProduct(1, 1))!.stock
      const before = await stockAt1()
      const order = data<Order>(await call('POST', '/orders', orderForm()))
      expect(await stockAt1()).toBe(before - 2)

      const tooMany = await call('POST', '/orders', orderForm({ items: JSON.stringify([{ product_id: 1, quantity: before }]) }))
      expect(fields(tooMany).items).toEqual(['insufficient_stock'])

      expect((await call('POST', `/orders/${order.id}/cancel`, { note: 'changed my mind' })).status).toBe(200)
      expect(await stockAt1()).toBe(before)
    })

    it('sets one branch\'s stock', async () => {
      expect((await call('PATCH', '/products/1/stock', { branch_id: 1, quantity: 3 }, CUSTOMER)).status).toBe(403)
      expect((await call('PATCH', '/products/1/stock', { branch_id: 1, quantity: -1 }, STAFF)).status).toBe(422)
      const updated = data<ManagedProduct>(await call('PATCH', '/products/1/stock', { branch_id: 1, quantity: 3 }, STAFF))
      expect(updated.stock.find(s => s.branch_id === 1)?.quantity).toBe(3)
      expect((await shopProduct(1, 1))!.stock).toBe(3)
    })
  })

  describe('branches', () => {
    const week = (): BranchDayHours[] => [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, is_open: day !== 7, open: '08:00', close: '17:00', breaks: [] }))
    const branchBody = (overrides: Record<string, unknown> = {}) => ({
      code: 'udn', name: 'สาขาอุดร', address: '1 Udon Thani', tel: '042-111-222', opening_hours: week(), map_url: '', is_active: true,
      payment: { bank_name: 'Demo Bank', account_name: 'S-Pranee Udon', account_number: '000-0-00000-3', promptpay_id: '' },
      ...overrides,
    })
    const customerBranchIds = async () => data<Branch[]>(await call('GET', '/branches')).map(b => b.id)

    it('lets staff add a branch that customers can then order from', async () => {
      expect((await call('POST', '/branches', branchBody(), CUSTOMER)).status).toBe(403)
      const created = await call('POST', '/branches', branchBody(), STAFF)
      expect(created.status).toBe(201)
      const branch = data<Branch>(created)
      expect(branch).toMatchObject({ code: 'UDN', map_url: null, payment: { promptpay_id: null } })
      expect(branch.opening_hours[6]).toMatchObject({ day: 7, is_open: false })
      expect(await customerBranchIds()).toContain(branch.id)
    })

    it('validates the branch form, including each day\'s hours', async () => {
      const hours = week()
      hours[0] = { ...hours[0]!, open: '17:00', close: '08:00' }
      hours[1] = { ...hours[1]!, breaks: [{ start: '18:00', end: '19:00' }] }
      hours[2] = { ...hours[2]!, breaks: [{ start: '12:00', end: '13:00' }, { start: '12:30', end: '12:45' }] }
      const bad = await call('POST', '/branches', branchBody({ code: 'bpl', name: '', tel: '12', map_url: 'maps', opening_hours: hours, payment: {} }), STAFF)
      expect(bad.status).toBe(422)
      expect(fields(bad)).toMatchObject({
        'code': ['duplicate'], 'name': ['required'], 'tel': ['invalid'], 'map_url': ['invalid'],
        'opening_hours.0': ['order'], 'opening_hours.1': ['break'], 'opening_hours.2': ['overlap'],
        'payment.bank_name': ['required'], 'payment.account_name': ['required'], 'payment.account_number': ['required'],
      })
      expect(fields(await call('POST', '/branches', branchBody({ opening_hours: week().slice(0, 5) }), STAFF)).opening_hours).toEqual(['invalid'])
    })

    it('hides a closed branch from customers and refuses orders there, but keeps it for staff', async () => {
      const b1 = data<Branch>(await call('GET', '/branches/1', null, STAFF))
      expect((await call('PUT', '/branches/1', { ...b1, is_active: false }, STAFF)).status).toBe(200)
      expect(await customerBranchIds()).toEqual([2])
      expect(data<Branch[]>(await call('GET', '/branches', null, STAFF))).toHaveLength(2)
      expect((await call('GET', '/branches/1/products')).status).toBe(404)
      expect(fields(await call('POST', '/orders', orderForm())).branch_id).toEqual(['closed'])
    })

    it('keeps at least one branch open', async () => {
      const b1 = data<Branch>(await call('GET', '/branches/1', null, STAFF))
      const b2 = data<Branch>(await call('GET', '/branches/2', null, STAFF))
      await call('PUT', '/branches/1', { ...b1, is_active: false }, STAFF)
      expect(fields(await call('PUT', '/branches/2', { ...b2, is_active: false }, STAFF)).is_active).toEqual(['last_active'])
    })
  })

  describe('staff order workspace', () => {
    it('keeps internal notes and comments away from customers', async () => {
      expect((await call('GET', '/orders/2/internal', null, CUSTOMER)).status).toBe(403)
      expect((await call('POST', '/orders/2/comments', { body: 'hi' }, CUSTOMER)).status).toBe(403)
      expect((await call('PUT', '/orders/2/internal/note', { body: 'x' }, CUSTOMER)).status).toBe(403)
      // Nor do they leak through the order itself.
      expect(JSON.stringify(data<Order>(await call('GET', '/orders/2')))).not.toContain('ประตูหลังบ้าน')
    })

    it('lets staff pin a note, and clear it with an empty body', async () => {
      const saved = data<OrderInternal>(await call('PUT', '/orders/1/internal/note', { body: '  Call first  ' }, STAFF))
      expect(saved.note).toMatchObject({ body: 'Call first', updated_by_name: 'พนักงาน ส.ปราณี' })
      expect(data<OrderInternal>(await call('PUT', '/orders/1/internal/note', { body: '' }, STAFF)).note).toBeNull()
    })

    it('threads comments oldest first; only the author can delete one', async () => {
      expect(fields(await call('POST', '/orders/2/comments', { body: '  ' }, STAFF)).body).toEqual(['required'])
      const after = data<OrderInternal>(await call('POST', '/orders/2/comments', { body: 'Packed, on shelf B' }, STAFF))
      expect(after.comments.map(c => c.body).at(-1)).toBe('Packed, on shelf B')
      const mine = after.comments.at(-1)!
      // Comment 1 was written by a colleague in the seed.
      expect((await call('DELETE', '/orders/2/comments/1', null, STAFF)).status).toBe(403)
      const left = data<OrderInternal>(await call('DELETE', `/orders/2/comments/${mine.id}`, null, STAFF))
      expect(left.comments.some(c => c.id === mine.id)).toBe(false)
    })
  })

  describe('dispatch', () => {
    // Seed order 2 is a delivery order being prepared.
    const dispatch = (shipment: unknown) => call('PATCH', '/orders/2/status', { status: 'out_for_delivery', note: '', shipment }, STAFF)

    it('needs to know how a delivery goes out, and a tracking number for a carrier', async () => {
      expect(fields(await dispatch(undefined))['shipment.method']).toEqual(['required'])
      expect(fields(await dispatch({ method: 'courier', carrier: 'flash', tracking_number: '' }))['shipment.tracking_number']).toEqual(['required'])
      expect(fields(await dispatch({ method: 'courier', carrier: 'other', carrier_name: '', tracking_number: 'ABC12345' }))['shipment.carrier_name']).toEqual(['required'])
      expect(fields(await dispatch({ method: 'courier', carrier: 'flash', tracking_number: 'no spaces!' }))['shipment.tracking_number']).toEqual(['invalid'])
    })

    it('records a carrier shipment that the customer can see', async () => {
      const sent = await dispatch({ method: 'courier', carrier: 'flash', tracking_number: 'th0123456789' })
      expect(sent.status).toBe(200)
      const order = data<Order>(await call('GET', '/orders/2'))
      expect(order.status).toBe('out_for_delivery')
      expect(order.shipment).toMatchObject({ method: 'courier', carrier: 'flash', tracking_number: 'TH0123456789', driver_name: null })
    })

    it('records a store delivery with an optional driver', async () => {
      await dispatch({ method: 'store', driver_name: 'Truck 2' })
      expect(data<Order>(await call('GET', '/orders/2')).shipment).toMatchObject({ method: 'store', driver_name: 'Truck 2', tracking_number: null })
    })
  })
})
