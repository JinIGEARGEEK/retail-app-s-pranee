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

// Whether two promotions share a day (an empty start or end never closes).
export const promotionsOverlap = (a: PromotionDays, b: PromotionDays): boolean =>
  (!a.starts_on || !b.ends_on || a.starts_on <= b.ends_on) && (!b.starts_on || !a.ends_on || b.starts_on <= a.ends_on)

// The promotion that is on today (inside its dates), else null. Dates never
// overlap, so there is at most one.
export const activePromotion = (delivery: BranchDelivery | null | undefined, today: string = todayKey()): DeliveryPromotion | null => {
  if (!delivery?.enabled) return null
  return delivery.promotions?.find(p => promotionRunsOn(p, today)) ?? null
}

// Km the fee is charged for: the area's distance, less the promotion's free
// km once the spend is reached (all of it when the promotion has no limit).
export const chargeableKm = (delivery: BranchDelivery | null | undefined, subtotal: number, zoneId: number | null | undefined, today: string = todayKey()): number => {
  const zone = deliveryZoneOf(delivery, zoneId)
  if (!zone) return 0
  const promo = activePromotion(delivery, today)
  if (!promo || subtotal < promo.min_subtotal) return zone.distance_km
  return promo.free_km == null ? 0 : Math.max(0, zone.distance_km - promo.free_km)
}

export const deliveryFeeFor = (
  delivery: BranchDelivery | null | undefined,
  subtotal: number,
  fulfillment: FulfillmentMethod,
  zoneId: number | null | undefined,
  today: string = todayKey(),
): number => {
  if (fulfillment !== 'delivery' || !delivery?.enabled) return 0
  const zone = deliveryZoneOf(delivery, zoneId)
  if (!zone) return 0
  if (delivery.rate_per_km != null) return round2(chargeableKm(delivery, subtotal, zoneId, today) * delivery.rate_per_km)
  const promo = activePromotion(delivery, today)
  return promo && subtotal >= promo.min_subtotal ? 0 : zone.fee
}

// How much more to spend to earn the promotion (null when none is on, it
// is already earned, or there is nothing to waive).
export const untilFreeDelivery = (delivery: BranchDelivery | null | undefined, subtotal: number, fee: number, today: string = todayKey()): number | null => {
  const promo = activePromotion(delivery, today)
  if (!promo || fee === 0) return null
  const left = round2(promo.min_subtotal - subtotal)
  return left > 0 ? left : null
}

// Lowest and highest flat fee across the areas (flat pricing only).
export const deliveryFeeRange = (delivery: BranchDelivery | null | undefined): { min: number, max: number } | null => {
  if (!deliveryOffered(delivery) || isPerKm(delivery)) return null
  const fees = delivery!.zones.map(z => z.fee)
  return { min: Math.min(...fees), max: Math.max(...fees) }
}

export const defaultDelivery = (): BranchDelivery => ({ enabled: false, zones: [], rate_per_km: null, min_days: null, max_days: null, promotions: [] })
