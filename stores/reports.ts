// Admin dashboard figures (GET /reports/sales).
export const useReportsStore = defineStore('reports', {
  actions: {
    async fetchSales (params: { from: string, to: string, branch_id?: number }): Promise<SalesReport> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<SalesReport>>('/reports/sales', { params })
      return response.data.data
    },
  },
})
