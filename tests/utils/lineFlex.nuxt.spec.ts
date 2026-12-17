import { describe, it, expect } from 'vitest'
import { orderAtEvent, orderFlexMessage, thaiShortDate, useLineFlex } from '~/composables/utils/useLineFlex'
import { makeOrder } from '../factories'

// The LINE message is always Thai, whatever language the staff UI is in.
const shipped = makeOrder({
  id: 7,
  number: 'SP-DEMO-0007',
  fulfillment: 'delivery',
  preferred_date: '2026-12-05',
  total: 1234.5,
  status: 'out_for_delivery',
  shipment: { method: 'courier', driver_name: null, carrier: 'flash', carrier_name: null, tracking_number: 'TH0123', shipped_at: '2026-12-04T05:00:00Z' },
  status_history: [
    { status: 'pending_review', note: '', created_at: new Date('2026-12-03T03:00:00Z'), created_by_name: 'C' },
    { status: 'payment_rejected', note: 'ยอดไม่ตรง', created_at: new Date('2026-12-03T04:00:00Z'), created_by_name: 'S' },
    { status: 'confirmed', note: '', created_at: new Date('2026-12-03T05:00:00Z'), created_by_name: 'S' },
    { status: 'out_for_delivery', note: 'ถึงช่วงบ่าย', created_at: new Date('2026-12-04T05:00:00Z'), created_by_name: 'S' },
  ],
})

describe('LINE status message', () => {
  it('describes the current status in Thai, with shipping details once out for delivery', () => {
    const v = useLineFlex().view(shipped, 'https://app.example')
    expect(v.statusLabel).toBe('กำลังส่งของให้คุณ')
    expect(v.altText).toBe('ส.ปราณี: คำสั่งซื้อ SP-DEMO-0007 สถานะ: กำลังส่งของให้คุณ')
    expect(v.note).toBe('ถึงช่วงบ่าย')
    expect(v.rows.map(r => r.value)).toEqual(['SP-DEMO-0007', 'Branch 1', 'จัดส่ง', '5 ธ.ค. 2569', 'Flash Express', 'TH0123', '฿1,234.50'])
    expect(v.button).toEqual({ label: 'ดูสถานะคำสั่งซื้อ', url: 'https://app.example/orders/7' })
    // The latest note shows in the status box, not again in the timeline.
    expect(v.timeline.at(-1)).toMatchObject({ label: 'กำลังส่งของให้คุณ', note: '', current: true })
    expect(v.timeline[1]).toMatchObject({ note: 'ยอดไม่ตรง', current: false })
  })

  it('rebuilds the message as it was sent at an earlier step', () => {
    const v = useLineFlex().view(orderAtEvent(shipped, 1), 'https://app.example')
    expect(v.status).toBe('payment_rejected')
    expect(v.timeline).toHaveLength(2)
    expect(v.button.label).toBe('แนบสลิปใหม่')
    expect(v.rows.some(r => r.value === 'TH0123')).toBe(false)
  })

  it('builds a valid Flex bubble from the same view', () => {
    const v = useLineFlex().view(shipped, 'https://app.example')
    const msg = orderFlexMessage(v, 'https://app.example/logo.png', { name: 'ส.ปราณี', sub: 'sub', title: 'title', noteLabel: 'หมายเหตุ' })
    expect(msg).toMatchObject({ type: 'flex', altText: v.altText, contents: { type: 'bubble' } })
    const json = JSON.stringify(msg)
    expect(json).toContain('"uri":"https://app.example/orders/7"')
    expect(json).toContain('TH0123')
    // LINE rejects empty text nodes.
    expect(json).not.toContain('"text":""')
  })

  it('writes dates the short Thai way', () => {
    expect(thaiShortDate('2026-06-16')).toBe('16 มิ.ย. 2569')
  })
})
