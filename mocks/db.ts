import { WEEK_DAYS, defaultOpeningHours, isoWeekday, openingDay } from '~/composables/utils/useOpeningHours'
import { deliveryFeeFor } from '~/composables/utils/useDeliveryFee'
import { approvalReasons } from '~/composables/utils/useOrderApproval'
// In-browser demo database for the mock API (mocks/adapter.ts). Persisted to
// localStorage so orders survive a reload; resetDemoData() restores the seed.
// ALL DATA HERE IS FICTIONAL DEMO DATA — bank details, people and prices are
// placeholders, not S-Pranee's real ones.

export interface MockUser extends Omit<User, 'latest_login' | 'created_at' | 'updated_at' | 'line' | 'has_password' | 'preferred_branch_id'> {
  // Empty for an account made with LINE only (`has_password: false`).
  password: string
  created_at: string
  // Server-side only: never sent to the client.
  line_user_id?: string | null
  line?: LineAccount | null
  // Optional in the seed: a customer who never chose one has none.
  preferred_branch_id?: number | null
}

// Units available to sell per product per branch. Placing an order takes
// its quantities; cancelling it gives them back.
export interface MockStock {
  branch_id: number
  product_id: number
  quantity: number
  // Alert when this branch has this many or fewer left (0 = only when out).
  low_stock_at: number
}

export type MockProduct = Omit<Product, 'in_stock' | 'stock' | 'general_price'> & {
  contractor_price: number | null
  // Per unit, for planning delivery trips (null = not set).
  weight_kg: number | null
  length_cm: number | null
  width_cm: number | null
  height_cm: number | null
  needs_crane: boolean
  is_active: boolean
  created_at: string
  updated_at: string
}

// Orders are stored the way the API sends them: dates as ISO strings.
export type MockSlip = { url: string, file_name: string, uploaded_at: string, verification?: SlipVerification | null }

export type MockOrder = Omit<Order, 'created_at' | 'updated_at' | 'slip' | 'earlier_slips' | 'status_history'> & {
  created_at: string
  updated_at: string
  slip: MockSlip | null
  earlier_slips: MockSlip[]
  status_history: { status: OrderStatus, note: string, created_at: string, created_by_name: string }[]
}

// A trip stores what rides on it as order lines; names, loads and warnings
// are worked out when it is read.
export interface MockTrip {
  id: number
  branch_id: number
  date: string
  vehicle_type_id: number
  plate: string
  driver_name: string
  note: string
  hours: number
  status: TripStatus
  stops: { order_id: number, lines: { line: number, quantity: number }[] }[]
  created_at: string
  started_at: string | null
  finished_at: string | null
}

export interface MockDb {
  version: number
  users: MockUser[]
  branches: Branch[]
  categories: Category[]
  products: MockProduct[]
  stock: MockStock[]
  orders: MockOrder[]
  // Staff-only: pinned note per order, and the team's comment thread.
  order_notes: (OrderInternalNote & { order_id: number })[]
  order_comments: (OrderComment & { order_id: number })[]
  // Every change to a branch's stock, newest last (Staff → item → history).
  stock_movements: StockMovement[]
  // Status updates for customers (in-app; a real backend also sends LINE).
  notifications: (AppNotification & { user_id: number })[]
  // Staff-only: one pinned note per customer (Staff → customers).
  customer_notes: (OrderInternalNote & { customer_id: number })[]
  // Hand-made customer tags (Admin) and who carries which (customer id → segment ids).
  segments: CustomerSegment[]
  customer_segments: Record<number, number[]>
  // Delivery trips (เที่ยวส่ง): the vehicles the shop has, and the trips planned.
  vehicle_types: VehicleType[]
  trips: MockTrip[]
}

const STORAGE_KEY = 'spranee-demo-db'
const VERSION = 26

// Delivery trips for the demo, per branch: yesterday's finished one, today's on
// the road (the customer's own order is on it) and tomorrow's still being
// loaded, so the board shows every stage. The loading one holds paid orders
// still being prepared (plus one not ready) on the pickup truck, which is
// overloaded on purpose to show the warnings. Dates are relative to the seed.
const dayKey = (offset: number) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const buildDemoTrips = (orders: MockOrder[]): MockTrip[] => {
  const trips: MockTrip[] = []
  const whole = (o: MockOrder) => ({ order_id: o.id, lines: o.items.map((it, line) => ({ line, quantity: it.quantity })) })
  const add = (branchId: number, status: TripStatus, offset: number, typeId: number, plate: string, driver: string, note: string, list: MockOrder[], startedHoursAgo: number | null, finishedHoursAgo: number | null) => {
    if (!list.length) return
    trips.push({
      id: trips.length + 1, branch_id: branchId, date: dayKey(offset), vehicle_type_id: typeId, plate, driver_name: driver, note, hours: 3, status,
      stops: list.map(whole), created_at: hoursAgo(40),
      started_at: startedHoursAgo === null ? null : hoursAgo(startedHoursAgo), finished_at: finishedHoursAgo === null ? null : hoursAgo(finishedHoursAgo),
    })
  }
  for (const branchId of [1, 2]) {
    const mine = (...statuses: OrderStatus[]) => orders.filter(o => o.branch_id === branchId && o.fulfillment === 'delivery' && statuses.includes(o.status))
    add(branchId, 'done', -1, 2, branchId === 1 ? '1กฎ 5821' : '2ขข 3470', branchId === 1 ? 'สมหมาย ใจดี' : 'ประสิทธิ์ แก้วมณี', 'ส่งครบแล้ว ลูกค้าเซ็นรับ', mine('completed'), 30, 26)
    add(branchId, 'out', 0, 2, branchId === 1 ? '1กฎ 5821' : '2ขข 3470', branchId === 1 ? 'สมหมาย ใจดี' : 'ประสิทธิ์ แก้วมณี', 'รอบเช้า', mine('out_for_delivery'), 5, null)
    add(branchId, 'planned', 1, 1, branchId === 1 ? '3คค 9012' : '', '', 'รอบพรุ่งนี้ เช้า', mine('preparing', 'confirmed'), null, null)
  }
  return trips
}
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

const daysAgo = (days: number, hour = 10) => {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(hour, 0, 0, 0)
  return d.toISOString()
}

// A stand-in transfer slip image for seeded orders.
export const placeholderSlip = (amount: number) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="560" viewBox="0 0 360 560">
<rect width="360" height="560" rx="16" fill="#f4f5fb"/><rect x="0" y="0" width="360" height="90" rx="16" fill="#2E3192"/>
<text x="180" y="55" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">DEMO TRANSFER SLIP</text>
<text x="180" y="200" font-family="sans-serif" font-size="16" fill="#555" text-anchor="middle">Amount</text>
<text x="180" y="245" font-family="sans-serif" font-size="34" fill="#1B2233" text-anchor="middle">฿${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</text>
<text x="180" y="330" font-family="sans-serif" font-size="14" fill="#F07F3C" text-anchor="middle">Sample image, not a real payment</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// Mon–Sat 07:30–17:30 with a lunch break; closed Sunday.
const bplHours = (): BranchDayHours[] => WEEK_DAYS.map(day => openingDay(day, day === 7
  ? { is_open: false }
  : { open: '07:30', close: '17:30', breaks: [{ start: '10:00', end: '10:15' }, { start: '12:00', end: '13:00' }] }))

// Delivery: สาขาบ้านพลับ has its own truck, ฿20 per km, with a promotion for
// the current month (spend ฿10,000: the first 30 km are free). หนองนกเขียน
// still charges a flat fee by area. Each branch delivers to a few ตำบล
// around it.
const monthKey = (offset: number) => {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
// Last day of the month `offset` months from now, as 'YYYY-MM-DD'.
const monthEnd = (offset: number) => {
  const [y, m] = monthKey(offset + 1).split('-').map(Number)
  const last = new Date(y!, m! - 1, 0)
  return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`
}
const BPL_ZONES: DeliveryZone[] = [
  { id: 1, name: 'ต.บ้านพลับ', fee: 50, distance_km: 3 },
  { id: 2, name: 'ต.บ้านผือ', fee: 100, distance_km: 12 },
  { id: 3, name: 'ต.หนองแวง', fee: 150, distance_km: 25 },
  { id: 4, name: 'ต.จำปาโมง', fee: 200, distance_km: 45 },
]
const BPL_DELIVERY: BranchDelivery = {
  enabled: true,
  zones: BPL_ZONES,
  rate_per_km: 20,
  min_days: 1,
  max_days: 3,
  // Cement and rebar (thin margin) do not count toward the spend of the two
  // running promotions; one more has ended and one starts next month, so the
  // list shows every status.
  promotions: [
    {
      id: 1,
      name: 'โปรโมชั่นประจำเดือน',
      min_subtotal: 10000,
      free_km: 30,
      starts_on: monthKey(0),
      ends_on: monthEnd(0),
      excluded_product_ids: [1, 5, 6],
    },
    {
      id: 2,
      name: 'ส่งฟรีทั้งหมดเมื่อซื้อครบ 30,000',
      min_subtotal: 30000,
      free_km: null,
      starts_on: null,
      ends_on: null,
      excluded_product_ids: [1, 5, 6],
    },
    {
      id: 3,
      name: 'โปรเปิดสาขาเดือนก่อน',
      min_subtotal: 5000,
      free_km: 10,
      starts_on: monthKey(-1),
      ends_on: monthEnd(-1),
      excluded_product_ids: [],
    },
    {
      id: 4,
      name: 'โปรต้นเดือนหน้า',
      min_subtotal: 15000,
      free_km: 50,
      starts_on: monthKey(1),
      ends_on: monthEnd(1),
      excluded_product_ids: [3, 4],
    },
  ],
}
const NNK_DELIVERY: BranchDelivery = {
  enabled: true,
  zones: [
    { id: 1, name: 'ต.หนองนกเขียน', fee: 0, distance_km: 2 },
    { id: 2, name: 'ต.เขือน้ำ', fee: 100, distance_km: 14 },
    { id: 3, name: 'ต.คำบง', fee: 150, distance_km: 22 },
  ],
  rate_per_km: null,
  min_days: 2,
  max_days: 5,
  // Flat-fee branch: free delivery from ฿5,000; sand and bricks do not count.
  promotions: [{ id: 1, name: 'ซื้อครบ 5,000 ส่งฟรี', min_subtotal: 5000, free_km: null, starts_on: null, ends_on: null, excluded_product_ids: [3, 4] }],
}
const deliveryOf = (branchId: number) => (branchId === 1 ? BPL_DELIVERY : NNK_DELIVERY)
// The demo orders below (open ones and 120 days of history) were priced
// before per-km pricing: flat fee by area, free from ฿3,000 at สาขาบ้านพลับ.
// Both demo branches hold big orders for approval (the limits are fictional).
const DEMO_APPROVAL: BranchApproval = { min_total: 20000, min_quantity: 100, item_rules: [{ id: 1, name: 'เหล็กเส้น', product_ids: [5, 6], min_quantity: 1000 }] }

const legacyDeliveryOf = (branchId: number): BranchDelivery => ({
  enabled: true,
  zones: deliveryOf(branchId).zones,
  rate_per_km: null,
  min_days: null,
  max_days: null,
  promotions: branchId === 1 ? [{ id: 1, name: '', min_subtotal: 3000, free_km: null, starts_on: null, ends_on: null, excluded_product_ids: [] }] : [],
})
// The area an address falls in (by its ตำบล), else the branch's first one.
const zoneFor = (branchId: number, address: string) => {
  const zones = deliveryOf(branchId).zones
  return zones.find(z => address.includes(z.name)) ?? zones[0]!
}

const SAMPLE_TAX_INVOICE: TaxInvoiceRequest = {
  name: 'บริษัท ตัวอย่างก่อสร้าง จำกัด',
  tax_id: '0105550001232',
  branch_label: 'สำนักงานใหญ่',
  address: '99 หมู่ 9 ต.บ้านผือ อ.บ้านผือ จ.อุดรธานี 41160 (ตัวอย่าง)',
}

// Weight (kg) and size (cm, length x width x height) of one unit of each
// seeded item, for the delivery trip planner. Fictional but plausible.
const ITEM_SIZES: Record<number, [number, number, number, number]> = {
  1: [50, 60, 40, 12], 2: [40, 55, 35, 10], 3: [1500, 100, 100, 100], 4: [1.6, 19, 9, 6.5],
  5: [5, 1000, 1, 1], 6: [8.9, 1000, 2, 2], 7: [1, 12, 12, 6], 8: [5.5, 17, 17, 20], 9: [5.2, 17, 17, 20],
  10: [0.7, 400, 2, 2], 11: [0.02, 3, 3, 3], 12: [0.35, 12, 6, 6], 13: [4.5, 30, 30, 12], 14: [0.06, 6, 6, 12],
  15: [0.4, 22, 7, 5], 16: [0.5, 32, 10, 4], 17: [0.2, 8, 8, 4], 18: [1.8, 28, 24, 8],
}
const itemSize = (id: number) => {
  const [weight, length, width, height] = ITEM_SIZES[id] ?? [null, null, null, null]
  return { weight_kg: weight, length_cm: length, width_cm: width, height_cm: height, needs_crane: false }
}

// The shop's vehicles, shared by every branch for now (branch_id null).
const seedVehicleTypes = (): VehicleType[] => [
  { id: 1, name: 'รถกระบะ 4 ล้อ', count: 2, trips_per_day: 4, hours_per_day: 8, max_weight_kg: 1000, max_volume_m3: 2, max_length_m: 2, has_crane: false, branch_id: null },
  { id: 2, name: 'รถบรรทุก 6 ล้อ', count: 1, trips_per_day: 3, hours_per_day: 8, max_weight_kg: 5000, max_volume_m3: 12, max_length_m: 10, has_crane: false, branch_id: null },
  { id: 3, name: 'รถเฮี๊ยบ 6 ล้อ (ติดเครน)', count: 1, trips_per_day: 2, hours_per_day: 8, max_weight_kg: 4000, max_volume_m3: 10, max_length_m: 7, has_crane: true, branch_id: null },
]

const seed = (): MockDb => {
  const baseProducts: Omit<MockProduct, 'kind' | 'custom' | 'is_active' | 'created_at' | 'updated_at' | 'contractor_price' | 'weight_kg' | 'length_cm' | 'width_cm' | 'height_cm' | 'needs_crane'>[] = [
    { id: 1, sku: 'CEM-50', name: 'ปูนซีเมนต์ปอร์ตแลนด์ 50 กก.', description: 'ปูนซีเมนต์สำหรับงานโครงสร้าง เทพื้น เสา คาน', category_id: 1, unit: 'ถุง', price: 145, image_url: '/images/products/cem-50.jpg' },
    { id: 2, sku: 'MOR-40', name: 'ปูนฉาบสำเร็จรูป 40 กก.', description: 'ผสมน้ำใช้งานได้ทันที เนื้อเนียน', category_id: 1, unit: 'ถุง', price: 120, image_url: '/images/products/mor-40.jpg' },
    { id: 3, sku: 'SAND-C', name: 'ทรายหยาบ', description: 'สำหรับงานคอนกรีตและก่อ', category_id: 1, unit: 'คิว', price: 450, image_url: '/images/products/sand-c.jpg' },
    { id: 4, sku: 'BRK-RED', name: 'อิฐมอญ', description: 'อิฐมอญมาตรฐาน', category_id: 1, unit: 'ก้อน', price: 1.5, image_url: '/images/products/brk-red.jpg' },
    { id: 5, sku: 'RB-09', name: 'เหล็กเส้นกลม 9 มม. ยาว 10 ม.', description: 'เหล็ก SR24 มอก.', category_id: 2, unit: 'เส้น', price: 115, image_url: '/images/products/rb-09.jpg' },
    { id: 6, sku: 'DB-12', name: 'เหล็กข้ออ้อย 12 มม. ยาว 10 ม.', description: 'เหล็ก SD40 มอก.', category_id: 2, unit: 'เส้น', price: 210, image_url: '/images/products/db-12.jpg' },
    { id: 7, sku: 'WIRE-1', name: 'ลวดผูกเหล็ก 1 กก.', description: 'ลวดดำผูกเหล็กเบอร์ 18', category_id: 2, unit: 'ม้วน', price: 45, image_url: '/images/products/wire-1.jpg' },
    { id: 8, sku: 'PNT-EXT', name: 'สีน้ำอะคริลิกทาภายนอก สีขาว 3.785 ลิตร', description: 'ทนแดด ทนฝน', category_id: 3, unit: 'แกลลอน', price: 690, image_url: '/images/products/pnt-ext.jpg' },
    { id: 9, sku: 'PNT-PRM', name: 'สีรองพื้นปูนใหม่ 3.785 ลิตร', description: 'กันด่าง สำหรับผนังปูนใหม่', category_id: 3, unit: 'แกลลอน', price: 520, image_url: '/images/products/pnt-prm.jpg' },
    { id: 10, sku: 'PVC-12', name: 'ท่อพีวีซี 1/2 นิ้ว ชั้น 8.5 ยาว 4 ม.', description: 'ท่อน้ำดี สีฟ้า', category_id: 4, unit: 'เส้น', price: 65, image_url: '/images/products/pvc-12.jpg' },
    { id: 11, sku: 'PVC-EL', name: 'ข้องอพีวีซี 90° 1/2 นิ้ว', description: 'ข้อต่อท่อน้ำ', category_id: 4, unit: 'ชิ้น', price: 6, image_url: '/images/products/pvc-el.jpg' },
    { id: 12, sku: 'TAP-01', name: 'ก๊อกน้ำสนาม', description: 'ก๊อกทองเหลืองชุบโครเมียม', category_id: 4, unit: 'ชิ้น', price: 89, image_url: '/images/products/tap-01.jpg' },
    { id: 13, sku: 'VAF-215', name: 'สายไฟ VAF 2x1.5 ตร.มม. 50 ม.', description: 'สายไฟเดินในบ้าน มอก.', category_id: 5, unit: 'ม้วน', price: 890, image_url: '/images/products/vaf-215.jpg' },
    { id: 14, sku: 'LED-9', name: 'หลอดไฟ LED 9 วัตต์', description: 'แสงขาว ขั้ว E27', category_id: 5, unit: 'หลอด', price: 59, image_url: '/images/products/led-9.jpg' },
    { id: 15, sku: 'PLUG-4', name: 'ปลั๊กพ่วง 4 ช่อง 3 ม.', description: 'มีสวิตช์และฟิวส์ตัดไฟ', category_id: 5, unit: 'ชิ้น', price: 259, image_url: '/images/products/plug-4.jpg' },
    { id: 16, sku: 'HAM-01', name: 'ค้อนหงอนด้ามไฟเบอร์', description: '16 ออนซ์', category_id: 6, unit: 'อัน', price: 180, image_url: '/images/products/ham-01.jpg' },
    { id: 17, sku: 'TAPE-5', name: 'ตลับเมตร 5 ม.', description: 'สายวัดเหล็ก ล็อกได้', category_id: 6, unit: 'อัน', price: 120, image_url: '/images/products/tape-5.jpg' },
    { id: 18, sku: 'DRL-10', name: 'สว่านไฟฟ้า 10 มม. 450 วัตต์', description: 'ปรับรอบได้ เจาะไม้/เหล็ก', category_id: 6, unit: 'เครื่อง', price: 1290, image_url: '/images/products/drl-10.jpg' },
  ]
  // Low-stock alert per branch: bulk goods alert earlier, single expensive
  // tools only when nearly gone; the smaller branch (2) carries about half.
  const LOW_AT: Record<number, number> = { 1: 30, 2: 20, 4: 1000, 5: 40, 6: 20, 18: 2 }
  const lowAt = (branchId: number, productId: number) => {
    const base = LOW_AT[productId] ?? 10
    return branchId === 1 ? base : Math.max(1, Math.round(base / 2))
  }
  // Contractor price: building materials ~7% off, everything else ~5%;
  // hand tools (16, 17) have none (contractors pay the general price).
  const NO_CONTRACTOR_PRICE = new Set([16, 17])
  const contractorPrice = (p: { id: number, price: number, category_id: number }) =>
    NO_CONTRACTOR_PRICE.has(p.id)
      ? null
      // Whole baht, except cheap items (bricks at ฿1.50) keep satang.
      : (p.price < 10 ? Math.round(p.price * (p.category_id <= 2 ? 0.93 : 0.95) * 100) / 100 : Math.floor(p.price * (p.category_id <= 2 ? 0.93 : 0.95)))
  const products: MockProduct[] = baseProducts.map(p => ({ ...p, kind: 'stock' as const, custom: null, contractor_price: contractorPrice(p), ...itemSize(p.id), is_active: true, created_at: daysAgo(60), updated_at: daysAgo(60) }))
  // Made to order (สินค้าสั่งผลิต): no stock, priced by size and options.
  const custom = (p: Pick<MockProduct, 'id' | 'sku' | 'name' | 'description' | 'unit' | 'price' | 'contractor_price'>, spec: MadeToOrderSpec): MockProduct => ({
    ...p, kind: 'custom', custom: spec, category_id: 7, image_url: null,
    weight_kg: null, length_cm: null, width_cm: null, height_cm: null, needs_crane: false, is_active: true, created_at: daysAgo(20), updated_at: daysAgo(20),
  })
  products.push(
    custom({ id: 19, sku: 'GLS-T', name: 'กระจกเทมเปอร์ตัดตามขนาด', description: 'กระจกนิรภัย ใส่ขนาดที่ต้องการ ราคาตามพื้นที่และความหนา', unit: 'แผ่น', price: 650, contractor_price: 600 }, {
      basis: 'area',
      sizes: [{ key: 'width', min: 30, max: 200 }, { key: 'height', min: 30, max: 300 }],
      options: [
        { id: 1, name: 'ความหนา', required: true, choices: [
          { id: 1, label: '5 มม.', add: 0, per_basis: true },
          { id: 2, label: '6 มม.', add: 120, per_basis: true },
          { id: 3, label: '8 มม.', add: 300, per_basis: true },
          { id: 4, label: '10 มม.', add: 520, per_basis: true },
        ] },
        { id: 2, name: 'ขัดขอบ', required: false, choices: [{ id: 1, label: 'ขัดเงา', add: 60, per_basis: false }] },
      ],
      lead_days: 3,
    }),
    custom({ id: 20, sku: 'ANG-CUT', name: 'เหล็กฉากตัดตามความยาว', description: 'เหล็กฉากเกรดโครงสร้าง ตัดตามความยาวที่สั่ง', unit: 'เส้น', price: 85, contractor_price: 80 }, {
      basis: 'length',
      sizes: [{ key: 'length', min: 50, max: 600 }],
      options: [
        { id: 1, name: 'ขนาดหน้าตัด', required: true, choices: [
          { id: 1, label: '25 x 25 มม.', add: 0, per_basis: true },
          { id: 2, label: '40 x 40 มม.', add: 40, per_basis: true },
          { id: 3, label: '50 x 50 มม.', add: 70, per_basis: true },
        ] },
        { id: 2, name: 'ทาสีกันสนิม', required: false, choices: [{ id: 1, label: 'ทา 1 ชั้น', add: 15, per_basis: true }] },
      ],
      lead_days: 1,
    }),
    custom({ id: 21, sku: 'TRP-CUT', name: 'ผ้าใบกันฝนตัดตามขนาด', description: 'ผ้าใบกันน้ำ เย็บขอบ ตามขนาดที่ต้องการ', unit: 'ผืน', price: 95, contractor_price: null }, {
      basis: 'area',
      sizes: [{ key: 'width', min: 100, max: 1000 }, { key: 'height', min: 100, max: 1000 }],
      options: [
        { id: 1, name: 'สี', required: true, choices: [
          { id: 1, label: 'ฟ้า', add: 0, per_basis: true },
          { id: 2, label: 'เขียว', add: 0, per_basis: true },
          { id: 3, label: 'ขาว', add: 10, per_basis: true },
        ] },
        { id: 2, name: 'ตอกตาไก่', required: false, choices: [{ id: 1, label: 'ตอกรอบผืน', add: 80, per_basis: false }] },
      ],
      lead_days: 1,
    }),
  )

  // Opening stock (units) per branch; 0 = sold out there.
  const OPENING_STOCK: Record<number, number[]> = {
    // product id →  1    2    3   4      5    6   7   8   9  10   11  12 13  14  15  16  17  18
    1: [120, 80, 15, 5000, 200, 0, 60, 24, 18, 150, 400, 30, 12, 90, 25, 20, 35, 6],
    2: [60, 40, 0, 2500, 90, 45, 30, 8, 6, 70, 200, 12, 0, 40, 10, 8, 15, 0],
  }
  const stock: MockStock[] = Object.entries(OPENING_STOCK).flatMap(([branchId, quantities]) =>
    quantities.map((quantity, index) => ({ branch_id: Number(branchId), product_id: index + 1, quantity, low_stock_at: lowAt(Number(branchId), index + 1) })))

  const item = (productId: number, quantity: number): OrderItem => {
    const p = baseProducts.find(x => x.id === productId)!
    return { product_id: p.id, sku: p.sku, name: p.name, unit: p.unit, unit_price: p.price, quantity, line_total: p.price * quantity }
  }
  const order1Items = [item(1, 20), item(5, 10), item(7, 2)]
  const order2Items = [item(8, 2), item(9, 1), item(14, 6)]
  const sum = (items: OrderItem[]) => items.reduce((s, i) => s + i.line_total, 0)
  const order2Zone = zoneFor(1, 'ต.บ้านผือ')
  const order2Fee = deliveryFeeFor(legacyDeliveryOf(1), sum(order2Items), 'delivery', order2Zone.id)

  // ── Demo orders: 4 in every status (32 in all, with the two above) ──
  // One of each status belongs to the demo customer, so their "My orders"
  // shows every stage; the rest go to the fictional customers below.
  const STAFF_NAME = 'ผู้ดูแลระบบ ส.ปราณี'
  const people: Record<number, { name: string, tel: string, address: string }> = {
    1: { name: 'สมชาย ใจดี', tel: '0812345678', address: 'บ้านเลขที่ 1 หมู่ 1 ต.บ้านผือ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    10: { name: 'วิภา ศรีสุข', tel: '0898765432', address: '25/3 หมู่ 4 ต.หนองแวง อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    11: { name: 'ประเสริฐ มั่นคง', tel: '0861112233', address: '88 หมู่ 7 ต.หนองนกเขียน อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    12: { name: 'อนงค์ แก้วมณี', tel: '0954445566', address: '102 หมู่ 2 ต.บ้านค้อ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    13: { name: 'ธนพล ก่อสร้างดี', tel: '0823334455', address: '9 หมู่ 3 ต.บ้านพลับ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    14: { name: 'มาลี ทองดี', tel: '0837778899', address: '41 หมู่ 5 ต.เขือน้ำ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    15: { name: 'สุรชัย พานิช', tel: '0845556677', address: '17 หมู่ 8 ต.คำบง อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    16: { name: 'กาญจนา รุ่งเรือง', tel: '0871231234', address: '63 หมู่ 1 ต.หนองนกเขียน อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    17: { name: 'บุญมี สายทอง', tel: '0889990011', address: '5 หมู่ 6 ต.จำปาโมง อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    19: { name: 'ชัยวัฒน์ ใจงาม', tel: '0912223344', address: '120 หมู่ 9 ต.หนองนกเขียน อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
  }
  const baskets = [
    [item(1, 10), item(4, 500)],
    [item(13, 1), item(14, 4), item(15, 1)],
    [item(10, 6), item(11, 12), item(12, 2)],
    [item(16, 1), item(17, 1)],
    [item(5, 20), item(6, 10), item(7, 3)],
    [item(8, 1), item(9, 1)],
    [item(2, 8)],
    [item(18, 1), item(14, 10)],
    [item(3, 2), item(1, 15)],
    [item(11, 30), item(10, 4)],
  ]
  const shipments: Omit<OrderShipment, 'shipped_at'>[] = [
    { method: 'store', driver_name: 'รถกระบะคันที่ 1 · สมพงษ์', carrier: null, carrier_name: null, tracking_number: null },
    { method: 'courier', driver_name: null, carrier: 'flash', carrier_name: null, tracking_number: 'TH4701829365' },
    { method: 'courier', driver_name: null, carrier: 'kex', carrier_name: null, tracking_number: 'KEX0098123476' },
    { method: 'courier', driver_name: null, carrier: 'thailand_post', carrier_name: null, tracking_number: 'EF582917364TH' },
  ]
  const PLAN: { status: OrderStatus, count: number, ageHours: number[], demoCustomer: boolean }[] = [
    { status: 'pending_review', count: 4, ageHours: [1, 3, 5, 7], demoCustomer: true },
    { status: 'payment_rejected', count: 4, ageHours: [10, 18, 26, 34], demoCustomer: true },
    { status: 'confirmed', count: 4, ageHours: [4, 6, 9, 12], demoCustomer: true },
    { status: 'preparing', count: 3, ageHours: [8, 14, 22], demoCustomer: false }, // + seed order 2
    { status: 'ready_for_pickup', count: 4, ageHours: [20, 26, 32, 44], demoCustomer: true },
    { status: 'out_for_delivery', count: 4, ageHours: [6, 12, 18, 30], demoCustomer: true },
    { status: 'completed', count: 3, ageHours: [72, 120, 216], demoCustomer: false }, // + seed order 1
    { status: 'cancelled', count: 4, ageHours: [48, 96, 168, 240], demoCustomer: true },
    // Last, so the orders above keep their numbers: placed without a slip.
    { status: 'awaiting_payment', count: 3, ageHours: [2, 9, 30], demoCustomer: true },
    // Special orders over a branch's limits, waiting for the shop to approve.
    { status: 'pending_approval', count: 3, ageHours: [1, 5, 14], demoCustomer: true },
  ]
  // Their baskets are big on purpose: the first two trip both limits, the
  // third only the quantity one.
  const APPROVAL_BASKETS: OrderItem[][] = [
    [item(1, 150)],
    [item(1, 140), item(2, 40)],
    [item(1, 120), item(2, 10)],
  ]
  const pathTo = (status: OrderStatus, fulfillment: FulfillmentMethod, k: number): OrderStatus[] => {
    const handOver: OrderStatus = fulfillment === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup'
    switch (status) {
      case 'pending_approval': return ['pending_approval']
      case 'awaiting_payment': return ['awaiting_payment']
      case 'pending_review': return ['pending_review']
      case 'payment_rejected': return ['pending_review', 'payment_rejected']
      case 'confirmed': return ['pending_review', 'confirmed']
      case 'preparing': return ['pending_review', 'confirmed', 'preparing']
      case 'ready_for_pickup': return ['pending_review', 'confirmed', 'preparing', 'ready_for_pickup']
      case 'out_for_delivery': return ['pending_review', 'confirmed', 'preparing', 'out_for_delivery']
      case 'completed': return ['pending_review', 'confirmed', 'preparing', handOver, 'completed']
      case 'cancelled': return k % 2 === 0 ? ['pending_review', 'cancelled'] : ['pending_review', 'confirmed', 'cancelled']
    }
  }
  const generatedOrders: MockOrder[] = []
  let nextId = 3
  let n = 0
  for (const plan of PLAN) {
    for (let k = 0; k < plan.count; k++, n++) {
      const customerId = plan.demoCustomer && k === 0 ? 1 : [10, 11, 12][(n + k) % 3]!
      const person = people[customerId]!
      const fulfillment: FulfillmentMethod = plan.status === 'ready_for_pickup'
        ? 'pickup'
        : plan.status === 'out_for_delivery' ? 'delivery' : (k % 2 === 0 ? 'delivery' : 'pickup')
      const branchId = (n % 2) + 1
      const items = plan.status === 'pending_approval' ? APPROVAL_BASKETS[k]! : baskets[n % baskets.length]!
      const subtotal = sum(items)
      const zone = zoneFor(branchId, person.address)
      const deliveryFee = deliveryFeeFor(legacyDeliveryOf(branchId), subtotal, fulfillment, zone.id)
      const total = subtotal + deliveryFee
      const wantsTaxInvoice = k === 1
      const path = pathTo(plan.status, fulfillment, k)
      const age = plan.ageHours[k]!
      // Steps spread over the order's age, the last one at least 30 min ago.
      const gap = Math.min(3, (age - 0.5) / Math.max(1, path.length - 1))
      const at = (i: number) => hoursAgo(age - i * gap)
      const customerCancelled = plan.status === 'cancelled' && k % 2 === 0
      const history = path.map((status, i) => ({
        status,
        note: status === 'payment_rejected'
          ? 'ยอดเงินในสลิปไม่ตรงกับยอดคำสั่งซื้อ (ขาด ฿100.00) กรุณาแนบสลิปใหม่'
          : status === 'cancelled'
            ? (customerCancelled ? 'สั่งผิดรายการ จะสั่งใหม่ค่ะ' : 'สินค้าหมดสต็อก ติดต่อลูกค้าและคืนเงินแล้ว')
            : '',
        created_at: at(i),
        created_by_name: i === 0 || (status === 'cancelled' && customerCancelled) ? person.name : STAFF_NAME,
      }))
      const shipped = path.includes('out_for_delivery')
      const shippedAt = history.find(h => h.status === 'out_for_delivery')?.created_at
      generatedOrders.push({
        id: nextId,
        number: `SP-DEMO-${String(nextId).padStart(4, '0')}`,
        branch_id: branchId,
        branch_name: branchId === 1 ? 'สาขาบ้านพลับ' : 'สาขาหนองนกเขียน',
        customer_id: customerId,
        price_tier: 'general', // repriced below for contractors
        contact_name: person.name,
        contact_tel: person.tel,
        fulfillment,
        delivery_address: fulfillment === 'delivery' ? person.address : null,
        delivery_zone: fulfillment === 'delivery' ? zone.name : null,
        preferred_date: null,
        note: k === 2 ? 'โทรหาก่อนเข้ารับ/ส่งของครับ' : '',
        items,
        subtotal,
        distance_km: null,
        delivery_fee: deliveryFee,
        total,
        tax_invoice: wantsTaxInvoice ? { ...SAMPLE_TAX_INVOICE } : null,
        // A rejected payment's slip is short by ฿100, matching the reason.
        slip: plan.status === 'awaiting_payment' || plan.status === 'pending_approval' ? null : { url: placeholderSlip(plan.status === 'payment_rejected' ? total - 100 : total), file_name: 'slip.png', uploaded_at: at(0) },
        earlier_slips: [],
        // The rejection says the slip was ฿100 short: that is what is left to pay.
        amount_due: plan.status === 'payment_rejected' ? 100 : null,
        shipment: shipped && shippedAt ? { ...shipments[n % shipments.length]!, shipped_at: shippedAt } : null,
        status: plan.status,
        approval: plan.status === 'pending_approval' ? { reasons: approvalReasons(DEMO_APPROVAL, { total, items }), min_total: DEMO_APPROVAL.min_total, min_quantity: DEMO_APPROVAL.min_quantity, rules: [] } : null,
        status_history: history,
        created_at: at(0),
        updated_at: history.at(-1)!.created_at,
      })
      nextId++
    }
  }

  // ── Sales history: 120 days of finished orders, so the dashboard has a
  // trend and the customer report has buyers of every kind. Deterministic
  // (fixed-seed random), so tests are stable.
  let rnd = 20261204
  const random = () => {
    rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0
    return rnd / 2 ** 32
  }
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]!
  // Who buys when (days ago, inclusive), where (null = either branch) and
  // how big their baskets are — one of each customer segment.
  // `min` / `max`: at least / at most this many orders, so a profile stays in
  // its segment whatever the random draw (3 keeps the new buyer short of the 4
  // that make a regular; the occasional buyer always has one).
  const BUYERS: { id: number, weight: number, from: number, to: number, branch: number | null, scale: number, min?: number, max?: number }[] = [
    { id: 10, weight: 3, from: 60, to: 1, branch: null, scale: 1 }, // regular
    { id: 11, weight: 3, from: 120, to: 1, branch: 2, scale: 2 }, // contractor, big spender
    { id: 12, weight: 2, from: 60, to: 1, branch: null, scale: 1 },
    { id: 13, weight: 3, from: 110, to: 2, branch: 1, scale: 3 }, // contractor, biggest spender
    { id: 14, weight: 3, from: 115, to: 55, branch: 1, scale: 1 }, // used to buy, stopped (at risk)
    { id: 15, weight: 3, from: 120, to: 96, branch: null, scale: 1 }, // gone quiet (lapsed)
    { id: 16, weight: 4, from: 16, to: 1, branch: 2, scale: 1, max: 3 }, // new this month
    { id: 17, weight: 1, from: 40, to: 34, branch: 1, scale: 1, min: 1, max: 2 }, // now and then
    { id: 19, weight: 4, from: 60, to: 1, branch: 2, scale: 1 }, // frequent, small baskets
  ]
  const historyOrders: MockOrder[] = []
  for (let day = 120; day >= 1; day--) {
    const date = new Date()
    date.setDate(date.getDate() - day)
    const weekday = isoWeekday(date)
    const ymd = `${String(date.getFullYear()).slice(2)}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`
    // Busier mid-week; Sunday only หนองนกเขียน is open.
    // Busier mid-week; quieter before the last two months.
    const busy = weekday === 7 ? Math.floor(random() * 2) : 1 + Math.floor(random() * (weekday <= 3 ? 4 : 3))
    const count = day > 60 ? Math.min(busy, 2) : busy
    const buyers = BUYERS.filter(b => day <= b.from && day >= b.to && !(weekday === 7 && b.branch === 1))
    const ordersOf = (b: typeof BUYERS[number]) => historyOrders.filter(o => o.customer_id === b.id).length
    const underMax = (b: typeof BUYERS[number]) => !b.max || ordersOf(b) < b.max
    const due = buyers.find(b => b.min && ordersOf(b) < b.min)
    for (let seq = 1; seq <= Math.max(count, due ? 1 : 0); seq++) {
      const open = buyers.filter(underMax)
      if (!open.length) break
      let roll = random() * open.reduce((t, b) => t + b.weight, 0)
      const buyer = (seq === 1 && due) || (open.find(b => (roll -= b.weight) < 0) ?? open.at(-1)!)
      const branchId = weekday === 7 ? 2 : (buyer.branch ?? (random() < 0.62 ? 1 : 2))
      const customerId = buyer.id
      const person = people[customerId]!
      const fulfillment: FulfillmentMethod = random() < 0.45 ? 'delivery' : 'pickup'
      const scale = (random() < 0.25 ? 2 : 1) * buyer.scale
      const items = pick(baskets).map(i => item(i.product_id, i.quantity * scale))
      const subtotal = sum(items)
      const zone = zoneFor(branchId, person.address)
      const deliveryFee = deliveryFeeFor(legacyDeliveryOf(branchId), subtotal, fulfillment, zone.id)
      const total = subtotal + deliveryFee
      const placed = new Date(date)
      placed.setHours(8 + Math.floor(random() * 8), Math.floor(random() * 60), 0, 0)
      const at = (hours: number) => new Date(placed.getTime() + hours * 3_600_000).toISOString()
      const cancelled = random() < 0.08 && buyer !== due
      const handOver: OrderStatus = fulfillment === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup'
      const path: OrderStatus[] = cancelled ? ['pending_review', 'cancelled'] : ['pending_review', 'confirmed', 'preparing', handOver, 'completed']
      const history = path.map((status, i) => ({
        status,
        note: status === 'cancelled' ? 'สั่งผิดรายการ จะสั่งใหม่ค่ะ' : '',
        created_at: at(i * 1.5),
        created_by_name: i === 0 || status === 'cancelled' ? person.name : STAFF_NAME,
      }))
      const shippedAt = history.find(h => h.status === 'out_for_delivery')?.created_at
      historyOrders.push({
        id: nextId,
        number: `SP${ymd}-${String(seq).padStart(4, '0')}`,
        branch_id: branchId,
        branch_name: branchId === 1 ? 'สาขาบ้านพลับ' : 'สาขาหนองนกเขียน',
        customer_id: customerId,
        price_tier: 'general', // repriced below for contractors
        contact_name: person.name,
        contact_tel: person.tel,
        fulfillment,
        delivery_address: fulfillment === 'delivery' ? person.address : null,
        delivery_zone: fulfillment === 'delivery' ? zone.name : null,
        preferred_date: null,
        note: '',
        items,
        subtotal,
        distance_km: null,
        delivery_fee: deliveryFee,
        total,
        tax_invoice: random() < 0.15 ? { ...SAMPLE_TAX_INVOICE } : null,
        slip: { url: placeholderSlip(total), file_name: 'slip.png', uploaded_at: at(0) },
        earlier_slips: [],
        amount_due: null,
        shipment: shippedAt ? { ...pick(shipments), shipped_at: shippedAt } : null,
        status: path.at(-1)!,
        approval: null,
        status_history: history,
        created_at: at(0),
        updated_at: history.at(-1)!.created_at,
      })
      nextId++
    }
  }

  const data: MockDb = {
    version: VERSION,
    users: [
      { id: 1, first_name: 'สมชาย', last_name: 'ใจดี', tel: '0812345678', email: 'customer@spranee.demo', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(30) },
      // Admin: every branch, plus catalog, branches and staff accounts.
      { id: 2, first_name: 'ผู้ดูแลระบบ', last_name: 'ส.ปราณี', tel: '0420000000', email: 'admin@spranee.demo', password: 'demo1234', role: 'Admin', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(30) },
      // Staff working at สาขาบ้านพลับ only.
      { id: 3, first_name: 'สมศรี', last_name: 'ขยันดี', tel: '0811234567', email: 'bpl@spranee.demo', password: 'demo1234', role: 'Staff', branch_ids: [1], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(28) },
      // Other (fictional) customers, so the staff order list has some variety.
      { id: 10, first_name: 'วิภา', last_name: 'ศรีสุข', tel: '0898765432', email: 'wipa@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(70) },
      { id: 11, first_name: 'ประเสริฐ', last_name: 'มั่นคง', tel: '0861112233', email: 'prasert@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'contractor', created_at: daysAgo(125),
        // The finished example for the guide's regular branch and LINE flows (the demo customer starts with neither).
        preferred_branch_id: 2, line_user_id: 'U-demo-prasert', line: { display_name: 'ประเสริฐ (ช่าง)', picture_url: null, linked_at: daysAgo(60) } },
      { id: 12, first_name: 'อนงค์', last_name: 'แก้วมณี', tel: '0954445566', email: 'anong@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(70) },
      // More (fictional) customers, one of each buying pattern for the customer report.
      { id: 13, first_name: 'ธนพล', last_name: 'ก่อสร้างดี', tel: '0823334455', email: 'thanaphon@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'contractor', created_at: daysAgo(115) },
      { id: 14, first_name: 'มาลี', last_name: 'ทองดี', tel: '0837778899', email: 'malee@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(118) },
      { id: 15, first_name: 'สุรชัย', last_name: 'พานิช', tel: '0845556677', email: 'surachai@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(125) },
      { id: 16, first_name: 'กาญจนา', last_name: 'รุ่งเรือง', tel: '0871231234', email: 'kanjana@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(17) },
      { id: 17, first_name: 'บุญมี', last_name: 'สายทอง', tel: '0889990011', email: 'boonmee@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(45) },
      { id: 18, first_name: 'รัตนา', last_name: 'ศรีวงศ์', tel: '0934445566', email: 'rattana@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(6) },
      { id: 19, first_name: 'ชัยวัฒน์', last_name: 'ใจงาม', tel: '0912223344', email: 'chaiwat@example.com', password: 'demo1234', role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: daysAgo(62) },
    ],
    branches: [
      {
        id: 1, code: 'BPL', name: 'สาขาบ้านพลับ', address: 'ที่อยู่ตัวอย่าง (สาขาบ้านพลับ)', tel: '042-000-000', opening_hours: bplHours(), map_url: null, is_active: true,
        delivery: BPL_DELIVERY,
        approval: { ...DEMO_APPROVAL },
        payment: { bank_name: 'ธนาคารตัวอย่าง (Demo Bank)', account_name: 'หจก. ส.ปราณี สาขาบ้านพลับ (ตัวอย่าง)', account_number: '000-0-00000-1', promptpay_id: '0-0000-00000-00-1' },
        payment_accounts: [
          { id: 1, bank_name: 'ธนาคารตัวอย่าง (Demo Bank)', account_name: 'หจก. ส.ปราณี สาขาบ้านพลับ (ตัวอย่าง)', account_number: '000-0-00000-1', promptpay_id: '0-0000-00000-00-1', is_active: true },
          { id: 2, bank_name: 'ธนาคารตัวอย่าง 2 (Demo Bank 2)', account_name: 'ส.ปราณี การค้า (ตัวอย่าง)', account_number: '000-0-00000-9', promptpay_id: null, is_active: false },
        ],
      },
      {
        id: 2, code: 'NNK', name: 'สาขาหนองนกเขียน', address: 'ที่อยู่ตัวอย่าง (สาขาหนองนกเขียน)', tel: '042-000-001', opening_hours: defaultOpeningHours(), map_url: null, is_active: true,
        delivery: NNK_DELIVERY,
        approval: { ...DEMO_APPROVAL },
        payment: { bank_name: 'ธนาคารตัวอย่าง (Demo Bank)', account_name: 'หจก. ส.ปราณี สาขาหนองนกเขียน (ตัวอย่าง)', account_number: '000-0-00000-2', promptpay_id: null },
        payment_accounts: [
          { id: 1, bank_name: 'ธนาคารตัวอย่าง (Demo Bank)', account_name: 'หจก. ส.ปราณี สาขาหนองนกเขียน (ตัวอย่าง)', account_number: '000-0-00000-2', promptpay_id: null, is_active: true },
        ],
      },
    ],
    categories: [
      { id: 1, name: 'ปูน อิฐ ทราย', icon: 'material-symbols:foundation' },
      { id: 2, name: 'เหล็กและโครงสร้าง', icon: 'material-symbols:construction' },
      { id: 3, name: 'สีและเคมีภัณฑ์', icon: 'material-symbols:format-paint-outline' },
      { id: 4, name: 'ประปา', icon: 'material-symbols:plumbing' },
      { id: 5, name: 'ไฟฟ้า', icon: 'material-symbols:electrical-services' },
      { id: 6, name: 'เครื่องมือช่าง', icon: 'material-symbols:handyman-outline' },
      { id: 7, name: 'สินค้าสั่งผลิต', icon: 'material-symbols:design-services-outline' },
    ],
    products,
    stock,
    orders: [
      {
        id: 1, number: 'SP-DEMO-0001', branch_id: 1, branch_name: 'สาขาบ้านพลับ', customer_id: 1, price_tier: 'general',
        contact_name: 'สมชาย ใจดี', contact_tel: '0812345678', fulfillment: 'pickup', delivery_address: null, delivery_zone: null, preferred_date: null, note: '',
        items: order1Items, subtotal: sum(order1Items), distance_km: null, delivery_fee: 0, total: sum(order1Items), tax_invoice: null,
        slip: { url: placeholderSlip(sum(order1Items)), file_name: 'slip.png', uploaded_at: daysAgo(6, 9) },
        earlier_slips: [],
        amount_due: null,
        shipment: null,
        status: 'completed',
        approval: null,
        status_history: [
          { status: 'pending_review', note: '', created_at: daysAgo(6, 9), created_by_name: 'สมชาย ใจดี' },
          { status: 'confirmed', note: '', created_at: daysAgo(6, 10), created_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
          { status: 'preparing', note: '', created_at: daysAgo(6, 11), created_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
          { status: 'ready_for_pickup', note: '', created_at: daysAgo(6, 14), created_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
          { status: 'completed', note: '', created_at: daysAgo(5, 9), created_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
        ],
        created_at: daysAgo(6, 9), updated_at: daysAgo(5, 9),
      },
      {
        id: 2, number: 'SP-DEMO-0002', branch_id: 1, branch_name: 'สาขาบ้านพลับ', customer_id: 1, price_tier: 'general',
        contact_name: 'สมชาย ใจดี', contact_tel: '0812345678', fulfillment: 'delivery', delivery_address: 'บ้านเลขที่ 1 หมู่ 1 ต.บ้านผือ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)', delivery_zone: order2Zone.name, preferred_date: null, note: 'โทรก่อนส่ง',
        items: order2Items, subtotal: sum(order2Items), distance_km: null, delivery_fee: order2Fee, total: sum(order2Items) + order2Fee, tax_invoice: null,
        slip: { url: placeholderSlip(sum(order2Items) + order2Fee), file_name: 'slip.png', uploaded_at: daysAgo(1, 9) },
        earlier_slips: [],
        amount_due: null,
        shipment: null,
        status: 'preparing',
        approval: null,
        status_history: [
          { status: 'pending_review', note: '', created_at: daysAgo(1, 9), created_by_name: 'สมชาย ใจดี' },
          { status: 'confirmed', note: '', created_at: daysAgo(1, 10), created_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
          { status: 'preparing', note: '', created_at: daysAgo(1, 13), created_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
        ],
        created_at: daysAgo(1, 9), updated_at: daysAgo(1, 13),
      },
      ...generatedOrders,
      ...historyOrders,
    ],
    stock_movements: [],
    notifications: [],
    order_notes: [
      { order_id: 2, body: 'ลูกค้าประจำ ให้ส่งของที่ประตูหลังบ้าน โทรก่อนถึง 10 นาที', updated_at: daysAgo(1, 10), updated_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
    ],
    customer_notes: [
      { customer_id: 1, body: 'ลูกค้าประจำ สั่งงานซ่อมบ้านทุกเดือน ขอใบกำกับภาษีในนามบริษัทบ่อย', updated_at: daysAgo(3, 15), updated_by_name: 'ผู้ดูแลระบบ ส.ปราณี' },
    ],
    segments: [
      { id: 1, name: 'ลูกค้าประจำ', description: 'สั่งซื้อสม่ำเสมอ ให้ราคาและการดูแลพิเศษ' },
      { id: 2, name: 'ผู้รับเหมาโครงการ', description: 'ซื้อของให้ไซต์งานก่อสร้าง ออกใบกำกับภาษีเป็นงวด' },
      { id: 3, name: 'ต้องติดตาม', description: 'เคยซื้อแต่เงียบไป โทรหรือส่งโปรโมชั่นให้' },
    ],
    customer_segments: { 1: [1], 10: [1], 11: [1, 2], 13: [2], 14: [3], 15: [3] },
    vehicle_types: seedVehicleTypes(),
    trips: [],
    order_comments: [
      { id: 1, order_id: 2, body: 'หลอดไฟ LED เหลือในคลังแค่ 6 หลอด กันไว้ให้ออเดอร์นี้แล้ว', created_at: daysAgo(1, 13), author_id: 3, author_name: 'สมศรี ขยันดี' },
      { id: 2, order_id: 2, body: 'รับทราบ รอบส่งบ่ายนี้รถคันที่ 2 ครับ', created_at: daysAgo(1, 14), author_id: 2, author_name: 'ผู้ดูแลระบบ ส.ปราณี' },
    ],
  }

  // ── Demo delivery trips, so /trips and the customer's order page have something to show ──
  data.trips = buildDemoTrips(data.orders)

  // ── Contractor accounts' orders are charged contractor prices ──
  const contractors = new Set(data.users.filter(u => u.price_tier === 'contractor').map(u => u.id))
  for (const o of data.orders) {
    o.price_tier = contractors.has(o.customer_id) ? 'contractor' : 'general'
    if (o.price_tier === 'general') continue
    for (const i of o.items) {
      const p = products.find(x => x.id === i.product_id)!
      i.unit_price = p.contractor_price ?? p.price
      i.line_total = Math.round(i.unit_price * i.quantity * 100) / 100
    }
    o.subtotal = Math.round(o.items.reduce((t, i) => t + i.line_total, 0) * 100) / 100
    o.total = Math.round((o.subtotal + o.delivery_fee) * 100) / 100
  }

  // ── Stock history that adds up ──
  // OPENING_STOCK is what's on hand *now*, after the orders above took
  // theirs. So the history opens before the first order with now + held, then replays
  // every order (−) and cancellation (+) in time order.
  const events = data.orders.flatMap((o) => {
    const placed = o.items.map(i => ({ at: o.created_at, branch_id: o.branch_id, product_id: i.product_id, change: -i.quantity, reason: 'order' as const, order: o, by: o.contact_name }))
    const cancel = o.status_history.find(h => h.status === 'cancelled')
    const returned = cancel ? o.items.map(i => ({ at: cancel.created_at, branch_id: o.branch_id, product_id: i.product_id, change: i.quantity, reason: 'cancel' as const, order: o, by: cancel.created_by_name })) : []
    return [...placed, ...returned]
  }).sort((a, b) => a.at.localeCompare(b.at))
  const key = (b: number, p: number) => `${b}:${p}`
  const running = new Map<string, number>()
  for (const row of data.stock) {
    const net = events.filter(e => e.branch_id === row.branch_id && e.product_id === row.product_id).reduce((t, e) => t + e.change, 0)
    const opening = row.quantity - net
    running.set(key(row.branch_id, row.product_id), opening)
    data.stock_movements.push({
      id: data.stock_movements.length + 1, product_id: row.product_id, branch_id: row.branch_id, change: opening, quantity_after: opening,
      reason: 'opening', note: '', order_id: null, order_number: null, created_at: daysAgo(122, 8), by_name: 'ระบบ',
    })
  }
  for (const e of events) {
    const after = (running.get(key(e.branch_id, e.product_id)) ?? 0) + e.change
    running.set(key(e.branch_id, e.product_id), after)
    data.stock_movements.push({
      id: data.stock_movements.length + 1, product_id: e.product_id, branch_id: e.branch_id, change: e.change, quantity_after: after,
      reason: e.reason, note: '', order_id: e.order.id, order_number: e.order.number, created_at: e.at, by_name: e.by,
    })
  }

  // ── Customer notifications: one per staff update on their orders ──
  for (const o of data.orders) {
    for (const h of o.status_history.slice(1)) {
      if (h.created_by_name === o.contact_name) continue
      data.notifications.push({
        id: data.notifications.length + 1, user_id: o.customer_id, order_id: o.id, order_number: o.number,
        status: h.status, note: h.note, created_at: h.created_at,
        // The last day's updates are still unread.
        read_at: Date.now() - new Date(h.created_at).getTime() > 24 * 3_600_000 ? h.created_at : null,
      })
    }
  }
  return data
}

let cache: MockDb | null = null

export const db = (): MockDb => {
  if (cache) return cache
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as MockDb | null
    cache = stored?.version === VERSION ? stored : seed()
    // Data saved before the staff order workspace existed.
    cache.order_notes ??= []
    cache.order_comments ??= []
    cache.stock_movements ??= []
    cache.notifications ??= []
    cache.customer_notes ??= []
    cache.segments ??= []
    cache.customer_segments ??= {}
    // Data saved before delivery trips: the seed's vehicles, no trips, and
    // sizes for the seeded items.
    cache.vehicle_types ??= seedVehicleTypes()
    cache.trips ??= []
    // Data saved before trips had hours: a limit-free type and two-hour trips.
    for (const v of cache.vehicle_types) v.hours_per_day ??= null
    for (const t of cache.trips) t.hours ??= 2
    for (const p of cache.products) {
      if (p.weight_kg === undefined) Object.assign(p, itemSize(p.id), p.id > 18 ? { weight_kg: null, length_cm: null, width_cm: null, height_cm: null } : {})
    }
    for (const o of cache.orders) o.shipment ??= null
    // Data saved before branches could be closed: they were all open.
    for (const b of cache.branches) {
      b.is_active ??= true
      // Data saved before a branch could have several promotions: one `promotion`.
      const legacyDelivery = b.delivery as BranchDelivery & { promotion?: Omit<DeliveryPromotion, 'id'> | null }
      if (legacyDelivery && !Array.isArray(legacyDelivery.promotions)) {
        legacyDelivery.promotions = legacyDelivery.promotion ? [{ id: 1, ...legacyDelivery.promotion }] : []
        delete legacyDelivery.promotion
      }
      for (const p of b.delivery?.promotions ?? []) p.excluded_product_ids ??= []
      if (b.approval) b.approval.item_rules ??= []
      // Data saved before per-day hours: start from the seed's week.
      // …and before multiple breaks: one break_start/break_end pair per day.
      for (const d of b.opening_hours ?? []) {
        const legacy = d as BranchDayHours & { break_start?: string | null, break_end?: string | null }
        if (!Array.isArray(legacy.breaks)) {
          legacy.breaks = legacy.break_start && legacy.break_end ? [{ start: legacy.break_start, end: legacy.break_end }] : []
          delete legacy.break_start
          delete legacy.break_end
        }
      }
      if (!Array.isArray(b.opening_hours)) {
        b.opening_hours = b.id === 1 ? bplHours() : defaultOpeningHours()
        delete (b as { open_hours?: string }).open_hours
      }
    }
  } catch {
    cache = seed()
  }
  return cache
}

export const save = () => {
  if (!cache) return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    // Quota exceeded (many large slips) — keep working in memory.
  }
}

export const resetDemoData = () => {
  localStorage.removeItem(STORAGE_KEY)
  cache = null
}
