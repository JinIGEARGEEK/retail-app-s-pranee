import { describe, it, expect } from 'vitest'
import { addLoads, dailyTripCapacity, fillPercent, lineLoad, maxUnitsFit, suggestTripHours, tripWarnings, EMPTY_LOAD } from '~/composables/utils/useTrips'

const cement = { weight_kg: 50, length_cm: 60, width_cm: 40, height_cm: 12, needs_crane: false }
const rebar = { weight_kg: 8.9, length_cm: 1000, width_cm: 2, height_cm: 2, needs_crane: false }
const truck = { max_weight_kg: 1000, max_volume_m3: 2, max_length_m: 2, has_crane: false }

describe('trip loads', () => {
  it('weighs and sizes a line by its quantity', () => {
    expect(lineLoad(cement, 10)).toMatchObject({ weight_kg: 500, volume_m3: 0.288, longest_cm: 60, unknown_items: 0 })
  })

  it('counts an item with no weight as unknown, not as nothing', () => {
    expect(lineLoad({ ...cement, weight_kg: null }, 4)).toMatchObject({ weight_kg: 0, unknown_items: 1 })
    // A hand-typed line has no catalog item at all.
    expect(lineLoad(undefined, 4)).toMatchObject({ weight_kg: 0, unknown_items: 1 })
  })

  it('counts volume only when all three sizes are known, and still tracks the longest side', () => {
    const partial = lineLoad({ ...rebar, width_cm: null }, 10)
    expect(partial.volume_m3).toBe(0)
    expect(partial.longest_cm).toBe(1000)
  })

  it('adds loads: weights and volumes sum, the longest wins, a crane need sticks', () => {
    const sum = addLoads([lineLoad(cement, 10), lineLoad(rebar, 20), lineLoad({ ...cement, needs_crane: true }, 1)])
    expect(sum.weight_kg).toBe(500 + 178 + 50)
    expect(sum.longest_cm).toBe(1000)
    expect(sum.needs_crane).toBe(true)
    expect(addLoads([])).toEqual(EMPTY_LOAD)
  })
})

describe('trip warnings', () => {
  it('is quiet while the load fits', () => {
    expect(tripWarnings(lineLoad(cement, 10), truck)).toEqual([])
  })

  it('warns for each limit that is broken', () => {
    expect(tripWarnings(lineLoad(cement, 100), truck)).toEqual(['weight', 'volume'])
    expect(tripWarnings(lineLoad(rebar, 1), truck)).toEqual(['length'])
    expect(tripWarnings(lineLoad({ ...cement, needs_crane: true }, 1), truck)).toEqual(['crane'])
    expect(tripWarnings(lineLoad({ ...cement, needs_crane: true }, 1), { ...truck, has_crane: true })).toEqual([])
  })

  it('does not warn about a limit the vehicle does not have', () => {
    expect(tripWarnings(lineLoad(rebar, 100), { max_weight_kg: 5000, max_volume_m3: null, max_length_m: null, has_crane: false })).toEqual([])
  })

  it('reports how full a limit is, and the trips a day holds', () => {
    expect(fillPercent(500, 1000)).toBe(50)
    expect(fillPercent(1200, 1000)).toBe(120)
    expect(fillPercent(5, null)).toBe(0)
    expect(dailyTripCapacity({ count: 2, trips_per_day: 4 })).toBe(8)
  })
})

describe('suggested trip hours', () => {
  it('is nothing while the trip is empty', () => {
    expect(suggestTripHours([])).toBeNull()
  })

  it('goes out and back to the farthest drop-off at 40 km/h plus 20 minutes a stop, to the half hour', () => {
    expect(suggestTripHours([3])).toBe(0.5)
    expect(suggestTripHours([45, 12])).toBe(3)
    expect(suggestTripHours([20])).toBe(1.5)
  })

  it('counts a drop-off with no distance as stop time only, and stays within the limits', () => {
    expect(suggestTripHours([null, null, null])).toBe(1)
    expect(suggestTripHours([5000])).toBe(24)
  })
})

describe('how many units fit on a vehicle', () => {
  const pickup = { max_weight_kg: 1000, max_volume_m3: 2, max_length_m: 2.5, has_crane: false }
  const bag = { weight_kg: 50, length_cm: 60, width_cm: 40, height_cm: 12, needs_crane: false }

  it('stops at the weight limit when that comes first', () => {
    // 1000 / 50 = 20 by weight; 2 / 0.0288 = 69 by volume.
    expect(maxUnitsFit(bag, pickup)).toEqual({ units: 20, limit: 'weight' })
  })

  it('stops at the volume limit when that comes first', () => {
    const light = { weight_kg: 1, length_cm: 100, width_cm: 100, height_cm: 100, needs_crane: false }
    expect(maxUnitsFit(light, pickup)).toEqual({ units: 2, limit: 'volume' })
  })

  it('uses only the limit it can work out', () => {
    expect(maxUnitsFit({ ...bag, weight_kg: null }, pickup)).toEqual({ units: 69, limit: 'volume' })
    expect(maxUnitsFit(bag, { ...pickup, max_volume_m3: null })).toEqual({ units: 20, limit: 'weight' })
    expect(maxUnitsFit({ weight_kg: null, length_cm: null, width_cm: null, height_cm: null, needs_crane: false }, pickup)).toEqual({ units: null, limit: 'unknown' })
  })

  it('is none when the item is too long or needs a crane the vehicle lacks', () => {
    expect(maxUnitsFit({ ...bag, length_cm: 1000 }, pickup)).toEqual({ units: 0, limit: 'length' })
    expect(maxUnitsFit({ ...bag, needs_crane: true }, pickup)).toEqual({ units: 0, limit: 'crane' })
    expect(maxUnitsFit({ ...bag, needs_crane: true }, { ...pickup, has_crane: true }).units).toBe(20)
  })
})
