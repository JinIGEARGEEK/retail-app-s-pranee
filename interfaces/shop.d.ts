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

// A saved transfer account of a branch. A branch keeps several; exactly one
// is active, and that one is what customers pay to (`Branch.payment`).
interface BranchPaymentAccountEntry extends BranchPaymentAccount {
  id: number
  is_active: boolean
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

// Whether a branch delivers, and what it charges: a flat fee, waived when
// the items come to `free_over` or more (null = never free).
// A place the branch delivers to (a ตำบล, a village, a zone). `id` is unique
// within the branch. `fee` is its flat price (per-area pricing); `distance_km`
// is how far it is from the branch (per-km pricing: km × the rate).
interface DeliveryZone {
  id: number
  name: string
  fee: number
  distance_km: number
}

// A limited-time offer the owner changes whenever they like (e.g. this
// month: spend ฿10,000, first 30 km free). While it runs (inclusive
// 'YYYY-MM-DD' days, null = open ended) and the items come to
// `min_subtotal` or more, the first `free_km` km are free and the rest at
// the normal rate; `free_km` null = everything ships free.
interface DeliveryPromotion {
  // The branch's own number (kept on edit, a new one takes the next).
  id: number
  name: string
  min_subtotal: number
  free_km: number | null
  starts_on: string | null
  ends_on: string | null
  // Catalog items whose line totals do not count toward `min_subtotal` (empty = all count).
  excluded_product_ids: number[]
}

// Delivery: on/off, the areas it reaches (at least one when on), and how
// it is priced: `rate_per_km` (฿ per km to the picked area, the branch's own truck)
// or, when null, each area's flat fee. `promotions` waive part or all of it;
// a branch can set up several, even on the same days: the order gets the best
// one it qualifies for (most km free).
interface BranchDelivery {
  enabled: boolean
  zones: DeliveryZone[]
  rate_per_km: number | null
  // Delivery period in days (min to max after the order), null = not stated.
  min_days: number | null
  max_days: number | null
  promotions: DeliveryPromotion[]
}

// Limits above which a customer's order is held for Staff / Admin approval
// (useOrderApproval.ts). Null = no limit; either one triggers.
interface BranchApproval {
  // The order total (items + delivery), in baht.
  min_total: number | null
  // Any single line's quantity.
  min_quantity: number | null
  // Rules for particular items (e.g. rebar from 1,000 pieces), up to 10.
  item_rules: ApprovalItemRule[]
}

// "These items, together, reach this quantity": the order is special. The
// quantities of the listed items are added up (pick items sold in one unit).
interface ApprovalItemRule {
  // The branch's own number (kept on edit, a new one takes the next).
  id: number
  // What staff call it, e.g. เหล็กเส้น (≤ 60).
  name: string
  product_ids: number[]
  min_quantity: number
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
  // Where customers transfer to before attaching the slip at checkout: the
  // active one of `payment_accounts`.
  payment: BranchPaymentAccount
  // Every account the branch has, exactly one active (Staff only).
  payment_accounts: BranchPaymentAccountEntry[]
  delivery: BranchDelivery
  approval: BranchApproval
  // Open for orders. Customers only see open branches; Staff see all, and a
  // closed branch keeps its orders and stock.
  is_active: boolean
}

// POST/PUT /branches body (Staff).
// Send `payment_accounts`; `payment` is derived from the active one.
type BranchSavePayload = Omit<Branch, 'id' | 'payment'>

// ── Catalog (per branch: price and stock can differ between branches) ──
interface Category {
  id: number
  name: string
  icon: string
}

// ── Made to order (สินค้าสั่งผลิต) ──
// Items cut or built to the customer's size: no stock, the price follows the
// size and the options picked. `price` (and `contractor_price`) is the rate:
// per piece ('each'), per metre of length ('length') or per m² ('area').
type CustomBasis = 'each' | 'length' | 'area'
type CustomSizeKey = 'width' | 'height' | 'length'

// A size the customer types in, in cm, between min and max.
interface CustomSize {
  key: CustomSizeKey
  min: number
  max: number
}

interface CustomChoice {
  id: number
  label: string
  // Baht added to the price: per piece, or per m / per m² when `per_basis`
  // (so a thicker glass costs more for every square metre).
  add: number
  per_basis: boolean
}

// A choice the customer makes (thickness, colour, finish).
interface CustomOption {
  id: number
  name: string
  required: boolean
  choices: CustomChoice[]
}

interface MadeToOrderSpec {
  basis: CustomBasis
  sizes: CustomSize[]
  options: CustomOption[]
  // Days to make it, shown to the customer (null = not stated).
  lead_days: number | null
}

// What the customer picked for one line.
interface LineConfig {
  sizes: Partial<Record<CustomSizeKey, number>>
  // option id → choice id
  options: Record<number, number>
}

// One "name: value" row describing a made-to-order line (kept on the order).
interface SpecRow {
  label: string
  value: string
}

// A product as the shop sees it at one branch.
interface Product {
  // 'custom' = made to order: no stock, `custom` says how it is sized and priced.
  kind: 'stock' | 'custom'
  custom: MadeToOrderSpec | null
  id: number
  sku: string
  name: string
  description: string
  category_id: number
  unit: string
  // What this customer pays: the contractor price for contractor accounts
  // (when the item has one), else the general price.
  price: number
  // The general price — above `price` when a contractor gets a better one.
  general_price: number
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
  // Alert when this branch has this many or fewer left (0 = only when out).
  low_stock_at: number
}

interface ManagedProduct {
  kind: 'stock' | 'custom'
  custom: MadeToOrderSpec | null
  id: number
  sku: string
  name: string
  description: string
  category_id: number
  unit: string
  price: number
  // Contractor accounts pay this instead; null = same as `price`.
  contractor_price: number | null
  image_url: string | null
  // Hidden from the shop when false (kept for order history).
  is_active: boolean
  // For planning delivery trips: per unit, all optional (null = not set).
  weight_kg: number | null
  length_cm: number | null
  width_cm: number | null
  height_cm: number | null
  // Heavy or bulky: only a vehicle with a crane can carry it.
  needs_crane: boolean
  // Per branch: on hand and that branch's low-stock alert level.
  stock: ProductBranchStock[]
  created_at: Date
  updated_at: Date
}

// POST /products and PUT /products/:id are multipart/form-data: these
// fields (stock as JSON) + an optional `image` file; `remove_image=1`
// clears the current photo.
interface ProductSavePayload {
  kind: 'stock' | 'custom'
  // Made to order only (multipart: JSON). Such an item has no stock.
  custom: MadeToOrderSpec | null
  sku: string
  name: string
  description: string
  category_id: number
  unit: string
  price: number
  contractor_price: number | null
  is_active: boolean
  weight_kg: number | null
  length_cm: number | null
  width_cm: number | null
  height_cm: number | null
  needs_crane: boolean
  // Per branch: the low-stock alert level, plus the opening quantity when
  // creating. An edit sends no quantity: stock then changes only through
  // PATCH …/stock (received / counted, with a note).
  stock: ProductStockSetting[]
}

interface ProductStockSetting {
  branch_id: number
  quantity?: number
  low_stock_at: number
}

interface CartLine {
  product: Product
  quantity: number
  // Made to order: what was picked, the price of one piece for it, and the
  // rows describing it. Plain items have none of these.
  config?: LineConfig | null
  unit_price?: number
  spec?: SpecRow[]
}

// ── Orders ──────────────────────────────────────────────────────────────
type FulfillmentMethod = 'pickup' | 'delivery'

// Lifecycle (see composables/utils/useOrderStatus.ts for the allowed moves):
// (over a branch's approval limits) pending_approval → awaiting_payment | cancelled
// (placed without a slip) awaiting_payment → (slip) → pending_review
// pending_review → confirmed → preparing → ready_for_pickup | out_for_delivery → completed
// pending_review → payment_rejected → (new slip) → pending_review
// awaiting_payment | pending_review | payment_rejected | confirmed → cancelled
type OrderStatus =
  | 'pending_approval'
  | 'awaiting_payment'
  | 'pending_review'
  | 'payment_rejected'
  | 'confirmed'
  | 'preparing'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled'

interface OrderApproval {
  reasons: ('total' | 'quantity' | 'item')[]
  min_total: number | null
  min_quantity: number | null
  // The item rules this order reached, as they were then.
  rules: { name: string, min_quantity: number }[]
}

interface OrderItem {
  // 0 for a line staff typed in by hand (no catalog item, no stock).
  product_id: number
  sku: string
  name: string
  unit: string
  unit_price: number
  quantity: number
  line_total: number
  // Made to order: the picks (to order again or edit) and how to read them.
  config?: LineConfig | null
  spec?: SpecRow[]
}

interface PaymentSlip {
  url: string
  file_name: string
  uploaded_at: Date
  // What the slip checking service (EasySlip) found; null = not checked yet.
  verification?: SlipVerification | null
}

// Worst finding first: a slip that is not genuine outranks a duplicate, then
// the wrong receiving account, then a different amount. 'unavailable' = the
// service could not be reached (quota, outage): check the slip by eye.
type SlipCheckStatus = 'verified' | 'amount_mismatch' | 'wrong_receiver' | 'duplicate' | 'not_genuine' | 'unavailable'

interface SlipVerification {
  status: SlipCheckStatus
  // ISO time; `checked_by_name` is null when the check ran by itself on arrival.
  checked_at: string
  checked_by_name: string | null
  // What the bank says the slip is (null when it is not genuine / unavailable).
  trans_ref: string | null
  paid_at: string | null
  amount: number | null
  sender_name: string | null
  sender_bank: string | null
  receiver_name: string | null
  receiver_bank: string | null
  // What the slip had to show.
  expected_amount: number
  // The other order that already used this slip (status 'duplicate').
  duplicate_order_number: string | null
  // true = passed, false = failed, null = could not be checked.
  checks: { genuine: boolean | null, unique: boolean | null, receiver: boolean | null, amount: boolean | null }
}

// Payments menu: one row per order that has a payment to look at.
type PaymentState = 'to_check' | 'awaiting' | 'rejected' | 'paid' | 'cancelled'
type PaymentMethod = 'transfer' | 'counter'

interface PaymentRow {
  // The order's id: the payment is looked up and decided through the order.
  id: number
  order_number: string
  customer_id: number
  contact_name: string
  branch_id: number
  branch_name: string
  order_status: OrderStatus
  state: PaymentState
  // Counter = confirmed without a slip (paid at the shop).
  method: PaymentMethod | null
  order_total: number
  // What this payment must show: the order total, or the top-up after a short transfer.
  amount_due: number
  // When it was confirmed (paid rows only).
  paid_at: string | null
  created_at: string
  updated_at: string
  slip: (Omit<PaymentSlip, 'uploaded_at'> & { uploaded_at: string }) | null
}

interface PaymentSummary {
  to_check: number
  awaiting: number
  rejected: number
  paid: number
  cancelled: number
  // Slips waiting for staff whose check found a problem.
  flagged: number
  paid_today_count: number
  paid_today_amount: number
  // Slips EasySlip has checked, and how many of those matched with no problem.
  slips_checked: number
  slips_verified: number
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
  // The price list the items were charged at.
  price_tier: PriceTier
  contact_name: string
  contact_tel: string
  fulfillment: FulfillmentMethod
  delivery_address: string | null
  // The delivery area picked at checkout (its name when ordered; the fee
  // is in delivery_fee). Null for pickup and imported orders.
  delivery_zone: string | null
  // 'YYYY-MM-DD' date-only (useDateOnly) — the day the customer wants to
  // pick up / receive the goods.
  preferred_date: string | null
  note: string
  items: OrderItem[]
  // Items (VAT-inclusive) + delivery fee = total, the amount to transfer.
  subtotal: number
  // Km from the branch to the picked area, when delivery was charged per km
  // (null for pickup, per-area pricing and imported orders).
  distance_km: number | null
  delivery_fee: number
  total: number
  // Set when the customer asked for a full tax invoice at checkout.
  tax_invoice: TaxInvoiceRequest | null
  slip: PaymentSlip | null
  // Slips sent before the current one (oldest first): after a short
  // transfer the customer tops up, and staff check the slips together.
  earlier_slips: PaymentSlip[]
  // What the next slip should show: set when staff reject a payment that
  // came up short (the missing amount); null means the order total.
  amount_due: number | null
  status: OrderStatus
  status_history: OrderStatusEvent[]
  // A special order: what put it over the branch's limits, and the limits at
  // the time (so the page can say "total of 20,000 baht or more"). Null for a
  // normal order. Kept after the decision.
  approval: OrderApproval | null
  // Delivery orders, once out for delivery: who's bringing it.
  shipment: OrderShipment | null
  // Delivery trips carrying (part of) the order, on the detail response only.
  trips?: OrderTrip[]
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
// One order line in a request. Customers send `product_id` + `quantity`.
// Staff may also set `unit_price`, or leave `product_id` out and type the
// line in (`name`, `unit`, `unit_price`; no stock is held for it).
interface OrderLineInput {
  product_id?: number
  // Made to order: what was picked (the server prices it).
  config?: LineConfig | null
  name?: string
  unit?: string
  unit_price?: number
  quantity: number
}

interface OrderCreatePayload {
  branch_id: number
  contact_name: string
  contact_tel: string
  fulfillment: FulfillmentMethod
  delivery_address: string | null
  // One of the branch's delivery.zones (required for delivery).
  delivery_zone_id: number | null
  preferred_date: string | null
  note: string
  items: OrderLineInput[]
  // Sent as JSON; null when no full tax invoice is wanted.
  tax_invoice: TaxInvoiceRequest | null
}

// Staff / Admin → POST /orders: the same payload plus who it is for, and
// whether the customer already paid at the counter (starts `confirmed`).
interface StaffOrderCreatePayload extends OrderCreatePayload {
  customer_id: number
  paid: boolean
}

// Staff → GET /customers/lookup: any active customer account (order picker).
interface CustomerLookup {
  id: number
  first_name: string
  last_name: string
  tel: string
  email: string
  price_tier: PriceTier
}

// Staff → PUT /orders/:id: details fixable after the order was placed.
// Fulfillment and prices stay as placed; `items` (optional) replaces the
// lines until the payment is confirmed, existing lines keep their price.
interface OrderUpdatePayload {
  items?: OrderLineInput[]
  contact_name: string
  contact_tel: string
  // Delivery orders only (required there); null for pickup.
  delivery_address: string | null
  preferred_date: string | null
  note: string
  tax_invoice: TaxInvoiceRequest | null
}

interface OrderStatusUpdatePayload {
  status: OrderStatus
  note: string
  // Required with status 'out_for_delivery'.
  shipment?: OrderShipmentInput
  // With 'payment_rejected': the amount the slip was short (null = the
  // customer sends a slip for the whole order again).
  amount_due?: number | null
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

// A full tax invoice (ใบกำกับภาษีเต็มรูป) needs the buyer's details.
interface TaxInvoiceRequest {
  name: string
  tax_id: string
  // "สำนักงานใหญ่" or a branch number, as printed on the invoice.
  branch_label: string
  address: string
}

// ── Stock history (Staff) ──
type StockMovementReason = 'opening' | 'receive' | 'count' | 'order' | 'cancel' | 'item_form'

interface StockMovement {
  id: number
  product_id: number
  branch_id: number
  // +in / -out; the on-hand count right after.
  change: number
  quantity_after: number
  reason: StockMovementReason
  note: string
  order_id: number | null
  order_number: string | null
  created_at: string
  by_name: string
}

// GET /products/stock-alerts — products at or under their alert level, in
// the branches the user works at.
interface StockAlerts {
  out: number
  low: number
}

// ── Customer notifications (status updates on their orders) ──
interface AppNotification {
  id: number
  order_id: number
  order_number: string
  status: OrderStatus
  note: string
  created_at: string
  read_at: string | null
}

interface NotificationList {
  items: AppNotification[]
  unread: number
}

// GET /orders/summary — order counts per status, in the user's scope.
type OrderStatusCounts = Partial<Record<OrderStatus, number>>

interface StockAdjustPayload {
  branch_id: number
  mode: 'set' | 'add'
  quantity: number
  note: string
}

// ── Sales report (Admin dashboard): GET /reports/sales ──
// Sales = paid orders (confirmed onward, not cancelled), by the day they
// were placed. Money is VAT-inclusive and includes delivery fees.
interface SalesFigures {
  sales: number
  orders: number
}

interface SalesReport {
  from: string
  to: string
  sales: number
  orders: number
  average: number
  delivery_fees: number
  cancelled: number
  // The same number of days just before `from`, for comparison.
  previous: SalesFigures
  // Right now (not limited to the range): slips still to check.
  awaiting: { orders: number, amount: number }
  by_day: (SalesFigures & { date: string })[]
  // The same number of days just before, aligned with by_day by position.
  previous_by_day: (SalesFigures & { date: string })[]
  by_tier: Record<PriceTier, SalesFigures>
  by_branch: (SalesFigures & { branch_id: number, branch_name: string })[]
  by_fulfillment: Record<FulfillmentMethod, SalesFigures>
  top_products: { product_id: number, sku: string, name: string, unit: string, quantity: number, sales: number }[]
}

// ── Delivery trips (เที่ยวส่ง) ──────────────────────────────────────────
// A kind of vehicle the shop owns. `count` vehicles of it exist and each can
// make `trips_per_day` trips, so a day holds count × trips_per_day trips of
// this type. `branch_id` null = shared by every branch (today's setup); a
// branch id keeps the type for that branch alone.
interface VehicleType {
  id: number
  name: string
  count: number
  trips_per_day: number
  // Hours one vehicle works in a day (0.5-24); null = the day is not limited by hours.
  hours_per_day: number | null
  max_weight_kg: number
  max_volume_m3: number | null
  // Longest item it can carry, in metres (null = no limit set).
  max_length_m: number | null
  has_crane: boolean
  branch_id: number | null
}

type VehicleTypeSavePayload = Omit<VehicleType, 'id'>

// Free trips of one vehicle type on one day (all branches share a type).
// The hours figures are null when the type has no hours limit.
interface VehicleAvailability {
  vehicle_type_id: number
  capacity: number
  booked: number
  free: number
  capacity_hours: number | null
  booked_hours: number
  free_hours: number | null
}

// What a set of items weighs and takes up. Volume counts only items with
// all three sizes; `unknown_items` = lines with no weight set.
interface TripLoad {
  weight_kg: number
  volume_m3: number
  longest_cm: number
  needs_crane: boolean
  unknown_items: number
}

type TripWarning = 'weight' | 'volume' | 'length' | 'crane'
// planned = being loaded; out = on the road; done = delivered.
type TripStatus = 'planned' | 'out' | 'done'

interface TripStopLine {
  // Index of the line in the order's items.
  line: number
  product_id: number
  name: string
  unit: string
  quantity: number
}

// One order (or part of one) on a trip.
interface TripStop {
  order_id: number
  order_number: string
  order_status: OrderStatus
  contact_name: string
  delivery_zone: string | null
  delivery_address: string | null
  // Distance from the branch to the delivery area; null when unknown.
  distance_km: number | null
  lines: TripStopLine[]
  load: TripLoad
  // False when only part of the order rides on this trip.
  is_whole_order: boolean
}

interface Trip {
  id: number
  number: string
  branch_id: number
  branch_name: string
  // 'YYYY-MM-DD'
  date: string
  vehicle_type_id: number
  vehicle_type_name: string
  plate: string
  driver_name: string
  note: string
  // Estimated time on the road, in hours (counts against the vehicle's day).
  hours: number
  // Farthest drop-off and the hours that distance and the stops suggest (null while empty).
  distance_km: number | null
  suggested_hours: number | null
  status: TripStatus
  stops: TripStop[]
  load: TripLoad
  capacity: { max_weight_kg: number, max_volume_m3: number | null, max_length_m: number | null, has_crane: boolean }
  warnings: TripWarning[]
  created_at: string
  started_at: string | null
  finished_at: string | null
}

interface TripSavePayload {
  branch_id: number
  date: string
  vehicle_type_id: number
  plate: string
  driver_name: string
  note: string
  hours: number
}

interface TripStopInput {
  order_id: number
  lines: { line: number, quantity: number }[]
}

// A delivery order with something still to put on a trip.
interface TripCandidate {
  order_id: number
  number: string
  status: OrderStatus
  branch_id: number
  branch_name: string
  contact_name: string
  delivery_zone: string | null
  delivery_address: string | null
  preferred_date: string | null
  // `unit_load` = what one unit weighs and fills, for previews.
  lines: (TripStopLine & { ordered: number, remaining: number, unit_load: TripLoad })[]
  // What is still to ship.
  load: TripLoad
}

// What a customer sees of the trip their delivery rides on.
interface OrderTrip {
  number: string
  // 'YYYY-MM-DD'
  date: string
  vehicle_type_name: string
  status: TripStatus
  // True when only part of the order is on this trip.
  is_part: boolean
}

// Days a branch can't take a delivery because every vehicle is booked.
interface DeliveryAvailability {
  full_days: string[]
}
