// Each task and its sub-flows: where a flow opens (and, for one, which demo
// account it signs in as first). Keys match locales/guide.
// Where a flow ends: a page that already shows the finished result, so someone
// who does not walk the steps can still see it. A string is a path; `order`
// finds a demo order in that status (and fulfillment) and opens it.
export type ResultTarget = string | { order: OrderStatus, fulfillment?: FulfillmentMethod }
export interface GuideFlow { key: string, to: string, as?: string, result?: ResultTarget }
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
export const GUIDE_ITEMS: Record<Role, { key: string, flows: GuideFlow[] }[]> = {
  Customer: [
    { key: 'order', flows: [
      { key: 'pickup', to: '/', result: order('pending_review') },
      { key: 'delivery', to: '/', result: order('out_for_delivery') },
      { key: 'promo', to: '/', result: '/shop' },
      { key: 'later', to: '/', result: order('awaiting_payment') },
      { key: 'contractor', to: '/', as: CONTRACTOR, result: ORDERS },
    ] },
    { key: 'track', flows: [
      { key: 'pay', to: ORDERS, result: order('awaiting_payment') },
      { key: 'rejected', to: ORDERS, result: order('payment_rejected') },
      { key: 'receipt', to: ORDERS, result: order('out_for_delivery') },
      { key: 'again', to: ORDERS, result: order('completed') },
    ] },
    { key: 'account', flows: [{ key: 'branch', to: '/account', result: '/' }, { key: 'line', to: '/account', result: '/account' }] },
  ],
  Staff: [
    { key: 'slips', flows: [{ key: 'confirm', to: SLIPS, result: order('confirmed') }, { key: 'reject', to: SLIPS, result: order('payment_rejected') }] },
    { key: 'orders', flows: [
      { key: 'pickup', to: ORDERS, result: order('completed', 'pickup') },
      { key: 'ship', to: ORDERS, result: order('out_for_delivery') },
      { key: 'cancel', to: ORDERS, result: order('cancelled') },
      { key: 'edit', to: ORDERS, result: order('confirmed') },
    ] },
    { key: 'create', flows: [{ key: 'paid', to: '/orders/new', result: ORDERS }, { key: 'manual', to: '/orders/new', result: ORDERS }] },
    { key: 'trips', flows: [{ key: 'plan', to: TRIPS, result: tripsOn(1) }, { key: 'time', to: TRIPS, result: tripsOn(1) }, { key: 'send', to: TRIPS, result: tripsOn(0) }] },
    { key: 'items', flows: [{ key: 'receive', to: '/items', result: '/items/1' }, { key: 'count', to: '/items', result: '/items/1' }] },
    { key: 'dashboard', flows: [{ key: 'period', to: '/dashboard', result: '/dashboard?range=30d' }, { key: 'customers', to: '/dashboard?tab=customers', result: '/dashboard?tab=customers' }] },
    { key: 'customers', flows: [{ key: 'note', to: '/customers', result: '/customers/10' }, { key: 'tag', to: '/customers', result: '/customers?segment=1' }] },
  ],
  Admin: [
    { key: 'dashboard', flows: [{ key: 'period', to: '/dashboard', result: '/dashboard?range=30d' }, { key: 'customers', to: '/dashboard?tab=customers', result: '/dashboard?tab=customers' }] },
    { key: 'slips', flows: [{ key: 'confirm', to: SLIPS, result: order('confirmed') }, { key: 'reject', to: SLIPS, result: order('payment_rejected') }] },
    { key: 'orders', flows: [{ key: 'status', to: ORDERS, result: `${ORDERS}?status=confirmed` }, { key: 'export', to: ORDERS, result: ORDERS }, { key: 'import', to: ORDERS, result: ORDERS }] },
    { key: 'trips', flows: [{ key: 'plan', to: TRIPS, result: tripsOn(1) }, { key: 'time', to: TRIPS, result: tripsOn(1) }, { key: 'send', to: TRIPS, result: tripsOn(0) }] },
    { key: 'items', flows: [
      { key: 'create', to: '/items/new', result: '/items' },
      { key: 'price', to: '/items', result: '/items/1' },
      { key: 'stock', to: '/items', result: '/items?stock=low' },
      { key: 'size', to: '/items/new', result: '/items/5' },
    ] },
    { key: 'branches', flows: [{ key: 'hours', to: '/branches', result: '/branches' }, { key: 'delivery', to: '/branches', result: '/branches' }, { key: 'promo', to: '/branches', result: '/branches' }, { key: 'accounts', to: '/branches', result: '/branches' }] },
    { key: 'vehicles', flows: [{ key: 'types', to: '/vehicles', result: '/vehicles' }, { key: 'example', to: '/vehicles', result: '/vehicles' }] },
    { key: 'staff', flows: [{ key: 'add', to: '/staff', result: '/staff' }, { key: 'password', to: '/staff', result: '/staff' }] },
    { key: 'customers', flows: [{ key: 'segments', to: '/customers', result: '/customers?segment=2' }, { key: 'disable', to: '/customers', result: '/customers' }] },
  ],
}
