// Each task and its sub-flows: where a flow opens (and, for one, which demo
// account it signs in as first). Keys match locales/guide.
// Where a flow ends: a page that already shows the finished result, so someone
// who does not walk the steps can still see it. A string is a path; `order`
// finds a demo order in that status (and fulfillment) and opens it.
// `cart` fills the signed-in customer's cart with a ready example and opens checkout.
export type ResultTarget =
  | string
  | { order?: OrderStatus, fulfillment?: FulfillmentMethod, match?: (o: Order) => boolean }
  | { cart: 'promo' }
// `as` signs in as another demo account before the flow opens; `resultAs`
// does that for the result button only (a finished example that lives on a
// different account than the one that starts the flow).
export interface GuideFlow { key: string, to: string, as?: string, resultAs?: string, signOutFirst?: boolean, result?: ResultTarget }
const CONTRACTOR = 'prasert@example.com'
export const ORDERS = '/orders'
const SLIPS = '/payments?state=to_check'
const TRIPS = '/trips'
// The trips board of a day (0 = today, 1 = tomorrow): the demo has trips on both.
const tripsOn = (offset: number): ResultTarget => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${TRIPS}?date=${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const order = (status: OrderStatus, fulfillment?: FulfillmentMethod): ResultTarget => ({ order: status, fulfillment })
const contractorOrder: ResultTarget = { match: (o: Order) => o.price_tier === 'contractor' }
export const GUIDE_ITEMS: Record<Role, { key: string, flows: GuideFlow[] }[]> = {
  Customer: [
    { key: 'order', flows: [
      { key: 'browse', to: '/home', result: '/shop' },
      { key: 'pickup', to: '/home', result: order('pending_review', 'pickup') },
      { key: 'delivery', to: '/home', result: order('out_for_delivery', 'delivery') },
      { key: 'promo', to: '/home', result: { cart: 'promo' } },
      { key: 'later', to: '/home', result: order('awaiting_payment') },
      { key: 'tax', to: '/home', result: { cart: 'promo' } },
      { key: 'custom', to: '/home', result: '/shop?category=7' },
      { key: 'approval', to: '/home', result: order('pending_approval') },
      { key: 'contractor', to: '/home', as: CONTRACTOR, result: contractorOrder },
    ] },
    { key: 'track', flows: [
      { key: 'pay', to: ORDERS, result: order('awaiting_payment') },
      { key: 'rejected', to: ORDERS, result: order('payment_rejected') },
      { key: 'receipt', to: ORDERS, result: order('out_for_delivery', 'delivery') },
      { key: 'cancel', to: ORDERS, result: order('cancelled') },
      { key: 'bell', to: '/home', result: '/home' },
      { key: 'again', to: ORDERS, result: order('completed') },
    ] },
    { key: 'account', flows: [{ key: 'register', to: '/register', signOutFirst: true, result: '/register' }, { key: 'branch', to: '/account', resultAs: CONTRACTOR, result: '/home' }, { key: 'line', to: '/account', resultAs: CONTRACTOR, result: '/account' }, { key: 'password', to: '/account', result: '/account/change-password' }] },
  ],
  Staff: [
    { key: 'slips', flows: [{ key: 'confirm', to: SLIPS, result: order('confirmed') }, { key: 'reject', to: SLIPS, result: order('payment_rejected') }, { key: 'cash', to: `${ORDERS}?status=awaiting_payment`, result: order('confirmed') }, { key: 'auto', to: SLIPS, result: '/payments' }] },
    { key: 'orders', flows: [
      { key: 'list', to: ORDERS, result: `${ORDERS}?status=pending_review` },
      { key: 'pickup', to: ORDERS, result: order('completed', 'pickup') },
      { key: 'ship', to: ORDERS, result: order('out_for_delivery', 'delivery') },
      { key: 'cancel', to: ORDERS, result: order('cancelled') },
      { key: 'edit', to: ORDERS, result: order('confirmed') },
      { key: 'contact', to: ORDERS, result: order('confirmed') },
      { key: 'team', to: ORDERS, result: order('preparing') },
      { key: 'receipt', to: ORDERS, result: order('completed') },
      { key: 'line', to: ORDERS, result: order('confirmed') },
    ] },
    { key: 'create', flows: [{ key: 'paid', to: '/orders/new', result: ORDERS }, { key: 'manual', to: '/orders/new', result: ORDERS }, { key: 'custom', to: '/orders/new', result: ORDERS }] },
    { key: 'trips', flows: [{ key: 'plan', to: TRIPS, result: tripsOn(1) }, { key: 'time', to: TRIPS, result: tripsOn(1) }, { key: 'send', to: TRIPS, result: tripsOn(0) }] },
    { key: 'items', flows: [{ key: 'receive', to: '/items', result: '/items/1' }, { key: 'count', to: '/items', result: '/items/1' }] },
    { key: 'dashboard', flows: [{ key: 'period', to: '/dashboard', result: '/dashboard?range=30d' }, { key: 'customers', to: '/dashboard?tab=customers', result: '/dashboard?tab=customers' }] },
    { key: 'customers', flows: [{ key: 'note', to: '/customers', result: '/customers/10' }, { key: 'tag', to: '/customers', result: '/customers?segment=1' }, { key: 'edit', to: '/customers', result: '/customers/10' }, { key: 'insights', to: '/customers', result: '/customers/10?period=180d' }] },
  ],
  Admin: [
    { key: 'dashboard', flows: [{ key: 'period', to: '/dashboard', result: '/dashboard?range=30d' }, { key: 'customers', to: '/dashboard?tab=customers', result: '/dashboard?tab=customers' }] },
    { key: 'slips', flows: [{ key: 'confirm', to: SLIPS, result: order('confirmed') }, { key: 'reject', to: SLIPS, result: order('payment_rejected') }, { key: 'auto', to: SLIPS, result: '/payments' }] },
    { key: 'orders', flows: [{ key: 'status', to: ORDERS, result: `${ORDERS}?status=confirmed` }, { key: 'export', to: ORDERS, result: ORDERS }, { key: 'line', to: ORDERS, result: order('confirmed') }, { key: 'import', to: ORDERS, result: ORDERS }, { key: 'approve', to: `${ORDERS}?status=pending_approval`, result: order('pending_approval') }] },
    { key: 'trips', flows: [{ key: 'plan', to: TRIPS, result: tripsOn(1) }, { key: 'time', to: TRIPS, result: tripsOn(1) }, { key: 'send', to: TRIPS, result: tripsOn(0) }] },
    { key: 'items', flows: [
      { key: 'create', to: '/items/new', result: '/items' },
      { key: 'price', to: '/items', result: '/items/1' },
      { key: 'stock', to: '/items', result: '/items?stock=low' },
      { key: 'size', to: '/items/new', result: '/items/5' },
      { key: 'custom', to: '/items/new?kind=custom', result: '/items?kind=custom' },
      { key: 'initial', to: '/items/new', result: '/items/1' },
      { key: 'import', to: '/items', result: '/items' },
      { key: 'export', to: '/items', result: '/items' },
    ] },
    { key: 'branches', flows: [{ key: 'create', to: '/branches/new', result: '/branches' }, { key: 'hours', to: '/branches', result: '/branches/1?tab=hours' }, { key: 'delivery', to: '/branches', result: '/branches/1?tab=delivery' }, { key: 'promo', to: '/branches', result: '/branches/1?tab=promos' }, { key: 'accounts', to: '/branches', result: '/branches/1?tab=payment' }, { key: 'approval', to: '/branches', result: '/branches/1?tab=approval' }] },
    { key: 'vehicles', flows: [{ key: 'types', to: '/vehicles', result: '/vehicles' }, { key: 'example', to: '/vehicles', result: '/vehicles' }] },
    { key: 'staff', flows: [{ key: 'add', to: '/staff', result: '/staff' }, { key: 'password', to: '/staff', result: '/staff' }] },
    { key: 'customers', flows: [{ key: 'segments', to: '/customers', result: '/customers?segment=2' }, { key: 'insights', to: '/customers', result: '/customers/10?period=180d' }, { key: 'disable', to: '/customers', result: '/customers' }, { key: 'import', to: '/customers', result: '/customers' }] },
  ],
}

// Which package of the quotation a flow belongs to (2026-12-spranee-scope-user-journey):
// in both packages, only in Recommended (LINE, customer reports and care), included
// free ("bonus": trips, made to order, special orders, staff-made orders and item
// edits, built into the price), or an add-on priced apart (automatic slip checks).
export type GuidePackage = 'both' | 'recommended' | 'bonus' | 'addon'
const RECOMMENDED = ['Customer.account.line', 'Staff.orders.line', 'Admin.orders.line', 'Staff.dashboard.customers', 'Staff.customers.tag', 'Staff.customers.insights', 'Admin.customers.insights', 'Admin.dashboard.customers', 'Admin.customers.segments']
const BONUS = [
  'Customer.order.custom', 'Customer.order.approval',
  'Staff.orders.edit', 'Staff.create.paid', 'Staff.create.manual', 'Staff.create.custom', 'Staff.items.size',
  'Admin.orders.approve', 'Admin.items.custom', 'Admin.items.size', 'Admin.branches.approval',
]
const BONUS_ITEMS = ['Staff.trips', 'Admin.trips', 'Admin.vehicles']
const ADDON = ['Staff.slips.auto', 'Admin.slips.auto']
export const guidePackage = (role: Role, item: string, flow: string): GuidePackage => {
  const id = `${role}.${item}.${flow}`
  if (ADDON.includes(id)) return 'addon'
  if (BONUS.includes(id) || BONUS_ITEMS.includes(`${role}.${item}`)) return 'bonus'
  return RECOMMENDED.includes(id) ? 'recommended' : 'both'
}
