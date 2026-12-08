// Orders import (Admin, POST /orders/import): past orders from another
// system, for the customer history and the dashboard. One row per order
// line; rows with the same order number make one order (no number column:
// every row is its own order). Order details (date, customer, branch …) may
// repeat on every line or sit on the first one only, but must not disagree.
// Imported orders are finished (completed or cancelled), take no stock, send
// no notifications and keep their own prices (or today's price list when the
// price is blank). The customer is an existing account found by email or
// phone, and the item by SKU, both by the API. An order with any bad line is
// held back whole. Pure; see dataImport.ts.

export type ImportedOrderStatus = Extract<OrderStatus, 'completed' | 'cancelled'>

export interface OrderImportRecord {
  // The order's first sheet row (order-level errors point here).
  row: number
  // Empty: the API numbers it from its date.
  number: string
  created_at: string
  customer_email: string
  customer_tel: string
  branch_id: number
  status: ImportedOrderStatus
  fulfillment: FulfillmentMethod
  delivery_address: string | null
  delivery_fee: number
  contact_name: string
  contact_tel: string
  note: string
  items: { row: number, sku: string, quantity: number, unit_price: number | null }[]
}

export const ORDER_IMPORT_FIELDS: ImportFieldDef[] = [
  { key: 'number', aliases: ['order number', 'order no', 'order', 'order id', 'number', 'no', 'invoice', 'invoice no', 'receipt no', 'reference', 'ref', 'เลขที่', 'เลขที่คำสั่งซื้อ', 'เลขคำสั่งซื้อ', 'เลขที่ออเดอร์', 'เลขที่บิล', 'เลขที่ใบเสร็จ', 'เลขที่เอกสาร', 'คำสั่งซื้อ'] },
  { key: 'date', aliases: ['date', 'order date', 'created', 'created at', 'placed', 'datetime', 'วันที่', 'วันที่สั่งซื้อ', 'วันที่สั่ง', 'วันที่ขาย', 'วันที่เอกสาร'] },
  { key: 'customer_email', aliases: ['email', 'customer email', 'e-mail', 'อีเมล', 'อีเมลลูกค้า', 'อีเมล์'] },
  { key: 'customer_tel', aliases: ['customer phone', 'customer tel', 'phone', 'tel', 'mobile', 'เบอร์โทรลูกค้า', 'เบอร์โทร', 'เบอร์โทรศัพท์', 'โทรศัพท์', 'มือถือ'] },
  { key: 'branch', aliases: ['branch', 'store', 'shop', 'location', 'branch name', 'branch code', 'สาขา', 'ชื่อสาขา', 'รหัสสาขา', 'ร้าน'] },
  { key: 'sku', aliases: ['sku', 'item code', 'product code', 'code', 'barcode', 'รหัสสินค้า', 'รหัส', 'บาร์โค้ด'] },
  { key: 'quantity', aliases: ['quantity', 'qty', 'amount', 'units', 'จำนวน', 'จำนวนสินค้า', 'ปริมาณ'] },
  { key: 'unit_price', aliases: ['unit price', 'price', 'price each', 'ราคา', 'ราคาต่อหน่วย', 'ราคาขาย', 'หน่วยละ'] },
  { key: 'status', aliases: ['status', 'order status', 'สถานะ', 'สถานะคำสั่งซื้อ'] },
  { key: 'fulfillment', aliases: ['fulfillment', 'fulfilment', 'shipping method', 'delivery method', 'pickup or delivery', 'การรับสินค้า', 'วิธีรับสินค้า', 'รับเองหรือจัดส่ง', 'การจัดส่ง'] },
  { key: 'delivery_address', aliases: ['delivery address', 'shipping address', 'address', 'ที่อยู่จัดส่ง', 'ที่อยู่', 'ที่อยู่ส่งของ'] },
  { key: 'delivery_fee', aliases: ['delivery fee', 'shipping fee', 'shipping', 'ค่าจัดส่ง', 'ค่าส่ง', 'ค่าขนส่ง'] },
  { key: 'contact_name', aliases: ['contact name', 'contact', 'customer name', 'name', 'ชื่อผู้ติดต่อ', 'ผู้ติดต่อ', 'ชื่อลูกค้า', 'ชื่อ'] },
  { key: 'contact_tel', aliases: ['contact phone', 'contact tel', 'เบอร์ผู้ติดต่อ', 'เบอร์ติดต่อ'] },
  { key: 'note', aliases: ['note', 'notes', 'remark', 'remarks', 'comment', 'หมายเหตุ', 'บันทึก'] },
]

export const ORDER_IMPORT_REQUIRED = [['date'], ['customer_email', 'customer_tel'], ['branch'], ['sku'], ['quantity']]

// Fields that describe the whole order rather than one line.
const ORDER_LEVEL = ['date', 'customer_email', 'customer_tel', 'branch', 'status', 'fulfillment', 'delivery_address', 'delivery_fee', 'contact_name', 'contact_tel', 'note']

export const IMPORT_STATUS_CHOICES: Record<ImportedOrderStatus, string[]> = {
  completed: ['เสร็จสิ้น', 'สำเร็จ', 'เสร็จ', 'ชำระแล้ว', 'จ่ายแล้ว', 'ปิดงาน', 'complete', 'done', 'paid', 'closed', 'delivered'],
  cancelled: ['ยกเลิก', 'ยกเลิกแล้ว', 'canceled', 'cancel', 'void', 'voided'],
}

export const FULFILLMENT_CHOICES: Record<FulfillmentMethod, string[]> = {
  pickup: ['รับเอง', 'รับที่ร้าน', 'รับเองที่สาขา', 'รับที่สาขา', 'หน้าร้าน', 'pick up', 'collect', 'store', 'walk-in'],
  delivery: ['จัดส่ง', 'ส่ง', 'ส่งของ', 'ส่งถึงที่', 'ship', 'shipping', 'deliver'],
}

// A branch cell: its code, its name, or its name without "สาขา".
export const matchImportBranch = <B extends Pick<Branch, 'id' | 'code' | 'name'>>(text: string, branches: B[]): B | undefined => {
  const value = normalizeHeader(text).replace(/^สาขา/, '')
  if (!value) return undefined
  return branches.find(b => normalizeHeader(b.code) === value || normalizeHeader(b.name).replace(/^สาขา/, '') === value || String(b.id) === text.trim())
}

// 'YYYY-MM-DD HH:MM' (local) → ISO timestamp.
const localToIso = (local: string) => {
  const [date, time] = local.split(' ')
  const [y, m, d] = date!.split('-').map(Number)
  const [hh, mm] = time!.split(':').map(Number)
  return new Date(y!, m! - 1, d!, hh!, mm!).toISOString()
}

export function buildOrderImport(rows: ImportSheetRow[], mapping: string[], ctx: { branches: Pick<Branch, 'id' | 'code' | 'name'>[], now?: Date }): ImportPlan<OrderImportRecord> {
  const now = ctx.now ?? new Date()
  const groups = new Map<string, { sheetRow: number, values: Record<string, string> }[]>()
  for (const { sheetRow, cells } of rows) {
    const values = mappedValues(cells, mapping)
    const key = values.number ? `n:${values.number.trim().toUpperCase()}` : `r:${sheetRow}`
    groups.set(key, [...(groups.get(key) ?? []), { sheetRow, values }])
  }

  const errors = new Map<number, ImportPreviewRow['error']>()
  const records: OrderImportRecord[] = []
  for (const lines of groups.values()) {
    const first = lines[0]!
    const lineErrors = new Map<number, NonNullable<ImportPreviewRow['error']>>()
    const fail = (row: number, field: string, code: string) => {
      if (!lineErrors.has(row)) lineErrors.set(row, { field, code })
    }

    // Order-level fields: the first line that has a value; a later line
    // with a different value is a mistake (two orders sharing a number?).
    const order: Record<string, string> = {}
    for (const field of ORDER_LEVEL) {
      for (const line of lines) {
        const value = line.values[field] ?? ''
        if (!value) continue
        if (order[field] === undefined) order[field] = value
        else if (normalizeHeader(order[field]!) !== normalizeHeader(value)) fail(line.sheetRow, field, 'inconsistent')
      }
    }
    const o = (key: string) => order[key] ?? ''
    const row = first.sheetRow

    const date = parseImportDate(o('date'))
    if (!o('date')) fail(row, 'date', 'required')
    else if (!date) fail(row, 'date', 'invalid')
    const createdAt = date ? localToIso(date) : ''
    if (createdAt && new Date(createdAt) > now) fail(row, 'date', 'future_date')

    const email = o('customer_email').toLowerCase()
    const tel = o('customer_tel') ? normalizeImportTel(o('customer_tel')) : ''
    if (!email && !tel) fail(row, mapping.includes('customer_email') ? 'customer_email' : 'customer_tel', 'required')
    else if (email && !EMAIL_PATTERN.test(email)) fail(row, 'customer_email', 'invalid')
    else if (!email && (tel.length < 9 || tel.length > 10)) fail(row, 'customer_tel', 'invalid')

    const branch = matchImportBranch(o('branch'), ctx.branches)
    if (!o('branch')) fail(row, 'branch', 'required')
    else if (!branch) fail(row, 'branch', 'not_found')

    const status = parseImportChoice(o('status'), IMPORT_STATUS_CHOICES)
    if (status === null) fail(row, 'status', 'not_an_option')
    const fulfillment = parseImportChoice(o('fulfillment'), FULFILLMENT_CHOICES)
    if (fulfillment === null) fail(row, 'fulfillment', 'not_an_option')
    const address = o('delivery_address')
    if (fulfillment === 'delivery' && !address) fail(row, 'delivery_address', 'required')
    const fee = parseImportNumber(o('delivery_fee'))
    if (fee !== null && (!Number.isFinite(fee) || fee < 0)) fail(row, 'delivery_fee', 'invalid')
    const contactTel = o('contact_tel') ? normalizeImportTel(o('contact_tel')) : ''
    if (contactTel && (contactTel.length < 9 || contactTel.length > 10)) fail(row, 'contact_tel', 'invalid')
    if (o('note').length > 500) fail(row, 'note', 'too_long')

    const items: OrderImportRecord['items'] = []
    for (const line of lines) {
      const sku = (line.values.sku ?? '').toUpperCase()
      const quantity = parseImportNumber(line.values.quantity ?? '')
      const unitPrice = parseImportNumber(line.values.unit_price ?? '')
      if (!sku) fail(line.sheetRow, 'sku', 'required')
      if (quantity === null) fail(line.sheetRow, 'quantity', 'required')
      else if (!isWholeNumber(quantity) || quantity < 1) fail(line.sheetRow, 'quantity', 'invalid')
      if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) fail(line.sheetRow, 'unit_price', 'invalid')
      items.push({ row: line.sheetRow, sku, quantity: quantity ?? 0, unit_price: unitPrice })
    }

    for (const line of lines) {
      // A good line of a bad order says why it is held back too.
      errors.set(line.sheetRow, lineErrors.get(line.sheetRow) ?? (lineErrors.size ? { field: 'number', code: 'other_line' } : null))
    }
    if (lineErrors.size) continue
    const delivery = fulfillment === 'delivery'
    records.push({
      row,
      number: (first.values.number ?? '').trim(),
      created_at: createdAt,
      customer_email: email,
      customer_tel: tel,
      branch_id: branch!.id,
      status: status ?? 'completed',
      fulfillment: delivery ? 'delivery' : 'pickup',
      delivery_address: delivery ? address : null,
      delivery_fee: delivery ? (fee ?? 0) : 0,
      contact_name: o('contact_name'),
      contact_tel: contactTel,
      note: o('note'),
      items,
    })
  }

  const preview = rows.map(({ sheetRow, cells }) => ({ sheetRow, values: mappedValues(cells, mapping), error: errors.get(sheetRow) ?? null }))
  return { rows: preview, records }
}
