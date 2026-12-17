import type { OrderDraftLine } from '~/components/Order/ItemPicker.vue'

// The request lines for an order form's draft lines: catalog items by
// `product_id` with the price shown; manual ones (id 0) by name and unit.
export const orderLinePayload = (lines: OrderDraftLine[]): OrderLineInput[] => lines.map(l => (l.product_id
  ? { product_id: l.product_id, unit_price: l.unit_price, quantity: l.quantity, ...(l.config ? { config: l.config } : {}) }
  : { name: l.name.trim(), unit: l.unit.trim(), unit_price: l.unit_price, quantity: l.quantity }))

// Manual lines need a name and a unit before the order can be sent.
export const draftLinesComplete = (lines: OrderDraftLine[]) => lines.every(l => l.product_id || (l.name.trim() && l.unit.trim()))
