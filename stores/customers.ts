// Staff → customers: who orders, how much, and a team note per customer.
// Admin can also disable an account (signs the customer out).
export const useCustomersStore = defineStore('customers', {
  actions: {
    // Admin: the CSV/Excel import (Import/Modal.vue), upserted by email;
    // new accounts come back with one-time passwords.
    async importRows (rows: CustomerImportRecord[]): Promise<ImportResult> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ImportResult>>('/customers/import', { rows })
      return response.data.data
    },
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerSummary[]> & { segment_counts?: CustomerSegmentCounts }>('/customers', { params })
      return { items: response.data.data, total: response.data.total, totalPage: response.data.total_page, segmentCounts: response.data.segment_counts ?? null }
    },
    // Staff: any active customer account by name, email or phone (order picker).
    async lookup (search: string): Promise<CustomerLookup[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerLookup[]>>('/customers/lookup', { params: { search }, skipErrorRedirect: true })
      return response.data.data
    },
    async fetchOne (id: number): Promise<CustomerDetail> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerDetail>>(`/customers/${id}`, { skipErrorRedirect: true })
      return response.data.data
    },
    // One customer's buying in a period (the customer page's mini dashboard).
    async fetchInsights (id: number, params: { from: string, to: string, branch_id?: number }): Promise<CustomerInsights> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerInsights>>(`/customers/${id}/insights`, { params })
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
