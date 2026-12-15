import { badgeColorFromMap, statusLabelFromGroup } from './useBadgeColor'
import type { BadgeColor } from './useBadgeColor'

// How the Payments screens name and colour a payment and its slip check.
// Labels come from `global.status.payment.*` / `global.status.slipCheck.*`;
// never print the raw value.
const PAYMENT_STATE_COLOR: Record<PaymentState, BadgeColor> = {
  to_check: 'warning',
  awaiting: 'secondary',
  rejected: 'error',
  paid: 'success',
  cancelled: 'neutral',
}

const SLIP_CHECK_COLOR: Record<SlipCheckStatus, BadgeColor> = {
  verified: 'success',
  amount_mismatch: 'warning',
  wrong_receiver: 'error',
  duplicate: 'error',
  not_genuine: 'error',
  unavailable: 'neutral',
}

export const PAYMENT_STATES: PaymentState[] = ['to_check', 'awaiting', 'rejected', 'paid', 'cancelled']

export const paymentStateColor = (state: PaymentState): BadgeColor => badgeColorFromMap(state, PAYMENT_STATE_COLOR)
export const paymentStateLabel = (state: PaymentState): string => statusLabelFromGroup('payment', state)
export const slipCheckColor = (status: SlipCheckStatus): BadgeColor => badgeColorFromMap(status, SLIP_CHECK_COLOR)
export const slipCheckLabel = (status: SlipCheckStatus): string => statusLabelFromGroup('slipCheck', status)

// A slip that waits for staff but the check found something wrong.
export const slipHasProblem = (verification: SlipVerification | null | undefined) =>
  !!verification && verification.status !== 'verified'

// Everything the check proves is fine: one tap to confirm is safe.
export const slipIsVerified = (verification: SlipVerification | null | undefined) => verification?.status === 'verified'
