import { describe, it, expect } from 'vitest'
import {
  staffNextStatuses,
  statusRequiresNote,
  customerCanCancel,
  customerCanSendSlip,
  customerCanReorder,
  orderAmountDue,
  orderTrackerSteps,
  orderStatusColor,
} from '~/composables/utils/useOrderStatus'

describe('useOrderStatus', () => {
  it('lets staff confirm, reject or cancel an order under review', () => {
    expect(staffNextStatuses({ status: 'pending_review', fulfillment: 'pickup' })).toEqual(['confirmed', 'payment_rejected', 'cancelled'])
  })

  it('lets only an Admin decide a special order waiting for approval', () => {
    const order = { status: 'pending_approval' as const, fulfillment: 'pickup' as const }
    expect(staffNextStatuses(order, 'Admin')).toEqual(['awaiting_payment', 'cancelled'])
    expect(staffNextStatuses(order, 'Staff')).toEqual([])
    expect(staffNextStatuses(order)).toEqual([])
    // The customer can still withdraw it, but cannot pay yet.
    expect(customerCanCancel('pending_approval')).toBe(true)
    expect(customerCanSendSlip('pending_approval')).toBe(false)
  })

  it('draws an approval step first for a special order', () => {
    expect(orderTrackerSteps('pickup', true, true)).toEqual(['pending_approval', 'awaiting_payment', 'pending_review', 'confirmed', 'preparing', 'ready_for_pickup', 'completed'])
    expect(orderTrackerSteps('pickup')[0]).toBe('pending_review')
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
    expect(customerCanCancel('awaiting_payment')).toBe(true)
    expect(customerCanSendSlip('payment_rejected')).toBe(true)
    expect(customerCanSendSlip('awaiting_payment')).toBe(true)
    expect(customerCanSendSlip('pending_review')).toBe(false)
  })

  it('offers order again only once an order is finished', () => {
    expect(customerCanReorder('completed')).toBe(true)
    expect(customerCanReorder('cancelled')).toBe(true)
    expect(customerCanReorder('payment_rejected')).toBe(false)
    expect(customerCanReorder('awaiting_payment')).toBe(false)
  })

  it('asks for just the missing amount after a short slip', () => {
    expect(orderAmountDue({ total: 1500, amount_due: 200 })).toBe(200)
    expect(orderAmountDue({ total: 1500, amount_due: null })).toBe(1500)
  })

  it('lets staff confirm or cancel an unpaid order', () => {
    expect(staffNextStatuses({ status: 'awaiting_payment', fulfillment: 'pickup' })).toEqual(['confirmed', 'cancelled'])
  })

  it('starts the tracker at payment for an order placed without a slip', () => {
    expect(orderTrackerSteps('pickup', true)[0]).toBe('awaiting_payment')
    expect(orderTrackerSteps('pickup')[0]).toBe('pending_review')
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
