// Customers import (Admin, POST /customers/import): one row per customer
// account, matched by sign-in email. A new email opens a Customer account
// (first name, last name and phone required, checked by the API) with a
// one-time password the result lists for handing over; a known customer's
// account takes the cells that have a value. A "full name" column fills
// first/last name when those aren't mapped. Pure; see dataImport.ts.

export interface CustomerImportRecord {
  row: number
  email: string
  first_name?: string
  last_name?: string
  tel?: string
  price_tier?: PriceTier
  is_active?: boolean
}

export const CUSTOMER_IMPORT_FIELDS: ImportFieldDef[] = [
  { key: 'email', aliases: ['email', 'e-mail', 'email address', 'mail', 'login', 'sign-in email', 'อีเมล', 'อีเมล์', 'อีเมลล์', 'อีเมลเข้าสู่ระบบ'] },
  { key: 'first_name', aliases: ['first name', 'firstname', 'given name', 'ชื่อ', 'ชื่อจริง'] },
  { key: 'last_name', aliases: ['last name', 'lastname', 'surname', 'family name', 'นามสกุล'] },
  { key: 'full_name', aliases: ['name', 'full name', 'fullname', 'customer', 'customer name', 'contact name', 'ชื่อ-นามสกุล', 'ชื่อ นามสกุล', 'ชื่อ-สกุล', 'ชื่อลูกค้า', 'ลูกค้า'] },
  { key: 'tel', aliases: ['phone', 'tel', 'telephone', 'mobile', 'mobile phone', 'phone number', 'cell', 'เบอร์โทร', 'เบอร์โทรศัพท์', 'โทรศัพท์', 'เบอร์มือถือ', 'มือถือ', 'เบอร์ติดต่อ', 'โทร'] },
  { key: 'price_tier', aliases: ['price tier', 'price list', 'tier', 'customer type', 'pricing', 'กลุ่มราคา', 'ประเภทราคา', 'ประเภทลูกค้า', 'ราคาที่ใช้'] },
  { key: 'status', aliases: ['status', 'account status', 'active', 'สถานะ', 'สถานะบัญชี'] },
]

export const CUSTOMER_IMPORT_REQUIRED = [['email']]

export const PRICE_TIER_CHOICES: Record<PriceTier, string[]> = {
  general: ['ทั่วไป', 'ราคาทั่วไป', 'ลูกค้าทั่วไป', 'ปกติ', 'retail', 'normal', 'regular'],
  contractor: ['ผู้รับเหมา', 'ราคาผู้รับเหมา', 'ลูกค้าผู้รับเหมา', 'ช่าง', 'contractors', 'trade'],
}

// "สมชาย ใจดี" → first "สมชาย", last "ใจดี" (everything after the first space);
// a title is kept with the first name.
const splitName = (full: string) => {
  const parts = full.trim().split(/\s+/)
  return { first: parts[0] ?? '', last: parts.slice(1).join(' ') }
}

export function buildCustomerImport(rows: ImportSheetRow[], mapping: string[]): ImportPlan<CustomerImportRecord> {
  const seen = new Set<string>()
  const preview: ImportPreviewRow[] = []
  const records: CustomerImportRecord[] = []
  const hasSplitName = mapping.includes('first_name') || mapping.includes('last_name')
  for (const { sheetRow, cells } of rows) {
    const values = mappedValues(cells, mapping)
    const v = (key: string) => values[key] ?? ''
    const record: CustomerImportRecord = { row: sheetRow, email: v('email').toLowerCase() }
    let error: ImportPreviewRow['error'] = null
    const fail = (field: string, code: string) => {
      if (!error) error = { field, code }
    }

    if (!record.email) fail('email', 'required')
    else if (!EMAIL_PATTERN.test(record.email)) fail('email', 'invalid')
    else if (seen.has(record.email)) fail('email', 'duplicate_in_file')
    seen.add(record.email)

    const split = !hasSplitName && v('full_name') ? splitName(v('full_name')) : null
    const first = split ? split.first : v('first_name')
    const last = split ? split.last : v('last_name')
    if (first) record.first_name = first
    if (last) record.last_name = last
    if (first.length > 60) fail(split ? 'full_name' : 'first_name', 'too_long')
    if (last.length > 60) fail(split ? 'full_name' : 'last_name', 'too_long')
    if (split && first && !last) fail('full_name', 'no_last_name')

    if (v('tel')) {
      record.tel = normalizeImportTel(v('tel'))
      if (record.tel.length < 9 || record.tel.length > 10) fail('tel', 'invalid')
    }
    const tier = parseImportChoice(v('price_tier'), PRICE_TIER_CHOICES)
    if (tier === null) fail('price_tier', 'not_an_option')
    else if (tier) record.price_tier = tier
    const active = parseImportChoice(v('status'), ACTIVE_CHOICES)
    if (active === null) fail('status', 'invalid')
    else if (active !== undefined) record.is_active = active === 'true'

    preview.push({ sheetRow, values, error })
    if (!error) records.push(record)
  }
  return { rows: preview, records }
}
