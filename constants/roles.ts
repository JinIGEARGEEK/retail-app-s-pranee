// Role groupings used by the nav (layouts/default.vue), the route guard
// (middleware/auth.global.ts) and page gates. UI-only — the backend enforces
// access. Customer shops and tracks own orders; Staff manages all orders.
export const USER_ROLES: Role[] = ['Customer', 'Staff']

// Pages only a customer uses: branch picker, shop, checkout. Staff landing
// on one is sent to the order management list instead.
export const CUSTOMER_ONLY_PATHS = ['/', '/shop', '/checkout', '/checkout/success']

// Staff-only areas (prefix match): item & stock and branch management. A
// customer landing on one is sent to the shop.
export const STAFF_ONLY_PREFIXES = ['/items', '/branches']
