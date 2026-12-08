// Admin → staff accounts. Creating one (or resetting a password) answers
// with a one-time temporary password the admin hands over; the person must
// change it at first sign-in.
export const useStaffStore = defineStore('staff', {
  actions: {
    async fetchAll (): Promise<StaffMember[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<StaffMember[]>>('/staff')
      return response.data.data
    },
    async fetchOne (id: number): Promise<StaffMember> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<StaffMember>>(`/staff/${id}`, { skipErrorRedirect: true })
      return response.data.data
    },
    async create (payload: StaffSavePayload): Promise<StaffCreated> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<StaffCreated>>('/staff', payload)
      return response.data.data
    },
    async update (id: number, payload: StaffSavePayload): Promise<StaffMember> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<StaffMember>>(`/staff/${id}`, payload)
      return response.data.data
    },
    async remove (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/staff/${id}`)
    },
    async resetPassword (id: number): Promise<StaffCreated> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<StaffCreated>>(`/staff/${id}/reset-password`)
      return response.data.data
    },
  },
})
