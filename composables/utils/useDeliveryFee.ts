// What delivery costs for an order at a branch: the branch's flat fee,
// waived once the items reach `free_over`. Pickup is free. The mock API
// charges with the same function, so checkout's preview always matches.
export const deliveryFeeFor = (delivery: BranchDelivery | null | undefined, subtotal: number, fulfillment: FulfillmentMethod): number => {
  if (fulfillment !== 'delivery' || !delivery?.enabled) return 0
  if (delivery.free_over != null && subtotal >= delivery.free_over) return 0
  return delivery.fee
}

// How much more to spend for free delivery (null when it's not on offer
// or already reached).
export const untilFreeDelivery = (delivery: BranchDelivery | null | undefined, subtotal: number): number | null => {
  if (!delivery?.enabled || delivery.free_over == null || delivery.fee === 0) return null
  const left = Math.round((delivery.free_over - subtotal) * 100) / 100
  return left > 0 ? left : null
}

export const defaultDelivery = (): BranchDelivery => ({ enabled: true, fee: 100, free_over: null })
