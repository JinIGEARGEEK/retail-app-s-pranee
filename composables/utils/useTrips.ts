// Delivery trips: how much a load weighs and fills, and whether a vehicle
// can carry it. Pure: used by the screens and the demo API alike. A load that
// is too big is a warning for staff, never a block.

export const EMPTY_LOAD: TripLoad = { weight_kg: 0, volume_m3: 0, longest_cm: 0, needs_crane: false, unknown_items: 0 }

type ItemSize = Pick<ManagedProduct, 'weight_kg' | 'length_cm' | 'width_cm' | 'height_cm' | 'needs_crane'>

const round3 = (n: number) => Math.round(n * 1000) / 1000

// `quantity` units of one item. A manual line / an item with no weight set
// has `product` null / weight null and counts as unknown, not zero.
export const lineLoad = (product: ItemSize | null | undefined, quantity: number): TripLoad => {
  if (!product) return { ...EMPTY_LOAD, unknown_items: 1 }
  const { weight_kg: weight, length_cm: l, width_cm: w, height_cm: h } = product
  const sides = [l, w, h].filter((v): v is number => v != null)
  return {
    weight_kg: weight == null ? 0 : round3(weight * quantity),
    volume_m3: l != null && w != null && h != null ? round3((l * w * h) / 1_000_000 * quantity) : 0,
    longest_cm: sides.length ? Math.max(...sides) : 0,
    needs_crane: product.needs_crane,
    unknown_items: weight == null ? 1 : 0,
  }
}

export const addLoads = (loads: TripLoad[]): TripLoad => loads.reduce<TripLoad>((sum, x) => ({
  weight_kg: round3(sum.weight_kg + x.weight_kg),
  volume_m3: round3(sum.volume_m3 + x.volume_m3),
  longest_cm: Math.max(sum.longest_cm, x.longest_cm),
  needs_crane: sum.needs_crane || x.needs_crane,
  unknown_items: sum.unknown_items + x.unknown_items,
}), { ...EMPTY_LOAD })

type Capacity = Pick<VehicleType, 'max_weight_kg' | 'max_volume_m3' | 'max_length_m' | 'has_crane'>

export const tripWarnings = (load: TripLoad, capacity: Capacity): TripWarning[] => {
  const warnings: TripWarning[] = []
  if (load.weight_kg > capacity.max_weight_kg) warnings.push('weight')
  if (capacity.max_volume_m3 != null && load.volume_m3 > capacity.max_volume_m3) warnings.push('volume')
  if (capacity.max_length_m != null && load.longest_cm > capacity.max_length_m * 100) warnings.push('length')
  if (load.needs_crane && !capacity.has_crane) warnings.push('crane')
  return warnings
}

export type FitLimit = 'weight' | 'volume' | 'length' | 'crane' | 'unknown'

// How many units of one item a vehicle takes on a single trip, and which limit
// stops more. `units` is null when the item has neither weight nor size to go by
// (nothing can be worked out); 0 when this vehicle cannot carry it at all
// (too long, or it needs a crane the vehicle lacks).
export const maxUnitsFit = (product: ItemSize, capacity: Capacity): { units: number | null, limit: FitLimit } => {
  if (product.needs_crane && !capacity.has_crane) return { units: 0, limit: 'crane' }
  const longest = Math.max(0, ...[product.length_cm, product.width_cm, product.height_cm].filter((v): v is number => v != null))
  if (capacity.max_length_m != null && longest > capacity.max_length_m * 100) return { units: 0, limit: 'length' }
  const { length_cm: l, width_cm: w, height_cm: h } = product
  // Unrounded, so a small item is not counted short by the 3-decimal rounding of a load.
  const unitVolume = l != null && w != null && h != null ? (l * w * h) / 1_000_000 : 0
  const byWeight = product.weight_kg != null && product.weight_kg > 0 ? Math.floor(capacity.max_weight_kg / product.weight_kg) : null
  const byVolume = capacity.max_volume_m3 != null && unitVolume > 0 ? Math.floor(capacity.max_volume_m3 / unitVolume) : null
  if (byWeight === null && byVolume === null) return { units: null, limit: 'unknown' }
  if (byVolume === null || (byWeight !== null && byWeight <= byVolume)) return { units: byWeight!, limit: 'weight' }
  return { units: byVolume, limit: 'volume' }
}

// How full a vehicle is, 0-100+ (over 100 = too much).
export const fillPercent = (used: number, max: number | null | undefined) =>
  max ? Math.round((used / max) * 100) : 0

// Trips a day can hold for a vehicle type.
export const dailyTripCapacity = (type: Pick<VehicleType, 'count' | 'trips_per_day'>) => type.count * type.trips_per_day

export const MIN_TRIP_HOURS = 0.5
export const MAX_TRIP_HOURS = 24
export const DEFAULT_TRIP_HOURS = 2
// Planning figures for the suggested trip time: an average speed on the road
// and time spent at each drop-off.
export const AVERAGE_SPEED_KMH = 40
export const MINUTES_PER_STOP = 20

// Suggested hours for a trip: out and back to the farthest drop-off plus time at
// every stop, rounded up to the half hour. Null while nothing is on the trip.
export const suggestTripHours = (distancesKm: (number | null)[]): number | null => {
  if (!distancesKm.length) return null
  const farthest = Math.max(0, ...distancesKm.map(d => d ?? 0))
  const hours = (2 * farthest) / AVERAGE_SPEED_KMH + (distancesKm.length * MINUTES_PER_STOP) / 60
  return Math.min(MAX_TRIP_HOURS, Math.max(MIN_TRIP_HOURS, Math.ceil(hours * 2) / 2))
}
export const MAX_VEHICLES = 200
export const MAX_TRIPS_PER_DAY = 20
export const MAX_ITEM_WEIGHT_KG = 100_000
export const MAX_ITEM_SIZE_CM = 5000
