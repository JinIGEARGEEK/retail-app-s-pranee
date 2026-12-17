// Special orders: a branch can set limits above which a customer's order is
// not placed the normal way but held for Staff / Admin to approve first.
// Each optional (null / empty = no limit), any one triggers:
//   min_total     the order total (items + delivery) reaches this many baht
//   min_quantity  any single line reaches this quantity (units differ, so
//                 500 bricks + 10 bags is never added up)
//   item_rules    particular items together reach a quantity (e.g. rebar of
//                 any size from 1,000 pieces): the listed items are added up
// Checkout previews with this function and the mock API (mocks/handlers.ts)
// decides with the same one, so the two never disagree.
export const MAX_APPROVAL_TOTAL = 100000000
export const MAX_APPROVAL_QUANTITY = 1000000
export const MAX_APPROVAL_RULES = 10

export type ApprovalReason = 'total' | 'quantity' | 'item'

export const noApproval = (): BranchApproval => ({ min_total: null, min_quantity: null, item_rules: [] })

type ApprovalLine = { quantity: number, product_id?: number }

// The item rules an order reaches: the quantities of the rule's items,
// added up, are at or above its limit.
export const approvalRulesHit = (approval: BranchApproval | null | undefined, items: ApprovalLine[]): ApprovalItemRule[] =>
  (approval?.item_rules ?? []).filter((rule) => {
    const sum = items.filter(i => i.product_id && rule.product_ids.includes(i.product_id)).reduce((s, i) => s + i.quantity, 0)
    return sum >= rule.min_quantity
  })

export const approvalReasons = (
  approval: BranchApproval | null | undefined,
  order: { total: number, items: ApprovalLine[] },
): ApprovalReason[] => {
  const reasons: ApprovalReason[] = []
  if (approval?.min_total != null && order.total >= approval.min_total) reasons.push('total')
  if (approval?.min_quantity != null && order.items.some(i => i.quantity >= approval.min_quantity!)) reasons.push('quantity')
  if (approvalRulesHit(approval, order.items).length) reasons.push('item')
  return reasons
}

// Whether the branch has any limit set.
export const approvalEnabled = (approval: BranchApproval | null | undefined): boolean =>
  approval?.min_total != null || approval?.min_quantity != null || !!approval?.item_rules?.length
