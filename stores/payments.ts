// Payments (Staff + Admin): one row per order with a payment to look at,
// and the headline counts. Deciding a payment goes through the order
// (ordersStore.updateStatus); the slip check is ordersStore.verifySlip.
export const usePaymentsStore = defineStore('payments', {
  state: () => ({
    summary: null as PaymentSummary | null,
  }),
  actions: {
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<PaymentRow[]>>('/payments', { params })
      return {
        items: response.data.data,
        total: response.data.total,
        totalPage: response.data.total_page,
      }
    },
    async fetchSummary () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<PaymentSummary>>('/payments/summary')
      this.summary = response.data.data
      return this.summary
    },
  },
})
