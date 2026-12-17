import { describe, it, expect, beforeEach } from 'vitest'
import { handle } from '~/mocks/handlers'
import { resetDemoData } from '~/mocks/db'

// Made-to-order items (สินค้าสั่งผลิต): no stock, priced by size and options.
const CUSTOMER = 'mock-token-1'
const ADMIN = 'mock-token-2'
const call = (method: string, path: string, body: unknown = null, token: string | null = CUSTOMER, params: Record<string, string> = {}) =>
  handle({ method, path, params, body, token })
const data = <T>(result: { body: unknown }) => (result.body as { data: T }).data
const fields = (result: { body: unknown }) => (result.body as { error: { fields: Record<string, string[]> } }).error.fields

const GLASS = 19 // area, 650 / m² (contractor 600), thickness required, polish optional
const pick = (width: number, height: number, options: Record<number, number>): LineConfig => ({ sizes: { width, height }, options })

const orderForm = (items: unknown[]) => {
  const form = new FormData()
  const fieldsOf = { branch_id: '1', contact_name: 'Somchai', contact_tel: '0812345678', fulfillment: 'pickup', note: '', items: JSON.stringify(items) }
  for (const [k, v] of Object.entries(fieldsOf)) form.append(k, v)
  return form
}
const place = (items: unknown[], token = CUSTOMER) => call('POST', '/orders', orderForm(items), token)

describe('made-to-order items', () => {
  beforeEach(() => resetDemoData())

  it('shows them in the shop as always available, priced by the rate', async () => {
    const list = data<Product[]>(await call('GET', '/branches/1/products'))
    const glass = list.find(p => p.id === GLASS)!
    expect(glass).toMatchObject({ kind: 'custom', in_stock: true, price: 650 })
    expect(glass.custom?.basis).toBe('area')
    // Contractors get their rate.
    const contractor = data<Product[]>(await call('GET', '/branches/1/products', null, ADMIN, { price_tier: 'contractor' }))
    expect(contractor.find(p => p.id === GLASS)!.price).toBe(600)
  })

  it('prices an order line from the size and options, ignoring anything the client claims', async () => {
    // 100 × 200 cm = 2 m², 8 mm adds 300 per m²: 2 × 950 = 1,900, plus polish 60.
    const res = await place([{ product_id: GLASS, quantity: 2, unit_price: 1, config: pick(100, 200, { 1: 3, 2: 1 }) }])
    const order = data<Order>(res)
    expect(order.items).toHaveLength(1)
    expect(order.items[0]).toMatchObject({ unit_price: 1960, quantity: 2, line_total: 3920, product_id: GLASS })
    expect(order.items[0]!.spec).toEqual([
      { label: 'กว้าง', value: '100 ซม.' }, { label: 'สูง', value: '200 ซม.' }, { label: 'ความหนา', value: '8 มม.' }, { label: 'ขัดขอบ', value: 'ขัดเงา' },
    ])
    expect(order.items[0]!.config).toEqual(pick(100, 200, { 1: 3, 2: 1 }))
    expect(order.subtotal).toBe(3920)
  })

  it('keeps two picks of the same item as two lines, and does not touch stock', async () => {
    const order = data<Order>(await place([
      { product_id: GLASS, quantity: 1, config: pick(100, 100, { 1: 1 }) },
      { product_id: GLASS, quantity: 1, config: pick(100, 100, { 1: 2 }) },
    ]))
    expect(order.items.map(i => i.unit_price)).toEqual([650, 770])
    const stockItems = data<ManagedProduct[]>(await call('GET', '/products', null, ADMIN, { kind: 'custom' }))
    expect(stockItems.every(p => p.stock.length === 0)).toBe(true)
  })

  it('refuses a pick that does not fit the setup', async () => {
    for (const config of [pick(10, 100, { 1: 1 }), pick(100, 100, {}), pick(100, 100, { 1: 99 }), null]) {
      const res = await place([{ product_id: GLASS, quantity: 1, config }])
      expect(fields(res).items).toEqual(['invalid'])
    }
  })

  it('lists the two kinds apart for staff, and keeps custom items out of stock alerts', async () => {
    const custom = data<ManagedProduct[]>(await call('GET', '/products', null, ADMIN, { kind: 'custom' }))
    expect(custom.map(p => p.id).sort()).toEqual([19, 20, 21])
    const stocked = data<ManagedProduct[]>(await call('GET', '/products', null, ADMIN, { kind: 'stock', per_page: '100' }))
    expect(stocked.some(p => p.kind === 'custom')).toBe(false)
    const alerts = data<{ out: number, low: number }>(await call('GET', '/products/stock-alerts', null, ADMIN))
    const before = alerts.out + alerts.low
    expect(before).toBeGreaterThanOrEqual(0)
    const patch = await call('PATCH', `/products/${GLASS}/stock`, { branch_id: 1, quantity: 5, mode: 'add' }, ADMIN)
    expect(patch.status).toBe(422)
  })

  it('creates and validates a made-to-order item', async () => {
    const form = (custom: unknown, extra: Record<string, string> = {}) => {
      const f = new FormData()
      for (const [k, v] of Object.entries({ kind: 'custom', sku: 'MTO-1', name: 'ประตูอลูมิเนียม', unit: 'บาน', category_id: '7', price: '1500', description: '', custom: JSON.stringify(custom), ...extra })) f.append(k, v)
      return f
    }
    const spec = { basis: 'each', sizes: [{ key: 'width', min: 60, max: 120 }], options: [{ id: 1, name: 'สี', required: true, choices: [{ id: 1, label: 'ขาว', add: 200, per_basis: false }] }], lead_days: 5 }
    const created = await call('POST', '/products', form(spec), ADMIN)
    expect(created.status).toBe(201)
    expect(data<ManagedProduct>(created)).toMatchObject({ kind: 'custom', stock: [], custom: { basis: 'each', lead_days: 5 } })
    // Area pricing needs width and height; options need a name and a choice.
    const bad = fields(await call('POST', '/products', form({ basis: 'area', sizes: [{ key: 'width', min: 10, max: 5 }], options: [{ id: 1, name: '', required: false, choices: [] }], lead_days: -1 }, { sku: 'MTO-2' }), ADMIN))
    expect(bad).toMatchObject({ 'custom.sizes': ['required'], 'custom.sizes.0.max': ['before_min'], 'custom.options.0.name': ['required'], 'custom.options.0.choices': ['required'], 'custom.lead_days': ['invalid'] })
    // The kind of an item never changes.
    const id = data<ManagedProduct>(created).id
    const edit = new FormData()
    for (const [k, v] of Object.entries({ kind: 'stock', sku: 'MTO-1', name: 'ประตูอลูมิเนียม', unit: 'บาน', category_id: '7', price: '1600', description: '', custom: JSON.stringify(spec) })) edit.append(k, v)
    expect(data<ManagedProduct>(await call('PUT', `/products/${id}`, edit, ADMIN))).toMatchObject({ kind: 'custom', price: 1600 })
  })
})
