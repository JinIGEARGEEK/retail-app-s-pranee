import { describe, it, expect } from 'vitest'
import { buildItemsExport, buildCustomersExport, buildOrdersExport, exportDate } from '~/composables/utils/dataExport'
import type { ExportLabels } from '~/composables/utils/dataExport'
import { suggestImportMapping, parseImportSheet, importMappingProblems } from '~/composables/utils/dataImport'
import { buildItemImport, itemImportFields, ITEM_IMPORT_REQUIRED } from '~/composables/utils/importItems'
import { buildCustomerImport, CUSTOMER_IMPORT_FIELDS, CUSTOMER_IMPORT_REQUIRED } from '~/composables/utils/importCustomers'
import { makeOrder } from '../factories'

const BRANCHES = [{ id: 1, code: 'BPL', name: 'สาขาบ้านพลับ' }, { id: 2, code: 'NNK', name: 'สาขาหนองนกเขียน' }]
const CATEGORIES = [{ id: 1, name: 'วัสดุก่อสร้าง', icon: '' }]

const COLUMN_NAMES: Record<string, string> = {
  sku: 'SKU', name: 'Item name', category: 'Category', unit: 'Unit', price: 'General price', contractor_price: 'Contractor price',
  description: 'Description', status: 'Status', weight_kg: 'Weight per unit (kg)', length_cm: 'Length (cm)', width_cm: 'Width (cm)', height_cm: 'Height (cm)', needs_crane: 'Needs crane', email: 'Email', first_name: 'First name', last_name: 'Last name', tel: 'Phone', price_tier: 'Price list',
  number: 'Order number', date: 'Order date', branch: 'Branch', contact_name: 'Contact name', contact_tel: 'Contact phone', fulfillment: 'Fulfillment',
  delivery_address: 'Delivery address', note: 'Note', quantity: 'Quantity', unit_price: 'Unit price', delivery_fee: 'Delivery fee',
  item_name: 'Item name', line_total: 'Line total', order_total: 'Order total', orders: 'Orders', paid_orders: 'Paid orders',
  total_spent: 'Total spent', last_order: 'Last order', segments: 'Segments',
}
const LABELS: ExportLabels = {
  column: key => COLUMN_NAMES[key] ?? key,
  active: 'Active',
  inactive: 'Inactive',
  yes: 'Yes',
  no: 'No',
  tier: { general: 'General', contractor: 'Contractor' },
  fulfillment: { pickup: 'Pick up', delivery: 'Delivery' },
  orderStatus: status => `status:${status}`,
  stockAt: b => `Stock ${b.name}`,
}

const product = (overrides: Partial<ManagedProduct> = {}): ManagedProduct => ({
  id: 1,
  sku: 'CEM-50',
  name: 'Cement',
  description: 'Grey',
  category_id: 1,
  unit: 'bag',
  price: 145,
  contractor_price: 130,
  image_url: null,
  is_active: true,
  weight_kg: 50,
  length_cm: 60,
  width_cm: 40,
  height_cm: 12,
  needs_crane: false,
  stock: [{ branch_id: 1, quantity: 40, low_stock_at: 5 }],
  created_at: new Date(),
  updated_at: new Date(),
  ...overrides,
} as ManagedProduct)

describe('exportDate', () => {
  it('is the local day, or empty for nothing / nonsense', () => {
    expect(exportDate(new Date(2026, 11, 3, 23, 30))).toBe('2026-12-03')
    expect(exportDate(null)).toBe('')
    expect(exportDate('not a date')).toBe('')
  })
})

describe('items export', () => {
  const sheet = buildItemsExport(
    [product(), product({ id: 2, sku: 'NAIL', contractor_price: null, is_active: false, weight_kg: null, length_cm: null, width_cm: null, height_cm: null, needs_crane: true, stock: [] })],
    { categories: CATEGORIES, branches: BRANCHES, labels: LABELS },
  )

  it('has a column per branch and a row per item, stock 0 where there is none', () => {
    expect(sheet.headers.slice(-2)).toEqual(['Stock สาขาบ้านพลับ', 'Stock สาขาหนองนกเขียน'])
    expect(sheet.rows[0]).toEqual(['CEM-50', 'Cement', 'วัสดุก่อสร้าง', 'bag', 145, 130, 'Grey', 'Active', 50, 60, 40, 12, 'No', 40, 0])
    expect(sheet.rows[1]).toEqual(['NAIL', 'Cement', 'วัสดุก่อสร้าง', 'bag', 145, '', 'Grey', 'Inactive', '', '', '', '', 'Yes', 0, 0])
  })

  it('only lists the branches it is given (staff see their own)', () => {
    const own = buildItemsExport([product()], { categories: CATEGORIES, branches: [BRANCHES[0]!], labels: LABELS })
    expect(own.headers).toHaveLength(14)
  })

  it('reads back through the import with no problems', () => {
    const parsed = parseImportSheet([sheet.headers, ...sheet.rows.map(r => r.map(String))])
    if (!parsed.ok) throw new Error(parsed.reason)
    const fields = itemImportFields(BRANCHES)
    const labels = Object.fromEntries(fields.map(f => [f.key, f.key.startsWith('stock_') ? `Stock ${BRANCHES.find(b => `stock_${b.id}` === f.key)!.name}` : COLUMN_NAMES[f.key]!]))
    const mapping = suggestImportMapping(parsed.headers, fields, labels)
    const problems = importMappingProblems(mapping, ITEM_IMPORT_REQUIRED)
    expect(problems.missing).toEqual([])
    expect(problems.duplicated).toEqual([])
    const plan = buildItemImport(parsed.rows, mapping, { categories: CATEGORIES as Category[], branches: BRANCHES })
    expect(plan.rows.every(r => !r.error)).toBe(true)
    expect(plan.records).toHaveLength(2)
    // The weight and size come back as they went out; a blank cell stays unset.
    expect(plan.records[0]).toMatchObject({ weight_kg: 50, length_cm: 60, width_cm: 40, height_cm: 12, needs_crane: false })
    expect(plan.records[1]).toMatchObject({ needs_crane: true })
    expect(plan.records[1]).not.toHaveProperty('weight_kg')
  })
})

describe('customers export', () => {
  const customer = {
    id: 1, first_name: 'Somsak', last_name: 'Test', email: 'somsak@example.com', tel: '0812345678', is_active: true, price_tier: 'contractor',
    created_at: '2026-01-01T00:00:00Z', orders: 5, open_orders: 1, total_spent: 12000, last_order_at: null, paid_orders: 4,
    segments: [{ id: 1, name: 'VIP' }, { id: 2, name: 'Builder' }],
  } as CustomerSummary

  it('puts the import columns first, then the figures', () => {
    const sheet = buildCustomersExport([customer], LABELS)
    expect(sheet.headers).toEqual(['Email', 'First name', 'Last name', 'Phone', 'Price list', 'Status', 'Orders', 'Paid orders', 'Total spent', 'Last order', 'Segments'])
    expect(sheet.rows[0]).toEqual(['somsak@example.com', 'Somsak', 'Test', '0812345678', 'Contractor', 'Active', 5, 4, 12000, '', 'VIP, Builder'])
  })

  it('reads back through the import (the figure columns are left out)', () => {
    const sheet = buildCustomersExport([customer], LABELS)
    const parsed = parseImportSheet([sheet.headers, ...sheet.rows.map(r => r.map(String))])
    if (!parsed.ok) throw new Error(parsed.reason)
    const labels = Object.fromEntries(CUSTOMER_IMPORT_FIELDS.map(f => [f.key, COLUMN_NAMES[f.key] ?? f.key]))
    const mapping = suggestImportMapping(parsed.headers, CUSTOMER_IMPORT_FIELDS, labels)
    expect(importMappingProblems(mapping, CUSTOMER_IMPORT_REQUIRED).missing).toEqual([])
    const plan = buildCustomerImport(parsed.rows, mapping)
    expect(plan.rows[0]!.error).toBeNull()
    expect(plan.records[0]).toMatchObject({ email: 'somsak@example.com', first_name: 'Somsak', price_tier: 'contractor', is_active: true })
  })
})

describe('orders export', () => {
  const order = makeOrder({
    items: [
      { product_id: 1, sku: 'CEM-50', name: 'Cement', unit: 'bag', unit_price: 145, quantity: 2, line_total: 290 },
      { product_id: 2, sku: 'SAND', name: 'Sand', unit: 'cu.m', unit_price: 450, quantity: 1, line_total: 450 },
    ],
    delivery_fee: 150,
    total: 890,
    fulfillment: 'delivery',
    delivery_address: '99 Moo 1',
    created_at: new Date(2026, 11, 3, 10, 0),
  })
  const sheet = buildOrdersExport([order, makeOrder({ number: 'B', items: [] })], LABELS)

  it('is one row per item line, orders without lines add none', () => {
    expect(sheet.rows).toHaveLength(2)
    expect(sheet.rows.map(r => r[9])).toEqual(['CEM-50', 'SAND'])
  })

  it('repeats the order details on each line but counts the fee and total once', () => {
    const [first, second] = sheet.rows
    expect(first!.slice(0, 9)).toEqual(second!.slice(0, 9))
    expect(first![1]).toBe('2026-12-03')
    expect(first![5]).toBe('status:pending_review')
    expect(first!.slice(14, 16)).toEqual([150, 890])
    expect(second!.slice(14, 16)).toEqual(['', ''])
    expect(sheet.rows.reduce((sum, r) => sum + (Number(r[15]) || 0), 0)).toBe(890)
  })
})
