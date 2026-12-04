import { describe, it, expect } from 'vitest'
import { SEGMENT_RULES, customerSegment } from '~/composables/utils/useCustomerSegment'

// One CRM label per customer, first matching rule wins.
const NOW = new Date('2026-12-04T12:00:00')
const ago = (days: number, total = 1000) => ({ created_at: new Date(NOW.getTime() - days * 86_400_000).toISOString(), total })

describe('customerSegment', () => {
  it('has no purchase yet', () => {
    expect(customerSegment([], NOW)).toBe('prospect')
  })

  it('flags customers who stopped buying before anything else', () => {
    const bigButGone = Array.from({ length: 10 }, (_, i) => ago(SEGMENT_RULES.AT_RISK_DAYS + 1 + i, 50_000))
    expect(customerSegment(bigButGone, NOW)).toBe('at_risk')
    expect(customerSegment([ago(SEGMENT_RULES.LAPSED_DAYS + 1)], NOW)).toBe('lapsed')
  })

  it('makes a VIP from 12 months of spending', () => {
    expect(customerSegment([ago(2, SEGMENT_RULES.VIP_SPEND)], NOW)).toBe('vip')
    // Spending older than a year doesn't count.
    expect(customerSegment([ago(2, 10), ago(400, SEGMENT_RULES.VIP_SPEND)], NOW)).not.toBe('vip')
  })

  it('tells regulars, newcomers and occasional buyers apart', () => {
    expect(customerSegment([ago(1), ago(20), ago(40), ago(80)], NOW)).toBe('loyal')
    expect(customerSegment([ago(3), ago(10)], NOW)).toBe('new')
    expect(customerSegment([ago(5), ago(60)], NOW)).toBe('occasional')
  })
})
