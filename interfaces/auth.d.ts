// Customer: shops and tracks their own orders. Staff: works the orders and
// stock of the branches they're assigned to. Admin: everything Staff can do
// at every branch, plus the catalog, branches and staff accounts.
// Labels: global.roles.*. Keep identical to the backend's role enum.
type Role = 'Customer' | 'Staff' | 'Admin'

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
