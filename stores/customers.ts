// Staff → customers: who orders, how much, and a team note per customer.
// Admin can also disable an account (signs the customer out).
export const useCustomersStore = defineStore('customers', {
  actions: {
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerSummary[]>>('/customers', { params })
      return { items: response.data.data, total: response.data.total, totalPage: response.data.total_page }
    },
    async fetchOne (id: number): Promise<CustomerDetail> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerDetail>>(`/customers/${id}`, { skipErrorRedirect: true })
      return response.data.data
    },
    async saveNote (id: number, body: string): Promise<OrderInternalNote | null> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<OrderInternalNote | null>>(`/customers/${id}/note`, { body })
      return response.data.data
    },
    // Staff (customers in their scope) + Admin: name, phone, sign-in email.
    async updateProfile (id: number, payload: CustomerProfilePayload): Promise<CustomerDetail> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<CustomerDetail>>(`/customers/${id}`, payload)
      return response.data.data
    },
    async setActive (id: number, isActive: boolean): Promise<CustomerDetail> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<CustomerDetail>>(`/customers/${id}`, { is_active: isActive })
      return response.data.data
    },
    // Admin: which price list the customer buys at.
    async setPriceTier (id: number, priceTier: PriceTier): Promise<CustomerDetail> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<CustomerDetail>>(`/customers/${id}`, { price_tier: priceTier })
      return response.data.data
    },
  },
})
