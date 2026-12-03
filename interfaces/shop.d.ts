// Ordering domain — the shapes the frontend expects from the API
// (biz_spec/api-system-spec.md). Money is a number in baht, VAT-inclusive
// (retail shelf prices); format with useFormatter().currency().

// ── Branches ────────────────────────────────────────────────────────────
interface BranchPaymentAccount {
  bank_name: string
  account_name: string
  account_number: string
  promptpay_id: string | null
}

// A pause within a day's opening hours (lunch, prayer, restock …).
interface BranchBreak {
  start: string
  end: string
}

// One day of a branch's week. `day`: 1 = Monday … 7 = Sunday; times 'HH:MM'.
interface BranchDayHours {
  day: number
  is_open: boolean
  open: string
  close: string
  // Zero or more, earliest first, inside open–close and not overlapping.
  breaks: BranchBreak[]
}

interface Branch {
  id: number
  code: string
  name: string
  address: string
  tel: string
  // Always 7 days, Monday first.
  opening_hours: BranchDayHours[]
  map_url: string | null
  // Where customers transfer to before attaching the slip at checkout.
  payment: BranchPaymentAccount
  // Open for orders. Customers only see open branches; Staff see all, and a
  // closed branch keeps its orders and stock.
  is_active: boolean
}

// POST/PUT /branches body (Staff).
type BranchSavePayload = Omit<Branch, 'id'>

// ── Catalog (per branch: price and stock can differ between branches) ──
interface Category {
  id: number
  name: string
  icon: string
}

// A product as the shop sees it at one branch.
interface Product {
  id: number
  sku: string
  name: string
  description: string
  category_id: number
  unit: string
  price: number
  image_url: string | null
  // Units available to buy at this branch right now (on hand minus what
  // open orders have taken). in_stock === stock > 0.
  stock: number
  in_stock: boolean
}

// ── Item & stock management (Staff) ─────────────────────────────────────
interface ProductBranchStock {
  branch_id: number
  quantity: number
}

interface ManagedProduct {
  id: number
  sku: string
  name: string
  description: string
  category_id: number
  unit: string
  price: number
  image_url: string | null
  // Hidden from the shop when false (kept for order history).
  is_active: boolean
  stock: ProductBranchStock[]
  created_at: Date
  updated_at: Date
}

// POST /products and PUT /products/:id are multipart/form-data: these
// fields (stock as JSON) + an optional `image` file; `remove_image=1`
// clears the current photo.
interface ProductSavePayload {
  sku: string
  name: string
  description: string
  category_id: number
  unit: string
  price: number
  is_active: boolean
  stock: ProductBranchStock[]
}

interface CartLine {
  product: Product
  quantity: number
}

// ── Orders ──────────────────────────────────────────────────────────────
type FulfillmentMethod = 'pickup' | 'delivery'

// Lifecycle (see composables/utils/useOrderStatus.ts for the allowed moves):
// pending_review → confirmed → preparing → ready_for_pickup | out_for_delivery → completed
// pending_review → payment_rejected → (new slip) → pending_review
// pending_review | payment_rejected | confirmed → cancelled
type OrderStatus =
  | 'pending_review'
  | 'payment_rejected'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled'

interface OrderItem {
  product_id: number
  sku: string
  name: string
  unit: string
  unit_price: number
  quantity: number
  line_total: number
}

interface PaymentSlip {
  url: string
  file_name: string
  uploaded_at: Date
}

interface OrderStatusEvent {
  status: OrderStatus
  note: string
  created_at: Date
  created_by_name: string
}

interface Order {
  id: number
  number: string
  branch_id: number
  branch_name: string
  customer_id: number
  contact_name: string
  contact_tel: string
  fulfillment: FulfillmentMethod
  delivery_address: string | null
  // 'YYYY-MM-DD' date-only (useDateOnly) — the day the customer wants to
  // pick up / receive the goods.
  preferred_date: string | null
  note: string
  items: OrderItem[]
  total: number
  slip: PaymentSlip | null
  status: OrderStatus
  status_history: OrderStatusEvent[]
  // Delivery orders, once out for delivery: who's bringing it.
  shipment: OrderShipment | null
  created_at: Date
  updated_at: Date
}

type ShipmentMethod = 'store' | 'courier'
type ShippingCarrier = 'thailand_post' | 'kex' | 'flash' | 'jt' | 'best' | 'other'

// What Staff key in when sending the order out (PATCH …/status shipment).
interface OrderShipmentInput {
  method: ShipmentMethod
  // store: optional driver / vehicle, e.g. "รถคันที่ 2 · สมชาย"
  driver_name?: string | null
  // courier: carrier (+ its name when 'other') and the tracking number
  carrier?: ShippingCarrier | null
  carrier_name?: string | null
  tracking_number?: string | null
}

interface OrderShipment {
  method: ShipmentMethod
  driver_name: string | null
  carrier: ShippingCarrier | null
  carrier_name: string | null
  tracking_number: string | null
  shipped_at: string
}

// POST /orders is multipart/form-data: these fields + a `slip` file.
interface OrderCreatePayload {
  branch_id: number
  contact_name: string
  contact_tel: string
  fulfillment: FulfillmentMethod
  delivery_address: string | null
  preferred_date: string | null
  note: string
  items: { product_id: number, quantity: number }[]
}

interface OrderStatusUpdatePayload {
  status: OrderStatus
  note: string
  // Required with status 'out_for_delivery'.
  shipment?: OrderShipmentInput
}

// ── Staff-only order workspace (never sent to customers) ──
// One pinned note per order (e.g. "regular customer, deliver to the back
// gate"), editable by any staff member.
interface OrderInternalNote {
  body: string
  updated_at: string
  updated_by_name: string
}

// A team comment on an order (hand-offs, questions, follow-ups).
interface OrderComment {
  id: number
  body: string
  created_at: string
  author_id: number
  author_name: string
}

interface OrderInternal {
  note: OrderInternalNote | null
  comments: OrderComment[]
}
