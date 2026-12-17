import { describe, it, expect } from 'vitest'
import {
  SKIP_COLUMN, parseImportSheet, suggestImportMapping, importMappingProblems, parseImportDate,
  parseImportNumber, normalizeImportTel, errorRowsSheet, importCellText,
} from '~/composables/utils/dataImport'
import { buildItemImport, itemImportFields, ITEM_IMPORT_REQUIRED } from '~/composables/utils/importItems'
import { buildCustomerImport, CUSTOMER_IMPORT_FIELDS } from '~/composables/utils/importCustomers'
import { buildOrderImport, ORDER_IMPORT_FIELDS, ORDER_IMPORT_REQUIRED } from '~/composables/utils/importOrders'

const BRANCHES = [{ id: 1, code: 'BPL', name: 'สาขาบ้านพลับ' }, { id: 2, code: 'NNK', name: 'สาขาหนองนกเขียน' }]
const CATEGORIES = [{ id: 1, name: 'วัสดุก่อสร้าง', icon: '' }, { id: 2, name: 'เหล็ก', icon: '' }]

const sheet = (rows: string[][]) => {
  const parsed = parseImportSheet(rows)
  if (!parsed.ok) throw new Error(parsed.reason)
  return parsed
}

describe('import sheet parsing', () => {
  it('skips blank rows, names blank headers and numbers rows as the sheet does', () => {
    const parsed = sheet([[], ['SKU', '', 'ราคา'], ['A1', 'x', '10'], ['', '', ''], ['A2', '', '20']])
    expect(parsed.headers).toEqual(['SKU', 'Column 2', 'ราคา'])
    expect(parsed.rows.map(r => r.sheetRow)).toEqual([3, 5])
  })

  it('refuses an empty file or one with no data', () => {
    expect(parseImportSheet([])).toEqual({ ok: false, reason: 'noHeader' })
    expect(parseImportSheet([['SKU']])).toEqual({ ok: false, reason: 'noRows' })
  })
})

describe('column suggestions', () => {
  it('matches English and Thai headers, the template labels, and branch stock columns', () => {
    const fields = itemImportFields(BRANCHES)
    const mapping = suggestImportMapping(['รหัสสินค้า', 'Product Name', 'หมวดหมู่', 'Unit', 'ราคาขาย', 'สต็อก สาขาบ้านพลับ', 'NNK', 'Whatever'], fields, { stock_2: 'สต็อก สาขาหนองนกเขียน' })
    expect(mapping).toEqual(['sku', 'name', 'category', 'unit', 'price', 'stock_1', 'stock_2', SKIP_COLUMN])
  })

  it('reports required fields not mapped and fields mapped twice', () => {
    expect(importMappingProblems(['name', 'name'], ITEM_IMPORT_REQUIRED)).toEqual({ missing: [['sku']], duplicated: ['name'] })
    // Orders take the customer's email or phone.
    const p = importMappingProblems(['date', 'customer_tel', 'branch', 'sku', 'quantity'], ORDER_IMPORT_REQUIRED)
    expect(p.missing).toEqual([])
  })
})

describe('cell parsers', () => {
  it('reads ISO, day-first and Buddhist-year dates, with an optional time', () => {
    expect(parseImportDate('2025-01-31')).toBe('2025-01-31 10:00')
    expect(parseImportDate('31/01/2568')).toBe('2025-01-31 10:00')
    expect(parseImportDate('1/2/2025 14:30')).toBe('2025-02-01 14:30')
    expect(parseImportDate('31/02/2025')).toBeNull()
    expect(parseImportDate('soon')).toBeNull()
  })

  it('reads money and Thai phone numbers', () => {
    expect(parseImportNumber('฿1,250.50')).toBe(1250.5)
    expect(parseImportNumber('')).toBeNull()
    expect(parseImportNumber('abc')).toBeNaN()
    expect(normalizeImportTel('+66 81 234 5678')).toBe('0812345678')
    expect(normalizeImportTel('812345678')).toBe('0812345678')
    expect(normalizeImportTel('042-123-456')).toBe('042123456')
  })

  it('turns raw Excel cells into text: dates as ISO days, numbers without float noise', () => {
    expect(importCellText(new Date(2025, 4, 15))).toBe('2025-05-15')
    expect(importCellText(new Date(2025, 4, 15, 9, 30))).toBe('2025-05-15 09:30')
    expect(parseImportDate(importCellText(new Date(2025, 4, 15)))).toBe('2025-05-15 10:00')
    expect(importCellText(1.1000000000000001)).toBe('1.1')
    expect(importCellText(812345678)).toBe('812345678')
    expect(importCellText(null)).toBe('')
  })

  it('builds the problem-rows sheet with a reason column', () => {
    const rows = [{ sheetRow: 2, cells: ['a'] }, { sheetRow: 3, cells: ['b'] }]
    expect(errorRowsSheet(['H'], rows, [{ row: 3, message: 'bad' }], 'ปัญหา')).toEqual([['H', 'ปัญหา'], ['b', 'bad']])
  })
})

describe('items import', () => {
  it('maps categories by name, reads stock per branch and flags bad rows', () => {
    const parsed = sheet([
      ['SKU', 'Name', 'Category', 'Price', 'Contractor price', 'Status', 'BPL'],
      ['new-1', 'ปูน', 'วัสดุก่อสร้าง', '100', '95', 'ซ่อน', '12'],
      ['NEW-1', 'ซ้ำ', '', '', '', '', ''],
      ['X2', '', 'ไม่มีหมวดนี้', '', '', '', ''],
      ['X3', '', '', '50', '60', '', ''],
      ['X4', '', '', '', '', '', '1.5'],
    ])
    const fields = itemImportFields(BRANCHES)
    const plan = buildItemImport(parsed.rows, suggestImportMapping(parsed.headers, fields), { categories: CATEGORIES, branches: BRANCHES })
    expect(plan.records).toEqual([{ row: 2, sku: 'NEW-1', name: 'ปูน', category_id: 1, price: 100, contractor_price: 95, is_active: false, stock: [{ branch_id: 1, quantity: 12 }] }])
    expect(plan.rows.map(r => r.error)).toEqual([
      null,
      { field: 'sku', code: 'duplicate_in_file' },
      { field: 'category', code: 'not_found' },
      { field: 'contractor_price', code: 'above_price' },
      { field: 'stock_1', code: 'invalid' },
    ])
  })
})

describe('customers import', () => {
  it('splits a full name, normalizes phone and tier, and checks emails', () => {
    const parsed = sheet([
      ['อีเมล', 'ชื่อ-นามสกุล', 'เบอร์โทร', 'กลุ่มราคา'],
      ['A@Example.com', 'สมชาย ใจดี', '81-234-5678', 'ผู้รับเหมา'],
      ['bad-email', 'ก ข', '', ''],
      ['c@example.com', 'สมหญิง', '', ''],
      ['d@example.com', 'ก ข', '', 'vip'],
    ])
    const plan = buildCustomerImport(parsed.rows, suggestImportMapping(parsed.headers, CUSTOMER_IMPORT_FIELDS))
    expect(plan.records).toEqual([{ row: 2, email: 'a@example.com', first_name: 'สมชาย', last_name: 'ใจดี', tel: '0812345678', price_tier: 'contractor' }])
    expect(plan.rows.slice(1).map(r => r.error?.code)).toEqual(['invalid', 'no_last_name', 'not_an_option'])
  })
})

describe('orders import', () => {
  const now = new Date(2025, 5, 1)
  const build = (rows: string[][]) => {
    const parsed = sheet(rows)
    return buildOrderImport(parsed.rows, suggestImportMapping(parsed.headers, ORDER_IMPORT_FIELDS), { branches: BRANCHES, now })
  }

  it('groups lines by order number, taking order details from any line', () => {
    const plan = build([
      ['เลขที่คำสั่งซื้อ', 'วันที่', 'อีเมล', 'สาขา', 'รหัสสินค้า', 'จำนวน', 'ราคาต่อหน่วย', 'สถานะ'],
      ['A-1', '15/05/2025', 'a@example.com', 'บ้านพลับ', 'CEM-50', '2', '140', ''],
      ['A-1', '', '', '', 'sand-c', '1', '', ''],
      ['', '2025-05-20', 'b@example.com', 'NNK', 'RB-09', '3', '', 'ยกเลิก'],
    ])
    expect(plan.records).toHaveLength(2)
    expect(plan.records[0]).toMatchObject({ row: 2, number: 'A-1', branch_id: 1, status: 'completed', fulfillment: 'pickup', items: [{ row: 2, sku: 'CEM-50', quantity: 2, unit_price: 140 }, { row: 3, sku: 'SAND-C', quantity: 1, unit_price: null }] })
    expect(new Date(plan.records[0]!.created_at)).toEqual(new Date(2025, 4, 15, 10, 0))
    expect(plan.records[1]).toMatchObject({ number: '', branch_id: 2, status: 'cancelled' })
  })

  it('holds back a whole order when one of its lines is bad', () => {
    const plan = build([
      ['Order number', 'Date', 'Customer email', 'Branch', 'SKU', 'Qty'],
      ['A-1', '2025-05-15', 'a@example.com', 'BPL', 'CEM-50', '2'],
      ['A-1', '2025-05-16', '', '', 'SAND-C', '0'],
      ['B-1', '2025-07-01', 'a@example.com', 'Nowhere', 'CEM-50', '1'],
    ])
    expect(plan.records).toEqual([])
    expect(plan.rows.map(r => r.error)).toEqual([
      { field: 'number', code: 'other_line' },
      { field: 'date', code: 'inconsistent' },
      { field: 'date', code: 'future_date' },
    ])
  })
})

describe('items import: weight and size', () => {
  const fields = itemImportFields([{ id: 1, code: 'BPL', name: 'สาขาบ้านพลับ' }])
  const run = (rows: string[][]) => {
    const parsed = parseImportSheet([['SKU', 'น้ำหนัก', 'ยาว', 'กว้าง', 'สูง', 'ต้องใช้เครน'], ...rows])
    if (!parsed.ok) throw new Error(parsed.reason)
    const mapping = suggestImportMapping(parsed.headers, fields, {})
    return buildItemImport(parsed.rows, mapping, { categories: [], branches: [{ id: 1 }] })
  }

  it('reads weight, sizes and the crane choice, in Thai or English words', () => {
    const plan = run([['A', '12.5', '100', '20', '5', 'ใช่'], ['B', '1,200', '', '', '', 'no']])
    expect(plan.rows.map(r => r.error)).toEqual([null, null])
    expect(plan.records[0]).toMatchObject({ weight_kg: 12.5, length_cm: 100, width_cm: 20, height_cm: 5, needs_crane: true })
    expect(plan.records[1]).toMatchObject({ weight_kg: 1200, needs_crane: false })
  })

  it('flags numbers that are not more than 0 or too big, and unknown crane words', () => {
    const plan = run([['A', '0', '', '', '', ''], ['B', '', '99999', '', '', ''], ['C', '', '', '', '', 'maybe'], ['D', 'abc', '', '', '', '']])
    expect(plan.rows.map(r => r.error)).toEqual([
      { field: 'weight_kg', code: 'invalid' },
      { field: 'length_cm', code: 'invalid' },
      { field: 'needs_crane', code: 'invalid' },
      { field: 'weight_kg', code: 'invalid' },
    ])
  })
})
