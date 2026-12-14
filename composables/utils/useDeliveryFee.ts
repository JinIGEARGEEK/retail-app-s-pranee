// What delivery costs for an order at a branch: the fee of the area the
// customer picked, waived once the items reach `free_over`. Pickup is free.
// The mock API charges with the same function, so checkout's preview
// always matches.
export const MAX_DELIVERY_ZONES = 30

export const deliveryZoneOf = (delivery: BranchDelivery | null | undefined, zoneId: number | null | undefined): DeliveryZone | null =>
  delivery?.zones.find(z => z.id === zoneId) ?? null

export const deliveryFeeFor = (delivery: BranchDelivery | null | undefined, subtotal: number, fulfillment: FulfillmentMethod, zoneId: number | null | undefined): number => {
  if (fulfillment !== 'delivery' || !delivery?.enabled) return 0
  const zone = deliveryZoneOf(delivery, zoneId)
  if (!zone) return 0
  if (delivery.free_over != null && subtotal >= delivery.free_over) return 0
  return zone.fee
}

// How much more to spend for free delivery at this fee (null when it's
// not on offer, already free, or already reached).
export const untilFreeDelivery = (delivery: BranchDelivery | null | undefined, subtotal: number, fee: number): number | null => {
  if (!delivery?.enabled || delivery.free_over == null || fee === 0) return null
  const left = Math.round((delivery.free_over - subtotal) * 100) / 100
  return left > 0 ? left : null
}

// Lowest and highest fee across the branch's areas, for summaries.
export const deliveryFeeRange = (delivery: BranchDelivery | null | undefined): { min: number, max: number } | null => {
  if (!delivery?.enabled || !delivery.zones.length) return null
  const fees = delivery.zones.map(z => z.fee)
  return { min: Math.min(...fees), max: Math.max(...fees) }
}

export const defaultDelivery = (): BranchDelivery => ({ enabled: false, zones: [], free_over: null })
