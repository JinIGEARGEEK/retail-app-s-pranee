import { describe, it, expect } from 'vitest'
import { crc16, promptPayPayload } from '~/composables/utils/promptpay'
import { deliveryFeeFor, deliveryFeeRange, promotionStatus, untilFreeDelivery } from '~/composables/utils/useDeliveryFee'
import { isOpenOnDate, openStateAt, openingDay } from '~/composables/utils/useOpeningHours'
import { planReorder } from '~/composables/utils/useReorder'
import { orderHasReceipt } from '~/composables/utils/useOrderStatus'
import { makeProduct } from '../factories'

describe('PromptPay payload', () => {
  it('uses CRC-16/CCITT-FALSE', () => {
    expect(crc16('123456789')).toBe('29B1')
  })

  it('encodes a mobile number with the amount and a valid checksum', () => {
    const payload = promptPayPayload('081-234-5678', 1500)!
    expect(payload).toContain('0016A000000677010111011300668123456785')
    expect(payload).toContain('010212') // one-time QR
    expect(payload).toContain('54071500.00')
    expect(payload).toContain('5303764')
    expect(payload.slice(-4)).toBe(crc16(payload.slice(0, -4)))
  })

  it('encodes a 13-digit tax ID, and refuses anything else', () => {
    expect(promptPayPayload('0105550001232')).toContain('02130105550001232')
    expect(promptPayPayload('0105550001232')).toContain('010211') // reusable, no amount
    expect(promptPayPayload('12345')).toBeNull()
  })
})

describe('delivery fee', () => {
  const delivery: BranchDelivery = {
    enabled: true,
    zones: [{ id: 1, name: 'Near', fee: 0, distance_km: 2 }, { id: 2, name: 'Mid', fee: 150, distance_km: 12 }, { id: 4, name: 'Far', fee: 250, distance_km: 45 }],
    rate_per_km: null, min_days: null, max_days: null,
    promotions: [{ id: 1, name: '', min_subtotal: 3000, free_km: null, starts_on: null, ends_on: null, excluded_product_ids: [] }],
  }
  it('charges the picked area\'s fee, nothing for pickup, and waives it from the threshold', () => {
    expect(deliveryFeeFor(delivery, 1000, 'delivery', 2)).toBe(150)
    expect(deliveryFeeFor(delivery, 1000, 'delivery', 4)).toBe(250)
    expect(deliveryFeeFor(delivery, 1000, 'delivery', 1)).toBe(0)
    expect(deliveryFeeFor(delivery, 1000, 'pickup', 2)).toBe(0)
    expect(deliveryFeeFor(delivery, 3000, 'delivery', 4)).toBe(0)
    expect(deliveryFeeFor({ ...delivery, enabled: false }, 1000, 'delivery', 2)).toBe(0)
    // No area picked (or one that's gone): nothing charged yet.
    expect(deliveryFeeFor(delivery, 1000, 'delivery', null)).toBe(0)
    expect(deliveryFeeFor(delivery, 1000, 'delivery', 9)).toBe(0)
  })

  it('says how much more for free delivery', () => {
    expect(untilFreeDelivery(delivery, 2500, 150)).toBe(500)
    expect(untilFreeDelivery(delivery, 3200, 150)).toBeNull()
    expect(untilFreeDelivery(delivery, 100, 0)).toBeNull()
    expect(untilFreeDelivery({ ...delivery, promotions: [] }, 100, 150)).toBeNull()
  })

  describe('by distance, with a monthly promotion', () => {
    // The shop's own truck: ฿20 per km; spend ฿10,000 and the first 30 km are free.
    const truck: BranchDelivery = {
      enabled: true,
      zones: [
        { id: 1, name: 'Near', fee: 999, distance_km: 12 },
        { id: 2, name: 'Far', fee: 999, distance_km: 45 },
      ],
      rate_per_km: 20, min_days: null, max_days: null,
      promotions: [{ id: 1, name: 'Monthly', min_subtotal: 10000, free_km: 30, starts_on: '2026-12-01', ends_on: '2026-12-31', excluded_product_ids: [] }],
    }
    const fee = (subtotal: number, zone: number, today = '2026-12-15', d = truck) => deliveryFeeFor(d, subtotal, 'delivery', zone, today)

    it('charges km × the rate for the picked area (the flat fee is ignored) and nothing for pickup', () => {
      expect(fee(500, 1)).toBe(240)
      expect(fee(500, 2)).toBe(900)
      expect(fee(500, 9)).toBe(0)
      expect(deliveryFeeFor(truck, 500, 'pickup', 2, '2026-12-15')).toBe(0)
    })

    it('gives the first km free once the spend is reached, then charges the rest', () => {
      expect(fee(10000, 1)).toBe(0)
      expect(fee(12000, 2)).toBe(300)
      expect(fee(9999.99, 2)).toBe(900)
    })

    it('only runs inside its dates, and can be left open ended or turned off', () => {
      expect(fee(12000, 2, '2026-11-30')).toBe(900)
      expect(fee(12000, 2, '2027-01-01')).toBe(900)
      expect(fee(12000, 2, '2026-12-31')).toBe(300)
      expect(fee(12000, 2, '2026-12-01')).toBe(300)
      expect(fee(12000, 2, '2030-01-01', { ...truck, promotions: [{ ...truck.promotions[0]!, starts_on: null, ends_on: null, excluded_product_ids: [] }] })).toBe(300)
      expect(fee(12000, 2, '2026-12-15', { ...truck, promotions: [] })).toBe(900)
    })

    it('runs the promotion whose dates hold today when a branch has several', () => {
      const two: BranchDelivery = { ...truck, promotions: [
        { id: 1, name: 'Dec', min_subtotal: 10000, free_km: 30, starts_on: '2026-12-01', ends_on: '2026-12-31', excluded_product_ids: [] },
        { id: 2, name: 'Jan', min_subtotal: 5000, free_km: null, starts_on: '2027-01-01', ends_on: null, excluded_product_ids: [] },
      ] }
      expect(fee(12000, 2, '2026-12-15', two)).toBe(300)
      expect(fee(6000, 2, '2026-12-15', two)).toBe(900)
      expect(fee(6000, 2, '2027-01-05', two)).toBe(0)
      expect(fee(4000, 2, '2027-01-05', two)).toBe(900)
    })

    it('gives the best promotion when several run on the same days', () => {
      const tiers: BranchDelivery = { ...truck, promotions: [
        { id: 1, name: 'Small', min_subtotal: 5000, free_km: 10, starts_on: '2026-12-01', ends_on: '2026-12-31', excluded_product_ids: [] },
        { id: 2, name: 'Big', min_subtotal: 10000, free_km: 30, starts_on: '2026-12-10', ends_on: null, excluded_product_ids: [] },
      ] }
      expect(fee(3000, 2, '2026-12-15', tiers)).toBe(900) // 45 km (area 2) at 20, none earned
      expect(fee(6000, 2, '2026-12-15', tiers)).toBe(700) // first 10 km free
      expect(fee(12000, 2, '2026-12-15', tiers)).toBe(300) // the bigger one wins, first 30 km free
      expect(fee(12000, 2, '2026-12-05', tiers)).toBe(700) // the big one has not started
      // Next one to reach: the small, then the big once the small is earned.
      expect(untilFreeDelivery(tiers, 3000, 900, '2026-12-15')).toBe(2000)
      expect(untilFreeDelivery(tiers, 6000, 700, '2026-12-15')).toBe(4000)
      expect(untilFreeDelivery(tiers, 12000, 300, '2026-12-15')).toBeNull()
    })

    it('leaves excluded items out of the spend a promotion counts', () => {
      const lines = [{ product_id: 5, amount: 8000 }, { product_id: 6, amount: 4000 }, { product_id: 0, amount: 500 }]
      const withOut = (excluded: number[]): BranchDelivery => ({ ...truck, promotions: [{ ...truck.promotions[0]!, excluded_product_ids: excluded }] })
      // 12,500 in the cart: all of it counts, so 30 km are free (45 - 30 = 15 km at 20).
      expect(deliveryFeeFor(withOut([]), 12500, 'delivery', 2, '2026-12-15', lines)).toBe(300)
      // Item 5 (8,000) left out: only 4,500 counts, below the 10,000 needed.
      expect(deliveryFeeFor(withOut([5]), 12500, 'delivery', 2, '2026-12-15', lines)).toBe(900)
      expect(untilFreeDelivery(withOut([5]), 12500, 900, '2026-12-15', lines)).toBe(5500)
      // Without lines the whole subtotal counts; a hand-typed line (id 0) always counts.
      expect(deliveryFeeFor(withOut([5]), 12500, 'delivery', 2, '2026-12-15')).toBe(300)
      expect(deliveryFeeFor(withOut([0]), 12500, 'delivery', 2, '2026-12-15', lines)).toBe(300)
    })

    it('ships everything free when the promotion names no km limit', () => {
      expect(fee(12000, 2, '2026-12-15', { ...truck, promotions: [{ ...truck.promotions[0]!, free_km: null }] })).toBe(0)
    })

    it('says how much more to spend while the promotion is on and still to be earned', () => {
      expect(untilFreeDelivery(truck, 9000, 400, '2026-12-15')).toBe(1000)
      expect(untilFreeDelivery(truck, 10000, 400, '2026-12-15')).toBeNull()
      expect(untilFreeDelivery(truck, 9000, 400, '2027-02-01')).toBeNull()
    })

    it('has no flat fee range to show', () => {
      expect(deliveryFeeRange(truck)).toBeNull()
    })
  })

  it('gives the fee range across areas, none when delivery is off or has no areas', () => {
    expect(deliveryFeeRange(delivery)).toEqual({ min: 0, max: 250 })
    expect(deliveryFeeRange({ ...delivery, enabled: false })).toBeNull()
    expect(deliveryFeeRange({ ...delivery, zones: [] })).toBeNull()
  })
})

describe('open now', () => {
  // Mon–Sat 08:00–17:00, lunch 12:00–13:00; closed Sunday.
  const week = [1, 2, 3, 4, 5, 6, 7].map(day => openingDay(day, day === 7 ? { is_open: false } : { open: '08:00', close: '17:00', breaks: [{ start: '12:00', end: '13:00' }] }))
  // 2026-12-07 is a Monday.
  const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

  it('is open until the next break or closing', () => {
    expect(openStateAt(week, at('2026-12-07', '09:00'))).toEqual({ state: 'open', until: '12:00' })
    expect(openStateAt(week, at('2026-12-07', '14:00'))).toEqual({ state: 'open', until: '17:00' })
  })

  it('is on a break until it ends', () => {
    expect(openStateAt(week, at('2026-12-07', '12:30'))).toEqual({ state: 'break', until: '13:00' })
  })

  it('is closed until the next opening, skipping closed days', () => {
    expect(openStateAt(week, at('2026-12-07', '07:00'))).toEqual({ state: 'closed', nextDay: 1, nextTime: '08:00' })
    expect(openStateAt(week, at('2026-12-12', '18:00'))).toEqual({ state: 'closed', nextDay: 1, nextTime: '08:00' })
  })

  it('knows the closed days on the calendar', () => {
    expect(isOpenOnDate(week, '2026-12-07')).toBe(true)
    expect(isOpenOnDate(week, '2026-12-13')).toBe(false)
  })
})

describe('order again', () => {
  it('adds what is sold, caps to stock and skips the rest', () => {
    const products = [makeProduct({ id: 1, stock: 100 }), makeProduct({ id: 2, stock: 3 }), makeProduct({ id: 3, stock: 0, in_stock: false })]
    const { lines, result } = planReorder([
      { product_id: 1, quantity: 5 },
      { product_id: 2, quantity: 10 },
      { product_id: 3, quantity: 1 },
      { product_id: 99, quantity: 1 },
    ], products)
    expect(lines.map(l => [l.product.id, l.quantity])).toEqual([[1, 5], [2, 3]])
    expect(result).toEqual({ added: 2, capped: 1, skipped: 2 })
  })
})

describe('receipt', () => {
  it('is available once payment is accepted, not before or after cancelling', () => {
    expect(orderHasReceipt('pending_review')).toBe(false)
    expect(orderHasReceipt('confirmed')).toBe(true)
    expect(orderHasReceipt('completed')).toBe(true)
    expect(orderHasReceipt('cancelled')).toBe(false)
  })
})

describe('delivery promotion list', () => {
  const days = (starts_on: string | null, ends_on: string | null) => ({ starts_on, ends_on })

  it('says whether a promotion is running, not started or over today', () => {
    const today = '2026-12-17'
    expect(promotionStatus(days('2026-12-01', '2026-12-31'), today)).toBe('running')
    expect(promotionStatus(days(null, null), today)).toBe('running')
    expect(promotionStatus(days('2026-12-18', null), today)).toBe('upcoming')
    expect(promotionStatus(days(null, '2026-12-16'), today)).toBe('ended')
    expect(promotionStatus(days('2026-12-17', '2026-12-17'), today)).toBe('running')
  })
})
