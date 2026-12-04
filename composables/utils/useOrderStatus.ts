// Order lifecycle — the single frontend copy of the backend's transition
// rules (the mock API in mocks/handlers.ts enforces exactly these). Labels:
// global.status.order.*, colours below.
//
//   pending_review ──► confirmed ──► preparing ──► ready_for_pickup ──► completed
//        │   ▲                              └──► out_for_delivery ──► completed
//        ▼   │ (customer attaches a new slip)
//   payment_rejected
//   pending_review | payment_rejected | confirmed ──► cancelled

export const ORDER_STATUSES: OrderStatus[] = [
  'pending_review',
  'payment_rejected',
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'out_for_delivery',
  'completed',
  'cancelled',
]

export const TERMINAL_ORDER_STATUSES: OrderStatus[] = ['completed', 'cancelled']

// Moves Staff may make from each status (PATCH /orders/:id/status).
const STAFF_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_review: ['confirmed', 'payment_rejected', 'cancelled'],
  payment_rejected: ['cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: [], // depends on fulfillment — see staffNextStatuses
  ready_for_pickup: ['completed'],
  out_for_delivery: ['completed'],
  completed: [],
  cancelled: [],
}

export const staffNextStatuses = (order: Pick<Order, 'status' | 'fulfillment'>): OrderStatus[] => {
  if (order.status === 'preparing') return [order.fulfillment === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup']
  return STAFF_TRANSITIONS[order.status]
}

// A staff move that must carry a reason the customer will read.
export const statusRequiresNote = (status: OrderStatus) => status === 'payment_rejected' || status === 'cancelled'

// Customer actions on their own order.
export const customerCanCancel = (status: OrderStatus) => status === 'pending_review' || status === 'payment_rejected'
export const customerCanReuploadSlip = (status: OrderStatus) => status === 'payment_rejected'

// Staff may fix an order's details (PUT /orders/:id) until it is finished.
export const staffCanEditOrder = (status: OrderStatus) => !TERMINAL_ORDER_STATUSES.includes(status)

// Paid and accepted: the store can issue a receipt / tax invoice.
export const orderHasReceipt = (status: OrderStatus) =>
  ['confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed'].includes(status)

// The happy-path steps the tracker draws, in order.
export const orderTrackerSteps = (fulfillment: FulfillmentMethod): OrderStatus[] => [
  'pending_review',
  'confirmed',
  'preparing',
  fulfillment === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup',
  'completed',
]

const ORDER_STATUS_COLOR: Record<OrderStatus, BadgeColor> = {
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
