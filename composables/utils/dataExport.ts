// Export of the filtered lists (items, customers, orders) to a spreadsheet.
// Pure: rows in, a header row + cell rows out. The columns reuse the import
// field names (so the file opens under the same headings the import template
// uses, and an items or customers export can be edited and imported back);
// extra columns only for reading (totals, line amounts). useDataTransfer.ts
// fetches the rows and writes the file.

export type ExportCell = string | number

export interface ExportSheet {
  headers: string[]
  rows: ExportCell[][]
}

// A list is exported up to this many records (orders count once, not per line).
export const MAX_EXPORT_RECORDS = 5000
export const EXPORT_PAGE_SIZE = 200

// 'YYYY-MM-DD' in the browser's time zone: what the import reads back.
export const exportDate = (value: Date | string | null | undefined) => {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface ExportLabels {
  // A column heading, by the import field key (or an export-only key).
  column: (key: string) => string
  active: string
  inactive: string
  yes: string
  no: string
  tier: Record<PriceTier, string>
  fulfillment: Record<FulfillmentMethod, string>
  orderStatus: (status: OrderStatus) => string
  stockAt: (branch: Pick<Branch, 'id' | 'name'>) => string
}

export function buildItemsExport(items: ManagedProduct[], ctx: { categories: Category[], branches: Pick<Branch, 'id' | 'name'>[], labels: ExportLabels }): ExportSheet {
  const { labels, branches } = ctx
  const categoryName = (id: number) => ctx.categories.find(c => c.id === id)?.name ?? ''
  return {
    headers: [
      ...['sku', 'name', 'category', 'unit', 'price', 'contractor_price', 'description', 'status', 'weight_kg', 'length_cm', 'width_cm', 'height_cm', 'needs_crane'].map(labels.column),
      ...branches.map(labels.stockAt),
    ],
    rows: items.map(p => [
      p.sku,
      p.name,
      categoryName(p.category_id),
      p.unit,
      p.price,
      p.contractor_price ?? '',
      p.description ?? '',
      p.is_active ? labels.active : labels.inactive,
      p.weight_kg ?? '',
      p.length_cm ?? '',
      p.width_cm ?? '',
      p.height_cm ?? '',
      p.needs_crane ? labels.yes : labels.no,
      ...branches.map(b => p.stock.find(s => s.branch_id === b.id)?.quantity ?? 0),
    ]),
  }
}

export function buildCustomersExport(customers: CustomerSummary[], labels: ExportLabels): ExportSheet {
  return {
    headers: [
      ...['email', 'first_name', 'last_name', 'tel', 'price_tier', 'status'].map(labels.column),
      ...['orders', 'paid_orders', 'total_spent', 'last_order', 'segments'].map(labels.column),
    ],
    rows: customers.map(c => [
      c.email,
      c.first_name,
      c.last_name,
      c.tel,
      labels.tier[c.price_tier],
      c.is_active ? labels.active : labels.inactive,
      c.orders,
      c.paid_orders,
      c.total_spent,
      exportDate(c.last_order_at),
      c.segments.map(s => s.name).join(', '),
    ]),
  }
}

// One row per item line. Order-level details repeat on every line (so the
// sheet filters and pivots by order); the money that belongs to the whole
// order (delivery fee, total) sits on its first line only, so a column sum
// is right.
export function buildOrdersExport(orders: Order[], labels: ExportLabels): ExportSheet {
  const headers = [
    'number', 'date', 'branch', 'contact_name', 'contact_tel', 'status', 'fulfillment', 'delivery_address', 'note',
    'sku', 'item_name', 'quantity', 'unit_price', 'line_total', 'delivery_fee', 'order_total', 'price_tier',
  ].map(labels.column)
  const rows: ExportCell[][] = []
  for (const o of orders) {
    const head = [
      o.number,
      exportDate(o.created_at),
      o.branch_name,
      o.contact_name,
      o.contact_tel,
      labels.orderStatus(o.status),
      labels.fulfillment[o.fulfillment],
      o.delivery_address ?? '',
      o.note ?? '',
    ]
    o.items.forEach((line, i) => {
      rows.push([
        ...head,
        line.sku,
        line.name,
        line.quantity,
        line.unit_price,
        line.line_total,
        i === 0 ? o.delivery_fee : '',
        i === 0 ? o.total : '',
        labels.tier[o.price_tier],
      ])
    })
  }
  return { headers, rows }
}
