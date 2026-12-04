// Customer segments for CRM: one label per customer, from their *paid*
// orders (confirmed onward, not cancelled) that the viewer can see. The
// server assigns it (mocks/handlers.ts uses `customerSegment`); the UI only
// shows it, with the rules below as the explanation.
//
// First match wins, top to bottom:
//   prospect   — no paid order yet
//   lapsed     — last paid order more than LAPSED_DAYS ago
//   at_risk    — last paid order more than AT_RISK_DAYS ago
//   vip        — spent VIP_SPEND or more in the last 365 days
//   loyal      — LOYAL_ORDERS or more paid orders in the last 90 days
//   new        — first paid order within NEW_DAYS
//   occasional — everyone else who has bought

export const SEGMENT_RULES = {
  VIP_SPEND: 100_000,
  LOYAL_ORDERS: 4,
  NEW_DAYS: 30,
  AT_RISK_DAYS: 45,
  LAPSED_DAYS: 90,
} as const

// Display order: best first, then the ones to win back.
export const CUSTOMER_SEGMENTS: readonly CustomerSegment[] = ['vip', 'loyal', 'new', 'occasional', 'at_risk', 'lapsed', 'prospect']

// Icons and badge colours: constants/customerSegments.ts (scanned into the
// icon bundle).

const DAY = 86_400_000

export const customerSegment = (paid: { created_at: string, total: number }[], now: Date = new Date()): CustomerSegment => {
  if (!paid.length) return 'prospect'
  const ages = paid.map(o => (now.getTime() - new Date(o.created_at).getTime()) / DAY)
  const newest = Math.min(...ages)
  const oldest = Math.max(...ages)
  if (newest > SEGMENT_RULES.LAPSED_DAYS) return 'lapsed'
  if (newest > SEGMENT_RULES.AT_RISK_DAYS) return 'at_risk'
  const lastYear = paid.reduce((t, o, i) => t + (ages[i]! <= 365 ? o.total : 0), 0)
  if (lastYear >= SEGMENT_RULES.VIP_SPEND) return 'vip'
  if (ages.filter(a => a <= 90).length >= SEGMENT_RULES.LOYAL_ORDERS) return 'loyal'
  if (oldest <= SEGMENT_RULES.NEW_DAYS) return 'new'
  return 'occasional'
}

// Label + the rule behind it, in the current language.
export const useSegmentText = () => {
  const { t } = useI18n()
  const { currency } = useFormatter()
  const params: Record<CustomerSegment, Record<string, unknown>> = {
    vip: { amount: currency(SEGMENT_RULES.VIP_SPEND).replace(/\.00$/, '') },
    loyal: { orders: SEGMENT_RULES.LOYAL_ORDERS },
    new: { days: SEGMENT_RULES.NEW_DAYS },
    occasional: {},
    at_risk: { days: SEGMENT_RULES.AT_RISK_DAYS },
    lapsed: { days: SEGMENT_RULES.LAPSED_DAYS },
    prospect: {},
  }
  return {
    label: (s: CustomerSegment) => t(`customers.segments.${s}.label`),
    rule: (s: CustomerSegment) => t(`customers.segments.${s}.rule`, params[s]),
  }
}
