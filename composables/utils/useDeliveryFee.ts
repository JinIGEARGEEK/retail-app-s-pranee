// What delivery costs for an order at a branch. Pickup is free. Two ways to
// price it, set per branch: by distance (`rate_per_km`, the branch's own
// truck: the picked area's `distance_km` × the rate) or, when that is empty,
// the flat fee of the area the customer picked. A running promotion can waive
// part (the first `free_km` km) or all of it. The mock API charges with the
// same function, so checkout's preview always matches.
export const MAX_DELIVERY_ZONES = 30
export const MAX_DELIVERY_PROMOTIONS = 10

const round2 = (n: number) => Math.round(n * 100) / 100

// Local calendar day as 'YYYY-MM-DD' (what promotions are dated in).
export const todayKey = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

// The days a delivery can be asked for: today + min_days to today + max_days
// (null = the branch states no period, any day will do).
export const deliveryDateWindow = (delivery: BranchDelivery | null | undefined, now: Date = new Date()): { from: string, to: string } | null => {
  if (delivery?.min_days == null || delivery.max_days == null) return null
  const day = (days: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
    return todayKey(d)
  }
  return { from: day(delivery.min_days), to: day(delivery.max_days) }
}

export const deliveryZoneOf = (delivery: BranchDelivery | null | undefined, zoneId: number | null | undefined): DeliveryZone | null =>
  delivery?.zones.find(z => z.id === zoneId) ?? null

// Whether the branch delivers at all (on, and somewhere to go).
export const deliveryOffered = (delivery: BranchDelivery | null | undefined): boolean =>
  !!delivery?.enabled && delivery.zones.length > 0

export const isPerKm = (delivery: BranchDelivery | null | undefined): boolean => delivery?.rate_per_km != null

type PromotionDays = Pick<DeliveryPromotion, 'starts_on' | 'ends_on'>

// Whether a promotion runs on a day (dates inclusive, empty = open ended).
export const promotionRunsOn = (promo: PromotionDays, day: string): boolean =>
  !(promo.starts_on && day < promo.starts_on) && !(promo.ends_on && day > promo.ends_on)

export type PromotionStatus = 'running' | 'upcoming' | 'ended'

// Where a promotion stands today: on now, not started yet, or over.
export const promotionStatus = (promo: PromotionDays, today: string = todayKey()): PromotionStatus =>
  promo.ends_on && today > promo.ends_on ? 'ended' : promo.starts_on && today < promo.starts_on ? 'upcoming' : 'running'

// Promotions may run on the same days (e.g. spend 5,000 for 10 km free, spend
// 10,000 for 30 km free). When several apply to an order the customer gets the
// best one: the most km free (all free beats any km), then the lowest spend.
const freeKmRank = (p: Pick<DeliveryPromotion, 'free_km'>): number => p.free_km == null ? Infinity : p.free_km

// What an order's lines are worth to a promotion: items the promotion excludes
// (`excluded_product_ids`) do not count toward its spend. Without `lines` the
// whole subtotal counts. Hand-typed lines (product_id 0) always count.
export interface SpendLine { product_id: number, amount: number }
export const qualifyingSpend = (promo: Pick<DeliveryPromotion, 'excluded_product_ids'>, subtotal: number, lines?: SpendLine[]): number => {
  const excluded = promo.excluded_product_ids
  if (!lines || !excluded?.length) return subtotal
  return round2(subtotal - lines.filter(l => l.product_id && excluded.includes(l.product_id)).reduce((s, l) => s + l.amount, 0))
}

const runningPromotions = (delivery: BranchDelivery | null | undefined, today: string): DeliveryPromotion[] =>
  delivery?.enabled ? (delivery.promotions ?? []).filter(p => promotionRunsOn(p, today)) : []

// The promotion this order earns (running today and its spend reached), best first.
export const earnedPromotion = (delivery: BranchDelivery | null | undefined, subtotal: number, today: string = todayKey(), lines?: SpendLine[]): DeliveryPromotion | null =>
  runningPromotions(delivery, today)
    .filter(p => qualifyingSpend(p, subtotal, lines) >= p.min_subtotal)
    .sort((a, b) => freeKmRank(b) - freeKmRank(a) || a.min_subtotal - b.min_subtotal)[0] ?? null

// The promotion to tell a customer about while browsing: the one that is
// easiest to reach among those running (lowest spend).
export const activePromotion = (delivery: BranchDelivery | null | undefined, today: string = todayKey()): DeliveryPromotion | null =>
  runningPromotions(delivery, today).sort((a, b) => a.min_subtotal - b.min_subtotal || freeKmRank(b) - freeKmRank(a))[0] ?? null

// The next promotion to reach: the running one with the smallest spend still
// above the subtotal that would waive more than what is earned already.
export const nextPromotion = (delivery: BranchDelivery | null | undefined, subtotal: number, today: string = todayKey(), lines?: SpendLine[]): DeliveryPromotion | null => {
  const earned = earnedPromotion(delivery, subtotal, today, lines)
  const gap = (p: DeliveryPromotion) => p.min_subtotal - qualifyingSpend(p, subtotal, lines)
  return runningPromotions(delivery, today)
    .filter(p => gap(p) > 0 && (!earned || freeKmRank(p) > freeKmRank(earned)))
    .sort((a, b) => gap(a) - gap(b))[0] ?? null
}

// Km the fee is charged for: the area's distance, less the free km of the
// best promotion the spend reaches (all of it when that promotion has no limit).
export const chargeableKm = (delivery: BranchDelivery | null | undefined, subtotal: number, zoneId: number | null | undefined, today: string = todayKey(), lines?: SpendLine[]): number => {
  const zone = deliveryZoneOf(delivery, zoneId)
  if (!zone) return 0
  const promo = earnedPromotion(delivery, subtotal, today, lines)
  if (!promo) return zone.distance_km
  return promo.free_km == null ? 0 : Math.max(0, zone.distance_km - promo.free_km)
}

export const deliveryFeeFor = (
  delivery: BranchDelivery | null | undefined,
  subtotal: number,
  fulfillment: FulfillmentMethod,
  zoneId: number | null | undefined,
  today: string = todayKey(),
  lines?: SpendLine[],
): number => {
  if (fulfillment !== 'delivery' || !delivery?.enabled) return 0
  const zone = deliveryZoneOf(delivery, zoneId)
  if (!zone) return 0
  if (delivery.rate_per_km != null) return round2(chargeableKm(delivery, subtotal, zoneId, today, lines) * delivery.rate_per_km)
  return earnedPromotion(delivery, subtotal, today, lines) ? 0 : zone.fee
}

// How much more to spend to reach the next promotion (null when there is none
// to reach, or there is nothing left to waive).
export const untilFreeDelivery = (delivery: BranchDelivery | null | undefined, subtotal: number, fee: number, today: string = todayKey(), lines?: SpendLine[]): number | null => {
  const promo = nextPromotion(delivery, subtotal, today, lines)
  if (!promo || fee === 0) return null
  return round2(promo.min_subtotal - qualifyingSpend(promo, subtotal, lines))
}

// Lowest and highest flat fee across the areas (flat pricing only).
export const deliveryFeeRange = (delivery: BranchDelivery | null | undefined): { min: number, max: number } | null => {
  if (!deliveryOffered(delivery) || isPerKm(delivery)) return null
  const fees = delivery!.zones.map(z => z.fee)
  return { min: Math.min(...fees), max: Math.max(...fees) }
}

export const defaultDelivery = (): BranchDelivery => ({ enabled: false, zones: [], rate_per_km: null, min_days: null, max_days: null, promotions: [] })
