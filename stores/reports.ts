// Dashboard figures (Staff: their branches; Admin: all).
export const useReportsStore = defineStore('reports', {
  actions: {
    async fetchSales (params: { from: string, to: string, branch_id?: number }): Promise<SalesReport> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<SalesReport>>('/reports/sales', { params })
      return response.data.data
    },
    // Who bought, how often and how much; customer segments right now.
    async fetchCustomers (params: { from: string, to: string, branch_id?: number }): Promise<CustomerReport> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerReport>>('/reports/customers', { params })
      return response.data.data
    },
  },
})
