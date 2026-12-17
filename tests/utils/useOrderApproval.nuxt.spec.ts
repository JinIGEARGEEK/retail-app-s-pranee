import { describe, it, expect } from 'vitest'
import { approvalEnabled, approvalReasons } from '~/composables/utils/useOrderApproval'

const items = (...quantities: number[]) => quantities.map(quantity => ({ quantity }))

describe('useOrderApproval', () => {
  it('needs no approval when the branch sets no limit', () => {
    expect(approvalReasons({ min_total: null, min_quantity: null }, { total: 999999, items: items(5000) })).toEqual([])
    expect(approvalReasons(undefined, { total: 999999, items: items(5000) })).toEqual([])
    expect(approvalEnabled({ min_total: null, min_quantity: null })).toBe(false)
    expect(approvalEnabled({ min_total: 1, min_quantity: null })).toBe(true)
  })

  it('triggers on the total at or above the limit (so exactly the limit counts)', () => {
    const limits = { min_total: 20000, min_quantity: null }
    expect(approvalReasons(limits, { total: 19999.99, items: items(1) })).toEqual([])
    expect(approvalReasons(limits, { total: 20000, items: items(1) })).toEqual(['total'])
  })

  it('triggers on any single line, never on the sum of lines', () => {
    const limits = { min_total: null, min_quantity: 100 }
    expect(approvalReasons(limits, { total: 10, items: items(60, 60) })).toEqual([])
    expect(approvalReasons(limits, { total: 10, items: items(5, 100) })).toEqual(['quantity'])
  })

  it('reports every reason that applies, either one being enough', () => {
    const limits = { min_total: 20000, min_quantity: 100 }
    expect(approvalReasons(limits, { total: 25000, items: items(150) })).toEqual(['total', 'quantity'])
    expect(approvalReasons(limits, { total: 25000, items: items(2) })).toEqual(['total'])
    expect(approvalReasons(limits, { total: 100, items: items(120) })).toEqual(['quantity'])
  })
})
