// How a delivery order left the store: the store's own vehicle, or a parcel
// carrier with a tracking number. Set when Staff move an order to
// `out_for_delivery`; the mock API validates with `shipmentProblems`.
export const SHIPMENT_METHODS = ['store', 'courier'] as const
export const SHIPPING_CARRIERS = ['thailand_post', 'kex', 'flash', 'jt', 'best', 'other'] as const

const TRACKING = /^[A-Za-z0-9-]{6,40}$/

// Field → error code, keyed like the API's 422 (`shipment.tracking_number`).
export const shipmentProblems = (s: Partial<OrderShipmentInput> | null | undefined): Record<string, string> => {
  const problems: Record<string, string> = {}
  if (!s || !SHIPMENT_METHODS.includes(s.method as ShipmentMethod)) {
    problems['shipment.method'] = 'required'
    return problems
  }
  if (s.method === 'store') {
    if ((s.driver_name ?? '').length > 80) problems['shipment.driver_name'] = 'too_long'
    return problems
  }
  if (!SHIPPING_CARRIERS.includes(s.carrier as ShippingCarrier)) problems['shipment.carrier'] = 'required'
  else if (s.carrier === 'other' && !(s.carrier_name ?? '').trim()) problems['shipment.carrier_name'] = 'required'
  const tracking = (s.tracking_number ?? '').trim()
  if (!tracking) problems['shipment.tracking_number'] = 'required'
  else if (!TRACKING.test(tracking)) problems['shipment.tracking_number'] = 'invalid'
  return problems
}

export const useShipment = () => {
  const { $i18n } = useNuxtApp()
  const t = (key: string, params?: Record<string, unknown>) => ($i18n as { t: (k: string, p?: Record<string, unknown>) => string }).t(key, params ?? {})

  const carrierLabel = (s: Pick<OrderShipment, 'carrier' | 'carrier_name'>) =>
    s.carrier === 'other' ? (s.carrier_name || t('orders.shipment.carriers.other')) : t(`orders.shipment.carriers.${s.carrier}`)

  const carrierOptions = () => SHIPPING_CARRIERS.map(value => ({ value, label: t(`orders.shipment.carriers.${value}`) }))

  return { carrierLabel, carrierOptions }
}
