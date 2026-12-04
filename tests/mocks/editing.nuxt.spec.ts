import { describe, it, expect, beforeEach } from 'vitest'
import { handle } from '~/mocks/handlers'
import { resetDemoData } from '~/mocks/db'
import { staffCanEditOrder } from '~/composables/utils/useOrderStatus'

// Staff/Admin editing an order's details (PUT /orders/:id) and a
// customer's profile (PUT /customers/:id) in the demo API.
const CUSTOMER = 'mock-token-1'
const ADMIN = 'mock-token-2'
const BRANCH_STAFF = 'mock-token-3' // Staff at branch 1 only

const call = (method: string, path: string, body: unknown = null, token: string | null = ADMIN, params: Record<string, string> = {}) =>
  handle({ method, path, params, body, token })
const data = <T>(result: { body: unknown }) => (result.body as { data: T }).data
const fields = (result: { body: unknown }) => (result.body as { error: { fields: Record<string, string[]> } }).error.fields

const daysFromToday = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Seed order 2: the demo customer's delivery order at branch 1, being prepared.
const edit = (overrides: Partial<OrderUpdatePayload> = {}, token = ADMIN, id = 2): Promise<{ status: number, body: unknown }> =>
  call('PUT', `/orders/${id}`, {
    contact_name: 'Somchai J.',
    contact_tel: '081-111-2222',
    delivery_address: '99 Moo 2, Ban Phue',
    preferred_date: null,
    note: 'Gate code 1234',
    tax_invoice: null,
    ...overrides,
  }, token)

describe('editing orders and customers', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
  })

  describe('PUT /orders/:id', () => {
    it('updates the details but never the items or the amount', async () => {
      const before = data<Order>(await call('GET', '/orders/2'))
      const res = await edit({ tax_invoice: { name: 'ACME Co., Ltd.', tax_id: '0105551234567', branch_label: '', address: 'Udon Thani' } })
      expect(res.status).toBe(200)
      const after = data<Order>(await call('GET', '/orders/2', null, CUSTOMER))
      expect(after).toMatchObject({
        contact_name: 'Somchai J.',
        contact_tel: '0811112222',
        delivery_address: '99 Moo 2, Ban Phue',
        note: 'Gate code 1234',
        tax_invoice: { name: 'ACME Co., Ltd.', branch_label: 'สำนักงานใหญ่' },
      })
      expect(after.items).toEqual(before.items)
      expect(after.total).toBe(before.total)
      expect(after.fulfillment).toBe(before.fulfillment)
      expect(after.status).toBe(before.status)
    })

    it('validates like checkout', async () => {
      const bad = fields(await edit({ contact_name: ' ', contact_tel: '12', delivery_address: '', preferred_date: daysFromToday(-1), tax_invoice: { name: '', tax_id: '123', branch_label: '', address: '' } }))
      expect(bad).toMatchObject({
        'contact_name': ['required'],
        'contact_tel': ['invalid'],
        'delivery_address': ['required'],
        'preferred_date': ['past_date'],
        'tax_invoice.name': ['required'],
        'tax_invoice.tax_id': ['invalid'],
      })
    })

    it('keeps a pickup order without an address', async () => {
      // Seed order 1 is a completed pickup — find an open pickup order instead.
      const open = data<Order[]>(await call('GET', '/orders', null, ADMIN, { per_page: '200' }))
        .find(o => o.fulfillment === 'pickup' && staffCanEditOrder(o.status))!
      const saved = data<Order>(await edit({ delivery_address: 'ignored' }, ADMIN, open.id))
      expect(saved.delivery_address).toBeNull()
    })

    it('is staff-only, branch-scoped and closed once the order is finished', async () => {
      expect((await edit({}, CUSTOMER)).status).toBe(403)
      const otherBranch = data<Order[]>(await call('GET', '/orders', null, ADMIN, { branch_id: '2', per_page: '200' }))
        .find(o => staffCanEditOrder(o.status))!
      expect((await edit({}, BRANCH_STAFF, otherBranch.id)).status).toBe(404)
      expect((await edit({}, BRANCH_STAFF)).status).toBe(200)
      // Seed order 1 is completed.
      expect((await edit({ delivery_address: null }, ADMIN, 1)).status).toBe(409)
    })
  })

  describe('PUT /customers/:id', () => {
    const profile = (overrides: Partial<CustomerProfilePayload> = {}) =>
      ({ first_name: 'Wipa', last_name: 'Srisuk', tel: '089 876 5432', email: 'Wipa.New@Example.com', ...overrides })

    it('lets staff correct a customer, who then signs in with the new email', async () => {
      const saved = data<CustomerDetail>(await call('PUT', '/customers/10', profile(), BRANCH_STAFF))
      expect(saved).toMatchObject({ first_name: 'Wipa', last_name: 'Srisuk', tel: '0898765432', email: 'wipa.new@example.com' })
      expect((await call('POST', '/auth/login', { email: 'wipa.new@example.com', password: 'demo1234' }, null)).status).toBe(200)
      expect((await call('POST', '/auth/login', { email: 'wipa@example.com', password: 'demo1234' }, null)).status).toBe(401)
    })

    it('rejects a taken email and bad values', async () => {
      expect(fields(await call('PUT', '/customers/10', profile({ email: 'customer@spranee.demo' }))).email).toEqual(['duplicate'])
      expect(fields(await call('PUT', '/customers/10', profile({ email: 'nope', tel: '1', first_name: '' })))).toMatchObject({
        email: ['invalid'], tel: ['invalid'], first_name: ['required'],
      })
    })

    it('is staff-only and scoped like the customer list', async () => {
      expect((await call('PUT', '/customers/10', profile(), CUSTOMER)).status).toBe(403)
      const fresh = data<AuthResponse>(await call('POST', '/auth/register', { first_name: 'New', last_name: 'Person', email: 'new@example.com', tel: '0899999999', password: 'demo1234' }, null))
      expect((await call('PUT', `/customers/${fresh.user.id}`, profile({ email: 'new@example.com' }), BRANCH_STAFF)).status).toBe(404)
      expect((await call('PUT', `/customers/${fresh.user.id}`, profile({ email: 'new@example.com' }))).status).toBe(200)
      // Staff accounts are not customers.
      expect((await call('PUT', '/customers/3', profile({ email: 'bpl@spranee.demo' }))).status).toBe(404)
    })
  })
})
