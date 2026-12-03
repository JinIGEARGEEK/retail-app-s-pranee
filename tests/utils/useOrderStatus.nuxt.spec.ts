import { describe, it, expect } from 'vitest'
import {
  staffNextStatuses,
  statusRequiresNote,
  customerCanCancel,
  customerCanReuploadSlip,
  orderTrackerSteps,
  orderStatusColor,
} from '~/composables/utils/useOrderStatus'

describe('useOrderStatus', () => {
  it('lets staff confirm, reject or cancel an order under review', () => {
    expect(staffNextStatuses({ status: 'pending_review', fulfillment: 'pickup' })).toEqual(['confirmed', 'payment_rejected', 'cancelled'])
  })

  it('routes a prepared order by fulfillment method', () => {
    expect(staffNextStatuses({ status: 'preparing', fulfillment: 'pickup' })).toEqual(['ready_for_pickup'])
    expect(staffNextStatuses({ status: 'preparing', fulfillment: 'delivery' })).toEqual(['out_for_delivery'])
  })

  it('has no moves from a terminal status', () => {
    expect(staffNextStatuses({ status: 'completed', fulfillment: 'pickup' })).toEqual([])
    expect(staffNextStatuses({ status: 'cancelled', fulfillment: 'delivery' })).toEqual([])
  })

  it('requires a reason for rejection and cancellation only', () => {
    expect(statusRequiresNote('payment_rejected')).toBe(true)
    expect(statusRequiresNote('cancelled')).toBe(true)
    expect(statusRequiresNote('confirmed')).toBe(false)
  })

  it('limits customer actions to early statuses', () => {
    expect(customerCanCancel('pending_review')).toBe(true)
    expect(customerCanCancel('confirmed')).toBe(false)
    expect(customerCanReuploadSlip('payment_rejected')).toBe(true)
    expect(customerCanReuploadSlip('pending_review')).toBe(false)
  })

  it('draws the delivery or pickup step in the tracker', () => {
    expect(orderTrackerSteps('delivery')).toContain('out_for_delivery')
    expect(orderTrackerSteps('pickup')).toContain('ready_for_pickup')
    expect(orderTrackerSteps('pickup')).toHaveLength(5)
  })

  it('colours a rejected payment as an error', () => {
    expect(orderStatusColor('payment_rejected')).toBe('error')
  })
})
