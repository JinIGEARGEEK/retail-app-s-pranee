// Items import (Admin, POST /products/import): one row per item, matched to
// the catalog by SKU. A new SKU adds the item (name, category, unit and
// price required, checked by the API); a known SKU updates the cells that
// have a value (a blank cell keeps what the item has). A stock column per
// branch sets that branch's on-hand count: the opening stock of a new item,
// a stock count (history: "count") for an existing one. Pure; see
// dataImport.ts.

export interface ItemImportRecord {
  row: number
  sku: string
  name?: string
  description?: string
  category_id?: number
  unit?: string
  price?: number
  contractor_price?: number
  is_active?: boolean
  stock?: { branch_id: number, quantity: number }[]
}

export const ITEM_STOCK_PREFIX = 'stock_'

export const itemImportFields = (branches: Pick<Branch, 'id' | 'code' | 'name'>[]): ImportFieldDef[] => [
  { key: 'sku', aliases: ['sku', 'code', 'item code', 'product code', 'barcode', 'รหัส', 'รหัสสินค้า', 'รหัสสินค้า sku', 'บาร์โค้ด'] },
  { key: 'name', aliases: ['name', 'item', 'item name', 'product', 'product name', 'ชื่อ', 'ชื่อสินค้า', 'สินค้า', 'รายการ', 'รายการสินค้า'] },
  { key: 'category', aliases: ['category', 'category name', 'group', 'type', 'หมวด', 'หมวดหมู่', 'หมวดสินค้า', 'ประเภท', 'ประเภทสินค้า', 'กลุ่มสินค้า'] },
  { key: 'unit', aliases: ['unit', 'uom', 'unit of measure', 'หน่วย', 'หน่วยนับ', 'หน่วยขาย'] },
  { key: 'price', aliases: ['price', 'general price', 'retail price', 'selling price', 'unit price', 'ราคา', 'ราคาขาย', 'ราคาทั่วไป', 'ราคาปลีก', 'ราคาต่อหน่วย'] },
  { key: 'contractor_price', aliases: ['contractor price', 'contractor', 'wholesale price', 'trade price', 'ราคาผู้รับเหมา', 'ราคาช่าง', 'ราคาส่ง'] },
  { key: 'description', aliases: ['description', 'details', 'detail', 'รายละเอียด', 'คำอธิบาย', 'รายละเอียดสินค้า'] },
  { key: 'status', aliases: ['status', 'active', 'visible', 'on sale', 'สถานะ', 'สถานะสินค้า', 'แสดงในร้าน', 'วางขาย'] },
  ...branches.map(b => ({
    key: `${ITEM_STOCK_PREFIX}${b.id}`,
    aliases: [b.name, b.code, `stock ${b.code}`, `stock ${b.name}`, `qty ${b.code}`, `สต็อก ${b.name}`, `คงเหลือ ${b.name}`, `สต็อก${b.code}`],
  })),
]

export const ITEM_IMPORT_REQUIRED = [['sku']]

const matchCategory = (text: string, categories: Category[]) => {
  const value = normalizeHeader(text)
  return categories.find(c => String(c.id) === text.trim() || normalizeHeader(c.name) === value)
}

export function buildItemImport(rows: ImportSheetRow[], mapping: string[], ctx: { categories: Category[], branches: Pick<Branch, 'id'>[] }): ImportPlan<ItemImportRecord> {
  const seen = new Set<string>()
  const preview: ImportPreviewRow[] = []
  const records: ItemImportRecord[] = []
  for (const { sheetRow, cells } of rows) {
    const values = mappedValues(cells, mapping)
    const v = (key: string) => values[key] ?? ''
    const record: ItemImportRecord = { row: sheetRow, sku: v('sku').toUpperCase() }
    let error: ImportPreviewRow['error'] = null
    const fail = (field: string, code: string) => {
      if (!error) error = { field, code }
    }

    if (!record.sku) fail('sku', 'required')
    else if (record.sku.length > 30) fail('sku', 'too_long')
    else if (seen.has(record.sku)) fail('sku', 'duplicate_in_file')
    seen.add(record.sku)

    if (v('name')) {
      record.name = v('name')
      if (record.name.length > 120) fail('name', 'too_long')
    }
    if (v('category')) {
      const category = matchCategory(v('category'), ctx.categories)
      if (category) record.category_id = category.id
      else fail('category', 'not_found')
    }
    if (v('unit')) record.unit = v('unit')
    const price = parseImportNumber(v('price'))
    if (price !== null) {
      if (Number.isFinite(price) && price > 0) record.price = price
      else fail('price', 'invalid')
    }
    const contractor = parseImportNumber(v('contractor_price'))
    if (contractor !== null) {
      if (!Number.isFinite(contractor) || contractor <= 0) fail('contractor_price', 'invalid')
      else if (record.price !== undefined && contractor > record.price) fail('contractor_price', 'above_price')
      else record.contractor_price = contractor
    }
    if (v('description')) {
      record.description = v('description')
      if (record.description.length > 300) fail('description', 'too_long')
    }
    const active = parseImportChoice(v('status'), ACTIVE_CHOICES)
    if (active === null) fail('status', 'invalid')
    else if (active !== undefined) record.is_active = active === 'true'
    for (const branch of ctx.branches) {
      const key = `${ITEM_STOCK_PREFIX}${branch.id}`
      const quantity = parseImportNumber(v(key))
      if (quantity === null) continue
      if (!isWholeNumber(quantity)) fail(key, 'invalid')
      else (record.stock ??= []).push({ branch_id: branch.id, quantity })
    }

    preview.push({ sheetRow, values, error })
    if (!error) records.push(record)
  }
  return { rows: preview, records }
}
