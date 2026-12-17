import { describe, it, expect, beforeEach } from 'vitest'
import { handle } from '~/mocks/handlers'
import { resetDemoData } from '~/mocks/db'
import { earnedPromotion, promotionStatus } from '~/composables/utils/useDeliveryFee'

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

  it('seeds 4 demo orders in every open status (plus finished sales history), one of each for the demo customer', async () => {
    const all = data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '200' }))
    const statuses: OrderStatus[] = ['pending_review', 'payment_rejected', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'cancelled']
    for (const status of statuses.slice(0, 6)) expect(all.filter(o => o.status === status), status).toHaveLength(4)
    // Three placed without a slip, still waiting for the transfer.
    expect(all.filter(o => o.status === 'awaiting_payment')).toHaveLength(3)
    // Three special orders over a branch's limits, waiting for the Admin.
    expect(all.filter(o => o.status === 'pending_approval')).toHaveLength(3)
    // 60 days of history: finished orders only.
    expect(all.filter(o => o.status === 'completed').length).toBeGreaterThan(40)
    expect(all.filter(o => o.status === 'cancelled').length).toBeGreaterThanOrEqual(4)
    const mine = data<Order[]>(await call('GET', '/orders', null, CUSTOMER, { per_page: '200' }))
    expect(new Set(mine.map(o => o.status))).toEqual(new Set([...statuses, 'awaiting_payment', 'pending_approval']))
    // Every history starts with the customer placing it, in time order, in the past.
    for (const o of all) {
      expect(o.status_history[0]!.status).toBe(o.status === 'awaiting_payment' || o.status === 'pending_approval' ? o.status : 'pending_review')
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

  it('saves a customer\'s regular branch on the account, only an open one', async () => {
    expect(data<User>(await call('GET', '/auth/me')).preferred_branch_id).toBeNull()
    expect(data<User>(await call('PUT', '/auth/preferred-branch', { branch_id: 2 })).preferred_branch_id).toBe(2)
    // It is on the account: a fresh read (like another phone) sees it.
    expect(data<User>(await call('GET', '/auth/me')).preferred_branch_id).toBe(2)
    expect(fields(await call('PUT', '/auth/preferred-branch', { branch_id: 999 })).branch_id).toEqual(['not_found'])
    expect(data<User>(await call('PUT', '/auth/preferred-branch', { branch_id: null })).preferred_branch_id).toBeNull()
    // Staff have no regular branch.
    expect((await call('PUT', '/auth/preferred-branch', { branch_id: 1 }, STAFF)).status).toBe(403)
  })

  describe('LINE Login', () => {
    const lineAuth = (code: string) => call('POST', '/auth/line', { code, redirect_uri: 'http://localhost/auth/line/callback' }, null)
    const details = { first_name: 'Manee', last_name: 'Meena', tel: '0891112222', email: 'manee@example.com' }

    it('rejects a code LINE did not issue', async () => {
      const result = await lineAuth('not-a-code')
      expect(result.status).toBe(401)
      expect((result.body as { error: { code: string } }).error.code).toBe('LINE_AUTH_FAILED')
    })

    it('asks a new LINE user to register, then signs them in with LINE next time', async () => {
      const first = data<LineAuthResponse>(await lineAuth('demo:manee'))
      expect(first.status).toBe('needs_registration')
      if (first.status !== 'needs_registration') return
      expect(first.profile).toMatchObject({ display_name: 'Manee 🌼', email: 'manee@example.com' })

      const created = await call('POST', '/auth/line/register', { ...details, line_token: first.line_token }, null)
      expect(created.status).toBe(201)
      const user = data<AuthResponse>(created).user
      expect(user).toMatchObject({ role: 'Customer', has_password: false, line: { display_name: 'Manee 🌼' } })
      // The LINE user id stays on the server.
      expect(JSON.stringify(user)).not.toContain('U-demo-manee')

      const again = data<LineAuthResponse>(await lineAuth('demo:manee'))
      expect(again).toMatchObject({ status: 'signed_in', user: { id: user.id } })
      // No password, so no email sign-in (not even an empty one).
      expect((await call('POST', '/auth/login', { email: details.email, password: '' }, null)).status).toBe(401)
    })

    it('refuses LINE signup with a bad token or an email that has an account', async () => {
      expect((await call('POST', '/auth/line/register', { ...details, line_token: 'forged' }, null)).status).toBe(401)
      const first = data<LineAuthResponse>(await lineAuth('demo:chai'))
      if (first.status !== 'needs_registration') throw new Error('expected needs_registration')
      const dup = await call('POST', '/auth/line/register', { ...details, email: 'customer@spranee.demo', line_token: first.line_token }, null)
      expect(dup.status).toBe(422)
      expect(fields(dup).email).toEqual(['duplicate'])
    })

    it('links and unlinks LINE on an existing account, one account per LINE user', async () => {
      const link = (token: string) => call('POST', '/auth/line/link', { code: 'demo:chai', redirect_uri: 'x' }, token)
      const linked = data<User>(await link(CUSTOMER))
      expect(linked.line?.display_name).toBe('ช่างชัย รับเหมา')
      expect(data<LineAuthResponse>(await lineAuth('demo:chai'))).toMatchObject({ status: 'signed_in', user: { id: 1 } })
      expect((await link(STAFF)).status).toBe(409)

      expect(data<User>(await call('DELETE', '/auth/line/link')).line).toBeNull()
      expect(data<LineAuthResponse>(await lineAuth('demo:chai')).status).toBe('needs_registration')
    })

    it('keeps a LINE-only account linked until it sets a password', async () => {
      const first = data<LineAuthResponse>(await lineAuth('demo:manee'))
      if (first.status !== 'needs_registration') throw new Error('expected needs_registration')
      const token = data<AuthResponse>(await call('POST', '/auth/line/register', { ...details, line_token: first.line_token }, null)).access_token
      expect((await call('DELETE', '/auth/line/link', null, token)).status).toBe(409)

      const set = await call('POST', '/auth/change-password', { current_password: '', new_password: 'newpass123', confirm_password: 'newpass123' }, token)
      expect(data<User>(set).has_password).toBe(true)
      expect((await call('DELETE', '/auth/line/link', null, token)).status).toBe(200)
      expect((await call('POST', '/auth/login', { email: details.email, password: 'newpass123' }, null)).status).toBe(200)
    })
  })

  it('prices an order from the catalog, not the client, and starts it under review', async () => {
    const result = await call('POST', '/orders', orderForm())
    expect(result.status).toBe(201)
    const order = data<Order>(result)
    expect(order.total).toBe(290)
    expect(order.status).toBe('pending_review')
    expect(order.slip?.url).toMatch(/^data:/)
  })

  it('takes an order without a slip as waiting for payment, holding its stock', async () => {
    const order = data<Order>(await call('POST', '/orders', orderForm({}, null)))
    expect(order.status).toBe('awaiting_payment')
    expect(order.slip).toBeNull()
    const paid = data<Order>(await call('POST', `/orders/${order.id}/slip`, (() => { const f = new FormData(); f.append('slip', slipFile()); return f })()))
    expect(paid.status).toBe('pending_review')
    expect(paid.earlier_slips).toEqual([])
  })

  it('rejects a delivery without an address and out-of-stock items', async () => {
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

    const reject = (amount_due: unknown) => call('PATCH', `/orders/${order.id}/status`, { status: 'payment_rejected', note: 'Short', amount_due }, STAFF)
    expect(fields(await reject(order.total)).amount_due).toEqual(['not_less_than_total'])
    expect(fields(await reject(-5)).amount_due).toEqual(['invalid'])
    const rejected = await reject(40)
    expect(rejected.status).toBe(200)
    expect(data<Order>(rejected).amount_due).toBe(40)
    const reuploaded = data<Order>(await call('POST', `/orders/${order.id}/slip`, (() => { const f = new FormData(); f.append('slip', slipFile()); return f })()))
    expect(reuploaded.status).toBe('pending_review')
    expect(reuploaded.earlier_slips).toHaveLength(1)

    for (const status of ['confirmed', 'preparing', 'ready_for_pickup', 'completed'] as OrderStatus[]) {
      expect((await move(status)).status).toBe(200)
    }
    const final = data<Order>(await call('GET', `/orders/${order.id}`))
    expect(final.status_history.map(e => e.status)).toEqual(['pending_review', 'payment_rejected', 'pending_review', 'confirmed', 'preparing', 'ready_for_pickup', 'completed'])
  })

  it('filters orders by the local day they were placed', async () => {
    const local = (iso: string | Date) => {
      const d = new Date(iso)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const all = data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '500' }))
    const day = local(all[0]!.created_at)
    const that = data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '500', from: day, to: day }))
    expect(that.length).toBeGreaterThan(0)
    expect(that.every(o => local(o.created_at) === day)).toBe(true)
    expect(that.length).toBe(all.filter(o => local(o.created_at) === day).length)
    // Open-ended on either side.
    const since = data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '500', from: day }))
    expect(since.every(o => local(o.created_at) >= day)).toBe(true)
    expect(fields(await call('GET', '/orders', null, STAFF, { from: '2026-12-10', to: '2026-12-01' })).to).toEqual(['invalid'])
    expect(fields(await call('GET', '/orders', null, STAFF, { from: '10/12/2026' })).from).toEqual(['invalid'])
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
        stock: JSON.stringify([{ branch_id: 1, quantity: 7, low_stock_at: 3 }, { branch_id: 2, quantity: 0 }]),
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
      expect(item.stock).toEqual([{ branch_id: 1, quantity: 7, low_stock_at: 3 }, { branch_id: 2, quantity: 0, low_stock_at: 10 }])
      expect(await shopProduct(1, item.id)).toMatchObject({ price: 99.5, stock: 7, in_stock: true })
      expect(await shopProduct(2, item.id)).toMatchObject({ stock: 0, in_stock: false })
    })

    it('saves each branch\'s alert level on edit without touching quantities (those go through PATCH …/stock)', async () => {
      const item = data<ManagedProduct>(await call('POST', '/products', itemForm(), STAFF))
      const before = (await call('GET', `/products/${item.id}/stock-movements`, null, STAFF, { per_page: '200' }))
      const form = itemForm({ name: 'Renamed', stock: JSON.stringify([{ branch_id: 1, low_stock_at: 8 }, { branch_id: 2, low_stock_at: 2 }]) })
      const saved = data<ManagedProduct>(await call('PUT', `/products/${item.id}`, form, STAFF))
      expect(saved.name).toBe('Renamed')
      expect(saved.stock).toEqual([{ branch_id: 1, quantity: 7, low_stock_at: 8 }, { branch_id: 2, quantity: 0, low_stock_at: 2 }])
      expect(fields(await call('PUT', `/products/${item.id}`, itemForm({ stock: JSON.stringify([{ branch_id: 1, low_stock_at: -1 }]) }), STAFF)).stock).toEqual(['invalid'])
      const after = await call('GET', `/products/${item.id}/stock-movements`, null, STAFF, { per_page: '200' })
      expect(data<StockMovement[]>(after)).toHaveLength(data<StockMovement[]>(before).length)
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
      expect(saved.note).toMatchObject({ body: 'Call first', updated_by_name: 'ผู้ดูแลระบบ ส.ปราณี' })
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

  describe('staff create and edit orders', () => {
    const BRANCH_STAFF = 'mock-token-3' // Staff at branch 1 only
    const staffForm = (overrides: Record<string, string> = {}) => orderForm({ customer_id: '10', ...overrides }, null)
    const stockAt = async (branch: number, product: number) => {
      const item = data<{ stock: { branch_id: number, quantity: number }[] }>(await call('GET', `/products/${product}`, null, STAFF))
      return item.stock.find(r => r.branch_id === branch)!.quantity
    }

    it('finds any active customer account to order for, staff only', async () => {
      expect((await call('GET', '/customers/lookup', null, CUSTOMER, { search: 'wipa' })).status).toBe(403)
      expect(data<CustomerLookup[]>(await call('GET', '/customers/lookup', null, BRANCH_STAFF, { search: 'x' }))).toEqual([])
      const found = data<CustomerLookup[]>(await call('GET', '/customers/lookup', null, BRANCH_STAFF, { search: 'wipa' }))
      expect(found.map(c => c.id)).toEqual([10])
      expect(found[0]).not.toHaveProperty('password')
    })

    it('lets staff place an order for a customer, priced for that customer, holding stock', async () => {
      const before = await stockAt(1, 1)
      expect((await call('POST', '/orders', staffForm({ customer_id: '' }), BRANCH_STAFF)).status).toBe(422)
      expect(fields(await call('POST', '/orders', staffForm({ customer_id: '999' }), BRANCH_STAFF)).customer_id).toEqual(['not_found'])
      expect(fields(await call('POST', '/orders', staffForm({ customer_id: '2' }), BRANCH_STAFF)).customer_id).toEqual(['not_found'])
      // Branch 2 is not this staff member's.
      expect((await call('POST', '/orders', staffForm({ branch_id: '2' }), BRANCH_STAFF)).status).toBe(403)

      const order = data<Order>(await call('POST', '/orders', staffForm(), BRANCH_STAFF))
      expect(order).toMatchObject({ customer_id: 10, status: 'awaiting_payment', contact_name: 'Somchai' })
      expect(order.status_history.at(-1)!.created_by_name).toBe('สมศรี ขยันดี')
      expect(await stockAt(1, 1)).toBe(before - 2)
      // The customer sees it in their own list; it is not the staff member's.
      expect(data<Order[]>(await call('GET', '/orders', null, 'mock-token-1')).some(o => o.id === order.id)).toBe(false)
    })

    it('starts an order as confirmed when it was paid at the counter, and only for staff', async () => {
      const order = data<Order>(await call('POST', '/orders', staffForm({ paid: 'true' }), STAFF))
      expect(order.status).toBe('confirmed')
      expect(order.slip).toBeNull()
      // A customer cannot mark their own order paid or order for someone else.
      const own = data<Order>(await call('POST', '/orders', orderForm({ paid: 'true', customer_id: '10' }, null), CUSTOMER))
      expect(own).toMatchObject({ status: 'awaiting_payment', customer_id: 1 })
    })

    it('changes the items of an unpaid order, moves stock and recalculates the total', async () => {
      const order = data<Order>(await call('POST', '/orders', staffForm(), STAFF))
      const stock1 = await stockAt(1, 1)
      const stock2 = await stockAt(1, 2)
      const base = { contact_name: 'Somchai', contact_tel: '0812345678', delivery_address: null, preferred_date: null, note: '', tax_invoice: null }

      expect(fields(await call('PUT', `/orders/${order.id}`, { ...base, items: [] }, STAFF)).items).toEqual(['required'])
      expect(fields(await call('PUT', `/orders/${order.id}`, { ...base, items: [{ product_id: 1, quantity: 0 }] }, STAFF)).items).toEqual(['invalid'])
      expect(fields(await call('PUT', `/orders/${order.id}`, { ...base, items: [{ product_id: 1, quantity: 99999 }] }, STAFF)).items).toEqual(['insufficient_stock'])
      expect((await call('PUT', `/orders/${order.id}`, { ...base, items: [{ product_id: 1, quantity: 1 }] }, CUSTOMER)).status).toBe(403)

      const saved = data<Order>(await call('PUT', `/orders/${order.id}`, { ...base, items: [{ product_id: 1, quantity: 5 }, { product_id: 2, quantity: 1 }] }, STAFF))
      expect(saved.items.map(i => [i.product_id, i.quantity])).toEqual([[1, 5], [2, 1]])
      expect(saved.subtotal).toBeCloseTo(saved.items.reduce((t, i) => t + i.unit_price * i.quantity, 0), 2)
      expect(saved.total).toBeCloseTo(saved.subtotal + saved.delivery_fee, 2)
      // Product 1 held 2, now 5: three more taken; product 2 newly taken.
      expect(await stockAt(1, 1)).toBe(stock1 - 3)
      expect(await stockAt(1, 2)).toBe(stock2 - 1)
      // Dropping a line gives its stock back.
      const trimmed = data<Order>(await call('PUT', `/orders/${order.id}`, { ...base, items: [{ product_id: 1, quantity: 5 }] }, STAFF))
      expect(trimmed.items).toHaveLength(1)
      expect(await stockAt(1, 2)).toBe(stock2)
    })

    it('lets staff add a manual line, override a price and delete lines, holding no stock for manual ones', async () => {
      const before = await stockAt(1, 1)
      const lines = JSON.stringify([
        { product_id: 1, quantity: 2, unit_price: 10 },
        { name: ' Delivery crane ', unit: 'trip', unit_price: 500, quantity: 1 },
      ])
      const order = data<Order>(await call('POST', '/orders', staffForm({ items: lines }), BRANCH_STAFF))
      expect(order.items.map(i => [i.product_id, i.name, i.unit_price, i.line_total])).toEqual([
        [1, order.items[0]!.name, 10, 20],
        [0, 'Delivery crane', 500, 500],
      ])
      expect(order.subtotal).toBe(520)
      expect(await stockAt(1, 1)).toBe(before - 2)

      // Bad manual lines and customers who try the same.
      const bad = async (line: object, token = BRANCH_STAFF) => fields(await call('POST', '/orders', staffForm({ items: JSON.stringify([line]) }), token)).items
      expect(await bad({ name: '', unit: 'x', unit_price: 1, quantity: 1 })).toEqual(['invalid'])
      expect(await bad({ name: 'x', unit: '', unit_price: 1, quantity: 1 })).toEqual(['invalid'])
      expect(await bad({ name: 'x', unit: 'u', quantity: 1 })).toEqual(['invalid'])
      expect(await bad({ name: 'x', unit: 'u', unit_price: -1, quantity: 1 })).toEqual(['invalid'])
      expect(fields(await call('POST', '/orders', orderForm({ items: JSON.stringify([{ name: 'x', unit: 'u', unit_price: 1, quantity: 1 }]) }, null), CUSTOMER)).items).toEqual(['invalid'])
      // A customer's own price override is ignored.
      const own = data<Order>(await call('POST', '/orders', orderForm({ items: JSON.stringify([{ product_id: 1, quantity: 1, unit_price: 1 }]) }, null), CUSTOMER))
      expect(own.items[0]!.unit_price).not.toBe(1)
      const held = before - 1 // the customer's own order took one

      // Edit: change the manual line, drop the catalog line, stock returns.
      const base = { contact_name: 'Somchai', contact_tel: '0812345678', delivery_address: null, preferred_date: null, note: '', tax_invoice: null }
      const saved = data<Order>(await call('PUT', `/orders/${order.id}`, { ...base, items: [{ name: 'Crane', unit: 'trip', unit_price: 450, quantity: 2 }] }, STAFF))
      expect(saved.items.map(i => [i.product_id, i.name, i.line_total])).toEqual([[0, 'Crane', 900]])
      expect(saved.total).toBeCloseTo(900 + saved.delivery_fee, 2)
      expect(await stockAt(1, 1)).toBe(held)
      // Cancelling gives back only catalog stock (none here) without error.
      expect((await call('POST', `/orders/${order.id}/cancel`, { note: 'x' }, CUSTOMER)).status).toBe(404)
      expect((await call('PATCH', `/orders/${order.id}/status`, { status: 'cancelled', note: 'test' }, STAFF)).status).toBe(200)
      expect(await stockAt(1, 1)).toBe(held)
    })

    it('keeps the items once the payment is confirmed', async () => {
      const paid = data<Order>(await call('POST', '/orders', staffForm({ paid: 'true' }), STAFF))
      const base = { contact_name: 'Somchai', contact_tel: '0812345678', delivery_address: null, preferred_date: null, note: '', tax_invoice: null }
      expect((await call('PUT', `/orders/${paid.id}`, { ...base, items: [{ product_id: 1, quantity: 1 }] }, STAFF)).status).toBe(409)
      // Details alone can still be edited.
      expect((await call('PUT', `/orders/${paid.id}`, base, STAFF)).status).toBe(200)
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

  describe('deleting', () => {
    const BRANCH_STAFF = 'mock-token-3' // Staff at branch 1 only

    it('deletes an item nobody has ordered, with its stock, but refuses one on orders', async () => {
      const form = new FormData()
      const values = { sku: 'del-01', name: 'Gone soon', description: '', category_id: '1', unit: 'ชิ้น', price: '10', is_active: 'true', stock: JSON.stringify([{ branch_id: 1, quantity: 3 }]) }
      for (const [k, v] of Object.entries(values)) form.append(k, v)
      const item = data<ManagedProduct>(await call('POST', '/products', form, STAFF))
      expect((await call('DELETE', `/products/${item.id}`, null, BRANCH_STAFF)).status).toBe(403)
      expect((await call('DELETE', `/products/${item.id}`, null, STAFF)).status).toBe(204)
      expect((await call('GET', `/products/${item.id}`, null, STAFF)).status).toBe(404)
      expect(fields(await call('DELETE', '/products/1', null, STAFF)).id).toEqual(['product_has_orders'])
    })

    it('deletes a branch without orders and takes it off staff, but refuses one with orders', async () => {
      const week = [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, is_open: true, open: '08:00', close: '17:00', breaks: [] }))
      const branch = data<Branch>(await call('POST', '/branches', {
        code: 'del', name: 'สาขาทดลอง', address: '1 Test', tel: '042111222', opening_hours: week, map_url: '', is_active: true,
        payment: { bank_name: 'Demo Bank', account_name: 'Test', account_number: '000' },
      }, STAFF))
      const staffBody = { first_name: 'Dao', last_name: 'Test', email: 'dao@example.com', tel: '0811111112', role: 'Staff', branch_ids: [1, branch.id], is_active: true }
      const member = data<StaffCreated>(await call('POST', '/staff', staffBody, STAFF)).staff
      expect((await call('DELETE', `/branches/${branch.id}`, null, STAFF)).status).toBe(204)
      expect(data<Branch[]>(await call('GET', '/branches', null, STAFF)).map(b => b.id)).not.toContain(branch.id)
      expect(data<StaffMember>(await call('GET', `/staff/${member.id}`, null, STAFF)).branch_ids).toEqual([1])
      expect(fields(await call('DELETE', '/branches/1', null, STAFF)).id).toEqual(['branch_has_orders'])
    })

    it('deletes a staff account (its sessions end), Admin only, never your own', async () => {
      const body = { first_name: 'Ple', last_name: 'Test', email: 'ple@example.com', tel: '0811111113', role: 'Staff', branch_ids: [1], is_active: true }
      const created = data<StaffCreated>(await call('POST', '/staff', body, STAFF))
      expect((await call('DELETE', `/staff/${created.staff.id}`, null, STAFF)).status).toBe(204)
      expect((await call('POST', '/auth/login', { email: 'ple@example.com', password: created.temporary_password }, null)).status).toBe(401)
      expect((await call('GET', '/auth/me', null, `mock-token-${created.staff.id}`)).status).toBe(401)
      expect(fields(await call('DELETE', '/staff/2', null, STAFF)).id).toEqual(['delete_self'])
      expect((await call('DELETE', '/staff/2', null, BRANCH_STAFF)).status).toBe(403)
    })
  })

  describe('roles & branch scope', () => {
    const BRANCH_STAFF = 'mock-token-3' // Staff at branch 1 only

    it('limits branch staff to their branch\'s orders', async () => {
      const mine = data<Order[]>(await call('GET', '/orders', null, BRANCH_STAFF, { per_page: '200' }))
      expect(mine.length).toBeGreaterThan(0)
      expect(mine.every(o => o.branch_id === 1)).toBe(true)
      const other = data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '200' })).find(o => o.branch_id === 2)!
      expect((await call('GET', `/orders/${other.id}`, null, BRANCH_STAFF)).status).toBe(404)
      expect((await call('PATCH', `/orders/${other.id}/status`, { status: 'cancelled', note: 'x' }, BRANCH_STAFF)).status).toBe(404)
    })

    it('keeps the catalog, branches and staff accounts to Admin', async () => {
      expect((await call('GET', '/staff', null, BRANCH_STAFF)).status).toBe(403)
      expect((await call('POST', '/branches', {}, BRANCH_STAFF)).status).toBe(403)
      expect((await call('PUT', '/products/1', new FormData(), BRANCH_STAFF)).status).toBe(403)
      // …but stock at their own branch is theirs to adjust.
      expect((await call('PATCH', '/products/1/stock', { branch_id: 1, mode: 'add', quantity: 5, note: '' }, BRANCH_STAFF)).status).toBe(200)
      expect((await call('PATCH', '/products/1/stock', { branch_id: 2, mode: 'add', quantity: 5, note: '' }, BRANCH_STAFF)).status).toBe(403)
    })

    it('creates a staff account with a one-time password and blocks it once turned off', async () => {
      const body = { first_name: 'Nok', last_name: 'Test', email: 'nok@example.com', tel: '0811111111', role: 'Staff', branch_ids: [2], is_active: true }
      expect(fields(await call('POST', '/staff', { ...body, branch_ids: [] }, STAFF)).branch_ids).toEqual(['required'])
      const created = data<StaffCreated>(await call('POST', '/staff', body, STAFF))
      expect(created.staff.must_change_password).toBe(true)
      const login = await call('POST', '/auth/login', { email: 'nok@example.com', password: created.temporary_password }, null)
      expect(data<AuthResponse>(login).user.branch_ids).toEqual([2])
      await call('PUT', `/staff/${created.staff.id}`, { ...body, is_active: false }, STAFF)
      const blocked = await call('POST', '/auth/login', { email: 'nok@example.com', password: created.temporary_password }, null)
      expect(blocked.status).toBe(403)
    })

    it('won\'t let an admin turn themselves off or remove the last admin', async () => {
      const me = data<StaffMember[]>(await call('GET', '/staff', null, STAFF)).find(m => m.id === 2)!
      expect(fields(await call('PUT', '/staff/2', { ...me, is_active: false }, STAFF)).is_active).toEqual(['self'])
      expect(fields(await call('PUT', '/staff/2', { ...me, role: 'Staff', branch_ids: [1] }, STAFF)).role).toEqual(['last_admin'])
    })

    it('counts orders per status within the user\'s scope', async () => {
      const all = data<OrderStatusCounts>(await call('GET', '/orders/summary', null, STAFF))
      expect(all.pending_review).toBe(4)
      const branch = data<OrderStatusCounts>(await call('GET', '/orders/summary', null, BRANCH_STAFF))
      const total = (c: OrderStatusCounts) => Object.values(c).reduce((a, b) => a + b, 0)
      expect(total(branch)).toBeLessThan(total(all))
      expect((await call('GET', '/orders/summary', null, CUSTOMER)).status).toBe(403)
    })
  })

  describe('delivery, hours and tax invoice', () => {
    it('charges the fee of the picked delivery area at a branch priced by area', async () => {
      const deliver = (zone: string, extra: Record<string, string> = {}) => call('POST', '/orders', orderForm({ branch_id: '2', fulfillment: 'delivery', delivery_address: 'Somewhere', delivery_zone_id: zone, ...extra }))
      // Branch 2: ต.หนองนกเขียน free, ต.เขือน้ำ ฿100, ต.คำบง ฿150; no promotion.
      expect(data<Order>(await deliver('3'))).toMatchObject({ subtotal: 290, delivery_fee: 150, total: 440, delivery_zone: 'ต.คำบง' })
      expect(data<Order>(await deliver('2')).delivery_fee).toBe(100)
      expect(data<Order>(await deliver('1')).delivery_fee).toBe(0)
      expect(fields(await deliver('')).delivery_zone_id).toEqual(['required'])
      expect(fields(await deliver('99')).delivery_zone_id).toEqual(['not_an_option'])
      const pickup = data<Order>(await call('POST', '/orders', orderForm()))
      expect(pickup).toMatchObject({ delivery_fee: 0, delivery_zone: null })
    })

    it('charges by distance at a branch with its own truck, and applies the running promotion', async () => {
      const deliver = (zone: string, items: unknown[]) => call('POST', '/orders', orderForm({ fulfillment: 'delivery', delivery_address: 'Somewhere', delivery_zone_id: zone, items: JSON.stringify(items) }))
      // Branch 1: ฿20 per km. ต.บ้านผือ is 12 km, ต.จำปาโมง 45 km away.
      expect(data<Order>(await deliver('2', [{ product_id: 1, quantity: 2 }]))).toMatchObject({ subtotal: 290, distance_km: 12, delivery_fee: 240, total: 530 })
      // Spend ฿10,000 (12 rolls of wire): the first 30 km are free, 15 km charged.
      expect(data<Order>(await deliver('4', [{ product_id: 13, quantity: 12 }]))).toMatchObject({ subtotal: 10680, distance_km: 45, delivery_fee: 300, total: 10980 })
    })

    it('lets staff change the rate and the promotion, and validates them', async () => {
      const branch = data<Branch>(await call('GET', '/branches/1', null, STAFF))
      const save = (delivery: Partial<BranchDelivery>) => call('PUT', '/branches/1', { ...branch, delivery: { ...branch.delivery, ...delivery } }, STAFF)
      const promo = { id: 2, name: 'โปรเดือนหน้า', min_subtotal: 5000, free_km: 50, starts_on: '2027-01-01', ends_on: '2027-01-31', excluded_product_ids: [] }
      expect(fields(await save({ rate_per_km: -1 }))['delivery.rate_per_km']).toEqual(['invalid'])
      const bad = fields(await save({ promotions: [{ ...promo, min_subtotal: Number.NaN, free_km: 0, ends_on: '2026-12-31', excluded_product_ids: [0] }] }))
      expect(bad['delivery.promotions.0.min_subtotal']).toEqual(['invalid'])
      expect(bad['delivery.promotions.0.free_km']).toEqual(['invalid'])
      expect(bad['delivery.promotions.0.ends_on']).toEqual(['before_start'])
      expect(bad['delivery.promotions.0.excluded_product_ids']).toEqual(['invalid'])
      const saved = data<Branch>(await save({ rate_per_km: 25, promotions: [promo] }))
      expect(saved.delivery).toMatchObject({ rate_per_km: 25, promotions: [promo] })
      // The promotion is for next month, so today's orders pay the plain rate.
      const order = data<Order>(await call('POST', '/orders', orderForm({ fulfillment: 'delivery', delivery_address: 'x', delivery_zone_id: '4', items: JSON.stringify([{ product_id: 13, quantity: 12 }]) })))
      expect(order.delivery_fee).toBe(1125)
    })

    it('keeps several promotions, including ones that share days', async () => {
      const branch = data<Branch>(await call('GET', '/branches/1', null, STAFF))
      const save = (promotions: unknown[]) => call('PUT', '/branches/1', { ...branch, delivery: { ...branch.delivery, promotions } }, STAFF)
      const promo = (id: number, min: number, free_km: number | null, starts_on: string | null, ends_on: string | null) => ({ id, name: `P${id}`, min_subtotal: min, free_km, starts_on, ends_on })
      const ok = data<Branch>(await save([promo(1, 5000, 10, '2027-01-01', '2027-01-31'), promo(2, 10000, 30, '2027-01-15', null), promo(3, 1000, null, null, null)]))
      expect(ok.delivery.promotions.map(p => p.id)).toEqual([1, 2, 3])
      expect(fields(await save([promo(1, 1000, null, null, null), promo(1, 1000, null, null, null)]))['delivery.promotions.1.id']).toEqual(['invalid'])
   })

    it('needs at least one named delivery area with a fee while delivery is on', async () => {
      const branch = data<Branch>(await call('GET', '/branches/1', null, STAFF))
      const save = (delivery: unknown) => call('PUT', '/branches/1', { ...branch, delivery }, STAFF)
      const flat = { rate_per_km: null, promotions: [] }
      expect(fields(await save({ enabled: true, zones: [], ...flat }))['delivery.zones']).toEqual(['required'])
      const bad = fields(await save({ enabled: true, zones: [{ id: 1, name: 'A', fee: 50 }, { id: 2, name: 'a', fee: -1 }, { id: 3, name: '', fee: 10 }], ...flat }))
      expect(bad['delivery.zones.1.name']).toEqual(['duplicate'])
      expect(bad['delivery.zones.1.fee']).toEqual(['invalid'])
      expect(bad['delivery.zones.2.name']).toEqual(['required'])
      const saved = data<Branch>(await save({ enabled: true, zones: [{ id: 1, name: 'ในเมือง', fee: 0 }, { id: 5, name: 'นอกเมือง', fee: 80 }], ...flat }))
      expect(saved.delivery.zones).toEqual([{ id: 1, name: 'ในเมือง', fee: 0, distance_km: 0 }, { id: 5, name: 'นอกเมือง', fee: 80, distance_km: 0 }])
      // Priced per km, every area needs a distance.
      const perKm = fields(await save({ enabled: true, zones: [{ id: 1, name: 'A', fee: 0, distance_km: 0 }, { id: 2, name: 'B', fee: 0, distance_km: -3 }], rate_per_km: 20, promotions: [] }))
      expect(perKm['delivery.zones.0.distance_km']).toEqual(['required'])
      expect(perKm['delivery.zones.1.distance_km']).toEqual(['invalid'])
    })

    it('keeps several transfer accounts with exactly one active, and customers pay to that one', async () => {
      const branch = data<Branch>(await call('GET', '/branches/1', null, STAFF))
      expect(branch.payment_accounts.filter(a => a.is_active)).toHaveLength(1)
      const [first, second] = branch.payment_accounts as [BranchPaymentAccountEntry, BranchPaymentAccountEntry]
      const save = (payment_accounts: unknown) => call('PUT', '/branches/1', { ...branch, payment_accounts }, STAFF)
      expect(fields(await save([]))).toMatchObject({ payment_accounts: ['required'] })
      expect(fields(await save([{ ...first, is_active: true }, { ...second, is_active: true }])).payment_accounts).toEqual(['one_active'])
      expect(fields(await save([{ ...first, is_active: false }, { ...second, is_active: false }])).payment_accounts).toEqual(['one_active'])
      expect(fields(await save([{ ...first, is_active: true }, { ...second, bank_name: '', is_active: false }]))['payment_accounts.1.bank_name']).toEqual(['required'])
      // Switching the active account changes what customers see.
      const saved = data<Branch>(await save([{ ...first, is_active: false }, { ...second, is_active: true }]))
      expect(saved.payment.account_number).toBe(second.account_number)
      const seen = data<Branch[]>(await call('GET', '/branches', null, CUSTOMER)).find(b => b.id === 1)!
      expect(seen.payment.account_number).toBe(second.account_number)
      expect(seen.payment_accounts).toHaveLength(1)
    })

    it('refuses delivery where the branch doesn\'t deliver', async () => {
      const branch = data<Branch>(await call('GET', '/branches/1', null, STAFF))
      await call('PUT', '/branches/1', { ...branch, delivery: { enabled: false, zones: [], rate_per_km: null, promotions: [] } }, STAFF)
      expect(fields(await call('POST', '/orders', orderForm({ fulfillment: 'delivery', delivery_address: 'x' }))).fulfillment).toEqual(['delivery_unavailable'])
    })

    it('refuses a pickup date the branch is closed', async () => {
      // Branch 1 is closed on Sundays.
      const d = new Date()
      d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7))
      const sunday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      expect(fields(await call('POST', '/orders', orderForm({ preferred_date: sunday }))).preferred_date).toEqual(['branch_closed'])
    })

    it('keeps a valid tax invoice request and rejects a bad tax ID', async () => {
      const invoice = { name: 'ACME Co., Ltd.', tax_id: '0105550001232', branch_label: '', address: '1 Road' }
      const order = data<Order>(await call('POST', '/orders', orderForm({ tax_invoice: JSON.stringify(invoice) })))
      expect(order.tax_invoice).toMatchObject({ name: 'ACME Co., Ltd.', branch_label: 'สำนักงานใหญ่' })
      expect(fields(await call('POST', '/orders', orderForm({ tax_invoice: JSON.stringify({ ...invoice, tax_id: '123' }) })))['tax_invoice.tax_id']).toEqual(['invalid'])
    })
  })

  describe('stock history', () => {
    const movements = async (productId: number, branchId: number) =>
      data<StockMovement[]>(await call('GET', `/products/${productId}/stock-movements`, null, STAFF, { branch_id: String(branchId), per_page: '200' }))

    it('adds up: every product\'s history ends at its on-hand count', async () => {
      const products = data<ManagedProduct[]>(await call('GET', '/products', null, STAFF, { per_page: '200' }))
      for (const p of products) {
        for (const s of p.stock) {
          const rows = await movements(p.id, s.branch_id)
          expect(rows[0]?.quantity_after ?? 0, `${p.sku}@${s.branch_id}`).toBe(s.quantity)
          expect(rows.reduce((t, r) => t + r.change, 0)).toBe(s.quantity)
        }
      }
    })

    it('records orders, cancellations, deliveries received and counts', async () => {
      const order = data<Order>(await call('POST', '/orders', orderForm()))
      expect((await movements(1, 1))[0]).toMatchObject({ reason: 'order', change: -2, order_id: order.id })
      await call('POST', `/orders/${order.id}/cancel`, { note: '' })
      expect((await movements(1, 1))[0]).toMatchObject({ reason: 'cancel', change: 2 })
      await call('PATCH', '/products/1/stock', { branch_id: 1, mode: 'add', quantity: 10, note: 'PO-1' }, STAFF)
      const received = (await movements(1, 1))[0]!
      expect(received).toMatchObject({ reason: 'receive', change: 10, note: 'PO-1' })
      await call('PATCH', '/products/1/stock', { branch_id: 1, mode: 'set', quantity: 5, note: '' }, STAFF)
      expect((await movements(1, 1))[0]).toMatchObject({ reason: 'count', change: 5 - received.quantity_after, quantity_after: 5 })
    })

    it('alerts on items out or at/below their own low-stock level', async () => {
      const alerts = data<StockAlerts>(await call('GET', '/products/stock-alerts', null, STAFF))
      expect(alerts.out).toBeGreaterThan(0)
      const low = data<ManagedProduct[]>(await call('GET', '/products', null, STAFF, { stock_status: 'low', per_page: '200' }))
      expect(low.every(p => p.stock.some(s => s.quantity > 0 && s.quantity <= s.low_stock_at))).toBe(true)
    })
  })

  describe('notifications', () => {
    it('tells the customer when staff move their order, and marks them read', async () => {
      const before = data<NotificationList>(await call('GET', '/notifications'))
      const order = data<Order[]>(await call('GET', '/orders', null, CUSTOMER, { status: 'confirmed' }))[0]!
      await call('PATCH', `/orders/${order.id}/status`, { status: 'preparing', note: '' }, STAFF)
      const after = data<NotificationList>(await call('GET', '/notifications'))
      expect(after.unread).toBeGreaterThan(before.unread)
      expect(after.items[0]).toMatchObject({ order_id: order.id, status: 'preparing', read_at: null })
      await call('POST', '/notifications/read-all')
      expect(data<NotificationList>(await call('GET', '/notifications')).unread).toBe(0)
    })
  })

  describe('sales report', () => {
    const today = () => {
      const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const report = async (params: Record<string, string> = {}, token = STAFF) => call('GET', '/reports/sales', null, token, params)
    const allOrders = async () => [
      ...data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '200', page: '1' })),
      ...data<Order[]>(await call('GET', '/orders', null, STAFF, { per_page: '200', page: '2' })),
    ]

    it('is for staff, scoped to their branches', async () => {
      expect((await report({}, CUSTOMER)).status).toBe(403)
      const scoped = data<SalesReport>(await report({}, 'mock-token-3'))
      expect(scoped.by_branch.map(b => b.branch_id)).toEqual([1])
      expect(scoped.sales).toBeCloseTo(data<SalesReport>(await report({ branch_id: '1' })).sales, 2)
      expect((await report({ branch_id: '2' }, 'mock-token-3')).status).toBe(403)
    })

    it('adds up paid orders by day, branch and product', async () => {
      const start = new Date()
      start.setDate(start.getDate() - 200)
      const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
      const r = data<SalesReport>(await report({ from, to: today() }))
      const all = await allOrders()
      const paid = all.filter(o => ['confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed'].includes(o.status))
      expect(r.orders).toBe(paid.length)
      expect(r.sales).toBeCloseTo(paid.reduce((t, o) => t + o.total, 0), 2)
      expect(r.by_day.reduce((t, d) => t + d.sales, 0)).toBeCloseTo(r.sales, 2)
      expect(r.by_branch.reduce((t, b) => t + b.orders, 0)).toBe(r.orders)
      expect(r.by_fulfillment.pickup.orders + r.by_fulfillment.delivery.orders).toBe(r.orders)
      expect(r.by_tier.general.orders + r.by_tier.contractor.orders).toBe(r.orders)
      expect(r.by_tier.general.sales + r.by_tier.contractor.sales).toBeCloseTo(r.sales, 2)
      expect(r.top_products).toHaveLength(5)
      expect(r.top_products[0]!.sales).toBeGreaterThanOrEqual(r.top_products[1]!.sales)
      expect(r.awaiting.orders).toBe(4)
    })

    it('defaults to the last 7 days, compares with the 7 before, and filters by branch', async () => {
      const r = data<SalesReport>(await report())
      expect(r.by_day).toHaveLength(7)
      expect(r.to).toBe(today())
      expect(r.previous.orders).toBeGreaterThan(0)
      // The same number of days before, day by day, ending the day before `from`.
      expect(r.previous_by_day).toHaveLength(7)
      expect(r.previous_by_day.reduce((t, d) => t + d.sales, 0)).toBeCloseTo(r.previous.sales, 2)
      expect(r.previous_by_day.at(-1)!.date < r.from).toBe(true)
      const branch = data<SalesReport>(await report({ branch_id: '2' }))
      expect(branch.by_branch.map(b => b.branch_id)).toEqual([2])
      expect(branch.sales).toBeLessThan(r.sales)
    })

    it('rejects a backwards or over-long range', async () => {
      expect(fields(await report({ from: '2026-12-10', to: '2026-12-01' })).to).toEqual(['invalid'])
      expect(fields(await report({ from: '2020-01-01', to: '2026-12-01' })).to).toEqual(['too_long'])
    })
  })
  describe('customers', () => {
    const BRANCH_STAFF = 'mock-token-3' // Staff at branch 1 only
    const list = (params: Record<string, string> = {}, token = STAFF) => call('GET', '/customers', null, token, params)

    it('is for staff only', async () => {
      expect((await list({}, CUSTOMER)).status).toBe(403)
      expect((await call('GET', '/customers/1', null, CUSTOMER)).status).toBe(403)
    })

    it('counts customers per segment after every filter but the segment itself', async () => {
      const counts = (r: { body: unknown }) => (r.body as { segment_counts: CustomerSegmentCounts }).segment_counts
      const everyone = await list({ per_page: '200' })
      const all = counts(everyone)
      expect(all.all).toBe((everyone.body as { total: number }).total)
      // Seeded segments: 1 ลูกค้าประจำ (1, 10, 11), 2 ผู้รับเหมาโครงการ (11, 13), 3 ต้องติดตาม (14, 15).
      expect(all.by_segment).toEqual({ 1: 3, 2: 2, 3: 2 })

      // Picking a segment narrows the list, not the counts.
      const follow = await list({ segment_id: '3', per_page: '200' })
      expect(counts(follow)).toEqual(all)
      expect(data<CustomerSummary[]>(follow).map(c => c.id).sort()).toEqual([14, 15])

      // Another filter (price list) narrows the counts too.
      const contractors = await list({ price_tier: 'contractor', per_page: '200' })
      expect(counts(contractors).all).toBe((contractors.body as { total: number }).total)
      expect(counts(contractors).all).toBeLessThan(all.all)
      // The price lists are counted beside the segments: together they are everyone.
      expect(all.general + all.contractor).toBe(all.all)
    })

    it('lists customers with their figures, latest order first, and searches by name, email or phone', async () => {
      const all = data<CustomerSummary[]>(await list())
      expect(all.length).toBeGreaterThanOrEqual(4)
      expect(all.every(c => !['Staff', 'Admin'].includes((c as unknown as { role?: string }).role ?? ''))).toBe(true)
      const dates = all.map(c => c.last_order_at ?? '')
      expect(dates.filter(Boolean)).toEqual([...dates.filter(Boolean)].sort().reverse())
      const demo = all.find(c => c.id === 1)!
      expect(demo.orders).toBeGreaterThan(0)
      expect(demo.open_orders).toBeGreaterThan(0)
      expect(demo.total_spent).toBeGreaterThan(0)
      expect(data<CustomerSummary[]>(await list({ search: 'wipa@' })).map(c => c.id)).toEqual([10])
      expect(data<CustomerSummary[]>(await list({ search: '089-876' })).map(c => c.id)).toEqual([10])
      const bySpend = data<CustomerSummary[]>(await list({ sort: '-total_spent' })).map(c => c.total_spent)
      expect(bySpend).toEqual([...bySpend].sort((a, b) => b - a))
      expect(fields(await list({ sort: 'password' })).sort).toEqual(['not_an_option'])
    })

    it('counts only paid orders as spent', async () => {
      const detail = data<CustomerDetail>(await call('GET', '/customers/1', null, STAFF))
      const orders = data<Order[]>(await call('GET', '/orders', null, STAFF, { customer_id: '1', per_page: '200' }))
      const paid = orders.filter(o => ['confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed'].includes(o.status))
      expect(detail.orders).toBe(orders.length)
      expect(detail.total_spent).toBeCloseTo(paid.reduce((t, o) => t + o.total, 0), 2)
      expect(detail.note?.body).toContain('ลูกค้าประจำ')
    })

    it('scopes branch staff to customers and orders at their branches', async () => {
      const admin = data<CustomerDetail>(await call('GET', '/customers/1', null, STAFF))
      const scoped = data<CustomerDetail>(await call('GET', '/customers/1', null, BRANCH_STAFF))
      const branch1 = data<Order[]>(await call('GET', '/orders', null, STAFF, { customer_id: '1', branch_id: '1', per_page: '200' }))
      expect(scoped.orders).toBe(branch1.length)
      expect(scoped.orders).toBeLessThanOrEqual(admin.orders)
      // A customer who never ordered is the Admin's to see, not branch staff's.
      const fresh = data<AuthResponse>(await call('POST', '/auth/register', { first_name: 'New', last_name: 'Person', email: 'new@example.com', tel: '0899999999', password: 'demo1234', password_confirmation: 'demo1234' }, null))
      const id = fresh.user.id
      expect((await call('GET', `/customers/${id}`, null, STAFF)).status).toBe(200)
      expect((await call('GET', `/customers/${id}`, null, BRANCH_STAFF)).status).toBe(404)
      expect(data<CustomerSummary[]>(await list({ sort: '-last_order_at' })).at(-1)!.last_order_at).toBeNull()
    })

    it('keeps a team note; saving it empty removes it', async () => {
      const saved = data<OrderInternalNote>(await call('PUT', '/customers/10/note', { body: '  Prefers mornings  ' }, BRANCH_STAFF))
      expect(saved.body).toBe('Prefers mornings')
      expect(saved.updated_by_name).toBeTruthy()
      expect(fields(await call('PUT', '/customers/10/note', { body: 'x'.repeat(1001) }, STAFF)).body).toEqual(['too_long'])
      expect(data(await call('PUT', '/customers/10/note', { body: '' }, STAFF))).toBeNull()
      expect(data<CustomerDetail>(await call('GET', '/customers/10', null, STAFF)).note).toBeNull()
    })

    it('lets only an admin disable an account, which signs the customer out', async () => {
      expect((await call('PATCH', '/customers/1', { is_active: false }, BRANCH_STAFF)).status).toBe(403)
      expect(fields(await call('PATCH', '/customers/1', {}, STAFF)).is_active).toEqual(['required'])
      expect(data<CustomerDetail>(await call('PATCH', '/customers/1', { is_active: false }, STAFF)).is_active).toBe(false)
      expect((await call('GET', '/orders', null, CUSTOMER)).status).toBe(401)
      expect((await call('POST', '/auth/login', { email: 'customer@spranee.demo', password: 'demo1234' }, null)).status).toBe(403)
      expect(data<CustomerSummary[]>(await list({ status: 'inactive' })).map(c => c.id)).toEqual([1])
      await call('PATCH', '/customers/1', { is_active: true }, STAFF)
      expect((await call('GET', '/orders', null, CUSTOMER)).status).toBe(200)
    })

    // ── CRM: segments, per-branch figures, the customer report ──
    it('lets only an admin create, rename and delete segments', async () => {
      const names = async (token: string = STAFF) => data<CustomerSegment[]>(await call('GET', '/customer-segments', null, token)).map(x => x.name)
      expect(await names(BRANCH_STAFF)).toEqual(['ลูกค้าประจำ', 'ผู้รับเหมาโครงการ', 'ต้องติดตาม'])
      expect((await call('GET', '/customer-segments', null, CUSTOMER)).status).toBe(403)
      expect((await call('POST', '/customer-segments', { name: 'Gold', description: '' }, BRANCH_STAFF)).status).toBe(403)

      expect(fields(await call('POST', '/customer-segments', { name: '  ', description: '' }, STAFF)).name).toEqual(['required'])
      expect(fields(await call('POST', '/customer-segments', { name: 'x'.repeat(41), description: '' }, STAFF)).name).toEqual(['too_long'])
      expect(fields(await call('POST', '/customer-segments', { name: 'ต้องติดตาม', description: '' }, STAFF)).name).toEqual(['duplicate'])
      expect(fields(await call('POST', '/customer-segments', { name: 'Gold', description: 'x'.repeat(201) }, STAFF)).description).toEqual(['too_long'])

      const made = data<CustomerSegment>(await call('POST', '/customer-segments', { name: ' Gold ', description: ' Big spenders ' }, STAFF))
      expect(made).toMatchObject({ name: 'Gold', description: 'Big spenders', customers: 0 })
      const renamed = data<CustomerSegment>(await call('PUT', `/customer-segments/${made.id}`, { name: 'Gold', description: 'Top buyers' }, STAFF))
      expect(renamed.description).toBe('Top buyers')
      expect(fields(await call('PUT', `/customer-segments/${made.id}`, { name: 'ลูกค้าประจำ', description: '' }, STAFF)).name).toEqual(['duplicate'])

      // Tagging, then deleting the segment removes the tag everywhere.
      await call('PUT', '/customers/10/segments', { segment_ids: [made.id] }, STAFF)
      expect((await call('DELETE', `/customer-segments/${made.id}`, null, BRANCH_STAFF)).status).toBe(403)
      expect((await call('DELETE', `/customer-segments/${made.id}`, null, STAFF)).status).toBe(204)
      expect((await call('DELETE', `/customer-segments/${made.id}`, null, STAFF)).status).toBe(404)
      expect(data<CustomerDetail>(await call('GET', '/customers/10', null, STAFF)).segments).toEqual([])
    })

    it('puts several segments on a customer, within the staff member\'s scope', async () => {
      const segmentsOf = async (id: number) => data<CustomerSummary[]>(await list({ per_page: '200' })).find(c => c.id === id)!.segments.map(x => x.id)
      expect(await segmentsOf(11)).toEqual([1, 2])
      const saved = data<CustomerSegmentRef[]>(await call('PUT', '/customers/10/segments', { segment_ids: [3, 1, 3] }, STAFF))
      expect(saved.map(x => x.id)).toEqual([1, 3])
      expect(await segmentsOf(10)).toEqual([1, 3])
      expect(fields(await call('PUT', '/customers/10/segments', { segment_ids: [99] }, STAFF)).segment_ids).toEqual(['not_an_option'])
      expect(fields(await call('PUT', '/customers/10/segments', {}, STAFF)).segment_ids).toEqual(['required'])
      expect((await call('PUT', '/customers/10/segments', { segment_ids: [] }, CUSTOMER)).status).toBe(403)
      expect(data<CustomerSummary[]>(await list({ segment_id: '1' })).map(c => c.id).sort((a, b) => a - b)).toEqual([1, 10, 11])
      expect(fields(await list({ segment_id: '99' })).segment_id).toEqual(['not_an_option'])
      await call('PUT', '/customers/10/segments', { segment_ids: [1] }, STAFF)
    })

    it('narrows the list and its figures to one branch', async () => {
      const both = data<CustomerSummary[]>(await list({ per_page: '50' })).find(c => c.id === 10)!
      const one = data<CustomerSummary[]>(await list({ branch_id: '1', per_page: '50' }))
      const two = data<CustomerSummary[]>(await list({ branch_id: '2', per_page: '50' }))
      // ธนพล buys only at branch 1, ชัยวัฒน์ only at branch 2.
      expect(one.map(c => c.id)).toContain(13)
      expect(one.map(c => c.id)).not.toContain(19)
      expect(two.map(c => c.id)).toContain(19)
      expect(one.find(c => c.id === 10)!.total_spent + two.find(c => c.id === 10)!.total_spent).toBeCloseTo(both.total_spent, 2)
      expect((await list({ branch_id: '2' }, BRANCH_STAFF)).status).toBe(403)
    })

    it('breaks a customer down by branch, month and item', async () => {
      const c = data<CustomerDetail>(await call('GET', '/customers/10', null, STAFF))
      expect(c.by_branch.reduce((t, b) => t + b.total_spent, 0)).toBeCloseTo(c.total_spent, 2)
      expect(c.by_branch.reduce((t, b) => t + b.orders, 0)).toBe(c.orders)
      expect(c.by_month).toHaveLength(6)
      expect(c.top_products.length).toBeGreaterThan(0)
      expect(c.top_products[0]!.sales).toBeGreaterThanOrEqual(c.top_products.at(-1)!.sales)
      expect(c.days_between_orders).toBeGreaterThan(0)
      expect(c.first_order_at).not.toBeNull()
      // Branch staff see only their branch's share.
      const scoped = data<CustomerDetail>(await call('GET', '/customers/10', null, BRANCH_STAFF))
      expect(scoped.by_branch.map(b => b.branch_id)).toEqual([1])
      expect(scoped.by_branch[0]!.share).toBe(100)
    })

    it('gives one customer\'s insights for a period, scoped and validated', async () => {
      const BRANCH_STAFF = 'mock-token-3'
      const today = new Date()
      const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const to = ymd(today)
      const from = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 89))
      const get = (params: Record<string, string>, token = STAFF, id = 10) => call('GET', `/customers/${id}/insights`, null, token, params)

      expect((await get({ from, to }, CUSTOMER)).status).toBe(403)
      expect((await get({ from, to }, STAFF, 9999)).status).toBe(404)
      expect(fields(await get({ from: to, to: from })).to).toEqual(['invalid'])

      const r = data<CustomerInsights>(await get({ from, to }))
      expect(r.by_day).toHaveLength(90)
      expect(r.previous_by_day).toHaveLength(90)
      expect(r.by_day.reduce((t, d) => t + d.sales, 0)).toBeCloseTo(r.sales, 2)
      expect(r.by_day.reduce((t, d) => t + d.orders, 0)).toBe(r.orders)
      expect(r.timeline).toHaveLength(r.orders)
      expect(r.orders).toBeGreaterThan(1)
      expect(r.by_weekday.map(d => d.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7])
      expect(r.by_weekday.reduce((t, d) => t + d.orders, 0)).toBe(r.orders)
      expect(r.by_fulfillment.pickup.orders + r.by_fulfillment.delivery.orders).toBe(r.orders)
      // Item lines never exceed what was paid less delivery fees.
      const itemSales = r.products.reduce((t, p) => t + p.sales, 0)
      expect(itemSales).toBeLessThanOrEqual(r.sales - r.delivery_fees + 0.01)
      expect(r.products.map(p => p.sales)).toEqual([...r.products.map(p => p.sales)].sort((a, b) => b - a))
      expect(r.products_bought).toBe(r.products.length)
      expect(r.by_category.reduce((t, c) => t + c.sales, 0)).toBeCloseTo(itemSales, 1)
      expect(r.rhythm.shortest_days!).toBeLessThanOrEqual(r.rhythm.longest_days!)
      expect(r.rhythm.next_expected_at).toMatch(/^\d{4}-\d{2}-\d{2}$/)

      // Branch staff: only branch 1; another branch is refused.
      const scoped = data<CustomerInsights>(await get({ from, to }, BRANCH_STAFF))
      expect(scoped.timeline.every(o => o.branch_name === r.timeline.find(x => x.order_id === o.order_id)?.branch_name)).toBe(true)
      expect(scoped.sales).toBeLessThan(r.sales)
      expect((await get({ from, to, branch_id: '2' }, BRANCH_STAFF)).status).toBe(403)
      const one = data<CustomerInsights>(await get({ from, to, branch_id: '1' }))
      expect(one.sales).toBeCloseTo(scoped.sales, 2)
    })

    it('reports who bought in a period, scoped like everything else', async () => {
      const report = (params: Record<string, string> = {}, token = STAFF) => call('GET', '/reports/customers', null, token, params)
      expect((await report({}, CUSTOMER)).status).toBe(403)
      const r = data<CustomerReport>(await report())
      expect(r.customers).toBeGreaterThan(0)
      expect(r.top_customers.reduce((t, c) => t + c.sales, 0)).toBeLessThanOrEqual(r.sales + 0.01)
      expect(r.top_customers.map(c => c.sales)).toEqual([...r.top_customers.map(c => c.sales)].sort((a, b) => b - a))
      expect(r.per_customer).toBeCloseTo(r.sales / r.customers, 2)
      // New (first paid order in the period) + returning = everyone who bought.
      expect(r.by_customer_type.new.customers + r.by_customer_type.returning.customers).toBe(r.customers)
      expect(r.by_customer_type.new.sales + r.by_customer_type.returning.sales).toBeCloseTo(r.sales, 2)
      // One row per segment (a customer in two counts in both).
      expect(r.segments.map(s => [s.id, s.customers])).toEqual([[1, 3], [2, 2], [3, 2]])
      expect(r.by_branch.map(b => b.branch_id).sort()).toEqual([1, 2])
      // Branch staff: their branch only.
      const scoped = data<CustomerReport>(await report({}, BRANCH_STAFF))
      expect(scoped.by_branch.map(b => b.branch_id)).toEqual([1])
      expect(scoped.sales).toBeCloseTo(data<CustomerReport>(await report({ branch_id: '1' })).sales, 2)
      expect((await report({ branch_id: '2' }, BRANCH_STAFF)).status).toBe(403)
      expect(fields(await report({ from: '2026-12-10', to: '2026-12-01' })).to).toEqual(['invalid'])
    })
  })
  describe('price tiers', () => {
    const CONTRACTOR = 'mock-token-11'
    const shop = async (token: string) =>
      data<Product[]>(await call('GET', '/branches/1/products', null, token, { per_page: '200' }))

    it('prices the shop per customer: contractors get the contractor price where there is one', async () => {
      const general = await shop(CUSTOMER)
      const contractor = await shop(CONTRACTOR)
      const cement = (list: Product[]) => list.find(p => p.id === 1)!
      expect(cement(general)).toMatchObject({ price: 145, general_price: 145 })
      expect(cement(contractor).price).toBeLessThan(145)
      expect(cement(contractor).general_price).toBe(145)
      // No contractor price on hand tools: contractors pay the general price.
      expect(contractor.find(p => p.id === 16)!.price).toBe(general.find(p => p.id === 16)!.price)
      expect(JSON.stringify(contractor)).not.toContain('contractor_price')
    })

    it('charges a contractor order at contractor prices and records the tier', async () => {
      const contractorCement = (await shop(CONTRACTOR)).find(p => p.id === 1)!.price
      const order = data<Order>(await call('POST', '/orders', orderForm(), CONTRACTOR))
      expect(order.price_tier).toBe('contractor')
      expect(order.items[0]).toMatchObject({ unit_price: contractorCement, line_total: contractorCement * 2 })
      const general = data<Order>(await call('POST', '/orders', orderForm(), CUSTOMER))
      expect(general.price_tier).toBe('general')
      expect(general.items[0]!.unit_price).toBe(145)
    })

    it('keeps the contractor price optional and never above the general price', async () => {
      const form = (contractor: string) => {
        const f = new FormData()
        for (const [k, v] of Object.entries({ sku: `T-${contractor || 'none'}`, name: 'Tier test', description: '', category_id: '1', unit: 'pc', price: '100', is_active: 'true', contractor_price: contractor, stock: '[]' })) f.append(k, v)
        return f
      }
      expect(fields(await call('POST', '/products', form('120'), STAFF)).contractor_price).toEqual(['above_price'])
      expect(data<ManagedProduct>(await call('POST', '/products', form('90'), STAFF)).contractor_price).toBe(90)
      expect(data<ManagedProduct>(await call('POST', '/products', form(''), STAFF)).contractor_price).toBeNull()
    })

    it('lets staff move their customers between price lists', async () => {
      const BRANCH_STAFF = 'mock-token-3'
      expect((await call('PATCH', '/customers/1', { price_tier: 'contractor' }, CUSTOMER)).status).toBe(403)
      // Customer 18 has never ordered, so no branch staff can see them.
      expect((await call('PATCH', '/customers/18', { price_tier: 'contractor' }, BRANCH_STAFF)).status).toBe(404)
      expect(data<CustomerDetail>(await call('PATCH', '/customers/1', { price_tier: 'contractor' }, BRANCH_STAFF)).price_tier).toBe('contractor')
      await call('PATCH', '/customers/1', { price_tier: 'general' }, STAFF)
      expect(fields(await call('PATCH', '/customers/1', { price_tier: 'vip' }, STAFF)).price_tier).toEqual(['not_an_option'])
      expect(data<CustomerDetail>(await call('PATCH', '/customers/1', { price_tier: 'contractor' }, STAFF))).toMatchObject({ price_tier: 'contractor', is_active: true })
      expect((await shop(CUSTOMER)).find(p => p.id === 1)!.price).toBeLessThan(145)
      expect(data<CustomerSummary[]>(await call('GET', '/customers', null, STAFF, { price_tier: 'contractor' })).map(c => c.id).sort()).toEqual([1, 11, 13])
      expect(data<AuthResponse['user']>(await call('GET', '/auth/me', null, CUSTOMER)).price_tier).toBe('contractor')
    })
  })

  describe('imports (Admin)', () => {
    const ADMIN = STAFF
    const BRANCH_STAFF = 'mock-token-3'
    const result = (r: { body: unknown }) => data<ImportResult>(r)

    it('is Admin only', async () => {
      for (const path of ['/products/import', '/customers/import']) {
        expect((await call('POST', path, { rows: [] }, BRANCH_STAFF)).status).toBe(403)
      }
      expect((await call('POST', '/orders/import', { orders: [] }, CUSTOMER)).status).toBe(403)
      expect((await call('POST', '/products/import', {}, ADMIN)).status).toBe(422)
    })

    it('adds new items with opening stock and updates known SKUs, counting their stock', async () => {
      const r = result(await call('POST', '/products/import', { rows: [
        { row: 2, sku: 'imp-1', name: 'ตัวอย่าง', category_id: 1, unit: 'ถุง', price: 100, stock: [{ branch_id: 1, quantity: 7 }] },
        { row: 3, sku: 'CEM-50', price: 150, stock: [{ branch_id: 2, quantity: 3 }] },
        { row: 4, sku: 'IMP-2', name: 'ไม่มีราคา', category_id: 1, unit: 'ถุง' },
        { row: 5, sku: 'CEM-50', contractor_price: 999 },
      ] }, ADMIN))
      expect(r).toMatchObject({ created: 1, updated: 1, skipped: 2 })
      expect(r.errors).toEqual([{ row: 4, field: 'price', code: 'required' }, { row: 5, field: 'contractor_price', code: 'above_price' }])
      const list = data<ManagedProduct[]>(await call('GET', '/products', null, ADMIN, { search: 'IMP-1' }))
      expect(list[0]!.stock.find(x => x.branch_id === 1)!.quantity).toBe(7)
      const cement = data<ManagedProduct>(await call('GET', '/products/1', null, ADMIN))
      expect(cement.price).toBe(150)
      expect(cement.name).toBe('ปูนซีเมนต์ปอร์ตแลนด์ 50 กก.')
      expect(cement.stock.find(x => x.branch_id === 2)!.quantity).toBe(3)
      const moves = data<StockMovement[]>(await call('GET', '/products/1/stock-movements', null, ADMIN, { branch_id: '2' }))
      expect(moves[0]).toMatchObject({ reason: 'count', quantity_after: 3 })
    })

    it('opens customer accounts with one-time passwords and updates existing ones', async () => {
      const r = result(await call('POST', '/customers/import', { rows: [
        { row: 2, email: 'New.Buyer@example.com', first_name: 'ใหม่', last_name: 'ทดสอบ', tel: '0811111111', price_tier: 'contractor' },
        { row: 3, email: 'customer@spranee.demo', tel: '0899999999' },
        { row: 4, email: 'admin@spranee.demo', first_name: 'x', last_name: 'y', tel: '0811111111' },
        { row: 5, email: 'nobody@example.com', first_name: 'ไม่มีเบอร์' },
      ] }, ADMIN))
      expect(r).toMatchObject({ created: 1, updated: 1, skipped: 2 })
      expect(r.errors.map(e => [e.row, e.field, e.code])).toEqual([[4, 'email', 'duplicate'], [5, 'last_name', 'required'], [5, 'tel', 'required']])
      const account = r.accounts![0]!
      expect(account.email).toBe('new.buyer@example.com')
      const login = data<AuthResponse>(await call('POST', '/auth/login', { email: account.email, password: account.temporary_password }, null))
      expect(login.user).toMatchObject({ role: 'Customer', price_tier: 'contractor', must_change_password: true })
      expect(data<AuthResponse['user']>(await call('GET', '/auth/me', null, CUSTOMER))).toMatchObject({ tel: '0899999999', first_name: 'สมชาย' })
    })

    it('imports finished orders without touching stock, and skips numbers already there', async () => {
      const stockBefore = data<ManagedProduct>(await call('GET', '/products/1', null, ADMIN)).stock
      const order = {
        row: 2, number: 'OLD-1', created_at: '2025-03-01T03:00:00.000Z', customer_email: 'customer@spranee.demo', customer_tel: '',
        branch_id: 1, status: 'completed', fulfillment: 'delivery', delivery_address: 'บ้านเลขที่ 1', delivery_fee: 50,
        contact_name: '', contact_tel: '', note: '',
        items: [{ row: 2, sku: 'CEM-50', quantity: 2, unit_price: 140 }, { row: 3, sku: 'SAND-C', quantity: 1, unit_price: null }],
      }
      const bad = { ...order, row: 4, number: 'OLD-2', items: [{ row: 4, sku: 'NOPE', quantity: 1, unit_price: null }] }
      const stranger = { ...order, row: 5, number: 'OLD-3', customer_email: 'nobody@example.com' }
      const r = result(await call('POST', '/orders/import', { orders: [order, bad, stranger] }, ADMIN))
      expect(r).toMatchObject({ created: 1, skipped: 2 })
      expect(r.errors).toEqual([{ row: 4, field: 'sku', code: 'not_found' }, { row: 5, field: 'customer_email', code: 'not_found' }])

      const found = data<Order[]>(await call('GET', '/orders', null, ADMIN, { search: 'OLD-1' }))
      expect(found).toHaveLength(1)
      expect(found[0]).toMatchObject({ customer_id: 1, status: 'completed', subtotal: 730, delivery_fee: 50, total: 780, slip: null, contact_name: 'สมชาย ใจดี' })
      expect(found[0]!.status_history.map(h => h.status)).toEqual(['pending_review', 'completed'])
      expect(data<ManagedProduct>(await call('GET', '/products/1', null, ADMIN)).stock).toEqual(stockBefore)

      // The same file again: nothing new.
      expect(result(await call('POST', '/orders/import', { orders: [order] }, ADMIN))).toMatchObject({ created: 0, skipped: 1, errors: [{ row: 2, field: 'number', code: 'duplicate' }] })
      // No number: one is made from the order's day.
      const numbered = result(await call('POST', '/orders/import', { orders: [{ ...order, number: '' }] }, ADMIN))
      expect(numbered.created).toBe(1)
      expect(data<Order[]>(await call('GET', '/orders', null, ADMIN, { search: 'SP250301' }))).toHaveLength(1)
    })
  })
})

// ── Payments: slip check (EasySlip stand-in) and the staff payments list ──
describe('payments API', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
  })

  const placeOrder = async (slip: File) => data<Order>(await call('POST', '/orders', orderForm({}, slip)))
  const slipNamed = (name: string, byte = 1) => new File([new Uint8Array([137, 80, 78, 71, byte])], name, { type: 'image/png' })

  it('checks a slip the moment the customer sends it', async () => {
    const order = await placeOrder(slipNamed('transfer.png'))
    expect(order.slip?.verification?.status).toBe('verified')
    expect(order.slip?.verification?.checked_by_name).toBeNull()
    expect(order.slip?.verification?.amount).toBe(order.total)
  })

  it('flags a fake slip, a wrong account and a short amount', async () => {
    expect((await placeOrder(slipNamed('fake.png', 2))).slip?.verification?.status).toBe('not_genuine')
    expect((await placeOrder(slipNamed('wrong.png', 3))).slip?.verification?.status).toBe('wrong_receiver')
    const short = await placeOrder(slipNamed('short.png', 4))
    expect(short.slip?.verification?.status).toBe('amount_mismatch')
    expect(short.slip?.verification?.amount).toBe(short.total - 100)
  })

  it('flags the same image sent for a second order as a duplicate', async () => {
    const first = await placeOrder(slipNamed('same.png', 9))
    const second = await placeOrder(slipNamed('same.png', 9))
    expect(first.slip?.verification?.status).toBe('verified')
    expect(second.slip?.verification?.status).toBe('duplicate')
    expect(second.slip?.verification?.duplicate_order_number).toBe(first.number)
  })

  it('lists payments for staff only, with counts', async () => {
    expect((await call('GET', '/payments', null, CUSTOMER)).status).toBe(403)
    const list = await call('GET', '/payments', null, STAFF, { state: 'to_check' })
    const rows = data<PaymentRow[]>(list)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every(r => r.state === 'to_check')).toBe(true)
    // Slips waiting for staff are checked when the list is read.
    expect(rows.every(r => r.slip?.verification)).toBe(true)
    const summary = data<PaymentSummary>(await call('GET', '/payments/summary', null, STAFF))
    expect(summary.to_check).toBe(rows.length)
    // The list read checked every waiting slip, so the summary counts them.
    expect(summary.slips_checked).toBeGreaterThanOrEqual(rows.length)
    expect(summary.slips_verified).toBeLessThanOrEqual(summary.slips_checked)
  })

  it('lets staff check a slip again, and records who did', async () => {
    const order = await placeOrder(slipNamed('transfer.png', 7))
    expect((await call('POST', `/payments/${order.id}/verify`, null, CUSTOMER)).status).toBe(403)
    const checked = data<Order>(await call('POST', `/payments/${order.id}/verify`, null, STAFF))
    expect(checked.slip?.verification?.checked_by_name).toBeTruthy()
  })

  it('has nothing to check on an order without a slip', async () => {
    const created = data<Order>(await call('POST', '/orders', orderForm({}, null)))
    expect((await call('POST', `/payments/${created.id}/verify`, null, STAFF)).status).toBe(409)
  })
})

describe('mock API: demo delivery promotions', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
  })

  const branch = async (id: number) => data<Branch[]>(await call('GET', '/branches')).find(b => b.id === id)!

  it('gives สาขาบ้านพลับ a promotion in every status, so the list shows them all', async () => {
    const promos = (await branch(1)).delivery.promotions
    expect(promos.map(p => promotionStatus(p))).toEqual(['running', 'running', 'ended', 'upcoming'])
    expect(promos.every(p => Array.isArray(p.excluded_product_ids))).toBe(true)
  })

  it('does not count cement and rebar toward the running promotions, but counts everything else', async () => {
    const { delivery } = await branch(1)
    // ฿14,500 of cement alone earns nothing...
    expect(earnedPromotion(delivery, 14500, undefined, [{ product_id: 1, amount: 14500 }])).toBeNull()
    // ...but the same cement plus ฿10,350 of paint reaches the monthly promotion (30 km free).
    const mixed = [{ product_id: 1, amount: 14500 }, { product_id: 8, amount: 10350 }]
    expect(earnedPromotion(delivery, 24850, undefined, mixed)).toMatchObject({ id: 1, free_km: 30 })
    // ฿30,000 of other items earns the free-for-all one.
    expect(earnedPromotion(delivery, 30000, undefined, [{ product_id: 8, amount: 30000 }])).toMatchObject({ id: 2, free_km: null })
  })

  it('gives หนองนกเขียน a flat-fee promotion that leaves out sand and bricks', async () => {
    const { delivery } = await branch(2)
    expect(earnedPromotion(delivery, 6000, undefined, [{ product_id: 3, amount: 6000 }])).toBeNull()
    expect(earnedPromotion(delivery, 6000, undefined, [{ product_id: 1, amount: 6000 }])).toMatchObject({ id: 1 })
  })
})
