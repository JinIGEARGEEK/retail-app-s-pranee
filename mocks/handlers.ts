// Route handlers for the in-browser mock API. Mirrors the contract in
// biz_spec/api-system-spec.md: ApiResponse envelope, `{ error: { code,
// message, fields } }` errors, 401/403/404/422 where a real backend would.
import { db, save } from './db'
import type { MockOrder, MockProduct, MockUser } from './db'
import { openingHoursProblems, sortBreaks } from '~/composables/utils/useOpeningHours'
import { shipmentProblems } from '~/composables/utils/useShipment'
import { staffNextStatuses, statusRequiresNote, customerCanCancel, customerCanReuploadSlip } from '~/composables/utils/useOrderStatus'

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

const validation = (fields: Record<string, string[]>) => fail(422, 'VALIDATION_ERROR', 'Some fields are not valid', fields)

const toUser = (u: MockUser): User => {
  const { password: _password, ...rest } = u
  return { ...rest, latest_login: null, created_at: new Date(u.created_at), updated_at: null }
}

const currentUser = (req: MockRequest): MockUser | undefined => {
  const id = Number(req.token?.replace(/^mock-token-/, ''))
  return db().users.find(u => u.id === id)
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

const storeSlip = async (file: File): Promise<MockOrder['slip']> =>
  ({ url: await storeImage(file, 1000), file_name: file.name, uploaded_at: new Date().toISOString() })

const slipError = (slip: unknown): string | null => {
  if (!(slip instanceof File) || slip.size === 0) return 'required'
  if (!SLIP_TYPES.includes(slip.type) || slip.size > SLIP_MAX_BYTES) return 'invalid_file'
  return null
}

// ── Stock ────────────────────────────────────────────────────────────────
const stockRow = (branchId: number, productId: number) => {
  let row = db().stock.find(s => s.branch_id === branchId && s.product_id === productId)
  if (!row) {
    row = { branch_id: branchId, product_id: productId, quantity: 0 }
    db().stock.push(row)
  }
  return row
}

// Gives an order's quantities back to its branch (it was cancelled).
const releaseStock = (order: MockOrder) => {
  for (const item of order.items) stockRow(order.branch_id, item.product_id).quantity += item.quantity
}

// What the shop sees at one branch: on-sale products with their stock.
const productsForBranch = (branchId: number): Product[] => db().products
  .filter(p => p.is_active)
  .map(({ is_active: _a, created_at: _c, updated_at: _u, ...p }) => {
    const stock = stockRow(branchId, p.id).quantity
    return { ...p, stock, in_stock: stock > 0 }
  })

const toManaged = (p: MockProduct) => ({
  ...p,
  stock: db().branches.map(b => ({ branch_id: b.id, quantity: stockRow(b.id, p.id).quantity })),
})

const LOW_STOCK = 10

// Validates the item form (multipart). Returns field errors and the parsed values.
const parseProductForm = (body: unknown, existing?: MockProduct) => {
  const errors: Record<string, string[]> = {}
  const sku = field(body, 'sku').trim().toUpperCase()
  const name = field(body, 'name').trim()
  const unit = field(body, 'unit').trim()
  const description = field(body, 'description').trim()
  const categoryId = Number(field(body, 'category_id'))
  const price = Number(field(body, 'price'))
  const isActive = field(body, 'is_active') !== 'false' && field(body, 'is_active') !== '0'
  let stock: { branch_id: number, quantity: number }[] = []
  try {
    stock = JSON.parse(field(body, 'stock') || '[]')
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
  for (const row of stock) {
    if (!db().branches.some(b => b.id === row.branch_id) || !Number.isInteger(row.quantity) || row.quantity < 0) errors.stock = ['invalid']
  }
  const image = body instanceof FormData ? body.get('image') : null
  if (image instanceof File && image.size > 0 && slipError(image)) errors.image = ['invalid_file']

  return {
    errors,
    values: { sku, name, unit, description, category_id: categoryId, price: Math.round(price * 100) / 100, is_active: isActive },
    stock,
    image: image instanceof File && image.size > 0 ? image : null,
    removeImage: field(body, 'remove_image') === '1',
  }
}

// Branch form (JSON body). Codes are short upper-case tags (BPL, NNK) and
// unique, like names; payment fields nest under `payment.` in errors.
const BRANCH_CODE = /^[A-Z0-9-]{2,10}$/
const parseBranchForm = (body: unknown, existing?: Branch) => {
  const raw = (body ?? {}) as Record<string, unknown>
  const pay = (raw.payment ?? {}) as Record<string, unknown>
  const text = (v: unknown) => (v == null ? '' : String(v).trim())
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
    payment: {
      bank_name: text(pay.bank_name),
      account_name: text(pay.account_name),
      account_number: text(pay.account_number),
      promptpay_id: text(pay.promptpay_id) || null,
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
  for (const key of ['bank_name', 'account_name', 'account_number'] as const) {
    if (!values.payment[key]) errors[`payment.${key}`] = ['required']
  }
  // Customers need somewhere to order from.
  if (existing?.is_active && !values.is_active && !others.some(b => b.is_active)) errors.is_active = ['last_active']
  return { errors, values }
}

const staffOnly = (user: MockUser) => (user.role === 'Staff' ? null : fail(403, 'FORBIDDEN', 'Only staff can manage items'))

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

const findOrderFor = (id: number, user: MockUser) => {
  const order = db().orders.find(o => o.id === id)
  if (!order || (user.role === 'Customer' && order.customer_id !== user.id)) return undefined
  return order
}

const NOTE_MAX = 1000
const staffName = (u: MockUser) => `${u.first_name} ${u.last_name}`.trim()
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

const routes: [string, RegExp, Handler][] = [
  ['POST', /^\/auth\/login$/, (req) => {
    const email = field(req.body, 'email').trim().toLowerCase()
    const user = db().users.find(u => u.email.toLowerCase() === email && u.password === field(req.body, 'password'))
    if (!user) return fail(401, 'INVALID_CREDENTIALS', 'Invalid email or password')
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
      role: 'Customer', is_active: true, must_change_password: false, created_at: new Date().toISOString(),
    }
    db().users.push(user)
    save()
    return ok({ access_token: `mock-token-${user.id}`, user: toUser(user) }, 201)
  }],
  ['GET', /^\/auth\/me$/, authed((_req, _m, user) => ok(toUser(user)))],
  ['POST', /^\/auth\/logout$/, () => ({ status: 204, body: '' })],
  ['POST', /^\/auth\/change-password$/, authed((req, _m, user) => {
    if (field(req.body, 'current_password') !== user.password) return fail(422, 'VALIDATION_ERROR', 'Current password is incorrect', { current_password: ['invalid'] })
    const next = field(req.body, 'new_password')
    if (next.length < 8) return validation({ new_password: ['too_short'] })
    user.password = next
    save()
    return ok({ ...toUser(user), access_token: `mock-token-${user.id}` })
  })],

  // Staff see every branch; customers only those open for orders.
  ['GET', /^\/branches$/, authed((_req, _m, user) => ok(user.role === 'Staff' ? db().branches : db().branches.filter(b => b.is_active)))],
  ['GET', /^\/branches\/(\d+)$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const branch = db().branches.find(b => b.id === Number(m[1]))
    return branch ? ok(branch) : fail(404, 'NOT_FOUND', 'Branch not found')
  })],
  ['POST', /^\/branches$/, authed((req, _m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const { errors, values } = parseBranchForm(req.body)
    if (Object.keys(errors).length) return validation(errors)
    const branch: Branch = { id: Math.max(0, ...db().branches.map(b => b.id)) + 1, ...values }
    db().branches.push(branch)
    save()
    return ok(branch, 201)
  })],
  ['PUT', /^\/branches\/(\d+)$/, authed((req, m, user) => {
    const denied = staffOnly(user)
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
  ['GET', /^\/categories$/, authed(() => ok(db().categories))],
  ['GET', /^\/branches\/(\d+)\/products$/, authed((req, m, user) => {
    const branchId = Number(m[1])
    const shopBranch = db().branches.find(b => b.id === branchId)
    if (!shopBranch || (!shopBranch.is_active && user.role !== 'Staff')) return fail(404, 'NOT_FOUND', 'Branch not found')
    const search = (req.params.search || '').trim().toLowerCase()
    const categoryId = Number(req.params.category_id) || null
    const items = productsForBranch(branchId)
      .filter(p => !categoryId || p.category_id === categoryId)
      .filter(p => !search || p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search))
    return paged(items, { ...req.params, per_page: req.params.per_page || '200' })
  })],

  ['GET', /^\/orders$/, authed((req, _m, user) => {
    const search = (req.params.search || '').trim().toLowerCase()
    let items = db().orders
      .filter(o => user.role === 'Staff' || o.customer_id === user.id)
      .filter(o => !req.params.status || o.status === req.params.status)
      .filter(o => !req.params.branch_id || o.branch_id === Number(req.params.branch_id))
      .filter(o => !search || o.number.toLowerCase().includes(search) || o.contact_name.toLowerCase().includes(search))
    const sort = req.params.sort || '-created_at'
    const key = sort.replace(/^-/, '') as keyof MockOrder
    const dir = sort.startsWith('-') ? -1 : 1
    items = [...items].sort((a, b) => (String(a[key]) < String(b[key]) ? -dir : String(a[key]) > String(b[key]) ? dir : 0))
    return paged(items, req.params)
  })],
  ['GET', /^\/orders\/(\d+)$/, authed((_req, m, user) => {
    const order = findOrderFor(Number(m[1]), user)
    return order ? ok(order) : fail(404, 'NOT_FOUND', 'Order not found')
  })],
  ['POST', /^\/orders$/, authed(async (req, _m, user) => {
    if (user.role !== 'Customer') return fail(403, 'FORBIDDEN', 'Only customers can place orders')
    const branch = db().branches.find(b => b.id === Number(field(req.body, 'branch_id')))
    if (!branch) return validation({ branch_id: ['not_found'] })
    if (!branch.is_active) return validation({ branch_id: ['closed'] })
    let lines: { product_id: number, quantity: number }[] = []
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
    const slipCode = slipError(slip)
    if (slipCode) errors.slip = [slipCode]

    const catalog = productsForBranch(branch.id)
    const items: OrderItem[] = []
    for (const line of lines) {
      const product = catalog.find(p => p.id === line.product_id)
      const quantity = Math.floor(Number(line.quantity))
      if (!product || quantity < 1) {
        errors.items = ['invalid']
        continue
      }
      if (!product.in_stock) errors.items = ['out_of_stock']
      else if (quantity > product.stock && errors.items?.[0] !== 'out_of_stock') errors.items = ['insufficient_stock']
      items.push({ product_id: product.id, sku: product.sku, name: product.name, unit: product.unit, unit_price: product.price, quantity, line_total: Math.round(product.price * quantity * 100) / 100 })
    }
    if (!items.length && !errors.items) errors.items = ['required']
    if (Object.keys(errors).length) return validation(errors)

    const now = new Date().toISOString()
    const order: MockOrder = {
      id: Math.max(0, ...db().orders.map(o => o.id)) + 1,
      number: nextOrderNumber(),
      branch_id: branch.id,
      branch_name: branch.name,
      customer_id: user.id,
      contact_name: field(req.body, 'contact_name').trim(),
      contact_tel: field(req.body, 'contact_tel').replace(/\D/g, ''),
      fulfillment,
      delivery_address: fulfillment === 'delivery' ? field(req.body, 'delivery_address').trim() : null,
      preferred_date: preferredDate,
      note: field(req.body, 'note').trim(),
      items,
      total: Math.round(items.reduce((s, i) => s + i.line_total, 0) * 100) / 100,
      slip: await storeSlip(slip as File),
      shipment: null,
      status: 'pending_review',
      status_history: [],
      created_at: now,
      updated_at: now,
    }
    pushStatus(order, 'pending_review', '', user)
    // The order holds its stock from now on; cancelling gives it back.
    for (const item of items) stockRow(branch.id, item.product_id).quantity -= item.quantity
    db().orders.push(order)
    save()
    return ok(order, 201)
  })],
  ['POST', /^\/orders\/(\d+)\/slip$/, authed(async (req, m, user) => {
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    if (user.role !== 'Customer' || !customerCanReuploadSlip(order.status)) return fail(409, 'INVALID_STATUS', 'A new slip can only be attached after the payment was rejected')
    const slip = req.body instanceof FormData ? req.body.get('slip') : null
    const code = slipError(slip)
    if (code) return validation({ slip: [code] })
    order.slip = await storeSlip(slip as File)
    pushStatus(order, 'pending_review', '', user)
    save()
    return ok(order)
  })],
  // ── Staff-only order workspace: internal note + team comments ──
  ['GET', /^\/orders\/(\d+)\/internal$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const order = db().orders.find(o => o.id === Number(m[1]))
    return order ? ok(orderInternal(order.id)) : fail(404, 'NOT_FOUND', 'Order not found')
  })],
  ['PUT', /^\/orders\/(\d+)\/internal\/note$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const order = db().orders.find(o => o.id === Number(m[1]))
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
    const order = db().orders.find(o => o.id === Number(m[1]))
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
    releaseStock(order)
    save()
    return ok(order)
  })],
  ['PATCH', /^\/orders\/(\d+)\/status$/, authed((req, m, user) => {
    if (user.role !== 'Staff') return fail(403, 'FORBIDDEN', 'Only staff can change an order status')
    const order = findOrderFor(Number(m[1]), user)
    if (!order) return fail(404, 'NOT_FOUND', 'Order not found')
    const status = field(req.body, 'status') as OrderStatus
    const note = field(req.body, 'note').trim()
    if (!staffNextStatuses(order).includes(status)) return fail(409, 'INVALID_STATUS', `Cannot move an order from ${order.status} to ${status}`)
    if (statusRequiresNote(status) && !note) return validation({ note: ['required'] })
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
    if (shipment) order.shipment = shipment
    if (status === 'cancelled') releaseStock(order)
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
      .filter(p => !req.params.status || (req.params.status === 'active') === p.is_active)
      .filter(p => !search || p.name.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search))
      .filter((p) => {
        if (!req.params.stock_status) return true
        const quantities = branchId ? [stockRow(branchId, p.id).quantity] : db().branches.map(b => stockRow(b.id, p.id).quantity)
        return req.params.stock_status === 'out' ? quantities.some(q => q === 0) : quantities.some(q => q <= LOW_STOCK)
      })
    const sort = req.params.sort || 'name'
    const key = sort.replace(/^-/, '') as 'name' | 'sku' | 'price' | 'updated_at'
    const dir = sort.startsWith('-') ? -1 : 1
    items = [...items].sort((a, b) => (a[key] < b[key] ? -dir : a[key] > b[key] ? dir : 0))
    return paged(items.map(toManaged), req.params)
  })],
  ['GET', /^\/products\/(\d+)$/, authed((_req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const product = db().products.find(p => p.id === Number(m[1]))
    return product ? ok(toManaged(product)) : fail(404, 'NOT_FOUND', 'Item not found')
  })],
  ['POST', /^\/products$/, authed(async (req, _m, user) => {
    const denied = staffOnly(user)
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
    for (const row of stock) stockRow(row.branch_id, product.id).quantity = row.quantity
    save()
    return ok(toManaged(product), 201)
  })],
  ['PUT', /^\/products\/(\d+)$/, authed(async (req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const product = db().products.find(p => p.id === Number(m[1]))
    if (!product) return fail(404, 'NOT_FOUND', 'Item not found')
    const { errors, values, stock, image, removeImage } = parseProductForm(req.body, product)
    if (Object.keys(errors).length) return validation(errors)
    Object.assign(product, values, { updated_at: new Date().toISOString() })
    if (image) product.image_url = await storeImage(image, 640)
    else if (removeImage) product.image_url = null
    for (const row of stock) stockRow(row.branch_id, product.id).quantity = row.quantity
    save()
    return ok(toManaged(product))
  })],
  ['PATCH', /^\/products\/(\d+)\/stock$/, authed((req, m, user) => {
    const denied = staffOnly(user)
    if (denied) return denied
    const product = db().products.find(p => p.id === Number(m[1]))
    if (!product) return fail(404, 'NOT_FOUND', 'Item not found')
    const branchId = Number(field(req.body, 'branch_id'))
    const quantity = Number(field(req.body, 'quantity'))
    const errors: Record<string, string[]> = {}
    if (!db().branches.some(b => b.id === branchId)) errors.branch_id = ['not_found']
    if (!field(req.body, 'quantity').trim()) errors.quantity = ['required']
    else if (!Number.isInteger(quantity) || quantity < 0) errors.quantity = ['invalid']
    if (Object.keys(errors).length) return validation(errors)
    stockRow(branchId, product.id).quantity = quantity
    product.updated_at = new Date().toISOString()
    save()
    return ok(toManaged(product))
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
