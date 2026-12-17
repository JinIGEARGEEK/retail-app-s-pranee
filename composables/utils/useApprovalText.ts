import { useI18n } from 'vue-i18n'

// "Total of ฿20,000 or more, rebar 1,000 or more" for the special-order notices
// (checkout preview and the order page), from the limits the order reached.
export const useApprovalText = () => {
  const { t } = useI18n()
  const { currency, numberFormat } = useFormatter()
  return (a: Pick<OrderApproval, 'reasons' | 'min_total' | 'min_quantity' | 'rules'>): string =>
    a.reasons.flatMap((reason) => {
      if (reason === 'total') return [t('orders.detail.approval.reasonTotal', { amount: currency(a.min_total ?? 0) })]
      if (reason === 'quantity') return [t('orders.detail.approval.reasonQuantity', { quantity: numberFormat(a.min_quantity ?? 0) })]
      return (a.rules ?? []).map(r => t('orders.detail.approval.reasonItem', { name: r.name, quantity: numberFormat(r.min_quantity) }))
    }).join(', ')
}
