import { describe, it, expect, beforeEach } from 'vitest'
import { handle } from '~/mocks/handlers'
import { db, resetDemoData, save } from '~/mocks/db'

// Vehicle types and delivery trips (เที่ยวส่ง) on the demo API.
const CUSTOMER = 'mock-token-1'
const ADMIN = 'mock-token-2'
const BPL = 'mock-token-3' // Staff at สาขาบ้านพลับ only

const call = (method: string, path: string, body: unknown = null, token: string | null = ADMIN, params: Record<string, string> = {}) =>
  handle({ method, path, params, body, token })
const data = <T>(result: { body: unknown }) => (result.body as { data: T }).data
const fields = (result: { body: unknown }) => (result.body as { error: { fields: Record<string, string[]> } }).error.fields

const day = (offset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// A delivery order at สาขาบ้านพลับ, paid and confirmed (optionally preparing).
const readyOrder = async (items: { product_id: number, quantity: number }[], preparing = true) => {
  const form = new FormData()
  const body = { branch_id: '1', contact_name: 'Somchai', contact_tel: '0812345678', fulfillment: 'delivery', delivery_address: '1 ถนนทดสอบ', delivery_zone_id: '1', note: '', items: JSON.stringify(items) }
  for (const [k, v] of Object.entries(body)) form.append(k, v)
  form.append('slip', new File([new Uint8Array([137, 80, 78, 71])], 'slip.png', { type: 'image/png' }))
  const order = data<Order>(await call('POST', '/orders', form, CUSTOMER))
  await call('PATCH', `/orders/${order.id}/status`, { status: 'confirmed' })
  if (preparing) await call('PATCH', `/orders/${order.id}/status`, { status: 'preparing' })
  return order
}

const newTrip = async (overrides: Record<string, unknown> = {}) =>
  data<Trip>(await call('POST', '/trips', { branch_id: 1, date: day(1), vehicle_type_id: 2, plate: '1กก 1234', driver_name: 'สมหมาย', note: '', ...overrides }))

describe('mock API: vehicle types', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
  })

  it('seeds the shared vehicles, readable by staff and customers cannot see them', async () => {
    const types = data<VehicleType[]>(await call('GET', '/vehicle-types', null, BPL))
    expect(types.map(v => v.name)).toEqual(['รถกระบะ 4 ล้อ', 'รถบรรทุก 6 ล้อ', 'รถเฮี๊ยบ 6 ล้อ (ติดเครน)'])
    expect(types.every(v => v.branch_id === null)).toBe(true)
    expect((await call('GET', '/vehicle-types', null, CUSTOMER)).status).toBe(403)
  })

  it('lets only an Admin add, change and delete one, and validates it', async () => {
    const payload = { name: 'รถ 10 ล้อ', count: 1, trips_per_day: 2, hours_per_day: null, max_weight_kg: 12000, max_volume_m3: null, max_length_m: null, has_crane: false, branch_id: null }
    expect((await call('POST', '/vehicle-types', payload, BPL)).status).toBe(403)
    const bad = fields(await call('POST', '/vehicle-types', { ...payload, name: '', count: -1, trips_per_day: 0, hours_per_day: 30, max_weight_kg: 0, max_volume_m3: -2, branch_id: 99 }))
    expect(bad).toMatchObject({ name: ['required'], count: ['invalid'], trips_per_day: ['invalid'], max_weight_kg: ['invalid'], max_volume_m3: ['invalid'], branch_id: ['not_an_option'], hours_per_day: ['invalid'] })
    expect(fields(await call('POST', '/vehicle-types', { ...payload, name: 'รถกระบะ 4 ล้อ' })).name).toEqual(['duplicate'])
    const created = data<VehicleType>(await call('POST', '/vehicle-types', payload))
    expect(created.id).toBe(4)
    expect(data<VehicleType>(await call('PUT', `/vehicle-types/${created.id}`, { ...payload, count: 3, branch_id: 2 })).branch_id).toBe(2)
    expect((await call('DELETE', `/vehicle-types/${created.id}`)).status).toBe(204)
  })

  it('keeps a branch\'s own type away from other branches', async () => {
    const own = data<VehicleType>(await call('POST', '/vehicle-types', { name: 'รถของหนองนกเขียน', count: 1, trips_per_day: 2, hours_per_day: null, max_weight_kg: 1500, max_volume_m3: null, max_length_m: null, has_crane: false, branch_id: 2 }))
    // Staff at branch 1 neither see it nor can use it.
    expect(data<VehicleType[]>(await call('GET', '/vehicle-types', null, BPL)).some(v => v.id === own.id)).toBe(false)
    expect(fields(await call('POST', '/trips', { branch_id: 1, date: day(1), vehicle_type_id: own.id, plate: '', driver_name: '', note: '' }, BPL)).vehicle_type_id).toEqual(['not_an_option'])
    const avail = data<VehicleAvailability[]>(await call('GET', '/vehicle-types/availability', null, ADMIN, { date: day(1), branch_id: '1' }))
    expect(avail.some(a => a.vehicle_type_id === own.id)).toBe(false)
  })

  it('refuses to delete a type that trips use', async () => {
    await newTrip()
    expect(fields(await call('DELETE', '/vehicle-types/2')).id).toEqual(['in_use'])
  })
})

describe('mock API: trips', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
    // These tests plan their own trips: start without the demo ones.
    db().trips = []
    save()
  })

  it('creates a trip for a day and counts it against the shared vehicles', async () => {
    const trip = await newTrip({ vehicle_type_id: 3 })
    expect(trip).toMatchObject({ status: 'planned', vehicle_type_name: 'รถเฮี๊ยบ 6 ล้อ (ติดเครน)', stops: [], warnings: [] })
    expect(trip.number).toMatch(/^T\d{6}-001$/)
    const avail = data<VehicleAvailability[]>(await call('GET', '/vehicle-types/availability', null, BPL, { date: day(1) }))
    expect(avail.find(a => a.vehicle_type_id === 3)).toEqual({ vehicle_type_id: 3, capacity: 2, booked: 1, free: 1, capacity_hours: 8, booked_hours: 2, free_hours: 6 })
    // Another day is untouched.
    expect(data<VehicleAvailability[]>(await call('GET', '/vehicle-types/availability', null, BPL, { date: day(2) })).find(a => a.vehicle_type_id === 3)!.booked).toBe(0)
  })

  it('stops at the number of trips the vehicles can make in a day', async () => {
    await newTrip({ vehicle_type_id: 3 })
    await newTrip({ vehicle_type_id: 3 })
    // 1 crane truck x 2 trips a day: the third is refused, from any branch.
    expect(fields(await call('POST', '/trips', { branch_id: 2, date: day(1), vehicle_type_id: 3, plate: '', driver_name: '', note: '' })).vehicle_type_id).toEqual(['fully_booked'])
  })

  it('validates a trip and keeps staff to their branches', async () => {
    const bad = fields(await call('POST', '/trips', { branch_id: 1, date: day(-1), vehicle_type_id: 9, plate: 'x'.repeat(21), driver_name: '', note: '' }))
    expect(bad).toMatchObject({ date: ['past_date'], vehicle_type_id: ['not_an_option'], plate: ['too_long'] })
    expect((await call('POST', '/trips', { branch_id: 2, date: day(1), vehicle_type_id: 1, plate: '', driver_name: '', note: '' }, BPL)).status).toBe(403)
    const trip = await newTrip()
    expect((await call('GET', `/trips/${trip.id}`, null, CUSTOMER)).status).toBe(403)
    expect(data<Trip[]>(await call('GET', '/trips', null, BPL, { date: day(1) }))).toHaveLength(1)
  })

  it('lists the paid delivery orders that still need a vehicle, with their weight', async () => {
    const order = await readyOrder([{ product_id: 1, quantity: 10 }, { product_id: 13, quantity: 2 }])
    const waiting = data<TripCandidate[]>(await call('GET', '/trips/unassigned', null, BPL))
    const mine = waiting.find(c => c.order_id === order.id)!
    expect(mine.load.weight_kg).toBe(10 * 50 + 2 * 4.5)
    expect(mine.lines.map(l => [l.ordered, l.remaining])).toEqual([[10, 10], [2, 2]])
    // Pickup orders and unpaid ones never show up.
    expect(waiting.every(c => ['confirmed', 'preparing'].includes(c.status))).toBe(true)
  })

  it('loads a whole order, sums the weight and warns when the vehicle is too small', async () => {
    const order = await readyOrder([{ product_id: 3, quantity: 1 }]) // 1 m3 of sand = 1500 kg
    const pickup = await newTrip({ vehicle_type_id: 1 })
    const loaded = data<Trip>(await call('PUT', `/trips/${pickup.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 1 }] }] }))
    expect(loaded.load).toMatchObject({ weight_kg: 1500, volume_m3: 1 })
    expect(loaded.stops[0]).toMatchObject({ order_number: order.number, is_whole_order: true })
    // 1500 kg on a 1000 kg pickup is a warning, not a refusal.
    expect(loaded.warnings).toEqual(['weight'])
    const truck = await newTrip({ vehicle_type_id: 2 })
    expect(data<Trip>(await call('PUT', `/trips/${truck.id}/stops`, { stops: [] })).warnings).toEqual([])
  })

  it('warns about long items and items that need a crane', async () => {
    const order = await readyOrder([{ product_id: 5, quantity: 10 }]) // 10 m rebar
    const pickup = await newTrip({ vehicle_type_id: 1 })
    expect(data<Trip>(await call('PUT', `/trips/${pickup.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 10 }] }] })).warnings).toEqual(['length'])
    await call('DELETE', `/trips/${pickup.id}`)
    // Mark the item as needing a crane: the 6-wheel truck has none, the crane truck does.
    const item = data<ManagedProduct>(await call('GET', '/products/5'))
    const form = new FormData()
    for (const [k, v] of Object.entries({ sku: item.sku, name: item.name, description: item.description, category_id: String(item.category_id), unit: item.unit, price: String(item.price), contractor_price: '', is_active: 'true', needs_crane: 'true', weight_kg: '8.9', length_cm: '1000', width_cm: '2', height_cm: '2', stock: '[]' })) form.append(k, v)
    expect((await call('PUT', '/products/5', form)).status).toBe(200)
    const six = await newTrip({ vehicle_type_id: 2, date: day(2) })
    const crane = await newTrip({ vehicle_type_id: 3, date: day(2) })
    const stops = { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 10 }] }] }
    expect(data<Trip>(await call('PUT', `/trips/${six.id}/stops`, stops)).warnings).toEqual(['crane'])
    // The same rebar can't ride on two trips: free it from the first.
    await call('PUT', `/trips/${six.id}/stops`, { stops: [] })
    // The crane truck has a crane (it is still 7 m short of the 10 m bars, which is its own warning).
    expect(data<Trip>(await call('PUT', `/trips/${crane.id}/stops`, stops)).warnings).toEqual(['length'])
  })

  it('splits an order across trips and never loads more than is left', async () => {
    const order = await readyOrder([{ product_id: 1, quantity: 30 }])
    const first = await newTrip({ vehicle_type_id: 1 })
    const second = await newTrip({ vehicle_type_id: 1 })
    const part = data<Trip>(await call('PUT', `/trips/${first.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 18 }] }] }))
    expect(part.stops[0]).toMatchObject({ is_whole_order: false })
    expect(part.load.weight_kg).toBe(900)
    // 12 are left: asking for 13 on the other trip is too many.
    const waiting = data<TripCandidate[]>(await call('GET', '/trips/unassigned', null, ADMIN)).find(c => c.order_id === order.id)!
    expect(waiting.lines[0]).toMatchObject({ ordered: 30, remaining: 12 })
    expect(fields(await call('PUT', `/trips/${second.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 13 }] }] }))['stops.0.lines']).toEqual(['too_many'])
    expect((await call('PUT', `/trips/${second.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 12 }] }] })).status).toBe(200)
    // Nothing is left to plan, and deleting a trip gives its share back.
    expect(data<TripCandidate[]>(await call('GET', '/trips/unassigned', null, ADMIN)).some(c => c.order_id === order.id)).toBe(false)
    expect((await call('DELETE', `/trips/${first.id}`)).status).toBe(204)
    expect(data<TripCandidate[]>(await call('GET', '/trips/unassigned', null, ADMIN)).find(c => c.order_id === order.id)!.lines[0]!.remaining).toBe(18)
  })

  it('only takes delivery orders of the trip\'s own branch that are paid', async () => {
    const trip = await newTrip()
    const unpaid = data<Order[]>(await call('GET', '/orders', null, ADMIN, { per_page: '200' })).find(o => o.status === 'pending_review' && o.fulfillment === 'delivery' && o.branch_id === 1)!
    expect(fields(await call('PUT', `/trips/${trip.id}/stops`, { stops: [{ order_id: unpaid.id, lines: [{ line: 0, quantity: 1 }] }] }))['stops.0.order_id']).toEqual(['not_ready'])
    const other = await readyOrder([{ product_id: 1, quantity: 1 }])
    const branchTwo = await newTrip({ branch_id: 2, vehicle_type_id: 1 })
    expect(fields(await call('PUT', `/trips/${branchTwo.id}/stops`, { stops: [{ order_id: other.id, lines: [{ line: 0, quantity: 1 }] }] }))['stops.0.order_id']).toEqual(['other_branch'])
  })

  it('sends a trip out and delivers it: the orders follow, the customer is told', async () => {
    const order = await readyOrder([{ product_id: 1, quantity: 4 }], false) // confirmed, not prepared
    const trip = await newTrip({ vehicle_type_id: 1 })
    await call('PUT', `/trips/${trip.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 4 }] }] })
    // Not prepared yet, and an empty trip can't leave either.
    expect(fields(await call('PATCH', `/trips/${trip.id}/status`, { status: 'out' })).stops).toEqual(['not_ready'])
    expect(fields(await call('PATCH', `/trips/${(await newTrip({ vehicle_type_id: 1 })).id}/status`, { status: 'out' })).stops).toEqual(['required'])

    await call('PATCH', `/orders/${order.id}/status`, { status: 'preparing' })
    const out = data<Trip>(await call('PATCH', `/trips/${trip.id}/status`, { status: 'out' }))
    expect(out.status).toBe('out')
    const shipped = data<Order>(await call('GET', `/orders/${order.id}`))
    expect(shipped.status).toBe('out_for_delivery')
    expect(shipped.shipment).toMatchObject({ method: 'store', driver_name: '1กก 1234 · สมหมาย' })
    // A trip on the road can't be edited or deleted.
    expect((await call('DELETE', `/trips/${trip.id}`)).status).toBe(409)
    expect((await call('PUT', `/trips/${trip.id}/stops`, { stops: [] })).status).toBe(409)
    const notes = data<NotificationList>(await call('GET', '/notifications', null, CUSTOMER)).items
    expect(notes.some(n => n.order_id === order.id && n.status === 'out_for_delivery')).toBe(true)

    expect(data<Trip>(await call('PATCH', `/trips/${trip.id}/status`, { status: 'done' })).status).toBe('done')
    expect(data<Order>(await call('GET', `/orders/${order.id}`)).status).toBe('completed')
    expect((await call('PATCH', `/trips/${trip.id}/status`, { status: 'out' })).status).toBe(409)
  })

  it('keeps a split order on the road until every part is delivered', async () => {
    const order = await readyOrder([{ product_id: 1, quantity: 30 }])
    const first = await newTrip({ vehicle_type_id: 1 })
    const second = await newTrip({ vehicle_type_id: 1 })
    await call('PUT', `/trips/${first.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 18 }] }] })
    await call('PUT', `/trips/${second.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 12 }] }] })
    // The first trip leaves with part of it: the order is still being prepared.
    await call('PATCH', `/trips/${first.id}/status`, { status: 'out' })
    expect(data<Order>(await call('GET', `/orders/${order.id}`)).status).toBe('preparing')
    // Once the second has left too, the whole order is out for delivery.
    await call('PATCH', `/trips/${second.id}/status`, { status: 'out' })
    expect(data<Order>(await call('GET', `/orders/${order.id}`)).status).toBe('out_for_delivery')
    // Delivered only when the last trip is done.
    await call('PATCH', `/trips/${first.id}/status`, { status: 'done' })
    expect(data<Order>(await call('GET', `/orders/${order.id}`)).status).toBe('out_for_delivery')
    await call('PATCH', `/trips/${second.id}/status`, { status: 'done' })
    expect(data<Order>(await call('GET', `/orders/${order.id}`)).status).toBe('completed')
  })

  it('drops a cancelled order from the trip and its load', async () => {
    const order = await readyOrder([{ product_id: 1, quantity: 4 }], false)
    const trip = await newTrip({ vehicle_type_id: 1 })
    expect(data<Trip>(await call('PUT', `/trips/${trip.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 4 }] }] })).load.weight_kg).toBe(200)
    expect((await call('PATCH', `/orders/${order.id}/status`, { status: 'cancelled', note: 'ลูกค้ายกเลิก' })).status).toBe(200)
    const after = data<Trip>(await call('GET', `/trips/${trip.id}`))
    expect(after.stops).toEqual([])
    expect(after.load.weight_kg).toBe(0)
  })

  it('stores weight and size on an item and rejects bad numbers', async () => {
    const item = data<ManagedProduct>(await call('GET', '/products/1'))
    expect(item).toMatchObject({ weight_kg: 50, length_cm: 60, width_cm: 40, height_cm: 12, needs_crane: false })
    const send = (extra: Record<string, string>) => {
      const form = new FormData()
      for (const [k, v] of Object.entries({ sku: item.sku, name: item.name, description: item.description, category_id: String(item.category_id), unit: item.unit, price: String(item.price), contractor_price: '', is_active: 'true', stock: '[]', ...extra })) form.append(k, v)
      return call('PUT', '/products/1', form)
    }
    const bad = fields(await send({ weight_kg: '0', length_cm: '-3', width_cm: 'abc', height_cm: '999999' }))
    expect(bad).toMatchObject({ weight_kg: ['invalid'], length_cm: ['invalid'], width_cm: ['invalid'], height_cm: ['invalid'] })
    const cleared = data<ManagedProduct>(await send({ weight_kg: '', length_cm: '', width_cm: '', height_cm: '' }))
    expect(cleared).toMatchObject({ weight_kg: null, length_cm: null, width_cm: null, height_cm: null })
  })

  it('counts the hours of a trip against the working hours of the vehicles that day', async () => {
    // The crane truck works 8 hours a day: 3 + 4 hours fit, another 2 do not.
    await newTrip({ vehicle_type_id: 3, hours: 3 })
    await newTrip({ vehicle_type_id: 3, hours: 4 })
    const avail = data<VehicleAvailability[]>(await call('GET', '/vehicle-types/availability', null, ADMIN, { date: day(1) })).find(a => a.vehicle_type_id === 3)!
    expect(avail).toMatchObject({ booked: 2, booked_hours: 7, capacity_hours: 8, free_hours: 1 })
    // Only 1 hour is left, and both of its trips are taken anyway: try the 6-wheel truck with long trips.
    await newTrip({ vehicle_type_id: 2, hours: 5 })
    expect(fields(await call('POST', '/trips', { branch_id: 1, date: day(1), vehicle_type_id: 2, plate: '', driver_name: '', note: '', hours: 4 })).hours).toEqual(['no_hours'])
    expect((await call('POST', '/trips', { branch_id: 1, date: day(1), vehicle_type_id: 2, plate: '', driver_name: '', note: '', hours: 3 })).status).toBe(201)
    // A trip's hours must be a sensible number.
    expect(fields(await call('POST', '/trips', { branch_id: 1, date: day(2), vehicle_type_id: 1, plate: '', driver_name: '', note: '', hours: 0 })).hours).toEqual(['invalid'])
    expect(fields(await call('POST', '/trips', { branch_id: 1, date: day(2), vehicle_type_id: 1, plate: '', driver_name: '', note: '', hours: 25 })).hours).toEqual(['invalid'])
  })

  it('does not limit by hours when the type sets none', async () => {
    const type = data<VehicleType[]>(await call('GET', '/vehicle-types')).find(v => v.id === 1)!
    await call('PUT', '/vehicle-types/1', { ...type, hours_per_day: null })
    for (let i = 0; i < 4; i++) await newTrip({ vehicle_type_id: 1, hours: 20 })
    expect(data<VehicleAvailability[]>(await call('GET', '/vehicle-types/availability', null, ADMIN, { date: day(1) })).find(a => a.vehicle_type_id === 1)).toMatchObject({ capacity_hours: null, free_hours: null, booked_hours: 80 })
  })

  it('shows a customer the trip their delivery is on, and nothing for pickup', async () => {
    const order = await readyOrder([{ product_id: 1, quantity: 30 }])
    const first = await newTrip({ vehicle_type_id: 1 })
    const second = await newTrip({ vehicle_type_id: 1, date: day(2) })
    expect(data<Order>(await call('GET', `/orders/${order.id}`, null, CUSTOMER)).trips).toEqual([])
    await call('PUT', `/trips/${first.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 18 }] }] })
    await call('PUT', `/trips/${second.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 12 }] }] })
    const trips = data<Order>(await call('GET', `/orders/${order.id}`, null, CUSTOMER)).trips!
    expect(trips).toEqual([
      { number: first.number, date: day(1), vehicle_type_name: 'รถกระบะ 4 ล้อ', status: 'planned', is_part: true },
      { number: second.number, date: day(2), vehicle_type_name: 'รถกระบะ 4 ล้อ', status: 'planned', is_part: true },
    ])
    // No plate or driver for the customer: the shipment says who brings it once it leaves.
    expect(JSON.stringify(trips)).not.toContain('1กก')
    const pickup = data<Order[]>(await call('GET', '/orders', null, CUSTOMER, { per_page: '200' })).find(o => o.fulfillment === 'pickup')!
    expect(data<Order>(await call('GET', `/orders/${pickup.id}`, null, CUSTOMER)).trips).toEqual([])
  })

  it('blocks a delivery day for customers once every vehicle is booked', async () => {
    // Keep only the crane truck (2 trips a day) in use.
    for (const id of [1, 2]) {
      const type = data<VehicleType[]>(await call('GET', '/vehicle-types')).find(v => v.id === id)!
      await call('PUT', `/vehicle-types/${id}`, { ...type, count: 0 })
    }
    const open = [1, 2, 3].map(day).find(d => new Date(`${d}T12:00:00`).getDay() !== 0)!
    const offset = [1, 2, 3].find(n => day(n) === open)!
    const range = { from: day(0), to: day(4) }
    expect(data<DeliveryAvailability>(await call('GET', '/branches/1/delivery-availability', null, CUSTOMER, range)).full_days).toEqual([])
    await newTrip({ vehicle_type_id: 3, date: open })
    await newTrip({ vehicle_type_id: 3, date: open })
    expect(data<DeliveryAvailability>(await call('GET', '/branches/1/delivery-availability', null, CUSTOMER, range)).full_days).toEqual([open])
    expect(data<DeliveryAvailability>(await call('GET', '/branches/2/delivery-availability', null, CUSTOMER, range)).full_days).toEqual([open])

    const place = (token: string) => {
      const form = new FormData()
      const body = { branch_id: '1', contact_name: 'Somchai', contact_tel: '0812345678', fulfillment: 'delivery', delivery_address: 'x', delivery_zone_id: '1', preferred_date: open, note: '', items: JSON.stringify([{ product_id: 1, quantity: 1 }]) }
      for (const [k, v] of Object.entries(body)) form.append(k, v)
      if (token === CUSTOMER) form.append('slip', new File([new Uint8Array([137, 80, 78, 71])], 'slip.png', { type: 'image/png' }))
      else form.append('customer_id', '1')
      return call('POST', '/orders', form, token)
    }
    expect(offset).toBeGreaterThan(0)
    expect(fields(await place(CUSTOMER)).preferred_date).toEqual(['no_vehicle'])
    // Staff may still book the day, and pickup is never blocked.
    expect((await place(ADMIN)).status).toBe(201)
  })

  it('does not block any day while no vehicle is set up', async () => {
    for (const type of data<VehicleType[]>(await call('GET', '/vehicle-types'))) await call('PUT', `/vehicle-types/${type.id}`, { ...type, count: 0 })
    expect(data<DeliveryAvailability>(await call('GET', '/branches/1/delivery-availability', null, CUSTOMER, { from: day(0), to: day(4) })).full_days).toEqual([])
    expect(fields(await call('GET', '/branches/1/delivery-availability', null, CUSTOMER, { from: 'x', to: day(4) })).from).toEqual(['invalid'])
  })

  it('imports weight and size for items, keeps blanks, and rejects bad numbers', async () => {
    const run = (rows: Record<string, unknown>[]) => call('POST', '/products/import', { rows })
    const result = data<{ updated: number, created: number, skipped: number, errors: { row: number, field: string, code: string }[] }>(
      await run([{ row: 2, sku: 'CEM-50', weight_kg: 49, length_cm: 61, needs_crane: true }, { row: 3, sku: 'MOR-40', weight_kg: 0 }, { row: 4, sku: 'DB-12', length_cm: 99999 }]))
    expect(result).toMatchObject({ updated: 1, skipped: 2 })
    expect(result.errors).toEqual([{ row: 3, field: 'weight_kg', code: 'invalid' }, { row: 4, field: 'length_cm', code: 'invalid' }])
    // Weight, length and the crane flag changed; width and height kept what they had.
    expect(data<ManagedProduct>(await call('GET', '/products/1'))).toMatchObject({ weight_kg: 49, length_cm: 61, width_cm: 40, height_cm: 12, needs_crane: true })
  })

  it('suggests the trip hours from the farthest drop-off and the stops', async () => {
    const order = await readyOrder([{ product_id: 1, quantity: 2 }])
    const trip = await newTrip({ vehicle_type_id: 1 })
    expect(trip).toMatchObject({ distance_km: null, suggested_hours: null })
    await call('PUT', `/trips/${trip.id}/stops`, { stops: [{ order_id: order.id, lines: [{ line: 0, quantity: 2 }] }] })
    // One stop 3 km away: 2 × 3 / 40 + 20 min = 0.5 h.
    expect(data<Trip>(await call('GET', `/trips/${trip.id}`))).toMatchObject({ distance_km: 3, suggested_hours: 0.5, hours: 2 })
    // The suggestion can be taken as the trip's hours.
    expect((await call('PUT', `/trips/${trip.id}`, { date: trip.date, vehicle_type_id: 1, plate: '', driver_name: '', note: '', hours: 0.5 })).status).toBe(200)
  })
})

describe('mock API: demo trips', () => {
  beforeEach(() => {
    localStorage.clear()
    resetDemoData()
  })

  const day = (offset: number) => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  it('seeds a finished, an on-the-road and a loading trip, so the board shows every stage', async () => {
    const trips = data<Trip[]>(await call('GET', '/trips', null, ADMIN))
    expect(new Set(trips.map(t => t.status))).toEqual(new Set(['done', 'out', 'planned']))
    expect(trips.find(t => t.status === 'out')!.date).toBe(day(0))
    expect(trips.find(t => t.status === 'planned')!.stops.length).toBeGreaterThan(0)
  })

  it('puts the demo customer\'s order that is out for delivery on a trip they can see', async () => {
    const orders = data<Order[]>(await call('GET', '/orders', null, CUSTOMER, { status: 'out_for_delivery' }))
    expect(orders.length).toBeGreaterThan(0)
    const order = data<Order>(await call('GET', `/orders/${orders[0]!.id}`, null, CUSTOMER))
    expect(order.trips).toEqual([expect.objectContaining({ status: 'out', is_part: false, date: day(0) })])
  })
})
