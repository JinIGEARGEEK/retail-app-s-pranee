// Customer: shops and tracks their own orders. Staff: sees every order,
// verifies payment slips and moves orders through their statuses.
// Labels: global.roles.*. Keep identical to the backend's role enum.
type Role = 'Customer' | 'Staff'

interface User {
  id: number
  first_name: string
  last_name: string
  tel: string
  email: string
  role: Role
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
