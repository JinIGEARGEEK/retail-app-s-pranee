// Special orders: a branch can set limits above which a customer's order is
// not placed the normal way but held for Staff / Admin to approve first.
// Two limits, each optional (null = no limit), either one triggers:
//   min_total     the order total (items + delivery) reaches this many baht
//   min_quantity  any single line reaches this quantity (units differ, so
//                 500 bricks + 10 bags is never added up)
// Checkout previews with this function and the mock API (mocks/handlers.ts)
// decides with the same one, so the two never disagree.
export const MAX_APPROVAL_TOTAL = 100000000
export const MAX_APPROVAL_QUANTITY = 1000000

export type ApprovalReason = 'total' | 'quantity'

export const noApproval = (): BranchApproval => ({ min_total: null, min_quantity: null })

export const approvalReasons = (
  approval: BranchApproval | null | undefined,
  order: { total: number, items: { quantity: number }[] },
): ApprovalReason[] => {
  const reasons: ApprovalReason[] = []
  if (approval?.min_total != null && order.total >= approval.min_total) reasons.push('total')
  if (approval?.min_quantity != null && order.items.some(i => i.quantity >= approval.min_quantity!)) reasons.push('quantity')
  return reasons
}

// Whether the branch has any limit set.
export const approvalEnabled = (approval: BranchApproval | null | undefined): boolean =>
  approval?.min_total != null || approval?.min_quantity != null
