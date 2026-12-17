// Route handlers for the in-browser mock API. Mirrors the contract in
// biz_spec/api-system-spec.md: ApiResponse envelope, `{ error: { code,
// message, fields } }` errors, 401/403/404/422 where a real backend would.
import { db, save } from './db'
import { demoLineProfileForCode } from './lineDemo'
import type { MockOrder, MockProduct, MockSlip, MockStock, MockUser } from './db'
import { verifySlip } from './easyslip'
import { isOpenOnDate, openingHoursProblems, sortBreaks } from '~/composables/utils/useOpeningHours'
import { deliveryDateWindow, deliveryFeeFor, deliveryZoneOf, MAX_DELIVERY_PROMOTIONS, MAX_DELIVERY_ZONES } from '~/composables/utils/useDeliveryFee'
import { MAX_APPROVAL_QUANTITY, MAX_APPROVAL_RULES, MAX_APPROVAL_TOTAL, approvalReasons, approvalRulesHit } from '~/composables/utils/useOrderApproval'
import { MAX_CUSTOM_CHOICES, MAX_CUSTOM_OPTIONS, MAX_CUSTOM_SIZE_CM, configKey, configProblem, customUnitPrice, requiredSizes, specRows } from '~/composables/utils/useMadeToOrder'
import { isStaffRole } from '~/constants/roles'
import { shipmentProblems } from '~/composables/utils/useShipment'
import { MAX_ITEM_SIZE_CM, MAX_ITEM_WEIGHT_KG } from '~/composables/utils/useTrips'
import { fullDeliveryDays, tripRoutes, tripsOfOrder } from './trips'
import { MAX_IMPORT_ROWS } from '~/composables/utils/dataImport'
import type { ImportResult, ImportRowError } from '~/composables/utils/dataImport'
import { TERMINAL_ORDER_STATUSES, orderHasReceipt, staffNextStatuses, statusRequiresNote, customerCanCancel, customerCanSendSlip, staffCanEditOrder } from '~/composables/utils/useOrderStatus'

export interface MockRequest {
  method: string
  path: string
  params: Record<string, string | undefined>
  body: unknown
  token: string | null
}

export interface MockResult {
  status: number
  body: unknown
}

type Handler = (req: MockRequest, match: RegExpMatchArray) => Promise<MockResult> | MockResult

const ok = <T>(data: T, status = 200): MockResult => ({
  status,
  body: { data, page: 1, per_page: 200, total: Array.isArray(data) ? data.length : 1, total_page: 1, next: 0, prev: 0 },
})

const paged = <T>(items: T[], params: MockRequest['params']): MockResult => {
  const page = Math.max(1, Number(params.page) || 1)
  const perPage = Math.min(200, Math.max(1, Number(params.per_page) || 20))
  const totalPage = Math.max(1, Math.ceil(items.length / perPage))
  return {
    status: 200,
    body: {
      data: items.slice((page - 1) * perPage, page * perPage),
      page,
      per_page: perPage,
      total: items.length,
      total_page: totalPage,
      next: page < totalPage ? page + 1 : 0,
      prev: page > 1 ? page - 1 : 0,
    },
  }
}

const fail = (status: number, code: string, message: string, fields?: Record<string, string[]>): MockResult => ({
  status,
  body: { error: { code, message, ...(fields ? { fields } : {}) } },
})

// What each order line adds to a delivery promotion's spend (see qualifyingSpend).
const spendOf = (list: OrderItem[]) => list.map(i => ({ product_id: i.product_id, amount: i.line_total }))

const validation = (fields: Record<string, string[]>) => fail(422, 'VALIDATION_ERROR', 'Some fields are not valid', fields)

const toUser = (u: MockUser): User => {
  const { password, line_user_id: _lineUserId, line, ...rest } = u
  return { ...rest, preferred_branch_id: u.preferred_branch_id ?? null, line: line ?? null, has_password: !!password, latest_login: null, created_at: new Date(u.created_at), updated_at: null }
}

// LINE Login (demo): the code comes from the simulated consent page. A real
// backend exchanges it with LINE for the user's id and profile instead.
// The signup token carries the profile, standing in for a signed JWT.
const LINE_TOKEN_PREFIX = 'mock-line-signup:'
const lineTokenFor = (profile: { line_user_id: string, display_name: string, picture_url: string | null, email: string | null }) =>
  LINE_TOKEN_PREFIX + btoa(encodeURIComponent(JSON.stringify(profile)))
const profileFromLineToken = (token: string) => {
  if (!token.startsWith(LINE_TOKEN_PREFIX)) return undefined
  try {
    return JSON.parse(decodeURIComponent(atob(token.slice(LINE_TOKEN_PREFIX.length)))) as { line_user_id: string, display_name: string, picture_url: string | null }
  } catch {
    return undefined
  }
}
const lineAccountOf = (p: { display_name: string, picture_url: string | null }): LineAccount =>
  ({ display_name: p.display_name, picture_url: p.picture_url, linked_at: new Date().toISOString() })
const userByLineId = (lineUserId: string) => db().users.find(u => u.line_user_id === lineUserId)

const currentUser = (req: MockRequest): MockUser | undefined => {
  const id = Number(req.token?.replace(/^mock-token-/, ''))
  // A disabled account's open sessions stop working too.
  return db().users.find(u => u.id === id && u.is_active)
}

const field = (body: unknown, name: string): string => {
  if (body instanceof FormData) return String(body.get(name) ?? '')
  const value = (body as Record<string, unknown> | null)?.[name]
  return value == null ? '' : String(value)
}

const todayDateOnly = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const SLIP_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const SLIP_MAX_BYTES = 5 * 1024 * 1024

// Downscales an uploaded image so the demo DB fits in localStorage. A real
// backend stores the original file and returns its URL.
const storeImage = async (file: File, maxSide: number): Promise<string> => {
  let url: string
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    url = canvas.toDataURL('image/jpeg', 0.75)
  } catch {
    url = await new Promise<string>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.readAsDataURL(file)
    })
  }
  return url
}

const storeSlip = async (file: File): Promise<MockSlip> =>
  ({ url: await storeImage(file, 1000), file_name: file.name, uploaded_at: new Date().toISOString(), verification: null })

const slipError = (slip: unknown): string | null => {
  if (!(slip instanceof File) || slip.size === 0) return 'required'
  if (!SLIP_TYPES.includes(slip.type) || slip.size > SLIP_MAX_BYTES) return 'invalid_file'
  return null
}

// ── Stock ────────────────────────────────────────────────────────────────
const DEFAULT_LOW_AT = 10

const stockRow = (branchId: number, productId: number) => {
  let row = db().stock.find(s => s.branch_id === branchId && s.product_id === productId)
  if (!row) {
    row = { branch_id: branchId, product_id: productId, quantity: 0, low_stock_at: DEFAULT_LOW_AT }
    db().stock.push(row)
  }
  return row
}

// Every stock change goes through here so the item's history adds up.
const moveStock = (
  branchId: number, productId: number, change: number, reason: StockMovementReason,
  by: string, extra: { note?: string, order?: MockOrder } = {},
) => {
  // Made-to-order items have no stock to move.
  if (db().products.find(p => p.id === productId)?.kind === 'custom') return
  const row = stockRow(branchId, productId)
  if (change === 0 && reason !== 'count') return
  row.quantity += change
  const movements = db().stock_movements
  movements.push({
    id: Math.max(0, ...movements.map(x => x.id)) + 1,
    product_id: productId, branch_id: branchId, change, quantity_after: row.quantity, reason,
    note: extra.note ?? '', order_id: extra.order?.id ?? null, order_number: extra.order?.number ?? null,
    created_at: new Date().toISOString(), by_name: by,
  })
}
const setStock = (branchId: number, productId: number, quantity: number, reason: StockMovementReason, by: string, note = '') =>
  moveStock(branchId, productId, quantity - stockRow(branchId, productId).quantity, reason, by, { note })

// Gives an order's quantities back to its branch (it was cancelled).
const releaseStock = (order: MockOrder, by: string) => {
  for (const item of order.items.filter(i => i.product_id)) moveStock(order.branch_id, item.product_id, item.quantity, 'cancel', by, { order })
}

// What a customer pays for an item: contractors get its contractor price
// when it has one; everyone else the general price.
const priceFor = (p: MockProduct, tier: PriceTier) =>
  tier === 'contractor' && p.contractor_price != null ? p.contractor_price : p.price

// What the shop sees at one branch: on-sale products with their stock,
// priced for the viewer's price tier.
const productsForBranch = (branchId: number, tier: PriceTier = 'general'): Product[] => db().products
  .filter(p => p.is_active)
  .map((p) => {
    const { is_active: _a, created_at: _c, updated_at: _u, contractor_price: _cp, ...shop } = p
    // Made to order: always available, no stock.
    if (p.kind === 'custom') return { ...shop, price: priceFor(p, tier), general_price: p.price, stock: 0, in_stock: true }
    const stock = stockRow(branchId, p.id).quantity
    return { ...shop, price: priceFor(p, tier), general_price: p.price, stock, in_stock: stock > 0 }
  })

const toManaged = (p: MockProduct) => ({
  ...p,
  stock: p.kind === 'custom' ? [] : db().branches.map((b) => {
    const row = stockRow(b.id, p.id)
    return { branch_id: b.id, quantity: row.quantity, low_stock_at: row.low_stock_at }
  }),
})

// Running low at one branch: some left, at or below that branch's alert level.
const isLow = (row: MockStock) => row.quantity > 0 && row.quantity <= row.low_stock_at

// Staff → items: what needs restocking at the branches this user covers.
const stockAlerts = (user: MockUser): StockAlerts => {
  const alerts: StockAlerts = { out: 0, low: 0 }
  for (const p of db().products.filter(x => x.is_active && x.kind !== 'custom')) {
    const rows = scopedBranches(user).map(b => stockRow(b.id, p.id))
    if (rows.some(r => r.quantity === 0)) alerts.out++
    else if (rows.some(isLow)) alerts.low++
  }
  return alerts
}

// Validates the item form (multipart). Returns field errors and the parsed values.
// Made-to-order setup (JSON in the form): how it is sized, priced and optioned.
const parseCustomSpec = (raw: string, errors: Record<string, string[]>): MadeToOrderSpec | null => {
  let data: Record<string, unknown>
  try {
    data = JSON.parse(raw || 'null') ?? {}
  } catch {
    errors.custom = ['invalid']
    return null
  }
  const basis = data.basis as CustomBasis
  if (!['each', 'area', 'length'].includes(basis)) {
    errors['custom.basis'] = ['invalid']
    return null
  }
  const sizes: CustomSize[] = (Array.isArray(data.sizes) ? data.sizes : []).map((s: Record<string, unknown>) => ({ key: s?.key as CustomSizeKey, min: Number(s?.min), max: Number(s?.max) }))
  sizes.forEach((s, i) => {
    const key = (f: string) => `custom.sizes.${i}.${f}`
    if (!['width', 'height', 'length'].includes(s.key) || sizes.findIndex(o => o.key === s.key) !== i) errors[key('key')] = ['invalid']
    if (!Number.isFinite(s.min) || s.min <= 0 || s.min > MAX_CUSTOM_SIZE_CM) errors[key('min')] = ['invalid']
    if (!Number.isFinite(s.max) || s.max > MAX_CUSTOM_SIZE_CM) errors[key('max')] = ['invalid']
    else if (Number.isFinite(s.min) && s.max < s.min) errors[key('max')] = ['before_min']
  })
  // The price follows width × height (area) or length, so those sizes must be asked.
  if (requiredSizes(basis).some(k => !sizes.some(s => s.key === k))) errors['custom.sizes'] = ['required']
  const rawOptions = Array.isArray(data.options) ? data.options as Record<string, unknown>[] : []
  if (rawOptions.length > MAX_CUSTOM_OPTIONS) errors['custom.options'] = ['too_many']
  const options: CustomOption[] = rawOptions.map((o, i) => {
    const key = (f: string) => `custom.options.${i}.${f}`
    const name = String(o?.name ?? '').trim()
    if (!name) errors[key('name')] = ['required']
    else if (name.length > 40) errors[key('name')] = ['too_long']
    const rawChoices = Array.isArray(o?.choices) ? o.choices as Record<string, unknown>[] : []
    if (!rawChoices.length) errors[key('choices')] = ['required']
    else if (rawChoices.length > MAX_CUSTOM_CHOICES) errors[key('choices')] = ['too_many']
    const choices: CustomChoice[] = rawChoices.map((c, j) => {
      const label = String(c?.label ?? '').trim()
      const add = c?.add == null || c.add === '' ? 0 : Number(c.add)
      if (!label) errors[`custom.options.${i}.choices.${j}.label`] = ['required']
      else if (label.length > 40 || rawChoices.findIndex(x => String(x?.label ?? '').trim() === label) !== j) errors[`custom.options.${i}.choices.${j}.label`] = [label.length > 40 ? 'too_long' : 'duplicate']
      if (!Number.isFinite(add) || add < 0 || Math.round(add * 100) !== add * 100) errors[`custom.options.${i}.choices.${j}.add`] = ['invalid']
      return { id: Number(c?.id), label, add, per_basis: c?.per_basis === true }
    })
    if (choices.some((c, j) => !Number.isInteger(c.id) || c.id <= 0 || choices.findIndex(x => x.id === c.id) !== j)) errors[key('choices')] = ['invalid']
    return { id: Number(o?.id), name, required: o?.required === true, choices }
  })
  if (options.some((o, i) => !Number.isInteger(o.id) || o.id <= 0 || options.findIndex(x => x.id === o.id) !== i)) errors['custom.options'] = ['invalid']
  const lead = data.lead_days == null || data.lead_days === '' ? null : Number(data.lead_days)
  if (lead != null && (!Number.isInteger(lead) || lead < 0 || lead > 365)) errors['custom.lead_days'] = ['invalid']
  return { basis, sizes, options, lead_days: lead }
}

const parseProductForm = (body: unknown, existing?: MockProduct) => {
  const errors: Record<string, string[]> = {}
  // What kind of item it is cannot change once made.
  const kind: 'stock' | 'custom' = existing ? existing.kind : field(body, 'kind') === 'custom' ? 'custom' : 'stock'
  const custom = kind === 'custom' ? parseCustomSpec(field(body, 'custom'), errors) : null
  if (kind === 'custom' && !custom && !Object.keys(errors).some(k => k.startsWith('custom'))) errors.custom = ['required']
  const sku = field(body, 'sku').trim().toUpperCase()
  const name = field(body, 'name').trim()
  const unit = field(body, 'unit').trim()
  const description = field(body, 'description').trim()
  const categoryId = Number(field(body, 'category_id'))
  const price = Number(field(body, 'price'))
  const isActive = field(body, 'is_active') !== 'false' && field(body, 'is_active') !== '0'
  // Per branch: opening/new `quantity` (optional on edit) and the branch's
  // `low_stock_at` alert level.
  let stock: { branch_id: number, quantity?: number, low_stock_at?: number }[] = []
  try {
    stock = kind === 'custom' ? [] : JSON.parse(field(body, 'stock') || '[]')
  } catch {
    errors.stock = ['invalid']
  }

  if (!sku) errors.sku = ['required']
  else if (sku.length > 30) errors.sku = ['too_long']
  else if (db().products.some(p => p.id !== existing?.id && p.sku.toUpperCase() === sku)) errors.sku = ['duplicate']
  if (!name) errors.name = ['required']
  else if (name.length > 120) errors.name = ['too_long']
  if (!unit) errors.unit = ['required']
  if (description.length > 300) errors.description = ['too_long']
  if (!db().categories.some(c => c.id === categoryId)) errors.category_id = ['not_an_option']
  if (!field(body, 'price').trim()) errors.price = ['required']
  else if (!Number.isFinite(price) || price <= 0) errors.price = ['invalid']
  // Optional: empty = contractors pay the general price. Never above it.
  const contractorRaw = field(body, 'contractor_price').trim()
  const contractorPrice = contractorRaw ? Number(contractorRaw) : null
  if (contractorPrice !== null) {
    if (!Number.isFinite(contractorPrice) || contractorPrice <= 0) errors.contractor_price = ['invalid']
    else if (Number.isFinite(price) && contractorPrice > price) errors.contractor_price = ['above_price']
  }
  // Weight and size per unit, for delivery trips: all optional, more than 0.
  const sizeOf = (name: string, max: number) => {
    const raw = field(body, name).trim()
    if (!raw) return null
    const n = Number(raw)
    if (!Number.isFinite(n) || n <= 0 || n > max || Math.round(n * 1000) !== n * 1000) {
      errors[name] = ['invalid']
      return null
    }
    return n
  }
  const weightKg = sizeOf('weight_kg', MAX_ITEM_WEIGHT_KG)
  const lengthCm = sizeOf('length_cm', MAX_ITEM_SIZE_CM)
  const widthCm = sizeOf('width_cm', MAX_ITEM_SIZE_CM)
  const heightCm = sizeOf('height_cm', MAX_ITEM_SIZE_CM)
  const needsCrane = field(body, 'needs_crane') === 'true' || field(body, 'needs_crane') === '1'
  for (const row of stock) {
    const bad = (n: unknown) => n !== undefined && (!Number.isInteger(n) || (n as number) < 0)
    if (!db().branches.some(b => b.id === row.branch_id) || bad(row.quantity) || bad(row.low_stock_at)) errors.stock = ['invalid']
  }
  const image = body instanceof FormData ? body.get('image') : null
  if (image instanceof File && image.size > 0 && slipError(image)) errors.image = ['invalid_file']

  return {
    errors,
    values: { kind, custom, sku, name, unit, description, category_id: categoryId, price: Math.round(price * 100) / 100, contractor_price: contractorPrice === null ? null : Math.round(contractorPrice * 100) / 100, is_active: isActive, weight_kg: kind === 'custom' ? null : weightKg, length_cm: kind === 'custom' ? null : lengthCm, width_cm: kind === 'custom' ? null : widthCm, height_cm: kind === 'custom' ? null : heightCm, needs_crane: kind === 'custom' ? false : needsCrane },
    stock,
    image: image instanceof File && image.size > 0 ? image : null,
    removeImage: field(body, 'remove_image') === '1',
  }
}

// Branch form (JSON body). Codes are short upper-case tags (BPL, NNK) and
// unique, like names; payment fields nest under `payment.` in errors.
const BRANCH_CODE = /^[A-Z0-9-]{2,10}$/
const MAX_PAYMENT_ACCOUNTS = 10
const parseBranchForm = (body: unknown, existing?: Branch) => {
  const raw = (body ?? {}) as Record<string, unknown>
  const pay = (raw.payment ?? {}) as Record<string, unknown>
  const delivery = (raw.delivery ?? {}) as Record<string, unknown>
  const approval = (raw.approval ?? {}) as Record<string, unknown>
  const text = (v: unknown) => (v == null ? '' : String(v).trim())
  const toAccount = (a: Record<string, unknown>, fallbackId: number, active: boolean): BranchPaymentAccountEntry => ({
    id: Number(a?.id) || fallbackId,
    bank_name: text(a?.bank_name),
    account_name: text(a?.account_name),
    account_number: text(a?.account_number),
    promptpay_id: text(a?.promptpay_id) || null,
    is_active: active,
  })
  const listed = Array.isArray(raw.payment_accounts)
  const accounts: BranchPaymentAccountEntry[] = listed
    ? (raw.payment_accounts as Record<string, unknown>[]).map((a, i) => toAccount(a, i + 1, a?.is_active === true || a?.is_active === 'true'))
    : [toAccount(pay, 1, true)]
  const values = {
    code: text(raw.code).toUpperCase(),
    name: text(raw.name),
    address: text(raw.address),
    tel: text(raw.tel),
    opening_hours: (Array.isArray(raw.opening_hours) ? raw.opening_hours : []).map((d: Record<string, unknown>) => ({
      day: Number(d?.day),
      is_open: d?.is_open !== false,
      open: text(d?.open),
      close: text(d?.close),
      breaks: sortBreaks((Array.isArray(d?.breaks) ? d.breaks : []).map((b: Record<string, unknown>) => ({ start: text(b?.start), end: text(b?.end) }))),
    })) as BranchDayHours[],
    map_url: text(raw.map_url) || null,
    is_active: raw.is_active !== false && raw.is_active !== 'false',
    // `payment` is what customers pay to: the active one of `payment_accounts`
    // (a lone `payment` in the body is taken as the branch's only account).
    payment: accounts.find(a => a.is_active) ?? accounts[0]!,
    payment_accounts: accounts,
    // Limits for holding a customer's order for approval; empty = no limit.
    approval: {
      min_total: approval.min_total == null || approval.min_total === '' ? null : Number(approval.min_total),
      min_quantity: approval.min_quantity == null || approval.min_quantity === '' ? null : Number(approval.min_quantity),
      item_rules: (Array.isArray(approval.item_rules) ? approval.item_rules : []).map((r: Record<string, unknown>) => ({
        id: Number(r?.id),
        name: text(r?.name),
        product_ids: Array.isArray(r?.product_ids) ? [...new Set((r.product_ids as unknown[]).map(Number))] : [],
        min_quantity: r?.min_quantity == null || r.min_quantity === '' ? Number.NaN : Number(r.min_quantity),
      })),
    } as BranchApproval,
    delivery: {
      // Off unless asked for: delivery needs its areas set up first.
      enabled: delivery.enabled === true || delivery.enabled === 'true',
      zones: (Array.isArray(delivery.zones) ? delivery.zones : []).map((z: Record<string, unknown>) => ({
        id: Number(z?.id),
        name: text(z?.name),
        fee: z?.fee == null || z.fee === '' ? Number.NaN : Number(z.fee),
        distance_km: z?.distance_km == null || z.distance_km === '' ? 0 : Number(z.distance_km),
      })) as DeliveryZone[],
      rate_per_km: delivery.rate_per_km == null || delivery.rate_per_km === '' ? null : Number(delivery.rate_per_km),
      min_days: delivery.min_days == null || delivery.min_days === '' ? null : Number(delivery.min_days),
      max_days: delivery.max_days == null || delivery.max_days === '' ? null : Number(delivery.max_days),
      promotions: (Array.isArray(delivery.promotions) ? delivery.promotions : []).map((p: Record<string, unknown>) => ({
        id: Number(p?.id),
        name: text(p?.name),
        min_subtotal: p?.min_subtotal == null || p.min_subtotal === '' ? Number.NaN : Number(p.min_subtotal),
        free_km: p?.free_km == null || p.free_km === '' ? null : Number(p.free_km),
        starts_on: text(p?.starts_on) || null,
        ends_on: text(p?.ends_on) || null,
        excluded_product_ids: Array.isArray(p?.excluded_product_ids) ? [...new Set((p.excluded_product_ids as unknown[]).map(Number))] : [],
      })) as DeliveryPromotion[],
    },
  }
  const errors: Record<string, string[]> = {}
  const others = db().branches.filter(b => b.id !== existing?.id)
  if (!values.code) errors.code = ['required']
  else if (!BRANCH_CODE.test(values.code)) errors.code = ['invalid']
  else if (others.some(b => b.code === values.code)) errors.code = ['duplicate']
  if (!values.name) errors.name = ['required']
  else if (values.name.length > 80) errors.name = ['too_long']
  else if (others.some(b => b.name === values.name)) errors.name = ['duplicate']
  if (!values.address) errors.address = ['required']
  else if (values.address.length > 300) errors.address = ['too_long']
  const telDigits = values.tel.replace(/\D/g, '')
  if (!values.tel) errors.tel = ['required']
  else if (telDigits.length < 9 || telDigits.length > 10) errors.tel = ['invalid']
  const hours = openingHoursProblems(values.opening_hours)
  if (hours === 'shape') errors.opening_hours = ['invalid']
  else for (const [i, problem] of Object.entries(hours)) errors[`opening_hours.${i}`] = [problem]
  if (values.map_url && !/^https?:\/\//.test(values.map_url)) errors.map_url = ['invalid']
  // Transfer accounts: at least one, each complete, exactly one active.
  if (!listed && !(raw.payment_accounts === undefined)) errors.payment_accounts = ['invalid']
  if (listed) {
    const list = values.payment_accounts
    if (!list.length) errors.payment_accounts = ['required']
    else if (list.length > MAX_PAYMENT_ACCOUNTS) errors.payment_accounts = ['too_many']
    else if (list.filter(a => a.is_active).length !== 1) errors.payment_accounts = ['one_active']
    else if (new Set(list.map(a => a.id)).size !== list.length || list.some(a => !Number.isInteger(a.id) || a.id < 1)) errors.payment_accounts = ['invalid']
    list.forEach((a, i) => {
      for (const key of ['bank_name', 'account_name', 'account_number'] as const) {
        if (!a[key]) errors[`payment_accounts.${i}.${key}`] = ['required']
      }
    })
  } else {
    for (const key of ['bank_name', 'account_name', 'account_number'] as const) {
      if (!values.payment[key]) errors[`payment.${key}`] = ['required']
    }
  }
  // Approval limits: a positive amount (baht or satang) and a whole quantity, or none.
  const { min_total: limitTotal, min_quantity: limitQuantity } = values.approval
  if (limitTotal != null && (!Number.isFinite(limitTotal) || limitTotal <= 0 || limitTotal > MAX_APPROVAL_TOTAL || Math.round(limitTotal * 100) !== limitTotal * 100)) errors['approval.min_total'] = ['invalid']
  if (limitQuantity != null && (!Number.isInteger(limitQuantity) || limitQuantity < 1 || limitQuantity > MAX_APPROVAL_QUANTITY)) errors['approval.min_quantity'] = ['invalid']
  // Item rules: a name, at least one catalog item, a whole quantity.
  const rules = values.approval.item_rules
  if (rules.length > MAX_APPROVAL_RULES) errors['approval.item_rules'] = ['too_many']
  rules.forEach((rule, i) => {
    const key = (field: string) => `approval.item_rules.${i}.${field}`
    if (!Number.isInteger(rule.id) || rule.id <= 0 || rules.findIndex(r => r.id === rule.id) !== i) errors[key('id')] = ['invalid']
    if (!rule.name) errors[key('name')] = ['required']
    else if (rule.name.length > 60) errors[key('name')] = ['too_long']
    if (!rule.product_ids.length) errors[key('product_ids')] = ['required']
    else if (rule.product_ids.some(id => !Number.isInteger(id) || id <= 0)) errors[key('product_ids')] = ['invalid']
    if (!Number.isInteger(rule.min_quantity) || rule.min_quantity < 1 || rule.min_quantity > MAX_APPROVAL_QUANTITY) errors[key('min_quantity')] = ['invalid']
  })
  // Delivery areas: at least one while delivery is on, each named once
  // with a fee of 0 or more (whole baht or satang).
  const zones = values.delivery.zones
  if (values.delivery.enabled && !zones.length) errors['delivery.zones'] = ['required']
  else if (zones.length > MAX_DELIVERY_ZONES) errors['delivery.zones'] = ['too_many']
  const seenNames = new Set<string>()
  const seenIds = new Set<number>()
  zones.forEach((z, i) => {
    if (!Number.isInteger(z.id) || z.id < 1 || seenIds.has(z.id)) errors['delivery.zones'] = ['invalid']
    seenIds.add(z.id)
    const key = z.name.toLowerCase()
    if (!z.name) errors[`delivery.zones.${i}.name`] = ['required']
    else if (z.name.length > 60) errors[`delivery.zones.${i}.name`] = ['too_long']
    else if (seenNames.has(key)) errors[`delivery.zones.${i}.name`] = ['duplicate']
    seenNames.add(key)
    if (!Number.isFinite(z.fee) || z.fee < 0 || Math.round(z.fee * 100) !== z.fee * 100) errors[`delivery.zones.${i}.fee`] = ['invalid']
    // Km from the branch (up to 2 decimals); required when priced per km.
    if (!Number.isFinite(z.distance_km) || z.distance_km < 0 || z.distance_km > 1000 || Math.round(z.distance_km * 100) !== z.distance_km * 100) errors[`delivery.zones.${i}.distance_km`] = ['invalid']
    else if (values.delivery.enabled && values.delivery.rate_per_km != null && z.distance_km <= 0) errors[`delivery.zones.${i}.distance_km`] = ['required']
  })
  // Per-km rate (whole baht or satang), when the branch prices by distance.
  const rate = values.delivery.rate_per_km
  if (rate != null && (!Number.isFinite(rate) || rate < 0 || Math.round(rate * 100) !== rate * 100)) errors['delivery.rate_per_km'] = ['invalid']
  // Delivery period: whole days after the order (0-60), both or neither, min not above max.
  const { min_days: minDays, max_days: maxDays } = values.delivery
  const wholeDays = (n: number | null) => n == null || (Number.isInteger(n) && n >= 0 && n <= 60)
  if (!wholeDays(minDays)) errors['delivery.min_days'] = ['invalid']
  if (!wholeDays(maxDays)) errors['delivery.max_days'] = ['invalid']
  if (values.delivery.enabled && (minDays == null) !== (maxDays == null)) errors[minDays == null ? 'delivery.min_days' : 'delivery.max_days'] = ['required']
  else if (minDays != null && maxDays != null && !errors['delivery.min_days'] && !errors['delivery.max_days'] && maxDays < minDays) errors['delivery.max_days'] = ['before_min']
  // The promotions: each a spend to reach, km free (empty = all free) and its
  // days. Several are fine, even on the same days (the customer gets the best one).
  const promos = values.delivery.promotions
  const day = /^\d{4}-\d{2}-\d{2}$/
  if (promos.length > MAX_DELIVERY_PROMOTIONS) errors['delivery.promotions'] = ['too_many']
  promos.forEach((promo, i) => {
    const key = (field: string) => `delivery.promotions.${i}.${field}`
    if (!Number.isInteger(promo.id) || promo.id <= 0 || promos.findIndex(p => p.id === promo.id) !== i) errors[key('id')] = ['invalid']
    if (promo.name.length > 60) errors[key('name')] = ['too_long']
    if (!Number.isFinite(promo.min_subtotal) || promo.min_subtotal < 0) errors[key('min_subtotal')] = ['invalid']
    if (promo.free_km != null && (!Number.isFinite(promo.free_km) || promo.free_km <= 0)) errors[key('free_km')] = ['invalid']
    if (promo.excluded_product_ids.some(id => !Number.isInteger(id) || id <= 0)) errors[key('excluded_product_ids')] = ['invalid']
    if (promo.starts_on && !day.test(promo.starts_on)) errors[key('starts_on')] = ['invalid']
    if (promo.ends_on && !day.test(promo.ends_on)) errors[key('ends_on')] = ['invalid']
    else if (promo.starts_on && promo.ends_on && day.test(promo.starts_on) && promo.ends_on < promo.starts_on) errors[key('ends_on')] = ['before_start']
  })
  // Customers need somewhere to order from.
  if (existing?.is_active && !values.is_active && !others.some(b => b.is_active)) errors.is_active = ['last_active']
  return { errors, values }
}

// Staff work the branches they're assigned to; Admin works all of them and
// alone manages the catalog, branches and staff accounts.
const staffOnly = (user: MockUser) => (isStaffRole(user.role) ? null : fail(403, 'FORBIDDEN', 'Staff only'))
const adminOnly = (user: MockUser) => (user.role === 'Admin' ? null : fail(403, 'FORBIDDEN', 'Admin only'))
const canAccessBranch = (user: MockUser, branchId: number) =>
  user.role === 'Admin' || (user.role === 'Staff' && user.branch_ids.includes(branchId))
const scopedBranches = (user: MockUser) => db().branches.filter(b => canAccessBranch(user, b.id))

// One unread line in the customer's bell per staff update.
const notifyCustomer = (order: MockOrder, status: OrderStatus, note: string) => {
  const list = db().notifications
  list.push({
    id: Math.max(0, ...list.map(n => n.id)) + 1, user_id: order.customer_id, order_id: order.id, order_number: order.number,
    status, note, created_at: new Date().toISOString(), read_at: null,
  })
}

const toStaff = (u: MockUser): StaffMember => ({
  id: u.id, first_name: u.first_name, last_name: u.last_name, email: u.email, tel: u.tel,
  role: u.role as StaffMember['role'], branch_ids: u.branch_ids, is_active: u.is_active,
  must_change_password: u.must_change_password, created_at: u.created_at,
})

const parseStaffForm = (body: unknown, existing?: MockUser) => {
  const raw = (body ?? {}) as Record<string, unknown>
  const text = (v: unknown) => (v == null ? '' : String(v).trim())
  const values = {
    first_name: text(raw.first_name),
    last_name: text(raw.last_name),
    email: text(raw.email).toLowerCase(),
    tel: text(raw.tel).replace(/\D/g, ''),
    role: text(raw.role) as StaffMember['role'],
    branch_ids: (Array.isArray(raw.branch_ids) ? raw.branch_ids : []).map(Number),
    is_active: raw.is_active !== false && raw.is_active !== 'false',
  }
  const errors: Record<string, string[]> = {}
  if (!values.first_name) errors.first_name = ['required']
  if (!values.last_name) errors.last_name = ['required']
  if (!values.email) errors.email = ['required']
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = ['invalid']
  else if (db().users.some(u => u.id !== existing?.id && u.email.toLowerCase() === values.email)) errors.email = ['duplicate']
  if (!values.tel) errors.tel = ['required']
  else if (values.tel.length < 9 || values.tel.length > 10) errors.tel = ['invalid']
  if (!['Staff', 'Admin'].includes(values.role)) errors.role = ['not_an_option']
  if (values.branch_ids.some(id => !db().branches.some(b => b.id === id))) errors.branch_ids = ['invalid']
  else if (values.role === 'Staff' && !values.branch_ids.length) errors.branch_ids = ['required']
  if (values.role === 'Admin') values.branch_ids = []
  return { errors, values }
}

const tempPassword = () => `SP-${Math.random().toString(36).slice(2, 6).toUpperCase()}${Math.floor(1000 + Math.random() * 9000)}`

const TAX_ID = /^\d{13}$/
const parseTaxInvoice = (raw: unknown): { value: TaxInvoiceRequest | null, errors: Record<string, string[]> } => {
  if (raw == null || raw === '') return { value: null, errors: {} }
  let data: Record<string, unknown>
  try {
    data = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>
  } catch {
    return { value: null, errors: { tax_invoice: ['invalid'] } }
  }
  if (!data) return { value: null, errors: {} }
  const text = (v: unknown) => (v == null ? '' : String(v).trim())
  const value = { name: text(data.name), tax_id: text(data.tax_id).replace(/\D/g, ''), branch_label: text(data.branch_label) || 'สำนักงานใหญ่', address: text(data.address) }
  const errors: Record<string, string[]> = {}
  if (!value.name) errors['tax_invoice.name'] = ['required']
  if (!value.tax_id) errors['tax_invoice.tax_id'] = ['required']
  else if (!TAX_ID.test(value.tax_id)) errors['tax_invoice.tax_id'] = ['invalid']
  if (!value.address) errors['tax_invoice.address'] = ['required']
  return { value, errors }
}

const nextOrderNumber = () => {
  const d = new Date()
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  const seq = db().orders.filter(o => o.number.startsWith(`SP${ymd}`)).length + 1
  return `SP${ymd}-${String(seq).padStart(4, '0')}`
}

const pushStatus = (order: MockOrder, status: OrderStatus, note: string, by: MockUser) => {
  const now = new Date().toISOString()
  order.status = status
  order.updated_at = now
  order.status_history.push({ status, note, created_at: now, created_by_name: `${by.first_name} ${by.last_name}`.trim() })
}

// Wrap a handler that needs a signed-in user.
const authed = (fn: (req: MockRequest, match: RegExpMatchArray, user: MockUser) => Promise<MockResult> | MockResult): Handler =>
  (req, match) => {
    const user = currentUser(req)
    if (!user) return fail(401, 'UNAUTHORIZED', 'Not signed in')
    return fn(req, match, user)
  }

const canSeeOrder = (user: MockUser, order: MockOrder) =>
  user.role === 'Customer' ? order.customer_id === user.id : canAccessBranch(user, order.branch_id)

const findOrderFor = (id: number, user: MockUser) => {
  const order = db().orders.find(o => o.id === id)
  return order && canSeeOrder(user, order) ? order : undefined
}

// ── Order lines (create + edit) ──────────────────────────────────────────
// A line is a catalog item (`product_id`) or one typed in by hand
// (`product_id` 0 / absent: `name`, `unit`, `unit_price`; no stock). Staff may
// set any line's `unit_price`; customers always pay the catalog price.
const MANUAL_NAME_MAX = 120
const MANUAL_UNIT_MAX = 20
const MAX_UNIT_PRICE = 9_999_999
const buildOrderItems = (raw: unknown, o: { branchId: number, tier: PriceTier, staff: boolean, existing?: OrderItem[] }): { items: OrderItem[], error: string | null } => {
  if (!Array.isArray(raw) || !raw.length) return { items: [], error: 'required' }
  const items: OrderItem[] = []
  let error: string | null = null
  const flag = (code: string) => {
    // out_of_stock outranks insufficient_stock outranks invalid.
    const rank = ['invalid', 'insufficient_stock', 'out_of_stock']
    if (!error || rank.indexOf(code) > rank.indexOf(error)) error = code
  }
  const wanted = new Map<number, { quantity: number, unit_price: unknown }>()
  const manual: OrderItem[] = []
  // Made to order: each pick is its own line (never merged), sized and priced by its setup.
  const customLines: { productId: number, quantity: number, config: LineConfig | null, unit_price: number | null }[] = []
  for (const l of raw as Record<string, unknown>[]) {
    const quantity = Math.floor(Number(l?.quantity))
    if (!Number.isFinite(quantity) || quantity < 1) {
      flag('invalid')
      continue
    }
    const productId = Number(l.product_id) || 0
    const price = l.unit_price == null || l.unit_price === '' ? null : Number(l.unit_price)
    if (price != null && (!Number.isFinite(price) || price < 0 || price > MAX_UNIT_PRICE)) {
      flag('invalid')
      continue
    }
    if (productId && db().products.find(p => p.id === productId)?.kind === 'custom') {
      const rawConfig = (l.config ?? null) as { sizes?: Record<string, unknown>, options?: Record<string, unknown> } | null
      const config: LineConfig | null = rawConfig
        ? {
            sizes: Object.fromEntries(Object.entries(rawConfig.sizes ?? {}).map(([k, v]) => [k, Number(v)])) as LineConfig['sizes'],
            options: Object.fromEntries(Object.entries(rawConfig.options ?? {}).map(([k, v]) => [Number(k), Number(v)])),
          }
        : null
      customLines.push({ productId, quantity, config, unit_price: price })
    } else if (productId) {
      const seen = wanted.get(productId)
      wanted.set(productId, { quantity: (seen?.quantity ?? 0) + quantity, unit_price: price ?? seen?.unit_price })
    } else {
      const name = String(l.name ?? '').trim()
      const unit = String(l.unit ?? '').trim()
      if (!o.staff || !name || name.length > MANUAL_NAME_MAX || !unit || unit.length > MANUAL_UNIT_MAX || price == null) {
        flag('invalid')
        continue
      }
      const unitPrice = money(price)
      manual.push({ product_id: 0, sku: '', name, unit, unit_price: unitPrice, quantity, line_total: money(unitPrice * quantity) })
    }
  }
  for (const [productId, line] of wanted) {
    const before = o.existing?.find(i => i.product_id === productId)
    const product = db().products.find(p => p.id === productId)
    if (!product || (!before && !product.is_active)) {
      flag('invalid')
      continue
    }
    // What the order already holds counts as available.
    const available = stockRow(o.branchId, productId).quantity + (before?.quantity ?? 0)
    if (available <= 0) flag('out_of_stock')
    else if (line.quantity > available) flag('insufficient_stock')
    const unitPrice = o.staff && line.unit_price != null ? money(Number(line.unit_price)) : (before?.unit_price ?? priceFor(product, o.tier))
    items.push({ product_id: productId, sku: product.sku, name: product.name, unit: product.unit, unit_price: unitPrice, quantity: line.quantity, line_total: money(unitPrice * line.quantity) })
  }
  for (const line of customLines) {
    const product = db().products.find(p => p.id === line.productId)!
    const spec = product.custom
    const before = o.existing?.find(i => i.product_id === line.productId && configKey(i.config) === configKey(line.config))
    if (!spec || (!before && !product.is_active) || !line.config || configProblem(spec, line.config)) {
      flag('invalid')
      continue
    }
    const computed = customUnitPrice(spec, priceFor(product, o.tier), line.config)!
    const unitPrice = o.staff && line.unit_price != null ? money(line.unit_price) : (before?.unit_price ?? computed)
    items.push({ product_id: product.id, sku: product.sku, name: product.name, unit: product.unit, unit_price: unitPrice, quantity: line.quantity, line_total: money(unitPrice * line.quantity), config: line.config, spec: specRows(spec, line.config) })
  }
  return { items: [...items, ...manual], error }
}

const NOTE_MAX = 1000
const PAID_AT_COUNTER_NOTE = 'ชำระที่ร้านแล้ว'
// Items can change until the payment is confirmed (the amount to check moves with them).
const ITEM_EDIT_STATUSES: OrderStatus[] = ['awaiting_payment', 'pending_review', 'payment_rejected']
const staffName = (u: MockUser) => `${u.first_name} ${u.last_name}`.trim()

// ── Payments: derived from orders ────────────────────────────────────────
const PAID_STATUSES: OrderStatus[] = ['confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed']
const PAYMENT_STATE: Partial<Record<OrderStatus, PaymentState>> = {
  awaiting_payment: 'awaiting',
  pending_review: 'to_check',
  payment_rejected: 'rejected',
  cancelled: 'cancelled',
}
const paymentRow = (o: MockOrder): PaymentRow | null => {
  // Not approved yet: nothing to pay, so no payment row.
  if (o.status === 'pending_approval') return null
  const state = PAYMENT_STATE[o.status] ?? 'paid'
  // A cancelled order nobody paid for has no payment to show.
  if (state === 'cancelled' && !o.slip) return null
  const paidEvent = o.status_history.find(e => PAID_STATUSES.includes(e.status))
  return {
    id: o.id,
    order_number: o.number,
    customer_id: o.customer_id,
    contact_name: o.contact_name,
    branch_id: o.branch_id,
    branch_name: o.branch_name,
    order_status: o.status,
    state,
    method: o.slip ? 'transfer' : state === 'paid' ? 'counter' : null,
    order_total: o.total,
    amount_due: o.amount_due ?? o.total,
    paid_at: state === 'paid' ? (paidEvent?.created_at ?? o.created_at) : null,
    created_at: o.created_at,
    updated_at: o.updated_at,
    slip: o.slip,
  }
}
const paymentRows = (user: MockUser): PaymentRow[] =>
  db().orders.filter(o => canSeeOrder(user, o)).map(paymentRow).filter((r): r is PaymentRow => !!r)
// Slips waiting for staff are checked on arrival; catch up on any that were not.
const checkWaitingSlips = async (user: MockUser) => {
  for (const o of db().orders) {
    if (o.status === 'pending_review' && o.slip && !o.slip.verification && canSeeOrder(user, o)) o.slip.verification = await verifySlip(o, o.slip, null)
  }
  save()
}
const paymentSummary = (user: MockUser): PaymentSummary => {
  const rows = paymentRows(user)
  const today = todayDateOnly()
  const paidToday = rows.filter(r => r.state === 'paid' && r.paid_at && localDate(r.paid_at) === today)
  const count = (state: PaymentState) => rows.filter(r => r.state === state).length
  return {
    to_check: count('to_check'),
    awaiting: count('awaiting'),
    rejected: count('rejected'),
    paid: count('paid'),
    cancelled: count('cancelled'),
    flagged: rows.filter(r => r.state === 'to_check' && r.slip?.verification && r.slip.verification.status !== 'verified').length,
    paid_today_count: paidToday.length,
    paid_today_amount: Math.round(paidToday.reduce((sum, r) => sum + r.order_total, 0) * 100) / 100,
    slips_checked: rows.filter(r => r.slip?.verification).length,
    slips_verified: rows.filter(r => r.slip?.verification?.status === 'verified').length,
  }
}
const orderInternal = (orderId: number): OrderInternal => {
  const note = db().order_notes.find(n => n.order_id === orderId)
  return {
    note: note ? { body: note.body, updated_at: note.updated_at, updated_by_name: note.updated_by_name } : null,
    comments: db().order_comments
      .filter(c => c.order_id === orderId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map(({ order_id: _o, ...c }) => c),
  }
}

// ── Sales report ──
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const localDate = (iso: string | Date) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const shiftDate = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + days)
  return localDate(d)
}
const daysBetween = (from: string, to: string) =>
  Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86_400_000) + 1
const money = (n: number) => Math.round(n * 100) / 100

// ── Customers (Staff) ──
// Staff see the customers who have ordered at their branches; Admin sees
// every customer account. Figures count only the orders this user can see
// (and, with a branch filter, only that branch's).
const inScope = (user: MockUser, branchId: number | null = null) => (o: MockOrder) =>
  canSeeOrder(user, o) && (!branchId || o.branch_id === branchId)

const customerOrders = (customer: MockUser, user: MockUser, branchId: number | null = null) =>
  db().orders.filter(o => o.customer_id === customer.id && inScope(user, branchId)(o))

// A branch filter (Admin: any; Staff: their own) narrows to customers who
// ordered there.
const visibleCustomers = (user: MockUser, branchId: number | null = null) => db().users.filter(u =>
  u.role === 'Customer'
  && ((user.role === 'Admin' && !branchId) || db().orders.some(o => o.customer_id === u.id && inScope(user, branchId)(o))))

const paidOf = (orders: MockOrder[]) => orders.filter(o => orderHasReceipt(o.status))
const latestAt = (orders: MockOrder[]) =>
  orders.reduce<string | null>((latest, o) => (!latest || o.created_at > latest ? o.created_at : latest), null)

// The segments a customer carries, in the order staff created them.
const segmentsOf = (customerId: number): CustomerSegmentRef[] => {
  const ids = db().customer_segments[customerId] ?? []
  return db().segments.filter(s => ids.includes(s.id)).map(s => ({ id: s.id, name: s.name }))
}

const SEGMENT_NAME_MAX = 40
const SEGMENT_DESCRIPTION_MAX = 200
// Name (required, unique ignoring case) and optional description.
const segmentInput = (body: unknown, selfId: number | null): { value: CustomerSegmentPayload } | { error: MockResult } => {
  const raw = (body ?? {}) as Record<string, unknown>
  const name = String(raw.name ?? '').trim()
  const description = String(raw.description ?? '').trim()
  const errors: Record<string, string[]> = {}
  if (!name) errors.name = ['required']
  else if (name.length > SEGMENT_NAME_MAX) errors.name = ['too_long']
  else if (db().segments.some(x => x.id !== selfId && x.name.toLowerCase() === name.toLowerCase())) errors.name = ['duplicate']
  if (description.length > SEGMENT_DESCRIPTION_MAX) errors.description = ['too_long']
  return Object.keys(errors).length ? { error: validation(errors) } : { value: { name, description } }
}

const toCustomer = (customer: MockUser, user: MockUser, branchId: number | null = null): CustomerSummary => {
  const orders = customerOrders(customer, user, branchId)
  const paid = paidOf(orders)
  return {
    id: customer.id,
    first_name: customer.first_name,
    last_name: customer.last_name,
    email: customer.email,
    tel: customer.tel,
    is_active: customer.is_active,
    price_tier: customer.price_tier,
    created_at: customer.created_at,
    orders: orders.length,
    open_orders: orders.filter(o => !TERMINAL_ORDER_STATUSES.includes(o.status)).length,
    total_spent: money(paid.reduce((t, o) => t + o.total, 0)),
    last_order_at: latestAt(orders),
    paid_orders: paid.length,
    segments: segmentsOf(customer.id),
  }
}

const toCustomerDetail = (customer: MockUser, user: MockUser): CustomerDetail => {
  const summary = toCustomer(customer, user)
  const orders = customerOrders(customer, user).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const paid = paidOf(orders)
  const note = db().customer_notes.find(n => n.customer_id === customer.id)
  const branchCounts = new Map<string, number>()
  for (const o of orders) branchCounts.set(o.branch_name, (branchCounts.get(o.branch_name) ?? 0) + 1)

  const byBranch: CustomerBranchFigures[] = db().branches
    .filter(b => orders.some(o => o.branch_id === b.id))
    .map((b) => {
      const here = orders.filter(o => o.branch_id === b.id)
      const herePaid = paidOf(here)
      const spent = money(herePaid.reduce((t, o) => t + o.total, 0))
      return {
        branch_id: b.id,
        branch_name: b.name,
        orders: here.length,
        paid_orders: herePaid.length,
        total_spent: spent,
        average_order: herePaid.length ? money(spent / herePaid.length) : 0,
        last_order_at: latestAt(here),
        share: summary.total_spent ? Math.round((spent / summary.total_spent) * 100) : 0,
      }
    })
    .sort((a, b) => b.total_spent - a.total_spent || b.orders - a.orders)

  const now = new Date()
  const byMonth = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const inMonth = paid.filter(o => localDate(o.created_at).startsWith(month))
    return { month, sales: money(inMonth.reduce((t, o) => t + o.total, 0)), orders: inMonth.length }
  })

  const products = new Map<number, CustomerDetail['top_products'][number]>()
  for (const o of paid) {
    for (const i of o.items) {
      // A manual line (no catalog item) is in the totals, not in item reports.
      if (!i.product_id) continue
      const row = products.get(i.product_id) ?? { product_id: i.product_id, name: i.name, unit: i.unit, quantity: 0, sales: 0 }
      row.quantity += i.quantity
      row.sales = money(row.sales + i.line_total)
      products.set(i.product_id, row)
    }
  }

  const paidAsc = [...paid].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const span = paidAsc.length >= 2
    ? (new Date(paidAsc.at(-1)!.created_at).getTime() - new Date(paidAsc[0]!.created_at).getTime()) / 86_400_000
    : null

  return {
    ...summary,
    average_order: paid.length ? money(summary.total_spent / paid.length) : 0,
    cancelled_orders: orders.filter(o => o.status === 'cancelled').length,
    favourite_branch: [...branchCounts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    delivery_share: orders.length ? Math.round((orders.filter(o => o.fulfillment === 'delivery').length / orders.length) * 100) : 0,
    addresses: [...new Set(orders.map(o => o.delivery_address?.trim()).filter((a): a is string => !!a))].slice(0, 3),
    note: note ? { body: note.body, updated_at: note.updated_at, updated_by_name: note.updated_by_name } : null,
    first_order_at: paidAsc[0]?.created_at ?? null,
    days_between_orders: span == null ? null : Math.round((span / (paidAsc.length - 1)) * 10) / 10,
    orders_90d: paid.filter(o => now.getTime() - new Date(o.created_at).getTime() <= 90 * 86_400_000).length,
    by_branch: byBranch,
    by_month: byMonth,
    top_products: [...products.values()].sort((a, b) => b.sales - a.sales).slice(0, 5),
  }
}

// Who bought in [from, to] and how much, plus every in-scope customer's
// segment as of today.
const customerReport = (user: MockUser, from: string, to: string, branchId: number | null): CustomerReport => {
  const scope = inScope(user, branchId)
  const paidInScope = paidOf(db().orders.filter(scope))
  const dayIn = (a: string, b: string) => (iso: string) => {
    const d = localDate(iso)
    return d >= a && d <= b
  }
  const between = (a: string, b: string) => (o: MockOrder) => dayIn(a, b)(o.created_at)
  const firstPaid = new Map<number, string>()
  for (const o of paidInScope) {
    const seen = firstPaid.get(o.customer_id)
    if (!seen || o.created_at < seen) firstPaid.set(o.customer_id, o.created_at)
  }
  const names = new Map(db().users.map(u => [u.id, u]))

  const figures = (orders: MockOrder[], a: string, b: string) => {
    const perCustomer = new Map<number, MockOrder[]>()
    for (const o of orders) perCustomer.set(o.customer_id, [...(perCustomer.get(o.customer_id) ?? []), o])
    const sales = money(orders.reduce((t, o) => t + o.total, 0))
    const customers = perCustomer.size
    return {
      perCustomer,
      customers,
      new_customers: [...perCustomer.keys()].filter(id => dayIn(a, b)(firstPaid.get(id)!)).length,
      repeat_rate: customers ? Math.round(([...perCustomer.values()].filter(l => l.length >= 2).length / customers) * 100) : 0,
      orders: orders.length,
      sales,
      per_customer: customers ? money(sales / customers) : 0,
    }
  }

  const current = paidInScope.filter(between(from, to))
  const all = figures(current, from, to)
  const length = daysBetween(from, to)
  const before = figures(paidInScope.filter(between(shiftDate(from, -length), shiftDate(from, -1))), shiftDate(from, -length), shiftDate(from, -1))

  // A customer in two segments counts in both.
  const segments = db().segments.map(seg => ({ id: seg.id, name: seg.name, customers: 0, sales: 0 }))
  for (const c of visibleCustomers(user, branchId)) {
    const mine = db().customer_segments[c.id] ?? []
    const sales = paidInScope.filter(o => o.customer_id === c.id && between(from, to)(o)).reduce((t, o) => t + o.total, 0)
    for (const row of segments) {
      if (!mine.includes(row.id)) continue
      row.customers++
      row.sales = money(row.sales + sales)
    }
  }

  const top_customers: CustomerReportRow[] = [...all.perCustomer]
    .map(([id, list]) => {
      const u = names.get(id)!
      const sales = money(list.reduce((t, o) => t + o.total, 0))
      return {
        customer_id: id,
        name: `${u.first_name} ${u.last_name}`.trim(),
        price_tier: u.price_tier,
        segments: segmentsOf(id),
        orders: list.length,
        sales,
        share: all.sales ? Math.round((sales / all.sales) * 100) : 0,
        last_order_at: latestAt(list)!,
      }
    })
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 10)

  const by_branch = db().branches
    .filter(b => (!branchId || b.id === branchId) && canAccessBranch(user, b.id))
    .map((b) => {
      const f = figures(current.filter(o => o.branch_id === b.id), from, to)
      return { branch_id: b.id, branch_name: b.name, customers: f.customers, new_customers: f.new_customers, repeat_rate: f.repeat_rate, orders: f.orders, sales: f.sales, per_customer: f.per_customer }
    })
    .sort((a, b) => b.sales - a.sales)

  return {
    from,
    to,
    customers: all.customers,
    new_customers: all.new_customers,
    repeat_rate: all.repeat_rate,
    sales: all.sales,
    orders: all.orders,
    per_customer: all.per_customer,
    orders_per_customer: all.customers ? Math.round((all.orders / all.customers) * 10) / 10 : 0,
    previous: { customers: before.customers, sales: before.sales },
    by_customer_type: (() => {
      const isNew = (id: number) => dayIn(from, to)(firstPaid.get(id)!)
      const sum = (ids: number[]) => money(ids.reduce((t, id) => t + all.perCustomer.get(id)!.reduce((s, o) => s + o.total, 0), 0))
      const ids = [...all.perCustomer.keys()]
      const fresh = ids.filter(isNew)
      const back = ids.filter(id => !isNew(id))
      return { new: { customers: fresh.length, sales: sum(fresh) }, returning: { customers: back.length, sales: sum(back) } }
    })(),
    segments,
    top_customers,
    by_branch,
  }
}

// from/to/branch_id for the report endpoints; a branch outside a Staff
// member's scope is refused.
const reportRange = (req: MockRequest, user: MockUser) => {
  const to = req.params.to || todayDateOnly()
  const from = req.params.from || shiftDate(to, -6)
  const errors: Record<string, string[]> = {}
  if (!DATE_ONLY.test(from)) errors.from = ['invalid']
  if (!DATE_ONLY.test(to)) errors.to = ['invalid']
  else if (from > to) errors.to = ['invalid']
  else if (daysBetween(from, to) > 366) errors.to = ['too_long']
  if (Object.keys(errors).length) return { error: validation(errors) }
  const branchId = Number(req.params.branch_id) || null
  if (branchId && !db().branches.some(b => b.id === branchId)) return { error: validation({ branch_id: ['not_found'] }) }
  if (branchId && !canAccessBranch(user, branchId)) return { error: fail(403, 'FORBIDDEN', 'Not your branch') }
  return { from, to, branchId }
}

const CUSTOMER_SORTS = ['last_order_at', 'total_spent', 'orders', 'paid_orders', 'created_at', 'first_name'] as const

// Days between consecutive orders (oldest first), to 0.1 day.
const gapsOf = (sorted: { created_at: string }[]) => sorted.slice(1).map((o, i) =>
  Math.round(((new Date(o.created_at).getTime() - new Date(sorted[i]!.created_at).getTime()) / 86_400_000) * 10) / 10)
const median = (list: number[]) => {
  if (!list.length) return null
  const s = [...list].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid]! : Math.round(((s[mid - 1]! + s[mid]!) / 2) * 10) / 10
}
const averageOf = (list: number[]) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null)

// One customer's buying in [from, to] — the customer page's mini dashboard.
const customerInsights = (customer: MockUser, user: MockUser, from: string, to: string, branchId: number | null): CustomerInsights => {
  const all = customerOrders(customer, user, branchId)
  const allPaid = paidOf(all).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const length = daysBetween(from, to)
  const within = (a: string, b: string) => (o: MockOrder) => {
    const d = localDate(o.created_at)
    return d >= a && d <= b
  }
  const current = all.filter(within(from, to))
  const paid = allPaid.filter(within(from, to))
  const prevFrom = shiftDate(from, -length)
  const prevTo = shiftDate(from, -1)
  const previousPaid = allPaid.filter(within(prevFrom, prevTo))
  const figures = (orders: MockOrder[]): SalesFigures => ({ sales: money(orders.reduce((t, o) => t + o.total, 0)), orders: orders.length })
  const sales = figures(paid)
  const before = figures(previousPaid)
  const cancelled = current.filter(o => o.status === 'cancelled')

  const daily = (start: string, list: MockOrder[]) => Array.from({ length }, (_, i) => {
    const date = shiftDate(start, i)
    return { date, ...figures(list.filter(o => localDate(o.created_at) === date)) }
  })

  // Items, with the same items' sales in the period before.
  const category = (productId: number) => {
    const p = db().products.find(x => x.id === productId)
    return db().categories.find(c => c.id === p?.category_id) ?? null
  }
  const products = new Map<number, CustomerInsightProduct & { dates: string[] }>()
  for (const o of paid) {
    for (const i of o.items) {
      // A manual line (no catalog item) is in the totals, not in item reports.
      if (!i.product_id) continue
      const row = products.get(i.product_id) ?? {
        product_id: i.product_id, sku: i.sku, name: i.name, unit: i.unit, category_name: category(i.product_id)?.name ?? '',
        quantity: 0, sales: 0, orders: 0, share: 0, last_bought_at: o.created_at, previous_sales: 0, every_days: null, dates: [],
      }
      row.quantity += i.quantity
      row.sales = money(row.sales + i.line_total)
      if (!row.dates.includes(o.created_at)) {
        row.orders++
        row.dates.push(o.created_at)
      }
      if (o.created_at > row.last_bought_at) row.last_bought_at = o.created_at
      products.set(i.product_id, row)
    }
  }
  for (const o of previousPaid) {
    for (const i of o.items) {
      // A manual line (no catalog item) is in the totals, not in item reports.
      if (!i.product_id) continue
      const row = products.get(i.product_id)
      if (row) row.previous_sales = money(row.previous_sales + i.line_total)
    }
  }
  const itemsTotal = [...products.values()].reduce((t, p) => t + p.sales, 0)
  const productRows: CustomerInsightProduct[] = [...products.values()]
    .map(({ dates, ...p }) => ({
      ...p,
      share: itemsTotal ? Math.round((p.sales / itemsTotal) * 1000) / 10 : 0,
      every_days: averageOf(gapsOf(dates.sort().map(created_at => ({ created_at })))),
    }))
    .sort((a, b) => b.sales - a.sales || b.quantity - a.quantity)

  const categories = new Map<number, { category_id: number, name: string, sales: number, orders: Set<number> }>()
  for (const o of paid) {
    for (const i of o.items) {
      // A manual line (no catalog item) is in the totals, not in item reports.
      if (!i.product_id) continue
      const c = category(i.product_id)
      if (!c) continue
      const row = categories.get(c.id) ?? { category_id: c.id, name: c.name, sales: 0, orders: new Set<number>() }
      row.sales = money(row.sales + i.line_total)
      row.orders.add(o.id)
      categories.set(c.id, row)
    }
  }

  const gaps = gapsOf(paid)
  const typical = median(gaps) ?? median(gapsOf(allPaid))
  const last = allPaid.at(-1)?.created_at ?? null
  const today = todayDateOnly()

  return {
    from,
    to,
    ...sales,
    average: sales.orders ? money(sales.sales / sales.orders) : 0,
    products_bought: products.size,
    delivery_fees: money(paid.reduce((t, o) => t + o.delivery_fee, 0)),
    cancelled: { orders: cancelled.length, amount: money(cancelled.reduce((t, o) => t + o.total, 0)) },
    previous: { ...before, average: before.orders ? money(before.sales / before.orders) : 0 },
    by_day: daily(from, paid),
    previous_by_day: daily(prevFrom, previousPaid),
    by_fulfillment: {
      pickup: figures(paid.filter(o => o.fulfillment === 'pickup')),
      delivery: figures(paid.filter(o => o.fulfillment === 'delivery')),
    },
    by_weekday: Array.from({ length: 7 }, (_, i) => ({
      weekday: i + 1,
      ...figures(paid.filter(o => ((new Date(o.created_at).getDay() + 6) % 7) === i)),
    })),
    timeline: paid.map(o => ({ order_id: o.id, number: o.number, created_at: o.created_at, total: o.total, branch_name: o.branch_name })),
    rhythm: {
      average_days: averageOf(gaps),
      median_days: median(gaps),
      shortest_days: gaps.length ? Math.min(...gaps) : null,
      longest_days: gaps.length ? Math.max(...gaps) : null,
      last_order_at: last,
      days_since_last: last ? daysBetween(localDate(last), today) - 1 : null,
      next_expected_at: last && typical != null ? shiftDate(localDate(last), Math.max(1, Math.round(typical))) : null,
    },
    by_category: [...categories.values()]
      .map(c => ({ category_id: c.category_id, name: c.name, sales: c.sales, orders: c.orders.size, share: itemsTotal ? Math.round((c.sales / itemsTotal) * 100) : 0 }))
      .sort((a, b) => b.sales - a.sales),
    products: productRows,
  }
}

const salesReport = (user: MockUser, from: string, to: string, branchId: number | null): SalesReport => {
  const inBranch = db().orders.filter(inScope(user, branchId))
  const inRange = (a: string, b: string) => inBranch.filter((o) => {
    const d = localDate(o.created_at)
    return d >= a && d <= b
  })
  const current = inRange(from, to)
  const paid = current.filter(o => orderHasReceipt(o.status))
  const length = daysBetween(from, to)
  const previousPaid = inRange(shiftDate(from, -length), shiftDate(from, -1)).filter(o => orderHasReceipt(o.status))
  const figures = (orders: MockOrder[]): SalesFigures => ({ sales: money(orders.reduce((t, o) => t + o.total, 0)), orders: orders.length })
  const sales = figures(paid)

  const byDay = Array.from({ length }, (_, i) => {
    const date = shiftDate(from, i)
    return { date, ...figures(paid.filter(o => localDate(o.created_at) === date)) }
  })
  // The same days of the previous period, aligned by position.
  const previousByDay = Array.from({ length }, (_, i) => {
    const date = shiftDate(from, i - length)
    return { date, ...figures(previousPaid.filter(o => localDate(o.created_at) === date)) }
  })
  const branches = db().branches.filter(b => (!branchId || b.id === branchId) && canAccessBranch(user, b.id))
  const byBranch = branches
    .map(b => ({ branch_id: b.id, branch_name: b.name, ...figures(paid.filter(o => o.branch_id === b.id)) }))
    .sort((a, b) => b.sales - a.sales)

  const products = new Map<number, SalesReport['top_products'][number]>()
  for (const o of paid) {
    for (const i of o.items) {
      // A manual line (no catalog item) is in the totals, not in item reports.
      if (!i.product_id) continue
      const row = products.get(i.product_id) ?? { product_id: i.product_id, sku: i.sku, name: i.name, unit: i.unit, quantity: 0, sales: 0 }
      row.quantity += i.quantity
      row.sales = money(row.sales + i.line_total)
      products.set(i.product_id, row)
    }
  }
  const awaiting = inBranch.filter(o => o.status === 'pending_review')

  return {
    from,
    to,
    ...sales,
    average: sales.orders ? money(sales.sales / sales.orders) : 0,
    delivery_fees: money(paid.reduce((t, o) => t + o.delivery_fee, 0)),
    cancelled: current.filter(o => o.status === 'cancelled').length,
    previous: figures(previousPaid),
    awaiting: { orders: awaiting.length, amount: money(awaiting.reduce((t, o) => t + o.total, 0)) },
    by_day: byDay,
    previous_by_day: previousByDay,
    by_branch: byBranch,
    by_tier: {
      general: figures(paid.filter(o => o.price_tier === 'general')),
      contractor: figures(paid.filter(o => o.price_tier === 'contractor')),
    },
    by_fulfillment: {
      pickup: figures(paid.filter(o => o.fulfillment === 'pickup')),
      delivery: figures(paid.filter(o => o.fulfillment === 'delivery')),
    },
    top_products: [...products.values()].sort((a, b) => b.sales - a.sales).slice(0, 5),
  }
}

// ── Imports (Admin): POST /products/import, /customers/import, /orders/import ──
// Each record is checked on its own; good ones are saved, bad ones come back
// in `errors` ({ row, field, code }, field = the import's own field key).
const IMPORT_NOTE = 'นำเข้าจากไฟล์'

const importList = (body: unknown, key: string): Record<string, unknown>[] | null => {
  const list = ((body ?? {}) as Record<string, unknown>)[key]
  return Array.isArray(list) ? list.filter(x => x && typeof x === 'object') as Record<string, unknown>[] : null
}
const importText = (raw: Record<string, unknown>, key: string) => (raw[key] == null ? '' : String(raw[key]).trim())
const importNumber = (raw: Record<string, unknown>, key: string) => (raw[key] == null || raw[key] === '' ? undefined : Number(raw[key]))
const importBatchProblem = (list: unknown[] | null, key: string) =>
  !list ? validation({ [key]: ['required'] }) : list.length > MAX_IMPORT_ROWS ? validation({ [key]: ['too_many'] }) : null

const importProduct = (raw: Record<string, unknown>, user: MockUser, result: ImportResult) => {
  const row = Number(raw.row) || 0
  const errors: ImportRowError[] = []
  const fail = (field: string, code: string) => errors.push({ row, field, code })
  const sku = importText(raw, 'sku').toUpperCase()
  const existing = sku ? db().products.find(p => p.sku.toUpperCase() === sku) : undefined
  // A blank cell keeps the item's current value.
  const name = importText(raw, 'name') || existing?.name || ''
  const unit = importText(raw, 'unit') || existing?.unit || ''
  const description = raw.description != null ? importText(raw, 'description') : existing?.description ?? ''
  const categoryId = importNumber(raw, 'category_id') ?? existing?.category_id
  const price = importNumber(raw, 'price') ?? existing?.price
  const contractorPrice = importNumber(raw, 'contractor_price') ?? existing?.contractor_price ?? null
  const isActive = typeof raw.is_active === 'boolean' ? raw.is_active : existing?.is_active ?? true
  // Weight and size for delivery trips: a blank cell keeps the item's own.
  const sizeCells = (['weight_kg', 'length_cm', 'width_cm', 'height_cm'] as const).map(key => ({ key, value: importNumber(raw, key) ?? existing?.[key] ?? null, max: key === 'weight_kg' ? MAX_ITEM_WEIGHT_KG : MAX_ITEM_SIZE_CM }))
  const needsCrane = typeof raw.needs_crane === 'boolean' ? raw.needs_crane : existing?.needs_crane ?? false
  const stock = Array.isArray(raw.stock) ? raw.stock as { branch_id: number, quantity: number }[] : []

  if (!sku) fail('sku', 'required')
  else if (sku.length > 30) fail('sku', 'too_long')
  if (!name) fail('name', 'required')
  else if (name.length > 120) fail('name', 'too_long')
  if (!unit) fail('unit', 'required')
  if (description.length > 300) fail('description', 'too_long')
  if (categoryId === undefined) fail('category', 'required')
  else if (!db().categories.some(c => c.id === categoryId)) fail('category', 'not_found')
  if (price === undefined) fail('price', 'required')
  else if (!Number.isFinite(price) || price <= 0) fail('price', 'invalid')
  if (contractorPrice !== null) {
    if (!Number.isFinite(contractorPrice) || contractorPrice <= 0) fail('contractor_price', 'invalid')
    else if (price !== undefined && contractorPrice > price) fail('contractor_price', 'above_price')
  }
  for (const { key, value, max } of sizeCells) {
    if (value !== null && (!Number.isFinite(value) || value <= 0 || value > max)) fail(key, 'invalid')
  }
  for (const s of stock) {
    if (!db().branches.some(b => b.id === s.branch_id)) fail('stock', 'invalid')
    else if (!Number.isInteger(s.quantity) || s.quantity < 0) fail(`stock_${s.branch_id}`, 'invalid')
  }
  if (errors.length) {
    result.skipped++
    result.errors.push(...errors)
    return
  }

  const now = new Date().toISOString()
  const values = {
    sku, name, unit, description, category_id: categoryId!, price: money(price!),
    contractor_price: contractorPrice === null ? null : money(contractorPrice), is_active: isActive,
    ...(Object.fromEntries(sizeCells.map(c => [c.key, c.value])) as Pick<MockProduct, 'weight_kg' | 'length_cm' | 'width_cm' | 'height_cm'>),
    needs_crane: needsCrane,
  }
  const by = staffName(user)
  if (existing) {
    Object.assign(existing, values, { updated_at: now })
    // A stock column on a known item is a stock count.
    for (const s of stock) setStock(s.branch_id, existing.id, s.quantity, 'count', by, IMPORT_NOTE)
    result.updated++
    return
  }
  const product: MockProduct = { id: Math.max(0, ...db().products.map(p => p.id)) + 1, kind: 'stock', custom: null, ...values, image_url: null, created_at: now, updated_at: now }
  db().products.push(product)
  for (const s of stock) setStock(s.branch_id, product.id, s.quantity, 'opening', by, IMPORT_NOTE)
  result.created++
}

const importCustomer = (raw: Record<string, unknown>, result: ImportResult) => {
  const row = Number(raw.row) || 0
  const errors: ImportRowError[] = []
  const fail = (field: string, code: string) => errors.push({ row, field, code })
  const email = importText(raw, 'email').toLowerCase()
  const existing = email ? db().users.find(u => u.email.toLowerCase() === email) : undefined
  const firstName = importText(raw, 'first_name') || existing?.first_name || ''
  const lastName = importText(raw, 'last_name') || existing?.last_name || ''
  const tel = importText(raw, 'tel').replace(/\D/g, '') || existing?.tel || ''
  const tier = raw.price_tier == null ? existing?.price_tier ?? 'general' : importText(raw, 'price_tier')
  const isActive = typeof raw.is_active === 'boolean' ? raw.is_active : existing?.is_active ?? true

  if (!email) fail('email', 'required')
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('email', 'invalid')
  // A staff account's email can't become a customer.
  else if (existing && existing.role !== 'Customer') fail('email', 'duplicate')
  if (!firstName) fail('first_name', 'required')
  else if (firstName.length > 60) fail('first_name', 'too_long')
  if (!lastName) fail('last_name', 'required')
  else if (lastName.length > 60) fail('last_name', 'too_long')
  if (!tel) fail('tel', 'required')
  else if (tel.length < 9 || tel.length > 10) fail('tel', 'invalid')
  if (!['general', 'contractor'].includes(tier)) fail('price_tier', 'not_an_option')
  if (errors.length) {
    result.skipped++
    result.errors.push(...errors)
    return
  }

  const values = { first_name: firstName, last_name: lastName, tel, price_tier: tier as PriceTier, is_active: isActive }
  if (existing) {
    Object.assign(existing, values)
    result.updated++
    return
  }
  const password = tempPassword()
  db().users.push({
    id: Math.max(...db().users.map(u => u.id)) + 1, email, ...values, password,
    role: 'Customer', branch_ids: [], must_change_password: true, created_at: new Date().toISOString(),
  })
  result.created++
  ;(result.accounts ??= []).push({ row, email, name: `${firstName} ${lastName}`, temporary_password: password })
}

// An imported order without its own number gets one for the day it was placed.
const orderNumberFor = (createdAt: string) => {
  const prefix = `SP${localDate(createdAt).slice(2).replace(/-/g, '')}-`
  const taken = new Set(db().orders.map(o => o.number))
  let seq = db().orders.filter(o => o.number.startsWith(prefix)).length + 1
  while (taken.has(`${prefix}${String(seq).padStart(4, '0')}`)) seq++
  return `${prefix}${String(seq).padStart(4, '0')}`
}

const importOrder = (raw: Record<string, unknown>, user: MockUser, result: ImportResult) => {
  const row = Number(raw.row) || 0
  const errors: ImportRowError[] = []
  const fail = (field: string, code: string, at = row) => errors.push({ row: at, field, code })
  const number = importText(raw, 'number')
  // Already imported (or the number is taken): skipped, so a file can be sent twice.
  if (number && db().orders.some(o => o.number.toUpperCase() === number.toUpperCase())) {
    result.skipped++
    result.errors.push({ row, field: 'number', code: 'duplicate' })
    return
  }
  if (number.length > 40) fail('number', 'too_long')

  const createdAt = new Date(importText(raw, 'created_at'))
  if (Number.isNaN(createdAt.getTime())) fail('date', 'invalid')
  else if (createdAt.getTime() > Date.now()) fail('date', 'future_date')

  const email = importText(raw, 'customer_email').toLowerCase()
  const tel = importText(raw, 'customer_tel').replace(/\D/g, '')
  const customers = db().users.filter(u => u.role === 'Customer')
  const customer = (email && customers.find(u => u.email.toLowerCase() === email)) || (tel && customers.find(u => u.tel === tel)) || undefined
  if (!email && !tel) fail('customer_email', 'required')
  else if (!customer) fail(email ? 'customer_email' : 'customer_tel', 'not_found')

  const branch = db().branches.find(b => b.id === Number(raw.branch_id))
  if (!branch) fail('branch', 'not_found')
  const status = importText(raw, 'status') || 'completed'
  if (!['completed', 'cancelled'].includes(status)) fail('status', 'not_an_option')
  const fulfillment = (importText(raw, 'fulfillment') || 'pickup') as FulfillmentMethod
  if (!['pickup', 'delivery'].includes(fulfillment)) fail('fulfillment', 'not_an_option')
  const address = importText(raw, 'delivery_address')
  if (fulfillment === 'delivery' && !address) fail('delivery_address', 'required')
  const fee = fulfillment === 'delivery' ? importNumber(raw, 'delivery_fee') ?? 0 : 0
  if (!Number.isFinite(fee) || fee < 0) fail('delivery_fee', 'invalid')
  const note = importText(raw, 'note')
  if (note.length > 500) fail('note', 'too_long')

  const lines = Array.isArray(raw.items) ? raw.items as Record<string, unknown>[] : []
  if (!lines.length) fail('sku', 'required')
  const items: OrderItem[] = []
  for (const line of lines) {
    const at = Number(line.row) || row
    const product = db().products.find(p => p.sku.toUpperCase() === importText(line, 'sku').toUpperCase())
    const quantity = Number(line.quantity)
    const given = importNumber(line, 'unit_price')
    if (!product) fail('sku', importText(line, 'sku') ? 'not_found' : 'required', at)
    if (!Number.isInteger(quantity) || quantity < 1) fail('quantity', 'invalid', at)
    if (given !== undefined && (!Number.isFinite(given) || given < 0)) fail('unit_price', 'invalid', at)
    if (!product || !customer) continue
    // No price in the file: what this customer pays today.
    const unitPrice = money(given ?? priceFor(product, customer.price_tier))
    items.push({ product_id: product.id, sku: product.sku, name: product.name, unit: product.unit, unit_price: unitPrice, quantity, line_total: money(unitPrice * quantity) })
  }
  if (errors.length) {
    result.skipped++
    result.errors.push(...errors)
    return
  }

  const at = createdAt.toISOString()
  const subtotal = money(items.reduce((s, i) => s + i.line_total, 0))
  const contactName = importText(raw, 'contact_name') || staffName(customer!)
  const order: MockOrder = {
    id: Math.max(0, ...db().orders.map(o => o.id)) + 1,
    number: number || orderNumberFor(at),
    branch_id: branch!.id,
    branch_name: branch!.name,
    customer_id: customer!.id,
    price_tier: customer!.price_tier,
    contact_name: contactName,
    contact_tel: importText(raw, 'contact_tel').replace(/\D/g, '') || customer!.tel,
    fulfillment,
    delivery_address: fulfillment === 'delivery' ? address : null,
    delivery_zone: null,
    preferred_date: null,
    note,
    items,
    subtotal,
    distance_km: null,
    delivery_fee: money(fee),
    total: money(subtotal + fee),
    tax_invoice: null,
    slip: null,
    earlier_slips: [],
    amount_due: null,
    shipment: null,
    status: status as OrderStatus,
    approval: null,
    // Placed, then finished, both at the order's own time; no stock moves
    // and no notification (it happened elsewhere, in the past).
    status_history: [
      { status: 'pending_review', note: '', created_at: at, created_by_name: contactName },
      { status: status as OrderStatus, note: IMPORT_NOTE, created_at: at, created_by_name: staffName(user) },
    ],
    created_at: at,
    updated_at: at,
  }
  db().orders.push(order)
  result.created++
}

const routes: [string, RegExp, Handler][] = [
  // Vehicle types and delivery trips (เที่ยวส่ง).
  ...tripRoutes({ authed, ok, fail, validation, staffOnly, adminOnly, canAccessBranch, pushStatus, notifyCustomer }),
  // Staff: their branches only; Admin: every branch.
  ['GET', /^\/reports\/sales$/, authed((req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const range = reportRange(req, user)
    if ('error' in range) return range.error!
    return ok(salesReport(user, range.from, range.to, range.branchId))
  })],
  ['GET', /^\/reports\/customers$/, authed((req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const range = reportRange(req, user)
    if ('error' in range) return range.error!
    return ok(customerReport(user, range.from, range.to, range.branchId))
  })],
  ['POST', /^\/auth\/login$/, (req) => {
    const email = field(req.body, 'email').trim().toLowerCase()
    const user = db().users.find(u => u.email.toLowerCase() === email && !!u.password && u.password === field(req.body, 'password'))
    if (!user) return fail(401, 'INVALID_CREDENTIALS', 'Invalid email or password')
    if (!user.is_active) return fail(403, 'ACCOUNT_DISABLED', 'This account has been turned off')
    return ok({ access_token: `mock-token-${user.id}`, user: toUser(user) })
  }],
  ['POST', /^\/auth\/register$/, (req) => {
    const values = Object.fromEntries(['first_name', 'last_name', 'tel', 'email', 'password'].map(k => [k, field(req.body, k).trim()]))
    const errors: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(values)) if (!v) errors[k] = ['required']
    if (values.password && values.password.length < 8) errors.password = ['too_short']
    if (values.email && db().users.some(u => u.email.toLowerCase() === values.email!.toLowerCase())) errors.email = ['duplicate']
    if (Object.keys(errors).length) return validation(errors)
    const user: MockUser = {
      id: Math.max(...db().users.map(u => u.id)) + 1,
      first_name: values.first_name!, last_name: values.last_name!, tel: values.tel!.replace(/\D/g, ''), email: values.email!, password: values.password!,
      role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: new Date().toISOString(),
    }
    db().users.push(user)
    save()
    return ok({ access_token: `mock-token-${user.id}`, user: toUser(user) }, 201)
  }],
  ['POST', /^\/auth\/line$/, (req) => {
    const profile = demoLineProfileForCode(field(req.body, 'code'))
    if (!profile) return fail(401, 'LINE_AUTH_FAILED', 'LINE sign-in failed')
    const user = userByLineId(profile.line_user_id)
    if (user) {
      if (!user.is_active) return fail(403, 'ACCOUNT_DISABLED', 'This account has been turned off')
      return ok({ status: 'signed_in', access_token: `mock-token-${user.id}`, user: toUser(user) })
    }
    const { key: _key, ...rest } = profile
    return ok({
      status: 'needs_registration',
      line_token: lineTokenFor(rest),
      profile: { display_name: profile.display_name, picture_url: profile.picture_url, email: profile.email },
    })
  }],
  ['POST', /^\/auth\/line\/register$/, (req) => {
    const profile = profileFromLineToken(field(req.body, 'line_token'))
    if (!profile) return fail(401, 'LINE_TOKEN_EXPIRED', 'Sign in with LINE again')
    const values = Object.fromEntries(['first_name', 'last_name', 'tel', 'email'].map(k => [k, field(req.body, k).trim()]))
    const errors: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(values)) if (!v) errors[k] = ['required']
    if (values.email && db().users.some(u => u.email.toLowerCase() === values.email!.toLowerCase())) errors.email = ['duplicate']
    if (Object.keys(errors).length) return validation(errors)
    // Registered meanwhile (another tab): just sign that account in.
    const existing = userByLineId(profile.line_user_id)
    if (existing) return ok({ access_token: `mock-token-${existing.id}`, user: toUser(existing) })
    const user: MockUser = {
      id: Math.max(...db().users.map(u => u.id)) + 1,
      first_name: values.first_name!, last_name: values.last_name!, tel: values.tel!.replace(/\D/g, ''), email: values.email!, password: '',
      role: 'Customer', branch_ids: [], is_active: true, must_change_password: false, price_tier: 'general', created_at: new Date().toISOString(),
      line_user_id: profile.line_user_id, line: lineAccountOf(profile),
    }
    db().users.push(user)
    save()
    return ok({ access_token: `mock-token-${user.id}`, user: toUser(user) }, 201)
  }],
  ['POST', /^\/auth\/line\/link$/, authed((req, _m, user) => {
    const profile = demoLineProfileForCode(field(req.body, 'code'))
    if (!profile) return fail(401, 'LINE_AUTH_FAILED', 'LINE sign-in failed')
    const owner = userByLineId(profile.line_user_id)
    if (owner && owner.id !== user.id) return fail(409, 'LINE_ALREADY_LINKED', 'This LINE account is linked to another account')
    user.line_user_id = profile.line_user_id
    user.line = lineAccountOf(profile)
    save()
    return ok(toUser(user))
  })],
  ['DELETE', /^\/auth\/line\/link$/, authed((_req, _m, user) => {
    if (!user.password) return fail(409, 'PASSWORD_REQUIRED', 'Set a password before unlinking LINE')
    user.line_user_id = null
    user.line = null
    save()
    return ok(toUser(user))
  })],
  // A customer's regular branch (สาขาประจำ). Only an open branch can be chosen; null clears it.
  ['PUT', /^\/auth\/preferred-branch$/, authed((req, _m, user) => {
    if (user.role !== 'Customer') return fail(403, 'FORBIDDEN', 'Only customers have a regular branch')
    const raw = (req.body as Record<string, unknown> | null)?.branch_id
    if (raw === null || raw === undefined || raw === '') {
      user.preferred_branch_id = null
    } else {
      const branch = db().branches.find(b => b.id === Number(raw))
      if (!branch) return validation({ branch_id: ['not_found'] })
      if (!branch.is_active) return validation({ branch_id: ['closed'] })
      user.preferred_branch_id = branch.id
    }
    save()
    return ok(toUser(user))
  })],
  ['GET', /^\/auth\/me$/, authed((_req, _m, user) => ok(toUser(user)))],
  ['POST', /^\/auth\/logout$/, () => ({ status: 204, body: '' })],
  ['POST', /^\/auth\/change-password$/, authed((req, _m, user) => {
    // A LINE-only account has no password yet: this sets the first one.
    if (user.password && field(req.body, 'current_password') !== user.password) return fail(422, 'VALIDATION_ERROR', 'Current password is incorrect', { current_password: ['invalid'] })
    const next = field(req.body, 'new_password')
    if (next.length < 8) return validation({ new_password: ['too_short'] })
    user.password = next
    user.must_change_password = false
    save()
    return ok({ ...toUser(user), access_token: `mock-token-${user.id}` })
  })],

  // Staff see every branch; customers only those open for orders.
  ['GET', /^\/branches$/, authed((_req, _m, user) => ok(isStaffRole(user.role) ? db().branches : db().branches.filter(b => b.is_active).map(b => ({ ...b, payment_accounts: b.payment_accounts.filter(a => a.is_active) }))))],
  ['GET', /^\/branches\/(\d+)$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const branch = db().branches.find(b => b.id === Number(m[1]))
    return branch ? ok(branch) : fail(404, 'NOT_FOUND', 'Branch not found')
  })],
  ['POST', /^\/branches$/, authed((req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const { errors, values } = parseBranchForm(req.body)
    if (Object.keys(errors).length) return validation(errors)
    const branch: Branch = { id: Math.max(0, ...db().branches.map(b => b.id)) + 1, ...values }
    db().branches.push(branch)
    save()
    return ok(branch, 201)
  })],
  ['PUT', /^\/branches\/(\d+)$/, authed((req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const branch = db().branches.find(b => b.id === Number(m[1]))
    if (!branch) return fail(404, 'NOT_FOUND', 'Branch not found')
    const { errors, values } = parseBranchForm(req.body, branch)
    if (Object.keys(errors).length) return validation(errors)
    // Past orders keep the branch name they were placed under.
    Object.assign(branch, values)
    save()
    return ok(branch)
  })],
  // A branch that has taken orders stays (sales reports count by branch):
  // close it instead. Staff lose it from their branches; its stock goes.
  ['DELETE', /^\/branches\/(\d+)$/, authed((_req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const branch = db().branches.find(b => b.id === Number(m[1]))
    if (!branch) return fail(404, 'NOT_FOUND', 'Branch not found')
    if (db().orders.some(o => o.branch_id === branch.id)) return validation({ id: ['branch_has_orders'] })
    if (branch.is_active && !db().branches.some(b => b.id !== branch.id && b.is_active)) return validation({ id: ['last_active'] })
    const data = db()
    data.branches = data.branches.filter(b => b.id !== branch.id)
    data.stock = data.stock.filter(s => s.branch_id !== branch.id)
    data.stock_movements = data.stock_movements.filter(x => x.branch_id !== branch.id)
    for (const u of data.users) u.branch_ids = u.branch_ids.filter(id => id !== branch.id)
    save()
    return { status: 204, body: '' }
  })],
  ['GET', /^\/categories$/, authed(() => ok(db().categories))],
  ['GET', /^\/branches\/(\d+)\/products$/, authed((req, m, user) => {
    const branchId = Number(m[1])
    const shopBranch = db().branches.find(b => b.id === branchId)
    if (!shopBranch || (!shopBranch.is_active && !isStaffRole(user.role))) return fail(404, 'NOT_FOUND', 'Branch not found')
    const search = (req.params.search || '').trim().toLowerCase()
    const categoryId = Number(req.params.category_id) || null
    // Staff price the list for the customer they order for.
    const tier = isStaffRole(user.role) && req.params.price_tier === 'contractor' ? 'contractor' : user.price_tier
    const items = productsForBranch(branchId, tier)
      .filter(p => !categoryId || p.category_id === categoryId)
      .filter(p => !search || p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search))
    return paged(items, { ...req.params, per_page: req.params.per_page || '200' })
  })],

  ['GET', /^\/orders$/, authed((req, _m, user) => {
    const search = (req.params.search || '').trim().toLowerCase()
    // Placed between `from` and `to` (local days, inclusive); either may be left out.
    const from = req.params.from || ''
    const to = req.params.to || ''
    const dateErrors: Record<string, string[]> = {}
    if (from && !DATE_ONLY.test(from)) dateErrors.from = ['invalid']
    if (to && !DATE_ONLY.test(to)) dateErrors.to = ['invalid']
    else if (from && to && from > to) dateErrors.to = ['invalid']
    if (Object.keys(dateErrors).length) return validation(dateErrors)
    let items = db().orders
      .filter(o => (!from || localDate(o.created_at) >= from) && (!to || localDate(o.created_at) <= to))
      .filter(o => canSeeOrder(user, o))
      .filter(o => !req.params.status || o.status === req.params.status)
      .filter(o => !req.params.branch_id || o.branch_id === Number(req.params.branch_id))
      .filter(o => !req.params.customer_id || o.customer_id === Number(req.params.customer_id))
      .filter(o => !search || o.number.toLowerCase().includes(search) || o.contact_name.toLowerCase().includes(search))
    const sort = req.params.sort || '-created_at'
    const key = sort.replace(/^-/, '') as keyof MockOrder
    const dir = sort.startsWith('-') ? -1 : 1
    items = [...items].sort((a, b) => (String(a[key]) < String(b[key]) ? -dir : String(a[key]) > String(b[key]) ? dir : 0))
    return paged(items, req.params)
  })],
  // Staff → orders: how many sit in each status (the chips and nav badge).
  ['GET', /^\/orders\/summary$/, authed((_req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const counts = {} as OrderStatusCounts
    for (const o of db().orders.filter(x => canSeeOrder(user, x))) counts[o.status] = (counts[o.status] ?? 0) + 1
    return ok(counts)
  })],
  ['GET', /^\/orders\/(\d+)$/, authed(async (_req, m, user) => {
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    // A real backend checks a slip when it arrives; the seeded ones catch up here.
    if (isStaffRole(user.role) && order.status === 'pending_review' && order.slip && !order.slip.verification) {
      order.slip.verification = await verifySlip(order, order.slip, null)
      save()
    }
    return ok({ ...order, trips: order.fulfillment === 'delivery' ? tripsOfOrder(order) : [] })
  })],
  ['POST', /^\/orders\/import$/, authed((req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const list = importList(req.body, 'orders')
    const problem = importBatchProblem(list, 'orders')
    if (problem) return problem
    const result: ImportResult = { created: 0, updated: 0, skipped: 0, errors: [] }
    for (const raw of list!) importOrder(raw, user, result)
    save()
    return ok(result)
  })],
  ['POST', /^\/orders$/, authed(async (req, _m, user) => {
    // Customers order for themselves; Staff (their branches) and Admin place
    // an order for a customer (`customer_id`), optionally already paid.
    const byStaff = isStaffRole(user.role)
    if (!byStaff && user.role !== 'Customer') return fail(403, 'FORBIDDEN', 'Only customers or staff can place orders')
    let owner = user
    if (byStaff) {
      const found = db().users.find(u => u.id === Number(field(req.body, 'customer_id')) && u.role === 'Customer')
      if (!found) return validation({ customer_id: [field(req.body, 'customer_id') ? 'not_found' : 'required'] })
      if (!found.is_active) return validation({ customer_id: ['inactive'] })
      owner = found
    }
    const branch = db().branches.find(b => b.id === Number(field(req.body, 'branch_id')))
    if (!branch) return validation({ branch_id: ['not_found'] })
    if (byStaff && !canAccessBranch(user, branch.id)) return fail(403, 'FORBIDDEN', 'Not your branch')
    if (!branch.is_active) return validation({ branch_id: ['closed'] })
    const paidNow = byStaff && field(req.body, 'paid') === 'true'
    let lines: unknown = []
    try {
      lines = JSON.parse(field(req.body, 'items') || '[]')
    } catch { /* validated below */ }
    const fulfillment = field(req.body, 'fulfillment') as FulfillmentMethod
    const preferredDate = field(req.body, 'preferred_date') || null
    const slip = req.body instanceof FormData ? req.body.get('slip') : null

    const errors: Record<string, string[]> = {}
    if (!field(req.body, 'contact_name').trim()) errors.contact_name = ['required']
    if (!field(req.body, 'contact_tel').trim()) errors.contact_tel = ['required']
    if (!['pickup', 'delivery'].includes(fulfillment)) errors.fulfillment = ['not_an_option']
    if (fulfillment === 'delivery' && !field(req.body, 'delivery_address').trim()) errors.delivery_address = ['required']
    if (preferredDate && preferredDate < todayDateOnly()) errors.preferred_date = ['past_date']
    else if (preferredDate && !isOpenOnDate(branch.opening_hours, preferredDate)) errors.preferred_date = ['branch_closed']
    // Customers can only ask for a delivery inside the branch's delivery period (Staff may schedule any day).
    const period = fulfillment === 'delivery' && !byStaff ? deliveryDateWindow(branch.delivery) : null
    if (preferredDate && period && !errors.preferred_date && (preferredDate < period.from || preferredDate > period.to)) errors.preferred_date = ['outside_period']
    // Customers can't pick a day when every vehicle is booked (staff may).
    if (preferredDate && fulfillment === 'delivery' && !byStaff && !errors.preferred_date && fullDeliveryDays(branch.id, preferredDate, preferredDate).length) errors.preferred_date = ['no_vehicle']
    if (fulfillment === 'delivery' && !branch.delivery?.enabled) errors.fulfillment = ['delivery_unavailable']
    // Delivery goes to one of the branch's areas, at that area's fee.
    const zoneId = Number(field(req.body, 'delivery_zone_id')) || null
    const zone = deliveryZoneOf(branch.delivery, zoneId)
    if (fulfillment === 'delivery' && branch.delivery?.enabled && !zone) errors.delivery_zone_id = [zoneId ? 'not_an_option' : 'required']
    const taxInvoice = parseTaxInvoice(req.body instanceof FormData ? req.body.get('tax_invoice') : (req.body as Record<string, unknown> | null)?.tax_invoice)
    Object.assign(errors, taxInvoice.errors)
    // The slip is optional: without one the order waits for payment (and
    // the customer sends it from the order page).
    const hasSlip = slip instanceof File && slip.size > 0
    const slipCode = hasSlip ? slipError(slip) : null
    if (slipCode) errors.slip = [slipCode]

    // Catalog lines are priced on the server from the customer's price tier;
    // staff may override a price or type a line in by hand.
    const built = buildOrderItems(lines, { branchId: branch.id, tier: owner.price_tier, staff: byStaff })
    const items = built.items
    if (built.error) errors.items = [built.error]
    if (Object.keys(errors).length) return validation(errors)

    const now = new Date().toISOString()
    const subtotal = Math.round(items.reduce((s, i) => s + i.line_total, 0) * 100) / 100
    const deliveryFee = deliveryFeeFor(branch.delivery, subtotal, fulfillment, zoneId, undefined, spendOf(items))
    const orderTotal = Math.round((subtotal + deliveryFee) * 100) / 100
    // A customer's order over the branch's limits is held for Staff / Admin
    // to approve: no slip, no payment, until they do. Staff place theirs freely.
    const reasons = byStaff ? [] : approvalReasons(branch.approval, { total: orderTotal, items })
    const needsApproval = reasons.length > 0
    const order: MockOrder = {
      id: Math.max(0, ...db().orders.map(o => o.id)) + 1,
      number: nextOrderNumber(),
      branch_id: branch.id,
      branch_name: branch.name,
      customer_id: owner.id,
      price_tier: owner.price_tier,
      contact_name: field(req.body, 'contact_name').trim(),
      contact_tel: field(req.body, 'contact_tel').replace(/\D/g, ''),
      fulfillment,
      delivery_address: fulfillment === 'delivery' ? field(req.body, 'delivery_address').trim() : null,
      delivery_zone: fulfillment === 'delivery' ? zone?.name ?? null : null,
      preferred_date: preferredDate,
      note: field(req.body, 'note').trim(),
      items,
      subtotal,
      distance_km: fulfillment === 'delivery' && branch.delivery?.rate_per_km != null ? zone?.distance_km ?? null : null,
      delivery_fee: deliveryFee,
      total: orderTotal,
      tax_invoice: taxInvoice.value,
      slip: hasSlip && !needsApproval ? await storeSlip(slip as File) : null,
      earlier_slips: [],
      amount_due: null,
      shipment: null,
      status: needsApproval ? 'pending_approval' : paidNow ? 'confirmed' : hasSlip ? 'pending_review' : 'awaiting_payment',
      approval: needsApproval ? { reasons, min_total: branch.approval?.min_total ?? null, min_quantity: branch.approval?.min_quantity ?? null, rules: approvalRulesHit(branch.approval, items).map(r => ({ name: r.name, min_quantity: r.min_quantity })) } : null,
      status_history: [],
      created_at: now,
      updated_at: now,
    }
    pushStatus(order, order.status, paidNow ? PAID_AT_COUNTER_NOTE : '', user)
    // A slip is checked with EasySlip the moment it arrives.
    if (order.slip) order.slip.verification = await verifySlip(order, order.slip, null)
    // The order holds its stock from now on; cancelling gives it back.
    db().orders.push(order)
    for (const item of items.filter(i => i.product_id)) moveStock(branch.id, item.product_id, -item.quantity, 'order', order.contact_name, { order })
    save()
    return ok(order, 201)
  })],
  // Staff: fix an order's details. Items, prices and fulfillment stay as paid.
  ['PUT', /^\/orders\/(\d+)$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    if (!staffCanEditOrder(order.status)) return fail(409, 'INVALID_STATUS', 'A completed or cancelled order can no longer be edited')
    const branch = db().branches.find(b => b.id === order.branch_id)
    const contactName = field(req.body, 'contact_name').trim()
    const contactTel = field(req.body, 'contact_tel').replace(/\D/g, '')
    const address = field(req.body, 'delivery_address').trim()
    const preferredDate = field(req.body, 'preferred_date') || null
    const note = field(req.body, 'note').trim()
    const errors: Record<string, string[]> = {}
    if (!contactName) errors.contact_name = ['required']
    else if (contactName.length > 120) errors.contact_name = ['too_long']
    if (!contactTel) errors.contact_tel = ['required']
    else if (contactTel.length < 9 || contactTel.length > 10) errors.contact_tel = ['invalid']
    if (order.fulfillment === 'delivery' && !address) errors.delivery_address = ['required']
    else if (address.length > 300) errors.delivery_address = ['too_long']
    // A date already on the order may stay even if it has passed; a new one can't be past or a closed day.
    if (preferredDate && preferredDate !== order.preferred_date) {
      if (!DATE_ONLY.test(preferredDate)) errors.preferred_date = ['invalid']
      else if (preferredDate < todayDateOnly()) errors.preferred_date = ['past_date']
      else if (branch && !isOpenOnDate(branch.opening_hours, preferredDate)) errors.preferred_date = ['branch_closed']
    }
    if (note.length > 500) errors.note = ['too_long']
    const taxInvoice = parseTaxInvoice((req.body as Record<string, unknown> | null)?.tax_invoice)
    Object.assign(errors, taxInvoice.errors)

    // Optional: replace the order's lines (catalog items, price overrides and
    // lines typed in by hand). An existing line keeps its price unless the
    // request sets one.
    const rawItems = (req.body as { items?: unknown } | null)?.items
    let newItems: OrderItem[] | null = null
    if (rawItems !== undefined) {
      if (!ITEM_EDIT_STATUSES.includes(order.status)) return fail(409, 'INVALID_STATUS', 'Items can only change before the payment is confirmed')
      const built = buildOrderItems(rawItems, { branchId: order.branch_id, tier: order.price_tier, staff: true, existing: order.items })
      newItems = built.items
      if (built.error) errors.items = [built.error]
    }
    if (Object.keys(errors).length) return validation(errors)
    if (newItems) {
      const by = staffName(user)
      const catalogOf = (list: OrderItem[]) => new Map(list.filter(i => i.product_id).map(i => [i.product_id, i.quantity]))
      const before = catalogOf(order.items)
      const after = catalogOf(newItems)
      for (const id of new Set([...before.keys(), ...after.keys()])) {
        const delta = (before.get(id) ?? 0) - (after.get(id) ?? 0)
        moveStock(order.branch_id, id, delta, delta > 0 ? 'cancel' : 'order', by, { order })
      }
      order.items = newItems
      order.subtotal = Math.round(newItems.reduce((t, i) => t + i.line_total, 0) * 100) / 100
      const zone = branch?.delivery?.zones.find(z => z.name === order.delivery_zone)
      if (order.fulfillment === 'delivery' && zone) order.delivery_fee = deliveryFeeFor(branch!.delivery, order.subtotal, 'delivery', zone.id, undefined, spendOf(newItems))
      order.total = Math.round((order.subtotal + order.delivery_fee) * 100) / 100
    }
    Object.assign(order, {
      contact_name: contactName,
      contact_tel: contactTel,
      delivery_address: order.fulfillment === 'delivery' ? address : null,
      preferred_date: preferredDate,
      note,
      tax_invoice: taxInvoice.value,
      updated_at: new Date().toISOString(),
    })
    save()
    return ok(order)
  })],
  ['POST', /^\/orders\/(\d+)\/slip$/, authed(async (req, m, user) => {
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    if (user.role !== 'Customer' || !customerCanSendSlip(order.status)) return fail(409, 'INVALID_STATUS', 'A slip can only be sent while the order waits for payment or after a payment was rejected')
    const slip = req.body instanceof FormData ? req.body.get('slip') : null
    const code = slipError(slip)
    if (code) return validation({ slip: [code] })
    // Keep the earlier slip: after a short transfer staff check both.
    if (order.slip) order.earlier_slips = [...(order.earlier_slips ?? []), order.slip]
    order.slip = await storeSlip(slip as File)
    pushStatus(order, 'pending_review', '', user)
    order.slip.verification = await verifySlip(order, order.slip, null)
    save()
    return ok(order)
  })],

  // ── Payments (Staff): every order's payment, the slip check, today's money ──
  ['GET', /^\/payments\/summary$/, authed(async (_req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    await checkWaitingSlips(user)
    return ok(paymentSummary(user))
  })],
  ['GET', /^\/payments$/, authed(async (req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const from = req.params.from || ''
    const to = req.params.to || ''
    const dateErrors: Record<string, string[]> = {}
    if (from && !DATE_ONLY.test(from)) dateErrors.from = ['invalid']
    if (to && !DATE_ONLY.test(to)) dateErrors.to = ['invalid']
    else if (from && to && from > to) dateErrors.to = ['invalid']
    if (Object.keys(dateErrors).length) return validation(dateErrors)
    await checkWaitingSlips(user)
    const search = (req.params.search || '').trim().toLowerCase()
    let items = paymentRows(user)
      .filter(r => (!from || localDate(r.created_at) >= from) && (!to || localDate(r.created_at) <= to))
      .filter(r => !req.params.state || r.state === req.params.state)
      .filter(r => !req.params.branch_id || r.branch_id === Number(req.params.branch_id))
      .filter(r => !search || r.order_number.toLowerCase().includes(search) || r.contact_name.toLowerCase().includes(search)
        || (r.slip?.verification?.trans_ref ?? '').toLowerCase().includes(search))
    const sort = req.params.sort || '-created_at'
    const key = sort.replace(/^-/, '') as keyof PaymentRow
    const dir = sort.startsWith('-') ? -1 : 1
    items = [...items].sort((a, b) => {
      const x = a[key] as string | number | null
      const y = b[key] as string | number | null
      return (x ?? '') < (y ?? '') ? -dir : (x ?? '') > (y ?? '') ? dir : 0
    })
    return paged(items, req.params)
  })],
  // Run the slip through EasySlip again (the result is kept on the slip).
  ['POST', /^\/payments\/(\d+)\/verify$/, authed(async (_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    if (!order.slip) return fail(409, 'NO_SLIP', 'This order has no slip to check')
    order.slip.verification = await verifySlip(order, order.slip, staffName(user))
    save()
    return ok(order)
  })],
  // ── Staff-only order workspace: internal note + team comments ──
  ['GET', /^\/orders\/(\d+)\/internal$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const order = findOrderFor(Number(m[1]), user)
    return order ? ok(orderInternal(order.id)) : fail(404, 'NOT_FOUND', 'Order not found')
  })],
  ['PUT', /^\/orders\/(\d+)\/internal\/note$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    const body = field(req.body, 'body').trim()
    if (body.length > NOTE_MAX) return validation({ body: ['too_long'] })
    db().order_notes = db().order_notes.filter(n => n.order_id !== order.id)
    // An empty body clears the note.
    if (body) db().order_notes.push({ order_id: order.id, body, updated_at: new Date().toISOString(), updated_by_name: staffName(user) })
    save()
    return ok(orderInternal(order.id))
  })],
  ['POST', /^\/orders\/(\d+)\/comments$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    const body = field(req.body, 'body').trim()
    if (!body) return validation({ body: ['required'] })
    if (body.length > NOTE_MAX) return validation({ body: ['too_long'] })
    const comment = {
      id: Math.max(0, ...db().order_comments.map(c => c.id)) + 1,
      order_id: order.id,
      body,
      created_at: new Date().toISOString(),
      author_id: user.id,
      author_name: staffName(user),
    }
    db().order_comments.push(comment)
    save()
    return ok(orderInternal(order.id), 201)
  })],
  ['DELETE', /^\/orders\/(\d+)\/comments\/(\d+)$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const comment = db().order_comments.find(c => c.order_id === Number(m[1]) && c.id === Number(m[2]))
    if (!comment) return fail(404, 'NOT_FOUND', 'Comment not found')
    if (comment.author_id !== user.id) return fail(403, 'FORBIDDEN', 'You can only delete your own comments')
    db().order_comments = db().order_comments.filter(c => c !== comment)
    save()
    return ok(orderInternal(comment.order_id))
  })],
  ['POST', /^\/orders\/(\d+)\/cancel$/, authed((req, m, user) => {
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    if (user.role !== 'Customer' || !customerCanCancel(order.status)) return fail(409, 'INVALID_STATUS', 'This order can no longer be cancelled')
    pushStatus(order, 'cancelled', field(req.body, 'note').trim(), user)
    releaseStock(order, staffName(user))
    save()
    return ok(order)
  })],
  ['PATCH', /^\/orders\/(\d+)\/status$/, authed((req, m, user) => {
    if (!isStaffRole(user.role)) return fail(403, 'FORBIDDEN', 'Only staff can change an order status')
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    const status = field(req.body, 'status') as OrderStatus
    const note = field(req.body, 'note').trim()
    // Deciding a special order is the Admin's alone.
    if (order.status === 'pending_approval' && user.role !== 'Admin') return fail(403, 'FORBIDDEN', 'Only an admin can approve or decline a special order')
    if (!staffNextStatuses(order, user.role).includes(status)) return fail(409, 'INVALID_STATUS', `Cannot move an order from ${order.status} to ${status}`)
    if (statusRequiresNote(status) && !note) return validation({ note: ['required'] })
    // Rejecting a short transfer: the missing amount, which the customer
    // then tops up (blank = send a slip for the whole order again).
    let amountDue: number | null = null
    if (status === 'payment_rejected') {
      const raw = (req.body as Record<string, unknown> | null)?.amount_due
      if (raw != null && raw !== '') {
        const value = Number(raw)
        if (!Number.isFinite(value) || value <= 0 || Math.round(value * 100) !== value * 100) return validation({ amount_due: ['invalid'] })
        if (value >= order.total) return validation({ amount_due: ['not_less_than_total'] })
        amountDue = value
      }
    }
    let shipment: OrderShipment | null = null
    if (status === 'out_for_delivery') {
      const raw = ((req.body as Record<string, unknown> | null)?.shipment ?? null) as Partial<OrderShipmentInput> | null
      const problems = shipmentProblems(raw)
      if (Object.keys(problems).length) return validation(Object.fromEntries(Object.entries(problems).map(([k, v]) => [k, [v]])))
      const courier = raw!.method === 'courier'
      shipment = {
        method: raw!.method!,
        driver_name: courier ? null : (raw!.driver_name ?? '').trim() || null,
        carrier: courier ? raw!.carrier! : null,
        carrier_name: courier && raw!.carrier === 'other' ? (raw!.carrier_name ?? '').trim() : null,
        tracking_number: courier ? (raw!.tracking_number ?? '').trim().toUpperCase() : null,
        shipped_at: new Date().toISOString(),
      }
    }
    pushStatus(order, status, note, user)
    if (status === 'payment_rejected') order.amount_due = amountDue
    // Paid in full: nothing left to transfer.
    if (status === 'confirmed') order.amount_due = null
    if (shipment) order.shipment = shipment
    if (status === 'cancelled') releaseStock(order, staffName(user))
    notifyCustomer(order, status, note)
    save()
    return ok(order)
  })],

  // ── Items & stock (Staff) ─────────────────────────────────────────────
  ['GET', /^\/products$/, authed((req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const search = (req.params.search || '').trim().toLowerCase()
    const categoryId = Number(req.params.category_id) || null
    const branchId = Number(req.params.branch_id) || null
    let items = db().products
      .filter(p => !categoryId || p.category_id === categoryId)
      .filter(p => !req.params.kind || p.kind === req.params.kind)
      .filter(p => !req.params.status || (req.params.status === 'active') === p.is_active)
      .filter(p => !search || p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search))
      .filter((p) => {
        if (!req.params.stock_status) return true
        if (p.kind === 'custom') return false
        const rows = branchId ? [stockRow(branchId, p.id)] : scopedBranches(user).map(b => stockRow(b.id, p.id))
        return req.params.stock_status === 'out' ? rows.some(r => r.quantity === 0) : rows.some(isLow)
      })
    const sort = req.params.sort || 'name'
    const key = sort.replace(/^-/, '') as 'name' | 'sku' | 'price' | 'updated_at'
    const dir = sort.startsWith('-') ? -1 : 1
    items = [...items].sort((a, b) => (a[key] < b[key] ? -dir : a[key] > b[key] ? dir : 0))
    return paged(items.map(toManaged), req.params)
  })],
  ['GET', /^\/products\/stock-alerts$/, authed((_req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    return ok(stockAlerts(user))
  })],
  ['GET', /^\/products\/(\d+)\/stock-movements$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const productId = Number(m[1])
    if (!db().products.some(p => p.id === productId)) return fail(404, 'NOT_FOUND', 'Item not found')
    const branchId = Number(req.params.branch_id) || null
    const items = db().stock_movements
      .filter(x => x.product_id === productId && canAccessBranch(user, x.branch_id))
      .filter(x => !branchId || x.branch_id === branchId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id)
    return paged(items, req.params)
  })],
  ['GET', /^\/products\/(\d+)$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const product = db().products.find(p => p.id === Number(m[1]))
    return product ? ok(toManaged(product)) : fail(404, 'NOT_FOUND', 'Item not found')
  })],
  ['POST', /^\/products\/import$/, authed((req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const list = importList(req.body, 'rows')
    const problem = importBatchProblem(list, 'rows')
    if (problem) return problem
    const result: ImportResult = { created: 0, updated: 0, skipped: 0, errors: [] }
    for (const raw of list!) importProduct(raw, user, result)
    save()
    return ok(result)
  })],
  ['POST', /^\/products$/, authed(async (req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const { errors, values, stock, image } = parseProductForm(req.body)
    if (Object.keys(errors).length) return validation(errors)
    const now = new Date().toISOString()
    const product: MockProduct = {
      id: Math.max(0, ...db().products.map(p => p.id)) + 1,
      ...values,
      image_url: image ? await storeImage(image, 640) : null,
      created_at: now,
      updated_at: now,
    }
    db().products.push(product)
    for (const row of stock) {
      setStock(row.branch_id, product.id, row.quantity ?? 0, 'opening', staffName(user))
      if (row.low_stock_at !== undefined) stockRow(row.branch_id, product.id).low_stock_at = row.low_stock_at
    }
    save()
    return ok(toManaged(product), 201)
  })],
  ['PUT', /^\/products\/(\d+)$/, authed(async (req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const product = db().products.find(p => p.id === Number(m[1]))
    if (!product) return fail(404, 'NOT_FOUND', 'Item not found')
    const { errors, values, stock, image, removeImage } = parseProductForm(req.body, product)
    if (Object.keys(errors).length) return validation(errors)
    Object.assign(product, values, { updated_at: new Date().toISOString() })
    if (image) product.image_url = await storeImage(image, 640)
    else if (removeImage) product.image_url = null
    for (const row of stock) {
      if (row.quantity !== undefined) setStock(row.branch_id, product.id, row.quantity, 'item_form', staffName(user))
      if (row.low_stock_at !== undefined) stockRow(row.branch_id, product.id).low_stock_at = row.low_stock_at
    }
    save()
    return ok(toManaged(product))
  })],
  ['PATCH', /^\/products\/(\d+)\/stock$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const product = db().products.find(p => p.id === Number(m[1]))
    if (!product) return fail(404, 'NOT_FOUND', 'Item not found')
    if (product.kind === 'custom') return validation({ id: ['made_to_order'] })
    // mode=set: a stock count (the new on-hand number). mode=add: goods received.
    const branchId = Number(field(req.body, 'branch_id'))
    const quantity = Number(field(req.body, 'quantity'))
    const mode = field(req.body, 'mode') || 'set'
    const note = field(req.body, 'note').trim()
    const errors: Record<string, string[]> = {}
    if (!db().branches.some(b => b.id === branchId)) errors.branch_id = ['not_found']
    else if (!canAccessBranch(user, branchId)) return fail(403, 'FORBIDDEN', 'Not your branch')
    if (!['set', 'add'].includes(mode)) errors.mode = ['not_an_option']
    if (!field(req.body, 'quantity').trim()) errors.quantity = ['required']
    else if (!Number.isInteger(quantity) || quantity < 0 || (mode === 'add' && quantity === 0)) errors.quantity = ['invalid']
    if (note.length > 200) errors.note = ['too_long']
    if (Object.keys(errors).length) return validation(errors)
    if (mode === 'add') moveStock(branchId, product.id, quantity, 'receive', staffName(user), { note })
    else setStock(branchId, product.id, quantity, 'count', staffName(user), note)
    product.updated_at = new Date().toISOString()
    save()
    return ok(toManaged(product))
  })],
  // An item that has been ordered stays (reports and order history look it
  // up): hide it instead. Its stock rows and history go with it.
  ['DELETE', /^\/products\/(\d+)$/, authed((_req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const product = db().products.find(p => p.id === Number(m[1]))
    if (!product) return fail(404, 'NOT_FOUND', 'Item not found')
    if (db().orders.some(o => o.items.some(i => i.product_id === product.id))) return validation({ id: ['product_has_orders'] })
    const data = db()
    data.products = data.products.filter(p => p.id !== product.id)
    data.stock = data.stock.filter(s => s.product_id !== product.id)
    data.stock_movements = data.stock_movements.filter(x => x.product_id !== product.id)
    save()
    return { status: 204, body: '' }
  })],

  // ── Customer notifications ───────────────────────────────────────────
  ['GET', /^\/notifications$/, authed((_req, _m, user) => {
    const mine = db().notifications.filter(n => n.user_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at))
    const list: NotificationList = { items: mine.slice(0, 30).map(({ user_id: _u, ...n }) => n), unread: mine.filter(n => !n.read_at).length }
    return ok(list)
  })],
  ['POST', /^\/notifications\/read-all$/, authed((_req, _m, user) => {
    const now = new Date().toISOString()
    for (const n of db().notifications) if (n.user_id === user.id && !n.read_at) n.read_at = now
    save()
    return { status: 204, body: '' }
  })],
  ['POST', /^\/notifications\/(\d+)\/read$/, authed((_req, m, user) => {
    const n = db().notifications.find(x => x.id === Number(m[1]) && x.user_id === user.id)
    if (!n) return fail(404, 'NOT_FOUND', 'Notification not found')
    n.read_at ??= new Date().toISOString()
    save()
    return { status: 204, body: '' }
  })],

  // ── Staff accounts (Admin) ───────────────────────────────────────────
  // ── Customers (Staff; enabling/disabling an account is Admin's) ──
  // Customer segments: hand-made tags. Staff read, Admin manages; putting
  // them on a customer is Staff's (customers in their scope) and Admin's.
  ['GET', /^\/customer-segments$/, authed((_req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const visible = visibleCustomers(user, null)
    return ok(db().segments.map(seg => ({
      ...seg,
      customers: visible.filter(c => (db().customer_segments[c.id] ?? []).includes(seg.id)).length,
    })))
  })],
  ['POST', /^\/customer-segments$/, authed((req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const input = segmentInput(req.body, null)
    if ('error' in input) return input.error!
    const id = Math.max(0, ...db().segments.map(x => x.id)) + 1
    const seg = { id, ...input.value }
    db().segments.push(seg)
    save()
    return ok({ ...seg, customers: 0 }, 201)
  })],
  ['PUT', /^\/customer-segments\/(\d+)$/, authed((req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const seg = db().segments.find(x => x.id === Number(m[1]))
    if (!seg) return fail(404, 'NOT_FOUND', 'Segment not found')
    const input = segmentInput(req.body, seg.id)
    if ('error' in input) return input.error!
    Object.assign(seg, input.value)
    save()
    return ok(seg)
  })],
  ['DELETE', /^\/customer-segments\/(\d+)$/, authed((_req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const id = Number(m[1])
    if (!db().segments.some(x => x.id === id)) return fail(404, 'NOT_FOUND', 'Segment not found')
    db().segments = db().segments.filter(x => x.id !== id)
    for (const key of Object.keys(db().customer_segments)) {
      db().customer_segments[Number(key)] = db().customer_segments[Number(key)]!.filter(x => x !== id)
    }
    save()
    return { status: 204, body: '' }
  })],
  ['PUT', /^\/customers\/(\d+)\/segments$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const customer = visibleCustomers(user).find(c => c.id === Number(m[1]))
    if (!customer) return fail(404, 'NOT_FOUND', 'Customer not found')
    const raw = (req.body as { segment_ids?: unknown } | null)?.segment_ids
    if (!Array.isArray(raw)) return validation({ segment_ids: ['required'] })
    const ids = [...new Set(raw.map(Number))]
    if (ids.some(id => !db().segments.some(x => x.id === id))) return validation({ segment_ids: ['not_an_option'] })
    db().customer_segments[customer.id] = ids
    save()
    return ok(segmentsOf(customer.id))
  })],
  // Staff: find any active customer account to place an order for (the
  // customer list only shows those who already ordered in their branches).
  ['GET', /^\/customers\/lookup$/, authed((req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const search = (req.params.search || '').trim().toLowerCase()
    const digits = search.replace(/\D/g, '')
    if (search.length < 2) return ok([])
    return ok(db().users
      .filter(u => u.role === 'Customer' && u.is_active)
      .filter(u => `${u.first_name} ${u.last_name}`.toLowerCase().includes(search) || u.email.toLowerCase().includes(search) || (digits.length >= 3 && u.tel.includes(digits)))
      .slice(0, 20)
      .map(u => ({ id: u.id, first_name: u.first_name, last_name: u.last_name, tel: u.tel, email: u.email, price_tier: u.price_tier })))
  })],
  ['GET', /^\/customers$/, authed((req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const search = (req.params.search || '').trim().toLowerCase()
    const digits = search.replace(/\D/g, '')
    const branchId = Number(req.params.branch_id) || null
    if (branchId && !canAccessBranch(user, branchId)) return fail(403, 'FORBIDDEN', 'Not your branch')
    const segmentId = req.params.segment_id && req.params.segment_id !== 'all' ? Number(req.params.segment_id) : null
    if (segmentId && !db().segments.some(x => x.id === segmentId)) return validation({ segment_id: ['not_an_option'] })
    let items = visibleCustomers(user, branchId)
      .filter(c => !req.params.status || req.params.status === 'all' || (req.params.status === 'active') === c.is_active)
      .filter(c => !req.params.price_tier || req.params.price_tier === 'all' || c.price_tier === req.params.price_tier)
      .filter(c => !search
        || `${c.first_name} ${c.last_name}`.toLowerCase().includes(search)
        || c.email.toLowerCase().includes(search)
        || (digits.length >= 3 && c.tel.includes(digits)))
      .map(c => toCustomer(c, user, branchId))
    // How many of the customers the other filters leave are in each segment
    // (the list page's segment tiles), before the segment filter itself.
    const segmentCounts: CustomerSegmentCounts = { all: 0, general: 0, contractor: 0, by_segment: Object.fromEntries(db().segments.map(x => [x.id, 0])) }
    for (const c of items) {
      segmentCounts.all++
      segmentCounts[c.price_tier === 'contractor' ? 'contractor' : 'general']++
      for (const seg of c.segments) segmentCounts.by_segment[seg.id] = (segmentCounts.by_segment[seg.id] ?? 0) + 1
    }
    items = items.filter(c => !segmentId || c.segments.some(x => x.id === segmentId))
    const sort = req.params.sort || '-last_order_at'
    const key = sort.replace(/^-/, '') as typeof CUSTOMER_SORTS[number]
    if (!CUSTOMER_SORTS.includes(key)) return validation({ sort: ['not_an_option'] })
    const dir = sort.startsWith('-') ? -1 : 1
    // Never-ordered customers sit at the end either way.
    items = [...items].sort((a, b) => {
      const x = a[key]
      const y = b[key]
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
      return (x < y ? -1 : x > y ? 1 : 0) * dir
    })
    const res = paged(items, req.params)
    return { ...res, body: { ...(res.body as object), segment_counts: segmentCounts } }
  })],
  ['GET', /^\/customers\/(\d+)$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const customer = visibleCustomers(user).find(c => c.id === Number(m[1]))
    return customer ? ok(toCustomerDetail(customer, user)) : fail(404, 'NOT_FOUND', 'Customer not found')
  })],
  ['GET', /^\/customers\/(\d+)\/insights$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const customer = visibleCustomers(user).find(c => c.id === Number(m[1]))
    if (!customer) return fail(404, 'NOT_FOUND', 'Customer not found')
    const range = reportRange(req, user)
    if ('error' in range) return range.error!
    return ok(customerInsights(customer, user, range.from, range.to, range.branchId))
  })],
  ['PUT', /^\/customers\/(\d+)\/note$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const customer = visibleCustomers(user).find(c => c.id === Number(m[1]))
    if (!customer) return fail(404, 'NOT_FOUND', 'Customer not found')
    const body = String((req.body as { body?: unknown } | null)?.body ?? '').trim()
    if (body.length > 1000) return validation({ body: ['too_long'] })
    db().customer_notes = db().customer_notes.filter(n => n.customer_id !== customer.id)
    if (body) db().customer_notes.push({ customer_id: customer.id, body, updated_at: new Date().toISOString(), updated_by_name: staffName(user) })
    save()
    return ok(toCustomerDetail(customer, user).note)
  })],
  // Staff (customers in their scope) + Admin: name, phone, sign-in email.
  // Past orders keep the contact they were placed with.
  ['POST', /^\/customers\/import$/, authed((req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const list = importList(req.body, 'rows')
    const problem = importBatchProblem(list, 'rows')
    if (problem) return problem
    const result: ImportResult = { created: 0, updated: 0, skipped: 0, errors: [] }
    for (const raw of list!) importCustomer(raw, result)
    save()
    return ok(result)
  })],
  ['PUT', /^\/customers\/(\d+)$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const customer = visibleCustomers(user).find(c => c.id === Number(m[1]))
    if (!customer) return fail(404, 'NOT_FOUND', 'Customer not found')
    const raw = (req.body ?? {}) as Record<string, unknown>
    const text = (v: unknown) => (v == null ? '' : String(v).trim())
    const values = {
      first_name: text(raw.first_name),
      last_name: text(raw.last_name),
      tel: text(raw.tel).replace(/\D/g, ''),
      email: text(raw.email).toLowerCase(),
    }
    const errors: Record<string, string[]> = {}
    if (!values.first_name) errors.first_name = ['required']
    else if (values.first_name.length > 60) errors.first_name = ['too_long']
    if (!values.last_name) errors.last_name = ['required']
    else if (values.last_name.length > 60) errors.last_name = ['too_long']
    if (!values.tel) errors.tel = ['required']
    else if (values.tel.length < 9 || values.tel.length > 10) errors.tel = ['invalid']
    if (!values.email) errors.email = ['required']
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = ['invalid']
    else if (db().users.some(u => u.id !== customer.id && u.email.toLowerCase() === values.email)) errors.email = ['duplicate']
    if (Object.keys(errors).length) return validation(errors)
    Object.assign(customer, values)
    save()
    return ok(toCustomerDetail(customer, user))
  })],
  ['PATCH', /^\/customers\/(\d+)$/, authed((req, m, user) => {
    // Either or both: enable/disable the account (Admin), switch its price
    // tier (Staff for customers in their scope, Admin for all).
    const body = (req.body ?? {}) as { is_active?: unknown, price_tier?: unknown }
    const denied = body.is_active !== undefined ? adminOnly(user) : staffOnly(user)
    if (denied) return denied
    const customer = visibleCustomers(user).find(c => c.id === Number(m[1]))
    if (!customer) return fail(404, 'NOT_FOUND', 'Customer not found')
    const errors: Record<string, string[]> = {}
    if (body.is_active !== undefined && typeof body.is_active !== 'boolean') errors.is_active = ['invalid']
    if (body.price_tier !== undefined && !['general', 'contractor'].includes(String(body.price_tier))) errors.price_tier = ['not_an_option']
    if (body.is_active === undefined && body.price_tier === undefined) errors.is_active = ['required']
    if (Object.keys(errors).length) return validation(errors)
    if (typeof body.is_active === 'boolean') customer.is_active = body.is_active
    if (body.price_tier !== undefined) customer.price_tier = body.price_tier as PriceTier
    save()
    return ok(toCustomerDetail(customer, user))
  })],
  ['GET', /^\/staff$/, authed((_req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    return ok(db().users.filter(u => isStaffRole(u.role)).map(toStaff))
  })],
  ['GET', /^\/staff\/(\d+)$/, authed((_req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const member = db().users.find(u => u.id === Number(m[1]) && isStaffRole(u.role))
    return member ? ok(toStaff(member)) : fail(404, 'NOT_FOUND', 'Staff member not found')
  })],
  ['POST', /^\/staff$/, authed((req, _m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const { errors, values } = parseStaffForm(req.body)
    if (Object.keys(errors).length) return validation(errors)
    const password = tempPassword()
    const member: MockUser = {
      id: Math.max(...db().users.map(u => u.id)) + 1, ...values, password,
      must_change_password: true, price_tier: 'general', created_at: new Date().toISOString(),
    }
    db().users.push(member)
    save()
    const created: StaffCreated = { staff: toStaff(member), temporary_password: password }
    return ok(created, 201)
  })],
  ['PUT', /^\/staff\/(\d+)$/, authed((req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const member = db().users.find(u => u.id === Number(m[1]) && isStaffRole(u.role))
    if (!member) return fail(404, 'NOT_FOUND', 'Staff member not found')
    const { errors, values } = parseStaffForm(req.body, member)
    if (member.id === user.id && !values.is_active) errors.is_active = ['self']
    const otherAdmins = db().users.filter(u => u.id !== member.id && u.role === 'Admin' && u.is_active)
    if (member.role === 'Admin' && (values.role !== 'Admin' || !values.is_active) && !otherAdmins.length) errors.role = ['last_admin']
    if (Object.keys(errors).length) return validation(errors)
    Object.assign(member, values)
    save()
    return ok(toStaff(member))
  })],
  // Comments and status history keep the name they were written under. Only
  // an active Admin gets here, so another Admin always remains.
  ['DELETE', /^\/staff\/(\d+)$/, authed((_req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const member = db().users.find(u => u.id === Number(m[1]) && isStaffRole(u.role))
    if (!member) return fail(404, 'NOT_FOUND', 'Staff member not found')
    if (member.id === user.id) return validation({ id: ['delete_self'] })
    const data = db()
    data.users = data.users.filter(u => u.id !== member.id)
    save()
    return { status: 204, body: '' }
  })],
  ['POST', /^\/staff\/(\d+)\/reset-password$/, authed((_req, m, user) => {
    const denied = adminOnly(user)
    if (denied) return denied
    const member = db().users.find(u => u.id === Number(m[1]) && isStaffRole(u.role))
    if (!member) return fail(404, 'NOT_FOUND', 'Staff member not found')
    member.password = tempPassword()
    member.must_change_password = true
    save()
    const created: StaffCreated = { staff: toStaff(member), temporary_password: member.password }
    return ok(created)
  })],
]

export const handle = async (req: MockRequest): Promise<MockResult> => {
  for (const [method, pattern, handler] of routes) {
    if (method !== req.method) continue
    const match = req.path.match(pattern)
    if (match) return handler(req, match)
  }
  return fail(404, 'NOT_FOUND', `No mock route for ${req.method} ${req.path}`)
}
