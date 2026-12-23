// Role groupings used by the nav (layouts/default.vue), the route guard
// (middleware/auth.global.ts) and page gates. UI-only — the backend enforces
// access. Customer shops and tracks own orders; Staff manages all orders.
export const USER_ROLES: Role[] = ['Customer', 'Staff', 'Admin']

// Roles that work the back office (orders, stock). Admin also manages the
// catalog, branches and staff accounts.
export const STAFF_ROLES: Role[] = ['Staff', 'Admin']
export const isStaffRole = (role: Role | string) => role === 'Staff' || role === 'Admin'

// Pages only a customer uses: branch picker, shop, checkout. Staff landing
// on one is sent to the order management list instead.
export const CUSTOMER_ONLY_PATHS = ['/home', '/shop', '/checkout', '/checkout/success']

// Back-office areas (prefix match). A customer landing on one is sent to the
// shop. Admin-only pages say so with definePageMeta({ adminOnly: true }).
export const STAFF_ONLY_PREFIXES = ['/dashboard', '/items', '/customers', '/branches', '/staff', '/payments', '/trips', '/vehicles', '/help', '/roadmap']
