// Shared parts of the CSV/Excel imports (items, customers, orders; Admin):
// a sheet read into rows of text cells (SheetJS `sheet_to_json` with
// `header: 1`), its columns mapped onto one kind's fields, cell parsers, and
// the error-rows download. Pure: no store or API calls. Each kind's fields,
// row validation and payload live in importItems.ts / importCustomers.ts /
// importOrders.ts; components/Import/Modal.vue drives the steps.
// Adapted from the Sales System's genericImport.ts.

export const MAX_IMPORT_ROWS = 5000

// A column the user chose not to import. Not '': Reka's SelectItem rejects
// an empty-string value.
export const SKIP_COLUMN = 'skip'

export type ImportKind = 'items' | 'customers' | 'orders'

export interface ImportFieldDef {
  key: string
  // Header spellings, English and Thai (normalized on use). The field's own
  // label (what the template uses) is added by the caller.
  aliases: string[]
}

// Lowercased, with spaces and the punctuation headers vary in removed, so
// "E-mail", "e_mail" and "Email " compare equal ("ชื่อ-นามสกุล" too).
export const normalizeHeader = (header: string) =>
  header.normalize('NFC').toLowerCase().replace(/[\s_\-./():*#'"[\]]+/g, '')

// The suggested field per column: exact alias matches first, then substring
// matches (aliases of 5+ characters only, so "tel" doesn't match "Hotel"),
// in the fields' own order; every field goes to one column at most.
export function suggestImportMapping(headers: string[], fields: ImportFieldDef[], labels: Record<string, string> = {}): string[] {
  const aliases = new Map(fields.map(f => [f.key, [...f.aliases, labels[f.key] ?? ''].map(normalizeHeader).filter(Boolean)]))
  const normalized = headers.map(normalizeHeader)
  const mapping = headers.map(() => SKIP_COLUMN)
  const taken = new Set<string>()
  const assign = (index: number, key: string) => {
    mapping[index] = key
    taken.add(key)
  }
  normalized.forEach((header, index) => {
    if (!header) return
    const field = fields.find(f => !taken.has(f.key) && aliases.get(f.key)!.includes(header))
    if (field) assign(index, field.key)
  })
  normalized.forEach((header, index) => {
    if (!header || mapping[index] !== SKIP_COLUMN) return
    const field = fields.find(f => !taken.has(f.key) && aliases.get(f.key)!.some(a => a.length >= 5 && header.includes(a)))
    if (field) assign(index, field.key)
  })
  return mapping
}

export interface ImportSheetRow {
  // 1-based spreadsheet row, for errors and the error-rows download.
  sheetRow: number
  cells: string[]
}

export type ImportSheetParseResult =
  | { ok: true, headers: string[], rows: ImportSheetRow[] }
  | { ok: false, reason: 'noHeader' | 'noRows' | 'tooManyRows' }

const cellText = (value: unknown) => (value === undefined || value === null ? '' : String(value).trim())

// The header is the first row with any text in it. Blank rows are dropped;
// a blank header cell becomes "Column N".
export function parseImportSheet(rows: unknown[][]): ImportSheetParseResult {
  const headerIndex = rows.findIndex(row => row.some(c => cellText(c) !== ''))
  if (headerIndex === -1) return { ok: false, reason: 'noHeader' }
  const headerCells = rows[headerIndex]!.map(cellText)
  const dataRows = rows.slice(headerIndex + 1)
  // As wide as the last column with a header or any value (a sheet's range
  // often runs on past its data in blank cells).
  let width = 0
  for (const row of [headerCells, ...dataRows]) {
    for (let i = row.length - 1; i >= width; i--) {
      if (cellText(row[i]) !== '') {
        width = i + 1
        break
      }
    }
  }
  const headers = Array.from({ length: width }, (_, i) => headerCells[i] || `Column ${i + 1}`)
  const data: ImportSheetRow[] = []
  dataRows.forEach((row, offset) => {
    const cells = headers.map((_, i) => cellText(row[i]))
    if (cells.every(c => c === '')) return
    data.push({ sheetRow: headerIndex + 2 + offset, cells })
  })
  if (data.length === 0) return { ok: false, reason: 'noRows' }
  if (data.length > MAX_IMPORT_ROWS) return { ok: false, reason: 'tooManyRows' }
  return { ok: true, headers, rows: data }
}

// `required`: sets of fields of which at least one must be mapped (most
// sets hold one field; orders accept the customer's email or phone).
export interface ImportMappingProblems {
  missing: string[][]
  duplicated: string[]
}

export function importMappingProblems(mapping: string[], required: string[][]): ImportMappingProblems {
  const counts = new Map<string, number>()
  for (const target of mapping) {
    if (target !== SKIP_COLUMN) counts.set(target, (counts.get(target) ?? 0) + 1)
  }
  return {
    missing: required.filter(set => !set.some(f => counts.has(f))),
    duplicated: [...counts].filter(([, n]) => n > 1).map(([f]) => f),
  }
}

export const hasImportMappingProblems = (p: ImportMappingProblems) => p.missing.length > 0 || p.duplicated.length > 0

// The mapped values of one row: the first column mapped to each field.
export function mappedValues(cells: string[], mapping: string[]): Record<string, string> {
  const values: Record<string, string> = {}
  mapping.forEach((target, index) => {
    if (target !== SKIP_COLUMN && !values[target]) values[target] = cells[index] ?? ''
  })
  return values
}

// A problem with one row (or one order). `field` names the field it is
// about (a key of the kind's fields, or a server field); `code` is one of
// the API's 422 codes or an import-only one (imports.errors.*).
export interface ImportRowError {
  row: number
  field: string
  code: string
}

export interface ImportPreviewRow {
  sheetRow: number
  values: Record<string, string>
  error: Omit<ImportRowError, 'row'> | null
}

// What a kind's builder hands the modal: every row checked, and the records
// to send (only the valid ones).
export interface ImportPlan<P> {
  rows: ImportPreviewRow[]
  records: P[]
}

// POST /products/import, /customers/import, /orders/import. Counts are
// records (orders, not their lines). `accounts`: new customer accounts and
// their one-time passwords.
export interface ImportResult {
  created: number
  updated: number
  skipped: number
  errors: ImportRowError[]
  accounts?: ImportedAccount[]
}

export interface ImportedAccount {
  row: number
  email: string
  name: string
  temporary_password: string
}

// ── Cell parsers ─────────────────────────────────────────────────────────

// "1,250.50", "฿89", "89 บาท" → 1250.5 / 89; '' → null; NaN when unreadable.
export const parseImportNumber = (text: string): number | null => {
  const cleaned = text.replace(/[฿,\s]|บาท/g, '')
  if (!cleaned) return null
  return /^-?\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : Number.NaN
}

export const isWholeNumber = (n: number | null): n is number => n !== null && Number.isInteger(n) && n >= 0

// A cell matched against a choice's spellings (normalized): undefined when
// the cell is blank, null when it matches none.
export function parseImportChoice<T extends string>(text: string, choices: Record<T, string[]>): T | null | undefined {
  const value = normalizeHeader(text)
  if (!value) return undefined
  for (const [choice, spellings] of Object.entries(choices) as [T, string[]][]) {
    if ([choice, ...spellings].some(s => normalizeHeader(s) === value)) return choice
  }
  return null
}

export const ACTIVE_CHOICES: Record<'true' | 'false', string[]> = {
  true: ['active', 'yes', 'y', '1', 'on', 'open', 'show', 'enabled', 'เปิด', 'ใช้งาน', 'เปิดใช้งาน', 'แสดง', 'ขาย', 'วางขาย', 'ใช่'],
  false: ['inactive', 'no', 'n', '0', 'off', 'hidden', 'hide', 'disabled', 'ปิด', 'ปิดใช้งาน', 'ไม่ใช้งาน', 'ซ่อน', 'ไม่แสดง', 'ไม่ขาย', 'งดขาย', 'ไม่ใช่'],
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const digitsOnly = (text: string) => text.replace(/\D/g, '')
// A Thai phone number as the app stores it: 9-10 digits. "+66 81 234 5678"
// and "66812345678" become 0812345678; Excel's dropped leading zero
// ("812345678") stays 9 digits and is taken as a mobile number.
export const normalizeImportTel = (text: string) => {
  let digits = digitsOnly(text)
  if (digits.startsWith('66') && digits.length === 11) digits = `0${digits.slice(2)}`
  if (digits.length === 9 && /^[689]/.test(digits)) digits = `0${digits}`
  return digits
}

const pad = (n: number) => String(n).padStart(2, '0')

// A date (and optional time) cell as local 'YYYY-MM-DD HH:MM', or null.
// Reads 2025-01-31, 31/01/2025, 31-1-25 and Buddhist years (31/01/2568);
// a day-first order, as Thai and most non-US sheets write it. Excel date
// cells arrive already formatted as yyyy-mm-dd (the modal reads them so).
export function parseImportDate(text: string): string | null {
  const s = text.trim()
  if (!s) return null
  let y: number, m: number, d: number
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (dmy) [d, m, y] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])]
  else return null
  if (y < 100) y += y >= 50 ? 2400 : 2000
  if (y > 2400) y -= 543
  const date = new Date(y, m - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null
  const time = s.slice((iso ?? dmy)![0].length).match(/(\d{1,2}):(\d{2})/)
  const [hh, mm] = time ? [Number(time[1]), Number(time[2])] : [10, 0]
  if (hh > 23 || mm > 59) return null
  return `${y}-${pad(m)}-${pad(d)} ${pad(hh)}:${pad(mm)}`
}

// One cell as text, read raw (not as Excel formats it): a date cell as
// 'YYYY-MM-DD' (+ ' HH:MM' when it has a time), so a US-formatted 5/15/25
// can't be read day-first; a number without the float noise Excel stores
// (1.1000000000000001) or its display format (฿1,250.00).
export function importCellText(value: unknown): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    const date = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
    return value.getHours() || value.getMinutes() ? `${date} ${pad(value.getHours())}:${pad(value.getMinutes())}` : date
  }
  if (typeof value === 'number') return Number.isFinite(value) ? String(Number(value.toPrecision(12))) : ''
  return value == null ? '' : String(value)
}

// The rows the user should fix, as a sheet to download: the file's own
// header and cells, plus a last column saying what was wrong.
export function errorRowsSheet(headers: string[], rows: ImportSheetRow[], errors: { row: number, message: string }[], problemHeader: string): string[][] {
  const byRow = new Map(rows.map(r => [r.sheetRow, r]))
  const messages = new Map<number, string[]>()
  for (const e of errors) messages.set(e.row, [...(messages.get(e.row) ?? []), e.message])
  const sheet: string[][] = [[...headers, problemHeader]]
  for (const [row, list] of [...messages].sort(([a], [b]) => a - b)) {
    const cells = byRow.get(row)?.cells ?? headers.map(() => '')
    sheet.push([...cells, [...new Set(list)].join('; ')])
  }
  return sheet
}
