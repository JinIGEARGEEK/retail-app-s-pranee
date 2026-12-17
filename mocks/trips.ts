// Demo API: vehicle types and delivery trips (เที่ยวส่ง). Mirrors
// api-system-spec.md; the routes are mounted by handlers.ts, which passes in
// the helpers it shares with every other route.
import { db, save } from './db'
import type { MockOrder, MockTrip, MockUser } from './db'
import type { MockRequest, MockResult } from './handlers'
import { DEFAULT_TRIP_HOURS, MAX_TRIPS_PER_DAY, MAX_TRIP_HOURS, MAX_VEHICLES, MIN_TRIP_HOURS, addLoads, dailyTripCapacity, lineLoad, suggestTripHours, tripWarnings } from '~/composables/utils/useTrips'

type Handler = (req: MockRequest, match: RegExpMatchArray) => Promise<MockResult> | MockResult

export interface TripHelpers {
  authed: (fn: (req: MockRequest, match: RegExpMatchArray, user: MockUser) => Promise<MockResult> | MockResult) => Handler
  ok: <T>(data: T, status?: number) => MockResult
  fail: (status: number, code: string, message: string, fields?: Record<string, string[]>) => MockResult
  validation: (fields: Record<string, string[]>) => MockResult
  staffOnly: (user: MockUser) => MockResult | null
  adminOnly: (user: MockUser) => MockResult | null
  canAccessBranch: (user: MockUser, branchId: number) => boolean
  pushStatus: (order: MockOrder, status: OrderStatus, note: string, by: MockUser) => void
  notifyCustomer: (order: MockOrder, status: OrderStatus, note: string) => void
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const text = (v: unknown) => (v == null ? '' : String(v).trim())
const num = (v: unknown) => (v == null || v === '' ? null : Number(v))
const body = (req: MockRequest) => (req.body ?? {}) as Record<string, unknown>
const READY: OrderStatus[] = ['confirmed', 'preparing']

const tripNumber = (t: MockTrip) => `T${t.date.replaceAll('-', '').slice(2)}-${String(t.id).padStart(3, '0')}`
// A type can be used at a branch when it is shared or that branch's own.
const usableAt = (type: VehicleType, branchId: number) => type.branch_id === null || type.branch_id === branchId

// Trips and hours of a type on a day (every branch shares a type's vehicles).
const bookedOn = (typeId: number, date: string, exceptTripId?: number) => {
  const trips = db().trips.filter(t => t.vehicle_type_id === typeId && t.date === date && t.id !== exceptTripId)
  return { trips: trips.length, hours: trips.reduce((sum, t) => sum + t.hours, 0) }
}

const availabilityOf = (type: VehicleType, date: string, exceptTripId?: number): VehicleAvailability => {
  const capacity = dailyTripCapacity(type)
  const used = bookedOn(type.id, date, exceptTripId)
  const capacityHours = type.hours_per_day === null ? null : Math.round(type.count * type.hours_per_day * 10) / 10
  return {
    vehicle_type_id: type.id, capacity, booked: used.trips, free: Math.max(0, capacity - used.trips),
    capacity_hours: capacityHours, booked_hours: used.hours, free_hours: capacityHours === null ? null : Math.max(0, Math.round((capacityHours - used.hours) * 10) / 10),
  }
}

// A day is full when no vehicle the branch can use has a trip or half an hour left.
// A branch with no vehicles set up is not limited at all.
const isFullDay = (branchId: number, date: string) => {
  const types = db().vehicle_types.filter(v => usableAt(v, branchId) && v.count > 0)
  if (!types.length) return false
  return types.every((v) => {
    const a = availabilityOf(v, date)
    return a.free <= 0 || (a.free_hours !== null && a.free_hours < MIN_TRIP_HOURS)
  })
}

// Used by the order routes: the days a branch can't take a delivery, and
// what a customer may see of the trips carrying an order.
export const fullDeliveryDays = (branchId: number, from: string, to: string): string[] => {
  const days: string[] = []
  const cursor = new Date(`${from}T12:00:00`)
  const end = new Date(`${to}T12:00:00`)
  for (let i = 0; cursor <= end && i < 120; i++, cursor.setDate(cursor.getDate() + 1)) {
    const day = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`
    if (isFullDay(branchId, day)) days.push(day)
  }
  return days
}

export const tripsOfOrder = (order: MockOrder): OrderTrip[] =>
  db().trips
    .filter(t => t.stops.some(s => s.order_id === order.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .map((t) => {
      const stop = t.stops.find(s => s.order_id === order.id)!
      return {
        number: tripNumber(t), date: t.date, status: t.status,
        vehicle_type_name: db().vehicle_types.find(v => v.id === t.vehicle_type_id)?.name ?? '',
        is_part: !order.items.every((it, i) => (stop.lines.find(l => l.line === i)?.quantity ?? 0) === it.quantity),
      }
    })

export const tripRoutes = (h: TripHelpers): [string, RegExp, Handler][] => {
  const { authed, ok, fail, validation, staffOnly, adminOnly, canAccessBranch } = h

  const typeOf = (id: number) => db().vehicle_types.find(v => v.id === id)
  const orderOf = (id: number) => db().orders.find(o => o.id === id)
  const visibleType = (user: MockUser, type: VehicleType) => type.branch_id === null || canAccessBranch(user, type.branch_id)

  // ── Vehicle types ──
  const parseType = (req: MockRequest, existing?: VehicleType) => {
    const raw = body(req)
    const errors: Record<string, string[]> = {}
    const name = text(raw.name)
    const count = num(raw.count)
    const perDay = num(raw.trips_per_day)
    const hoursPerDay = num(raw.hours_per_day)
    const weight = num(raw.max_weight_kg)
    const volume = num(raw.max_volume_m3)
    const length = num(raw.max_length_m)
    const branchId = num(raw.branch_id)
    if (!name) errors.name = ['required']
    else if (name.length > 60) errors.name = ['too_long']
    else if (db().vehicle_types.some(v => v.id !== existing?.id && v.name.toLowerCase() === name.toLowerCase())) errors.name = ['duplicate']
    if (count === null) errors.count = ['required']
    else if (!Number.isInteger(count) || count < 0 || count > MAX_VEHICLES) errors.count = ['invalid']
    if (perDay === null) errors.trips_per_day = ['required']
    else if (!Number.isInteger(perDay) || perDay < 1 || perDay > MAX_TRIPS_PER_DAY) errors.trips_per_day = ['invalid']
    if (hoursPerDay !== null && (!Number.isFinite(hoursPerDay) || hoursPerDay < MIN_TRIP_HOURS || hoursPerDay > MAX_TRIP_HOURS || Math.round(hoursPerDay * 10) !== hoursPerDay * 10)) errors.hours_per_day = ['invalid']
    if (weight === null) errors.max_weight_kg = ['required']
    else if (!Number.isFinite(weight) || weight <= 0 || weight > 100_000) errors.max_weight_kg = ['invalid']
    if (volume !== null && (!Number.isFinite(volume) || volume <= 0 || volume > 1000)) errors.max_volume_m3 = ['invalid']
    if (length !== null && (!Number.isFinite(length) || length <= 0 || length > 50)) errors.max_length_m = ['invalid']
    if (branchId !== null && !db().branches.some(b => b.id === branchId)) errors.branch_id = ['not_an_option']
    const values: VehicleTypeSavePayload = {
      name, count: count ?? 0, trips_per_day: perDay ?? 1, hours_per_day: hoursPerDay, max_weight_kg: weight ?? 0, max_volume_m3: volume, max_length_m: length,
      has_crane: raw.has_crane === true || raw.has_crane === 'true', branch_id: branchId,
    }
    return { errors, values }
  }

  // ── Trips ──
  // Units of an order line already on trips (optionally only started ones).
  const onTrips = (orderId: number, line: number, opts: { except?: number, started?: boolean } = {}) =>
    db().trips
      .filter(t => t.id !== opts.except && (!opts.started || t.status !== 'planned'))
      .flatMap(t => t.stops.filter(s => s.order_id === orderId))
      .flatMap(s => s.lines.filter(l => l.line === line))
      .reduce((sum, l) => sum + l.quantity, 0)

  const productOf = (productId: number) => (productId ? db().products.find(p => p.id === productId) : undefined)

  const toStop = (stop: MockTrip['stops'][number]): TripStop | null => {
    const order = orderOf(stop.order_id)
    if (!order || order.status === 'cancelled') return null
    const lines: TripStopLine[] = stop.lines.flatMap((l) => {
      const item = order.items[l.line]
      return item ? [{ line: l.line, product_id: item.product_id, name: item.name, unit: item.unit, quantity: l.quantity }] : []
    })
    return {
      order_id: order.id, order_number: order.number, order_status: order.status, contact_name: order.contact_name,
      delivery_zone: order.delivery_zone, delivery_address: order.delivery_address, distance_km: order.distance_km ?? null, lines,
      load: addLoads(lines.map(l => lineLoad(productOf(l.product_id), l.quantity))),
      is_whole_order: order.items.every((it, i) => (stop.lines.find(l => l.line === i)?.quantity ?? 0) === it.quantity),
    }
  }

  const toTrip = (t: MockTrip): Trip => {
    const type = typeOf(t.vehicle_type_id)!
    const stops = t.stops.map(toStop).filter((s): s is TripStop => !!s)
    const load = addLoads(stops.map(s => s.load))
    return {
      id: t.id, number: tripNumber(t),
      branch_id: t.branch_id, branch_name: db().branches.find(b => b.id === t.branch_id)?.name ?? '',
      date: t.date, vehicle_type_id: t.vehicle_type_id, vehicle_type_name: type.name,
      plate: t.plate, driver_name: t.driver_name, note: t.note, hours: t.hours, status: t.status,
      distance_km: stops.length ? Math.max(0, ...stops.map(s => s.distance_km ?? 0)) : null,
      suggested_hours: suggestTripHours(stops.map(s => s.distance_km)),
      stops, load,
      capacity: { max_weight_kg: type.max_weight_kg, max_volume_m3: type.max_volume_m3, max_length_m: type.max_length_m, has_crane: type.has_crane },
      warnings: tripWarnings(load, type),
      created_at: t.created_at, started_at: t.started_at, finished_at: t.finished_at,
    }
  }

  const findTrip = (id: number, user: MockUser) => {
    const trip = db().trips.find(t => t.id === id)
    return trip && canAccessBranch(user, trip.branch_id) ? trip : null
  }

  const parseTrip = (req: MockRequest, user: MockUser, existing?: MockTrip) => {
    const raw = body(req)
    const errors: Record<string, string[]> = {}
    const branchId = existing ? existing.branch_id : Number(raw.branch_id)
    const date = text(raw.date)
    const typeId = Number(raw.vehicle_type_id)
    const plate = text(raw.plate)
    const driver = text(raw.driver_name)
    const note = text(raw.note)
    const hours = raw.hours == null || raw.hours === '' ? DEFAULT_TRIP_HOURS : Number(raw.hours)
    const branch = db().branches.find(b => b.id === branchId)
    if (!existing && !branch) errors.branch_id = [raw.branch_id ? 'not_found' : 'required']
    if (!date) errors.date = ['required']
    else if (!DAY.test(date)) errors.date = ['invalid']
    else if (date < today() && date !== existing?.date) errors.date = ['past_date']
    const type = typeOf(typeId)
    if (!type || !usableAt(type, branchId) || !visibleType(user, type)) errors.vehicle_type_id = [raw.vehicle_type_id ? 'not_an_option' : 'required']
    else if (DAY.test(date) && availabilityOf(type, date, existing?.id).free <= 0) errors.vehicle_type_id = ['fully_booked']
    if (!Number.isFinite(hours) || hours < MIN_TRIP_HOURS || hours > MAX_TRIP_HOURS || Math.round(hours * 10) !== hours * 10) errors.hours = ['invalid']
    // The hours of the day's other trips plus this one must fit the type's working hours.
    else if (type && DAY.test(date) && !errors.vehicle_type_id) {
      const a = availabilityOf(type, date, existing?.id)
      if (a.free_hours !== null && hours > a.free_hours) errors.hours = ['no_hours']
    }
    if (plate.length > 20) errors.plate = ['too_long']
    if (driver.length > 60) errors.driver_name = ['too_long']
    if (note.length > 300) errors.note = ['too_long']
    return { errors, values: { branch_id: branchId, date, vehicle_type_id: typeId, plate, driver_name: driver, note, hours } }
  }

  // Delivery orders with something still to put on a trip.
  const candidates = (user: MockUser, branchId: number | null): TripCandidate[] =>
    db().orders
      .filter(o => o.fulfillment === 'delivery' && READY.includes(o.status) && canAccessBranch(user, o.branch_id) && (!branchId || o.branch_id === branchId))
      .flatMap((o) => {
        const lines = o.items.map((it, i) => ({
          line: i, product_id: it.product_id, name: it.name, unit: it.unit, quantity: it.quantity,
          ordered: it.quantity, remaining: it.quantity - onTrips(o.id, i), unit_load: lineLoad(productOf(it.product_id), 1),
        })).filter(l => l.remaining > 0)
        if (!lines.length) return []
        return [{
          order_id: o.id, number: o.number, status: o.status, branch_id: o.branch_id,
          branch_name: db().branches.find(b => b.id === o.branch_id)?.name ?? '',
          contact_name: o.contact_name, delivery_zone: o.delivery_zone, delivery_address: o.delivery_address,
          preferred_date: o.preferred_date, lines,
          load: addLoads(lines.map(l => lineLoad(productOf(l.product_id), l.remaining))),
        }]
      })
      .sort((a, b) => (a.preferred_date ?? '9999').localeCompare(b.preferred_date ?? '9999') || a.order_id - b.order_id)

  const shipmentFor = (trip: MockTrip): OrderShipment => ({
    method: 'store', driver_name: [trip.plate, trip.driver_name].filter(Boolean).join(' · ') || null,
    carrier: null, carrier_name: null, tracking_number: null, shipped_at: new Date().toISOString(),
  })

  const label = (trip: MockTrip) => toTrip(trip).number

  return [
    // ── Vehicle types ──
    ['GET', /^\/vehicle-types$/, authed((_req, _m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      return ok(db().vehicle_types.filter(v => visibleType(user, v)))
    })],
    ['GET', /^\/vehicle-types\/availability$/, authed((req, _m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const date = req.params.date || ''
      if (!DAY.test(date)) return validation({ date: [date ? 'invalid' : 'required'] })
      const branchId = Number(req.params.branch_id) || null
      const list: VehicleAvailability[] = db().vehicle_types
        .filter(v => visibleType(user, v) && (!branchId || usableAt(v, branchId)))
        .map(v => availabilityOf(v, date))
      return ok(list)
    })],
    ['POST', /^\/vehicle-types$/, authed((req, _m, user) => {
      const denied = adminOnly(user)
      if (denied) return denied
      const { errors, values } = parseType(req)
      if (Object.keys(errors).length) return validation(errors)
      const type: VehicleType = { id: Math.max(0, ...db().vehicle_types.map(v => v.id)) + 1, ...values }
      db().vehicle_types.push(type)
      save()
      return ok(type, 201)
    })],
    ['PUT', /^\/vehicle-types\/(\d+)$/, authed((req, m, user) => {
      const denied = adminOnly(user)
      if (denied) return denied
      const type = typeOf(Number(m[1]))
      if (!type) return fail(404, 'NOT_FOUND', 'Vehicle type not found')
      const { errors, values } = parseType(req, type)
      // A type used by trips can't move to another branch's hands.
      if (values.branch_id !== null && db().trips.some(t => t.vehicle_type_id === type.id && t.branch_id !== values.branch_id)) errors.branch_id = ['in_use']
      if (Object.keys(errors).length) return validation(errors)
      Object.assign(type, values)
      save()
      return ok(type)
    })],
    ['DELETE', /^\/vehicle-types\/(\d+)$/, authed((_req, m, user) => {
      const denied = adminOnly(user)
      if (denied) return denied
      const type = typeOf(Number(m[1]))
      if (!type) return fail(404, 'NOT_FOUND', 'Vehicle type not found')
      if (db().trips.some(t => t.vehicle_type_id === type.id)) return validation({ id: ['in_use'] })
      db().vehicle_types = db().vehicle_types.filter(v => v.id !== type.id)
      save()
      return { status: 204, body: '' }
    })],

    // Customers (checkout) ask which days a branch can't deliver on.
    ['GET', /^\/branches\/(\d+)\/delivery-availability$/, authed((req, m) => {
      const branch = db().branches.find(b => b.id === Number(m[1]))
      if (!branch) return fail(404, 'NOT_FOUND', 'Branch not found')
      const { from, to } = req.params
      const bad: Record<string, string[]> = {}
      if (!from) bad.from = ['required']
      else if (!DAY.test(from)) bad.from = ['invalid']
      if (!to) bad.to = ['required']
      else if (!DAY.test(to) || (from && DAY.test(from) && to < from)) bad.to = ['invalid']
      if (Object.keys(bad).length) return validation(bad)
      const result: DeliveryAvailability = { full_days: fullDeliveryDays(branch.id, from!, to!) }
      return ok(result)
    })],

    // ── Trips ──
    ['GET', /^\/trips$/, authed((req, _m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const branchId = Number(req.params.branch_id) || null
      const list = db().trips
        .filter(t => canAccessBranch(user, t.branch_id) && (!branchId || t.branch_id === branchId))
        .filter(t => !req.params.date || t.date === req.params.date)
        .filter(t => !req.params.status || t.status === req.params.status)
        .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
      return ok(list.map(toTrip))
    })],
    ['GET', /^\/trips\/unassigned$/, authed((req, _m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      return ok(candidates(user, Number(req.params.branch_id) || null))
    })],
    ['GET', /^\/trips\/(\d+)$/, authed((_req, m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const trip = findTrip(Number(m[1]), user)
      return trip ? ok(toTrip(trip)) : fail(404, 'NOT_FOUND', 'Trip not found')
    })],
    ['POST', /^\/trips$/, authed((req, _m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const branchId = Number(body(req).branch_id)
      if (branchId && db().branches.some(b => b.id === branchId) && !canAccessBranch(user, branchId)) return fail(403, 'FORBIDDEN', 'Not your branch')
      const { errors, values } = parseTrip(req, user)
      if (Object.keys(errors).length) return validation(errors)
      const trip: MockTrip = {
        id: Math.max(0, ...db().trips.map(t => t.id)) + 1, ...values, status: 'planned', stops: [],
        created_at: new Date().toISOString(), started_at: null, finished_at: null,
      }
      db().trips.push(trip)
      save()
      return ok(toTrip(trip), 201)
    })],
    ['PUT', /^\/trips\/(\d+)$/, authed((req, m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const trip = findTrip(Number(m[1]), user)
      if (!trip) return fail(404, 'NOT_FOUND', 'Trip not found')
      if (trip.status !== 'planned') return fail(409, 'INVALID_STATUS', 'Only a trip still being loaded can be changed')
      const { errors, values } = parseTrip(req, user, trip)
      if (Object.keys(errors).length) return validation(errors)
      Object.assign(trip, values)
      save()
      return ok(toTrip(trip))
    })],
    // Its orders go back to waiting.
    ['DELETE', /^\/trips\/(\d+)$/, authed((_req, m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const trip = findTrip(Number(m[1]), user)
      if (!trip) return fail(404, 'NOT_FOUND', 'Trip not found')
      if (trip.status !== 'planned') return fail(409, 'INVALID_STATUS', 'Only a trip still being loaded can be deleted')
      db().trips = db().trips.filter(t => t.id !== trip.id)
      save()
      return { status: 204, body: '' }
    })],
    // Replaces what is on the trip: whole orders or parts of them.
    ['PUT', /^\/trips\/(\d+)\/stops$/, authed((req, m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const trip = findTrip(Number(m[1]), user)
      if (!trip) return fail(404, 'NOT_FOUND', 'Trip not found')
      if (trip.status !== 'planned') return fail(409, 'INVALID_STATUS', 'Only a trip still being loaded can be changed')
      const raw = body(req).stops
      if (!Array.isArray(raw)) return validation({ stops: ['invalid'] })
      const errors: Record<string, string[]> = {}
      const stops: MockTrip['stops'] = []
      raw.forEach((s: TripStopInput, i) => {
        const key = `stops.${i}`
        const order = orderOf(Number(s?.order_id))
        if (!order || !canAccessBranch(user, order.branch_id)) { errors[`${key}.order_id`] = ['not_found']; return }
        if (order.fulfillment !== 'delivery') { errors[`${key}.order_id`] = ['not_delivery']; return }
        if (order.branch_id !== trip.branch_id) { errors[`${key}.order_id`] = ['other_branch']; return }
        if (!READY.includes(order.status)) { errors[`${key}.order_id`] = ['not_ready']; return }
        if (stops.some(x => x.order_id === order.id)) { errors[`${key}.order_id`] = ['duplicate']; return }
        const lines: { line: number, quantity: number }[] = []
        for (const l of Array.isArray(s.lines) ? s.lines : []) {
          const item = order.items[Number(l?.line)]
          const quantity = Number(l?.quantity)
          if (!item || !Number.isInteger(quantity) || quantity < 0 || lines.some(x => x.line === Number(l.line))) { errors[`${key}.lines`] = ['invalid']; return }
          if (quantity === 0) continue
          if (quantity > item.quantity - onTrips(order.id, Number(l.line), { except: trip.id })) { errors[`${key}.lines`] = ['too_many']; return }
          lines.push({ line: Number(l.line), quantity })
        }
        if (lines.length) stops.push({ order_id: order.id, lines })
      })
      if (Object.keys(errors).length) return validation(errors)
      trip.stops = stops
      save()
      return ok(toTrip(trip))
    })],
    // planned → out (orders leave) → done (orders delivered).
    ['PATCH', /^\/trips\/(\d+)\/status$/, authed((req, m, user) => {
      const denied = staffOnly(user)
      if (denied) return denied
      const trip = findTrip(Number(m[1]), user)
      if (!trip) return fail(404, 'NOT_FOUND', 'Trip not found')
      const status = text(body(req).status)
      const live = trip.stops.filter(s => { const o = orderOf(s.order_id); return o && o.status !== 'cancelled' })
      if (status === 'out' && trip.status === 'planned') {
        if (!live.length) return validation({ stops: ['required'] })
        if (live.some(s => !['preparing', 'out_for_delivery'].includes(orderOf(s.order_id)!.status))) return validation({ stops: ['not_ready'] })
        trip.stops = live
        trip.status = 'out'
        trip.started_at = new Date().toISOString()
        // An order leaves once every unit of it is on a trip that has left.
        for (const s of live) {
          const order = orderOf(s.order_id)!
          if (order.status !== 'preparing') continue
          if (!order.items.every((it, i) => onTrips(order.id, i, { started: true }) >= it.quantity)) continue
          const note = `ออกส่งกับเที่ยว ${label(trip)}`
          h.pushStatus(order, 'out_for_delivery', note, user)
          order.shipment = shipmentFor(trip)
          h.notifyCustomer(order, 'out_for_delivery', note)
        }
        save()
        return ok(toTrip(trip))
      }
      if (status === 'done' && trip.status === 'out') {
        trip.status = 'done'
        trip.finished_at = new Date().toISOString()
        // Delivered in full once no unit of it waits on a trip still on the road.
        for (const s of live) {
          const order = orderOf(s.order_id)!
          const open = db().trips.some(t => t.status !== 'done' && t.stops.some(x => x.order_id === order.id))
          if (order.status !== 'out_for_delivery' || open) continue
          const note = `ส่งครบแล้ว (เที่ยว ${label(trip)})`
          h.pushStatus(order, 'completed', note, user)
          h.notifyCustomer(order, 'completed', note)
        }
        save()
        return ok(toTrip(trip))
      }
      return fail(409, 'INVALID_STATUS', `Cannot move a trip from ${trip.status} to ${status}`)
    })],
  ]
}
