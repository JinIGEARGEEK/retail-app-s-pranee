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
  latest_login: Date | null
  created_at: Date | null
  updated_at: Date | null
}

interface AuthResponse {
  access_token: string
  user: User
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
// CRM label from paid orders (composables/utils/useCustomerSegment.ts).
type CustomerSegment = 'vip' | 'loyal' | 'new' | 'occasional' | 'at_risk' | 'lapsed' | 'prospect'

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
  segment: CustomerSegment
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
  // Right now, across every customer in scope (branch filter applies).
  segments: Record<CustomerSegment, { customers: number, sales: number }>
  top_customers: CustomerReportRow[]
  by_branch: { branch_id: number, branch_name: string, customers: number, new_customers: number, repeat_rate: number, orders: number, sales: number, per_customer: number }[]
}

interface CustomerReportRow {
  customer_id: number
  name: string
  price_tier: PriceTier
  segment: CustomerSegment
  orders: number
  sales: number
  // % of the period's sales.
  share: number
  last_order_at: string
}
