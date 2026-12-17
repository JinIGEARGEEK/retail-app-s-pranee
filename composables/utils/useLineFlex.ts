// The LINE message a customer gets on every order status change.
//
// One view model (`OrderFlexView`) feeds both the in-app phone mockup
// (components/Line/ChatPreview.vue) and the real LINE Messaging API Flex
// Message JSON (`orderFlexMessage`), so the preview is exactly what gets
// sent. Text is always Thai — the language of the store's LINE OA.

export const LINE_LOCALE = 'th'

// Brand blue header; the status colour only marks the status pill/title.
export const LINE_BRAND = '#2E3192'
const STATUS_HEX: Record<OrderStatus, string> = {
  pending_approval: '#2E3192',
  awaiting_payment: '#C2410C',
  pending_review: '#B45309',
  payment_rejected: '#C0392B',
  confirmed: '#2E3192',
  preparing: '#2E3192',
  ready_for_pickup: '#1E7B3A',
  out_for_delivery: '#1E7B3A',
  completed: '#1E7B3A',
  cancelled: '#6B7280',
}

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const pad = (n: number) => String(n).padStart(2, '0')
// "16 มิ.ย. 20:22" — the short form LINE messages use.
export const thaiShortDateTime = (value: Date | string) => {
  const d = new Date(value)
  return `${d.getDate()} ${TH_MONTHS[d.getMonth()]} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const thaiShortDate = (dateOnly: string) => {
  const [y, m, d] = dateOnly.split('-').map(Number) as [number, number, number]
  return `${d} ${TH_MONTHS[m - 1]} ${y + 543}`
}
export const thaiTime = (value: Date | string) => {
  const d = new Date(value)
  return `${pad(d.getHours())}.${pad(d.getMinutes())} น.`
}

export interface OrderFlexView {
  altText: string
  status: OrderStatus
  statusLabel: string
  statusHex: string
  message: string
  note: string | null
  rows: { label: string, value: string, strong?: boolean }[]
  timeline: { time: string, label: string, note: string, current: boolean }[]
  button: { label: string, url: string }
  sentAt: string
}

// The order as it stood when one status change was sent: its history up to
// and including event `index` (default: the latest).
export const orderAtEvent = (order: Order, index = order.status_history.length - 1): Order => {
  const history = order.status_history.slice(0, index + 1)
  const status = history.at(-1)?.status ?? order.status
  return { ...order, status, status_history: history }
}

export const useLineFlex = () => {
  // The app-wide i18n (not useI18n) so this works outside components too.
  const i18n = useNuxtApp().$i18n as unknown as { t: (key: string, named: Record<string, unknown>, options: { locale: string }) => string }
  const t = (key: string, params: Record<string, unknown> = {}) => i18n.t(key, params, { locale: LINE_LOCALE })
  const money = (n: number) => `฿${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  const statusLabel = (s: OrderStatus) => t(`global.status.order.${s}`)

  const carrierText = (s: OrderShipment) => {
    if (s.method === 'store') return s.driver_name ? `${t('line.rows.storeDelivery')} · ${s.driver_name}` : t('line.rows.storeDelivery')
    return s.carrier === 'other' ? (s.carrier_name || t('orders.shipment.carriers.other')) : t(`orders.shipment.carriers.${s.carrier}`)
  }

  const view = (order: Order, appOrigin: string): OrderFlexView => {
    const last = order.status_history.at(-1)
    const shipped = order.shipment && ['out_for_delivery', 'completed'].includes(order.status)
    const rows: OrderFlexView['rows'] = [
      { label: t('line.rows.number'), value: order.number, strong: true },
      { label: t('line.rows.branch'), value: order.branch_name },
      { label: t('line.rows.fulfillment'), value: t(`global.fulfillment.${order.fulfillment}`) },
      ...(order.preferred_date ? [{ label: t('line.rows.date'), value: thaiShortDate(order.preferred_date) }] : []),
      ...(shipped ? [{ label: t('line.rows.carrier'), value: carrierText(order.shipment!) }] : []),
      ...(shipped && order.shipment!.tracking_number ? [{ label: t('line.rows.tracking'), value: order.shipment!.tracking_number, strong: true }] : []),
      { label: t('line.rows.total'), value: money(order.total), strong: true },
      // A short transfer: the missing amount is what they pay next.
      ...(order.status === 'payment_rejected' && order.amount_due != null ? [{ label: t('line.rows.amountDue'), value: money(order.amount_due), strong: true }] : []),
    ]
    const label = statusLabel(order.status)
    return {
      altText: t('line.altText', { number: order.number, status: label }),
      status: order.status,
      statusLabel: label,
      statusHex: STATUS_HEX[order.status],
      message: t(`line.messages.${order.status}`, { branch: order.branch_name }),
      note: last?.note?.trim() || null,
      rows,
      // The latest step's note is already in the status box above.
      timeline: order.status_history.map((h, i, list) => ({
        time: thaiShortDateTime(h.created_at),
        label: statusLabel(h.status),
        note: i === list.length - 1 ? '' : h.note,
        current: i === list.length - 1,
      })),
      button: {
        label: t(order.status === 'payment_rejected' ? 'line.buttons.reupload' : order.status === 'awaiting_payment' ? 'line.buttons.pay' : 'line.buttons.view'),
        url: `${appOrigin}/orders/${order.id}`,
      },
      sentAt: (last?.created_at ?? order.created_at) as unknown as string,
    }
  }

  return { view, t }
}

// ── LINE Messaging API: Flex Message (bubble) ─────────────────────────────
// https://developers.line.biz/en/docs/messaging-api/flex-message-elements/
// Push with POST https://api.line.me/v2/bot/message/push
//   { to: <LINE user id>, messages: [orderFlexMessage(view, logoUrl)] }
type FlexNode = Record<string, unknown>

const text = (value: string, extra: FlexNode = {}): FlexNode => ({ type: 'text', text: value || ' ', wrap: true, ...extra })

export const orderFlexMessage = (v: OrderFlexView, logoUrl: string, brand: { name: string, sub: string, title: string, noteLabel: string }) => {
  const rows: FlexNode[] = v.rows.map(r => ({
    type: 'box',
    layout: 'baseline',
    spacing: 'sm',
    contents: [
      text(r.label, { color: '#8C8C8C', size: 'sm', flex: 3, wrap: false }),
      text(r.value, { color: '#111111', size: 'sm', flex: 5, weight: r.strong ? 'bold' : 'regular' }),
    ],
  }))

  const timeline: FlexNode[] = v.timeline.map(e => ({
    type: 'box',
    layout: 'horizontal',
    spacing: 'md',
    contents: [
      text(e.time, { size: 'xs', color: '#8C8C8C', flex: 3, wrap: true }),
      {
        type: 'box',
        layout: 'vertical',
        flex: 0,
        paddingTop: '4px',
        contents: [{ type: 'box', layout: 'vertical', width: '8px', height: '8px', cornerRadius: '4px', backgroundColor: e.current ? v.statusHex : '#C9CDD6', contents: [] }],
      },
      {
        type: 'box',
        layout: 'vertical',
        flex: 6,
        contents: [
          text(e.label, { size: 'sm', weight: e.current ? 'bold' : 'regular', color: e.current ? '#111111' : '#555555' }),
          ...(e.note ? [text(e.note, { size: 'xs', color: '#8C8C8C' })] : []),
        ],
      },
    ],
  }))

  return {
    type: 'flex',
    altText: v.altText.slice(0, 400),
    contents: {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'horizontal',
        spacing: 'md',
        backgroundColor: LINE_BRAND,
        paddingAll: '16px',
        contents: [
          { type: 'image', url: logoUrl, size: '40px', aspectMode: 'cover', flex: 0 },
          {
            type: 'box',
            layout: 'vertical',
            justifyContent: 'center',
            contents: [
              text(brand.name, { color: '#FFFFFF', weight: 'bold', size: 'lg', wrap: false }),
              text(brand.sub, { color: '#FFFFFFCC', size: 'xs', wrap: false }),
            ],
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'md',
        paddingAll: '16px',
        contents: [
          text(brand.title, { weight: 'bold', size: 'md', color: '#111111' }),
          {
            type: 'box',
            layout: 'vertical',
            backgroundColor: `${v.statusHex}1A`,
            cornerRadius: '8px',
            paddingAll: '12px',
            spacing: 'xs',
            contents: [
              text(v.statusLabel, { weight: 'bold', size: 'md', color: v.statusHex }),
              text(v.message, { size: 'sm', color: '#333333' }),
              ...(v.note ? [text(`${brand.noteLabel}: ${v.note}`, { size: 'xs', color: '#555555', margin: 'sm' })] : []),
            ],
          },
          { type: 'box', layout: 'vertical', spacing: 'sm', margin: 'md', contents: rows },
          { type: 'separator', margin: 'lg', color: '#E5E7EB' },
          { type: 'box', layout: 'vertical', spacing: 'md', margin: 'lg', contents: timeline },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '16px',
        paddingTop: '0px',
        contents: [{ type: 'button', style: 'primary', color: LINE_BRAND, height: 'md', action: { type: 'uri', label: v.button.label.slice(0, 40), uri: v.button.url } }],
      },
    },
  }
}
