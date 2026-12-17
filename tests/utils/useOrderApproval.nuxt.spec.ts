import { describe, it, expect } from 'vitest'
import { approvalEnabled, approvalReasons, approvalRulesHit } from '~/composables/utils/useOrderApproval'

const items = (...quantities: number[]) => quantities.map(quantity => ({ quantity }))

describe('useOrderApproval', () => {
  it('needs no approval when the branch sets no limit', () => {
    expect(approvalReasons({ min_total: null, min_quantity: null, item_rules: [] }, { total: 999999, items: items(5000) })).toEqual([])
    expect(approvalReasons(undefined, { total: 999999, items: items(5000) })).toEqual([])
    expect(approvalEnabled({ min_total: null, min_quantity: null, item_rules: [] })).toBe(false)
    expect(approvalEnabled({ min_total: 1, min_quantity: null, item_rules: [] })).toBe(true)
  })

  it('triggers on the total at or above the limit (so exactly the limit counts)', () => {
    const limits = { min_total: 20000, min_quantity: null, item_rules: [] }
    expect(approvalReasons(limits, { total: 19999.99, items: items(1) })).toEqual([])
    expect(approvalReasons(limits, { total: 20000, items: items(1) })).toEqual(['total'])
  })

  it('triggers on any single line, never on the sum of lines', () => {
    const limits = { min_total: null, min_quantity: 100, item_rules: [] }
    expect(approvalReasons(limits, { total: 10, items: items(60, 60) })).toEqual([])
    expect(approvalReasons(limits, { total: 10, items: items(5, 100) })).toEqual(['quantity'])
  })

  it('reports every reason that applies, either one being enough', () => {
    const limits = { min_total: 20000, min_quantity: 100, item_rules: [] }
    expect(approvalReasons(limits, { total: 25000, items: items(150) })).toEqual(['total', 'quantity'])
    expect(approvalReasons(limits, { total: 25000, items: items(2) })).toEqual(['total'])
    expect(approvalReasons(limits, { total: 100, items: items(120) })).toEqual(['quantity'])
  })

  it('triggers on particular items added up (rebar of any size from 1,000 pieces)', () => {
    const rebar: BranchApproval = { min_total: null, min_quantity: null, item_rules: [{ id: 1, name: 'เหล็กเส้น', product_ids: [5, 6], min_quantity: 1000 }] }
    const lines = (...rows: [number, number][]) => rows.map(([product_id, quantity]) => ({ product_id, quantity }))
    expect(approvalEnabled(rebar)).toBe(true)
    // 600 + 399 = 999: not yet. 600 + 400: reached (sizes are added together).
    expect(approvalReasons(rebar, { total: 1, items: lines([5, 600], [6, 399]) })).toEqual([])
    expect(approvalReasons(rebar, { total: 1, items: lines([5, 600], [6, 400]) })).toEqual(['item'])
    // Other items never count toward it.
    expect(approvalReasons(rebar, { total: 1, items: lines([5, 600], [9, 900]) })).toEqual([])
    expect(approvalRulesHit(rebar, lines([5, 1000])).map(r => r.name)).toEqual(['เหล็กเส้น'])
  })
})
