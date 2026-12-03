import { WEEK_DAYS, defaultOpeningHours, openingDay } from '~/composables/utils/useOpeningHours'
// In-browser demo database for the mock API (mocks/adapter.ts). Persisted to
// localStorage so orders survive a reload; resetDemoData() restores the seed.
// ALL DATA HERE IS FICTIONAL DEMO DATA — bank details, people and prices are
// placeholders, not S-Pranee's real ones.

export interface MockUser extends Omit<User, 'latest_login' | 'created_at' | 'updated_at'> {
  password: string
  created_at: string
}

// Units available to sell per product per branch. Placing an order takes
// its quantities; cancelling it gives them back.
export interface MockStock {
  branch_id: number
  product_id: number
  quantity: number
}

export type MockProduct = Omit<Product, 'in_stock' | 'stock'> & {
  is_active: boolean
  created_at: string
  updated_at: string
}

// Orders are stored the way the API sends them: dates as ISO strings.
export type MockOrder = Omit<Order, 'created_at' | 'updated_at' | 'slip' | 'status_history'> & {
  created_at: string
  updated_at: string
  slip: { url: string, file_name: string, uploaded_at: string } | null
  status_history: { status: OrderStatus, note: string, created_at: string, created_by_name: string }[]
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
}

const STORAGE_KEY = 'spranee-demo-db'
const VERSION = 4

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
<text x="180" y="330" font-family="sans-serif" font-size="14" fill="#F07F3C" text-anchor="middle">Sample image — not a real payment</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

// Mon–Sat 07:30–17:30 with a lunch break; closed Sunday.
const bplHours = (): BranchDayHours[] => WEEK_DAYS.map(day => openingDay(day, day === 7
  ? { is_open: false }
  : { open: '07:30', close: '17:30', breaks: [{ start: '10:00', end: '10:15' }, { start: '12:00', end: '13:00' }] }))

const seed = (): MockDb => {
  const baseProducts: Omit<MockProduct, 'is_active' | 'created_at' | 'updated_at'>[] = [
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
  const products: MockProduct[] = baseProducts.map(p => ({ ...p, is_active: true, created_at: daysAgo(60), updated_at: daysAgo(60) }))

  // Opening stock (units) per branch; 0 = sold out there.
  const OPENING_STOCK: Record<number, number[]> = {
    // product id →  1    2    3   4      5    6   7   8   9  10   11  12 13  14  15  16  17  18
    1: [120, 80, 15, 5000, 200, 0, 60, 24, 18, 150, 400, 30, 12, 90, 25, 20, 35, 6],
    2: [60, 40, 0, 2500, 90, 45, 30, 8, 6, 70, 200, 12, 0, 40, 10, 8, 15, 0],
  }
  const stock: MockStock[] = Object.entries(OPENING_STOCK).flatMap(([branchId, quantities]) =>
    quantities.map((quantity, index) => ({ branch_id: Number(branchId), product_id: index + 1, quantity })))

  const item = (productId: number, quantity: number): OrderItem => {
    const p = baseProducts.find(x => x.id === productId)!
    return { product_id: p.id, sku: p.sku, name: p.name, unit: p.unit, unit_price: p.price, quantity, line_total: p.price * quantity }
  }
  const order1Items = [item(1, 20), item(5, 10), item(7, 2)]
  const order2Items = [item(8, 2), item(9, 1), item(14, 6)]
  const sum = (items: OrderItem[]) => items.reduce((s, i) => s + i.line_total, 0)

  // ── Demo orders: 4 in every status (32 in all, with the two above) ──
  // One of each status belongs to the demo customer, so their "My orders"
  // shows every stage; the rest go to the fictional customers below.
  const STAFF_NAME = 'พนักงาน ส.ปราณี'
  const people: Record<number, { name: string, tel: string, address: string }> = {
    1: { name: 'สมชาย ใจดี', tel: '0812345678', address: 'บ้านเลขที่ 1 หมู่ 1 ต.บ้านผือ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    10: { name: 'วิภา ศรีสุข', tel: '0898765432', address: '25/3 หมู่ 4 ต.หนองแวง อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    11: { name: 'ประเสริฐ มั่นคง', tel: '0861112233', address: '88 หมู่ 7 ต.หนองนกเขียน อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
    12: { name: 'อนงค์ แก้วมณี', tel: '0954445566', address: '102 หมู่ 2 ต.บ้านค้อ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)' },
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
  ]
  const pathTo = (status: OrderStatus, fulfillment: FulfillmentMethod, k: number): OrderStatus[] => {
    const handOver: OrderStatus = fulfillment === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup'
    switch (status) {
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
      const items = baskets[n % baskets.length]!
      const total = sum(items)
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
        contact_name: person.name,
        contact_tel: person.tel,
        fulfillment,
        delivery_address: fulfillment === 'delivery' ? person.address : null,
        preferred_date: null,
        note: k === 1 ? 'ขอใบกำกับภาษีด้วยครับ' : '',
        items,
        total,
        // A rejected payment's slip is short by ฿100, matching the reason.
        slip: { url: placeholderSlip(plan.status === 'payment_rejected' ? total - 100 : total), file_name: 'slip.png', uploaded_at: at(0) },
        shipment: shipped && shippedAt ? { ...shipments[n % shipments.length]!, shipped_at: shippedAt } : null,
        status: plan.status,
        status_history: history,
        created_at: at(0),
        updated_at: history.at(-1)!.created_at,
      })
      nextId++
    }
  }

  return {
    version: VERSION,
    users: [
      { id: 1, first_name: 'สมชาย', last_name: 'ใจดี', tel: '0812345678', email: 'customer@spranee.demo', password: 'demo1234', role: 'Customer', is_active: true, must_change_password: false, created_at: daysAgo(30) },
      { id: 2, first_name: 'พนักงาน', last_name: 'ส.ปราณี', tel: '0420000000', email: 'staff@spranee.demo', password: 'demo1234', role: 'Staff', is_active: true, must_change_password: false, created_at: daysAgo(30) },
      // Other (fictional) customers, so the staff order list has some variety.
      { id: 10, first_name: 'วิภา', last_name: 'ศรีสุข', tel: '0898765432', email: 'wipa@example.com', password: 'demo1234', role: 'Customer', is_active: true, must_change_password: false, created_at: daysAgo(25) },
      { id: 11, first_name: 'ประเสริฐ', last_name: 'มั่นคง', tel: '0861112233', email: 'prasert@example.com', password: 'demo1234', role: 'Customer', is_active: true, must_change_password: false, created_at: daysAgo(20) },
      { id: 12, first_name: 'อนงค์', last_name: 'แก้วมณี', tel: '0954445566', email: 'anong@example.com', password: 'demo1234', role: 'Customer', is_active: true, must_change_password: false, created_at: daysAgo(15) },
    ],
    branches: [
      {
        id: 1, code: 'BPL', name: 'สาขาบ้านพลับ', address: 'ที่อยู่ตัวอย่าง (สาขาบ้านพลับ)', tel: '042-000-000', opening_hours: bplHours(), map_url: null, is_active: true,
        payment: { bank_name: 'ธนาคารตัวอย่าง (Demo Bank)', account_name: 'หจก. ส.ปราณี สาขาบ้านพลับ (ตัวอย่าง)', account_number: '000-0-00000-1', promptpay_id: '0-0000-00000-00-1' },
      },
      {
        id: 2, code: 'NNK', name: 'สาขาหนองนกเขียน', address: 'ที่อยู่ตัวอย่าง (สาขาหนองนกเขียน)', tel: '042-000-001', opening_hours: defaultOpeningHours(), map_url: null, is_active: true,
        payment: { bank_name: 'ธนาคารตัวอย่าง (Demo Bank)', account_name: 'หจก. ส.ปราณี สาขาหนองนกเขียน (ตัวอย่าง)', account_number: '000-0-00000-2', promptpay_id: null },
      },
    ],
    categories: [
      { id: 1, name: 'ปูน อิฐ ทราย', icon: 'material-symbols:foundation' },
      { id: 2, name: 'เหล็กและโครงสร้าง', icon: 'material-symbols:construction' },
      { id: 3, name: 'สีและเคมีภัณฑ์', icon: 'material-symbols:format-paint-outline' },
      { id: 4, name: 'ประปา', icon: 'material-symbols:plumbing' },
      { id: 5, name: 'ไฟฟ้า', icon: 'material-symbols:electrical-services' },
      { id: 6, name: 'เครื่องมือช่าง', icon: 'material-symbols:handyman-outline' },
    ],
    products,
    stock,
    orders: [
      {
        id: 1, number: 'SP-DEMO-0001', branch_id: 1, branch_name: 'สาขาบ้านพลับ', customer_id: 1,
        contact_name: 'สมชาย ใจดี', contact_tel: '0812345678', fulfillment: 'pickup', delivery_address: null, preferred_date: null, note: '',
        items: order1Items, total: sum(order1Items),
        slip: { url: placeholderSlip(sum(order1Items)), file_name: 'slip.png', uploaded_at: daysAgo(6, 9) },
        shipment: null,
        status: 'completed',
        status_history: [
          { status: 'pending_review', note: '', created_at: daysAgo(6, 9), created_by_name: 'สมชาย ใจดี' },
          { status: 'confirmed', note: '', created_at: daysAgo(6, 10), created_by_name: 'พนักงาน ส.ปราณี' },
          { status: 'preparing', note: '', created_at: daysAgo(6, 11), created_by_name: 'พนักงาน ส.ปราณี' },
          { status: 'ready_for_pickup', note: '', created_at: daysAgo(6, 14), created_by_name: 'พนักงาน ส.ปราณี' },
          { status: 'completed', note: '', created_at: daysAgo(5, 9), created_by_name: 'พนักงาน ส.ปราณี' },
        ],
        created_at: daysAgo(6, 9), updated_at: daysAgo(5, 9),
      },
      {
        id: 2, number: 'SP-DEMO-0002', branch_id: 1, branch_name: 'สาขาบ้านพลับ', customer_id: 1,
        contact_name: 'สมชาย ใจดี', contact_tel: '0812345678', fulfillment: 'delivery', delivery_address: 'บ้านเลขที่ 1 หมู่ 1 ต.บ้านผือ อ.บ้านผือ จ.อุดรธานี (ตัวอย่าง)', preferred_date: null, note: 'โทรก่อนส่ง',
        items: order2Items, total: sum(order2Items),
        slip: { url: placeholderSlip(sum(order2Items)), file_name: 'slip.png', uploaded_at: daysAgo(1, 9) },
        shipment: null,
        status: 'preparing',
        status_history: [
          { status: 'pending_review', note: '', created_at: daysAgo(1, 9), created_by_name: 'สมชาย ใจดี' },
          { status: 'confirmed', note: '', created_at: daysAgo(1, 10), created_by_name: 'พนักงาน ส.ปราณี' },
          { status: 'preparing', note: '', created_at: daysAgo(1, 13), created_by_name: 'พนักงาน ส.ปราณี' },
        ],
        created_at: daysAgo(1, 9), updated_at: daysAgo(1, 13),
      },
      ...generatedOrders,
    ],
    order_notes: [
      { order_id: 2, body: 'ลูกค้าประจำ ให้ส่งของที่ประตูหลังบ้าน โทรก่อนถึง 10 นาที', updated_at: daysAgo(1, 10), updated_by_name: 'พนักงาน ส.ปราณี' },
    ],
    order_comments: [
      { id: 1, order_id: 2, body: 'หลอดไฟ LED เหลือในคลังแค่ 6 หลอด กันไว้ให้ออเดอร์นี้แล้ว', created_at: daysAgo(1, 13), author_id: 3, author_name: 'สมศรี (คลังสินค้า)' },
      { id: 2, order_id: 2, body: 'รับทราบ รอบส่งบ่ายนี้รถคันที่ 2 ครับ', created_at: daysAgo(1, 14), author_id: 2, author_name: 'พนักงาน ส.ปราณี' },
    ],
  }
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
    for (const o of cache.orders) o.shipment ??= null
    // Data saved before branches could be closed: they were all open.
    for (const b of cache.branches) {
      b.is_active ??= true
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
