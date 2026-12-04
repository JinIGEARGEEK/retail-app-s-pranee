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
}
