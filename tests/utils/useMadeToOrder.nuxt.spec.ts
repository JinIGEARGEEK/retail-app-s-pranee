import { describe, it, expect } from 'vitest'
import { configKey, configProblem, customUnitPrice, requiredSizes, specRows } from '~/composables/utils/useMadeToOrder'

const glass: MadeToOrderSpec = {
  basis: 'area',
  sizes: [{ key: 'width', min: 20, max: 200 }, { key: 'height', min: 20, max: 300 }],
  options: [
    { id: 1, name: 'ความหนา', required: true, choices: [{ id: 1, label: '5 มม.', add: 0, per_basis: true }, { id: 2, label: '8 มม.', add: 300, per_basis: true }] },
    { id: 2, name: 'ขัดขอบ', required: false, choices: [{ id: 1, label: 'ขัดเงา', add: 50, per_basis: false }] },
  ],
  lead_days: 3,
}
const pick = (width: number, height: number, options: Record<number, number>): LineConfig => ({ sizes: { width, height }, options })

describe('useMadeToOrder', () => {
  it('prices by area: m² × rate, plus per-m² and flat choices', () => {
    // 100 × 200 cm = 2 m². 5 mm: 2 × 600 = 1,200.
    expect(customUnitPrice(glass, 600, pick(100, 200, { 1: 1 }))).toBe(1200)
    // 8 mm adds 300 per m²: 2 × 900 = 1,800; polished edge adds a flat 50.
    expect(customUnitPrice(glass, 600, pick(100, 200, { 1: 2 }))).toBe(1800)
    expect(customUnitPrice(glass, 600, pick(100, 200, { 1: 2, 2: 1 }))).toBe(1850)
    // A contractor's rate is just a lower rate.
    expect(customUnitPrice(glass, 500, pick(100, 200, { 1: 1 }))).toBe(1000)
    expect(customUnitPrice(glass, 600, pick(33, 47, { 1: 1 }))).toBe(93.06)
  })

  it('prices by length, and by piece when the size does not matter', () => {
    const angle: MadeToOrderSpec = { basis: 'length', sizes: [{ key: 'length', min: 50, max: 600 }], options: [], lead_days: null }
    expect(customUnitPrice(angle, 80, { sizes: { length: 250 }, options: {} })).toBe(200)
    const door: MadeToOrderSpec = { basis: 'each', sizes: [{ key: 'width', min: 60, max: 120 }], options: [{ id: 1, name: 'สี', required: false, choices: [{ id: 1, label: 'ขาว', add: 200, per_basis: true }] }], lead_days: null }
    // "per basis" on a per-piece item is just per piece.
    expect(customUnitPrice(door, 1500, { sizes: { width: 90 }, options: { 1: 1 } })).toBe(1700)
  })

  it('refuses a pick that does not fit the setup', () => {
    expect(configProblem(glass, pick(100, 200, { 1: 1 }))).toBeNull()
    expect(configProblem(glass, { sizes: { width: 100 }, options: { 1: 1 } })).toBe('size_required')
    expect(configProblem(glass, pick(10, 200, { 1: 1 }))).toBe('size_out_of_range')
    expect(configProblem(glass, pick(100, 301, { 1: 1 }))).toBe('size_out_of_range')
    expect(configProblem(glass, pick(100, 200, {}))).toBe('option_required')
    expect(configProblem(glass, pick(100, 200, { 1: 9 }))).toBe('option_invalid')
    expect(customUnitPrice(glass, 600, pick(10, 200, { 1: 1 }))).toBeNull()
    expect(requiredSizes('area')).toEqual(['width', 'height'])
    expect(requiredSizes('each')).toEqual([])
  })

  it('describes a pick, and tells two picks apart', () => {
    expect(specRows(glass, pick(120, 80.5, { 1: 2, 2: 1 }))).toEqual([
      { label: 'กว้าง', value: '120 ซม.' }, { label: 'สูง', value: '80.5 ซม.' }, { label: 'ความหนา', value: '8 มม.' }, { label: 'ขัดขอบ', value: 'ขัดเงา' },
    ])
    expect(configKey(pick(100, 200, { 1: 1 }))).toBe(configKey(pick(100, 200, { 1: 1 })))
    expect(configKey(pick(100, 200, { 1: 1 }))).not.toBe(configKey(pick(100, 200, { 1: 2 })))
    expect(configKey(pick(100, 201, { 1: 1 }))).not.toBe(configKey(pick(100, 200, { 1: 1 })))
  })
})
