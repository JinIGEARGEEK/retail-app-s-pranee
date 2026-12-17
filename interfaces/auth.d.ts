// Customer: shops and tracks their own orders. Staff: works the orders and
// stock of the branches they're assigned to. Admin: everything Staff can do
// at every branch, plus the catalog, branches and staff accounts.
// Labels: global.roles.*. Keep identical to the backend's role enum.
type Role = 'Customer' | 'Staff' | 'Admin'

// Which price list a customer buys at. Contractors get each item's
// contractor price (when it has one); everyone else the general price.
type PriceTier = 'general' | 'contractor'

interface User {
  id: number
  first_name: string
  last_name: string
  tel: string
  email: string
  role: Role
  // Staff: the branches they work at. Empty for Admin (all) and Customers.
  branch_ids: number[]
  is_active: boolean
  must_change_password: boolean
  price_tier: PriceTier
  // Customer: their regular branch (สาขาประจำ), saved on the account so it
  // follows them to any phone. Null = not chosen.
  preferred_branch_id: number | null
  // The LINE account linked for LINE Login and LINE OA messages (null = none).
  line: LineAccount | null
  // False for an account made with LINE only: it signs in with LINE until it
  // sets a password (change-password then needs no current password).
  has_password: boolean
  latest_login: Date | null
  created_at: Date | null
  updated_at: Date | null
}

interface AuthResponse {
  access_token: string
  user: User
}

interface LineAccount {
  display_name: string
  picture_url: string | null
  linked_at: string
}

// What LINE told us about someone signing in with it for the first time.
interface LineProfile {
  display_name: string
  picture_url: string | null
  // Only when the user allowed the email scope.
  email: string | null
}

// POST /auth/line: a linked LINE account signs straight in; an unknown one
// gets a short-lived `line_token` to finish registering with.
type LineAuthResponse =
  | ({ status: 'signed_in' } & AuthResponse)
  | { status: 'needs_registration', line_token: string, profile: LineProfile }

// POST /auth/line/register: the account details; the password is LINE.
interface LineRegisterPayload {
  line_token: string
  first_name: string
  last_name: string
  tel: string
  email: string
}

interface RegisterPayload {
  first_name: string
  last_name: string
  tel: string
  email: string
  password: string
}

// Admin → staff accounts (GET/POST/PUT /staff).
interface StaffMember {
  id: number
  first_name: string
  last_name: string
  email: string
  tel: string
  role: 'Staff' | 'Admin'
  branch_ids: number[]
  is_active: boolean
  must_change_password: boolean
  created_at: string
}

type StaffSavePayload = Omit<StaffMember, 'id' | 'must_change_password' | 'created_at'>

// POST /staff answers with the new account and a one-time password to hand over.
interface StaffCreated {
  staff: StaffMember
  temporary_password: string
}

// Staff → customers. Figures cover only the orders the viewer can see
// (Staff: their branches; Admin: all). total_spent counts paid orders.
// Segments are tags staff create by hand (name + description) and put on
// customers; a customer can carry several.
interface CustomerSegment {
  id: number
  name: string
  description: string
  // Customers in the viewer's scope carrying it (list endpoint only).
  customers?: number
}
interface CustomerSegmentPayload { name: string, description: string }
type CustomerSegmentRef = Pick<CustomerSegment, 'id' | 'name'>

// GET /customers `segment_counts`: all, general / contractor price list, and
// customers per segment id, after every filter but `segment_id`.
interface CustomerSegmentCounts {
  all: number
  general: number
  contractor: number
  by_segment: Record<number, number>
}

interface CustomerSummary {
  id: number
  first_name: string
  last_name: string
  email: string
  tel: string
  is_active: boolean
  price_tier: PriceTier
  created_at: string
  orders: number
  // Orders not yet completed or cancelled.
  open_orders: number
  total_spent: number
  last_order_at: string | null
  // Orders that count as sales (confirmed onward, not cancelled).
  paid_orders: number
  segments: CustomerSegmentRef[]
}

// Staff → PUT /customers/:id: correct the customer's own details.
type CustomerProfilePayload = Pick<CustomerSummary, 'first_name' | 'last_name' | 'tel' | 'email'>

interface CustomerDetail extends CustomerSummary {
  average_order: number
  cancelled_orders: number
  favourite_branch: string | null
  // % of orders delivered (vs picked up).
  delivery_share: number
  // Recent distinct delivery addresses, newest first.
  addresses: string[]
  // Staff-only pinned note, never shown to the customer.
  note: OrderInternalNote | null
  first_order_at: string | null
  // Average days between paid orders (null below two).
  days_between_orders: number | null
  // Paid orders in the last 90 days.
  orders_90d: number
  // The same figures per branch (only branches the viewer can see), most spent first.
  by_branch: CustomerBranchFigures[]
  // Paid spending per calendar month, the last 6 months, oldest first.
  by_month: { month: string, sales: number, orders: number }[]
  // What they buy most (paid orders), top 5 by amount.
  top_products: { product_id: number, name: string, unit: string, quantity: number, sales: number }[]
}

interface CustomerBranchFigures {
  branch_id: number
  branch_name: string
  orders: number
  paid_orders: number
  total_spent: number
  average_order: number
  last_order_at: string | null
  // % of this customer's (visible) spending.
  share: number
}

// GET /customers/:id/insights?from&to[&branch_id] — one customer's buying in a
// period (Staff: only orders at their branches). Money = paid orders
// (confirmed onward, not cancelled), VAT and delivery included, by the day
// placed; `previous*` = the same number of days just before `from`.
interface CustomerInsights {
  from: string
  to: string
  sales: number
  orders: number
  average: number
  // Distinct items bought in the period.
  products_bought: number
  delivery_fees: number
  cancelled: { orders: number, amount: number }
  previous: SalesFigures & { average: number }
  by_day: (SalesFigures & { date: string })[]
  // Aligned with by_day by position.
  previous_by_day: (SalesFigures & { date: string })[]
  by_fulfillment: Record<FulfillmentMethod, SalesFigures>
  // 1 = Monday … 7 = Sunday, always 7 rows.
  by_weekday: (SalesFigures & { weekday: number })[]
  // Each paid order in the period, oldest first.
  timeline: { order_id: number, number: string, created_at: string, total: number, branch_name: string }[]
  rhythm: CustomerRhythm
  // Most spent first.
  by_category: { category_id: number, name: string, sales: number, orders: number, share: number }[]
  // Every item bought in the period, most spent first.
  products: CustomerInsightProduct[]
}

interface CustomerRhythm {
  // Days between consecutive paid orders in the period (null below two orders).
  average_days: number | null
  median_days: number | null
  shortest_days: number | null
  longest_days: number | null
  // Latest paid order in scope (any time), days since then, and when the
  // next one is due at their typical (median) gap — null without a gap.
  last_order_at: string | null
  days_since_last: number | null
  next_expected_at: string | null
}

interface CustomerInsightProduct {
  product_id: number
  sku: string
  name: string
  unit: string
  category_name: string
  quantity: number
  sales: number
  // Paid orders that had this item.
  orders: number
  // % of the period's item sales (delivery fees excluded).
  share: number
  last_bought_at: string
  // The same item's sales in the previous period.
  previous_sales: number
  // Average days between orders that had it (null below two).
  every_days: number | null
}

// GET /reports/customers — who bought in a period (Staff: their branches).
interface CustomerReport {
  from: string
  to: string
  // Distinct customers with a paid order in the period.
  customers: number
  // ...whose first paid order ever (in scope) is in the period.
  new_customers: number
  // % of the period's customers with two or more paid orders in it.
  repeat_rate: number
  sales: number
  orders: number
  per_customer: number
  orders_per_customer: number
  previous: { customers: number, sales: number }
  // The period's buyers split: first paid order ever in the period vs before.
  by_customer_type: Record<'new' | 'returning', { customers: number, sales: number }>
  // Right now, across every customer in scope (branch filter applies).
  segments: { id: number, name: string, customers: number, sales: number }[]
  top_customers: CustomerReportRow[]
  by_branch: { branch_id: number, branch_name: string, customers: number, new_customers: number, repeat_rate: number, orders: number, sales: number, per_customer: number }[]
}

interface CustomerReportRow {
  customer_id: number
  name: string
  price_tier: PriceTier
  segments: CustomerSegmentRef[]
  orders: number
  sales: number
  // % of the period's sales.
  share: number
  last_order_at: string
}
