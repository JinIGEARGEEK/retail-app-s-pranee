// Order lifecycle — the single frontend copy of the backend's transition
// rules (the mock API in mocks/handlers.ts enforces exactly these). Labels:
// global.status.order.*, colours below.
//
//   pending_approval (over the branch's limits) ──► awaiting_payment | cancelled
//   awaiting_payment (placed without a slip) ──► pending_review (slip sent)
//   pending_review ──► confirmed ──► preparing ──► ready_for_pickup ──► completed
//        │   ▲                              └──► out_for_delivery ──► completed
//        ▼   │ (customer attaches a new slip)
//   payment_rejected
//   awaiting_payment | pending_review | payment_rejected | confirmed ──► cancelled

export const ORDER_STATUSES: OrderStatus[] = [
  'pending_approval',
  'awaiting_payment',
  'pending_review',
  'payment_rejected',
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
  'completed',
  'cancelled',
]

// How a customer's order list is sectioned: what waits on them (pay, or fix
// the slip), what the shop is working on, and what is over.
export type OrderGroup = 'action' | 'progress' | 'done'
export const ORDER_GROUPS: OrderGroup[] = ['action', 'progress', 'done']
export const orderGroupOf = (status: OrderStatus): OrderGroup =>
  status === 'awaiting_payment' || status === 'payment_rejected'
    ? 'action'
    : status === 'completed' || status === 'cancelled' ? 'done' : 'progress'

export const TERMINAL_ORDER_STATUSES: OrderStatus[] = ['completed', 'cancelled']

// Moves Staff may make from each status (PATCH /orders/:id/status).
const STAFF_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  // A special order: the Admin approves it (the customer can then pay) or declines it.
  pending_approval: ['awaiting_payment', 'cancelled'],
  // Paid some other way (staff saw the transfer): confirm without a slip.
  awaiting_payment: ['confirmed', 'cancelled'],
  pending_review: ['confirmed', 'payment_rejected', 'cancelled'],
  payment_rejected: ['cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: [], // depends on fulfillment — see staffNextStatuses
  ready_for_pickup: ['completed'],
  out_for_delivery: ['completed'],
  completed: [],
  cancelled: [],
}

// Only an Admin decides a special order (pending_approval): Staff see it and
// the notice, but have no move until it is decided.
export const staffNextStatuses = (order: Pick<Order, 'status' | 'fulfillment'>, role?: Role | string): OrderStatus[] => {
  if (order.status === 'pending_approval' && role !== 'Admin') return []
  if (order.status === 'preparing') return [order.fulfillment === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup']
  return STAFF_TRANSITIONS[order.status]
}

// A staff move that must carry a reason the customer will read.
export const statusRequiresNote = (status: OrderStatus) => status === 'payment_rejected' || status === 'cancelled'

// Customer actions on their own order.
export const customerCanCancel = (status: OrderStatus) => ['pending_approval', 'awaiting_payment', 'pending_review', 'payment_rejected'].includes(status)
// The customer still owes a slip: not paid yet, or the last one was rejected.
export const customerCanSendSlip = (status: OrderStatus) => status === 'awaiting_payment' || status === 'payment_rejected'
// What the next slip should show: the missing amount after a short
// transfer, otherwise the whole order.
export const orderAmountDue = (order: Pick<Order, 'amount_due' | 'total'>) => order.amount_due ?? order.total
// A finished order can be bought again; an open one is still being dealt with.
export const customerCanReorder = (status: OrderStatus) => TERMINAL_ORDER_STATUSES.includes(status)

// Staff may fix an order's details (PUT /orders/:id) until it is finished.
export const staffCanEditOrder = (status: OrderStatus) => !TERMINAL_ORDER_STATUSES.includes(status)

// Staff may also change the items until the payment is confirmed (the
// amount to check moves with them).
export const staffCanEditOrderItems = (status: OrderStatus) =>
  ['awaiting_payment', 'pending_review', 'payment_rejected'].includes(status)

// Paid and accepted: the store can issue a receipt / tax invoice.
export const orderHasReceipt = (status: OrderStatus) =>
  ['confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed'].includes(status)

// The happy-path steps the tracker draws, in order. An order placed without
// a slip starts one step earlier, at paying; a special order one more before
// that, at the shop's approval.
export const orderTrackerSteps = (fulfillment: FulfillmentMethod, startsUnpaid = false, needsApproval = false): OrderStatus[] => [
  ...(needsApproval ? ['pending_approval' as const] : []),
  ...(startsUnpaid ? ['awaiting_payment' as const] : []),
  'pending_review',
  'confirmed',
  'preparing',
  fulfillment === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup',
  'completed',
]

const ORDER_STATUS_COLOR: Record<OrderStatus, BadgeColor> = {
  // Waiting on the shop, but a different kind of waiting from checking a slip.
  pending_approval: 'primary',
  // The customer's move: orange, apart from the staff's amber "checking".
  awaiting_payment: 'secondary',
  pending_review: 'warning',
  payment_rejected: 'error',
  confirmed: 'info',
  preparing: 'purple',
  ready_for_pickup: 'success',
  out_for_delivery: 'success',
  completed: 'neutral',
  cancelled: 'neutral',
}

export const orderStatusColor = (status: OrderStatus): BadgeColor => badgeColorFromMap(status, ORDER_STATUS_COLOR)

export const orderStatusLabel = (status: OrderStatus): string => statusLabelFromGroup('order', status)

export const useOrderStatus = () => {
  const statusOptions = () => ORDER_STATUSES.map(value => ({ label: orderStatusLabel(value), value }))
  const statusBadge = (status: OrderStatus) => ({ title: orderStatusLabel(status), color: orderStatusColor(status), isNoData: false })
  return { statusOptions, statusBadge, orderStatusLabel, orderStatusColor }
}
