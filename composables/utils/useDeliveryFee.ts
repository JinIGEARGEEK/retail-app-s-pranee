// What delivery costs for an order at a branch. Pickup is free. Two ways to
// price it, set per branch: by weight (`rate_per_kg`, the branch's own
// truck) or, when that is empty, the flat fee of the area the customer
// picked. A running promotion can waive part (the first `free_kg` kg) or
// all of it. The mock API charges with the same function, so checkout's
// preview always matches.
export const MAX_DELIVERY_ZONES = 30

const round2 = (n: number) => Math.round(n * 100) / 100

// Local calendar day as 'YYYY-MM-DD' (what promotions are dated in).
export const todayKey = (now: Date = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

export const deliveryZoneOf = (delivery: BranchDelivery | null | undefined, zoneId: number | null | undefined): DeliveryZone | null =>
  delivery?.zones.find(z => z.id === zoneId) ?? null

// Whether the branch delivers at all (on, and somewhere to go).
export const deliveryOffered = (delivery: BranchDelivery | null | undefined): boolean =>
  !!delivery?.enabled && delivery.zones.length > 0

export const isPerKg = (delivery: BranchDelivery | null | undefined): boolean => delivery?.rate_per_kg != null

// The promotion if it is on today (inside its dates), else null.
export const activePromotion = (delivery: BranchDelivery | null | undefined, today: string = todayKey()): DeliveryPromotion | null => {
  const promo = delivery?.promotion
  if (!delivery?.enabled || !promo) return null
  if (promo.starts_on && today < promo.starts_on) return null
  if (promo.ends_on && today > promo.ends_on) return null
  return promo
}

export const deliveryFeeFor = (
  delivery: BranchDelivery | null | undefined,
  subtotal: number,
  fulfillment: FulfillmentMethod,
  zoneId: number | null | undefined,
  weightKg = 0,
  today: string = todayKey(),
): number => {
  if (fulfillment !== 'delivery' || !delivery?.enabled) return 0
  const zone = deliveryZoneOf(delivery, zoneId)
  if (!zone) return 0
  const promo = activePromotion(delivery, today)
  const earned = !!promo && subtotal >= promo.min_subtotal
  if (delivery.rate_per_kg != null) {
    const chargeable = earned && promo!.free_kg != null ? Math.max(0, weightKg - promo!.free_kg) : earned ? 0 : weightKg
    return round2(chargeable * delivery.rate_per_kg)
  }
  return earned ? 0 : zone.fee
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
  if (!deliveryOffered(delivery) || isPerKg(delivery)) return null
  const fees = delivery!.zones.map(z => z.fee)
  return { min: Math.min(...fees), max: Math.max(...fees) }
}

export const defaultDelivery = (): BranchDelivery => ({ enabled: false, zones: [], rate_per_kg: null, promotion: null })
