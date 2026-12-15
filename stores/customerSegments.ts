// Customer segments: tags staff create by hand (name + description) and put
// on customers. Staff read them, Admin creates / edits / deletes.
export const useCustomerSegmentsStore = defineStore('customerSegments', {
  state: () => ({ items: [] as CustomerSegment[], loaded: false }),
  actions: {
    // Background load for pickers and filters; a failure just leaves it empty.
    async fetchAll (): Promise<CustomerSegment[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CustomerSegment[]>>('/customer-segments', { skipErrorRedirect: true })
      this.items = response.data.data
      this.loaded = true
      return this.items
    },
    async ensureLoaded () {
      if (!this.loaded) await this.fetchAll().catch(() => {})
    },
    async create (payload: CustomerSegmentPayload): Promise<CustomerSegment> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<CustomerSegment>>('/customer-segments', payload)
      await this.fetchAll()
      return response.data.data
    },
    async update (id: number, payload: CustomerSegmentPayload): Promise<CustomerSegment> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<CustomerSegment>>(`/customer-segments/${id}`, payload)
      await this.fetchAll()
      return response.data.data
    },
    async remove (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/customer-segments/${id}`)
      await this.fetchAll()
    },
    // Staff: replace the segments one customer carries.
    async setForCustomer (customerId: number, segmentIds: number[]): Promise<CustomerSegmentRef[]> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<CustomerSegmentRef[]>>(`/customers/${customerId}/segments`, { segment_ids: segmentIds })
      return response.data.data
    },
  },
})
