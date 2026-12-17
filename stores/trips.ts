// Delivery trips (เที่ยวส่ง): the vehicle types the shop owns (Admin sets them
// up) and the trips staff plan, load and send out.
export const useTripsStore = defineStore('trips', {
  actions: {
    async fetchVehicleTypes (): Promise<VehicleType[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<VehicleType[]>>('/vehicle-types')
      return response.data.data
    },
    async createVehicleType (payload: VehicleTypeSavePayload): Promise<VehicleType> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<VehicleType>>('/vehicle-types', payload)
      return response.data.data
    },
    async updateVehicleType (id: number, payload: VehicleTypeSavePayload): Promise<VehicleType> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<VehicleType>>(`/vehicle-types/${id}`, payload)
      return response.data.data
    },
    async removeVehicleType (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/vehicle-types/${id}`)
    },
    async fetchAvailability (date: string, branchId?: number | null): Promise<VehicleAvailability[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<VehicleAvailability[]>>('/vehicle-types/availability', { params: { date, branch_id: branchId || undefined } })
      return response.data.data
    },
    // Days a branch can't take a delivery (every vehicle booked); customers use it at checkout.
    async fetchFullDays (branchId: number, from: string, to: string): Promise<string[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<DeliveryAvailability>>(`/branches/${branchId}/delivery-availability`, { params: { from, to } })
      return response.data.data.full_days
    },
    async fetchTrips (params: { date?: string, branch_id?: number | null, status?: TripStatus }): Promise<Trip[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Trip[]>>('/trips', { params: { ...params, branch_id: params.branch_id || undefined } })
      return response.data.data
    },
    async fetchUnassigned (branchId?: number | null): Promise<TripCandidate[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<TripCandidate[]>>('/trips/unassigned', { params: { branch_id: branchId || undefined } })
      return response.data.data
    },
    async createTrip (payload: TripSavePayload): Promise<Trip> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Trip>>('/trips', payload)
      return response.data.data
    },
    async updateTrip (id: number, payload: TripSavePayload): Promise<Trip> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<Trip>>(`/trips/${id}`, payload)
      return response.data.data
    },
    async removeTrip (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/trips/${id}`)
    },
    async setStops (id: number, stops: TripStopInput[]): Promise<Trip> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<Trip>>(`/trips/${id}/stops`, { stops })
      return response.data.data
    },
    async setStatus (id: number, status: 'out' | 'done'): Promise<Trip> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Trip>>(`/trips/${id}/status`, { status })
      return response.data.data
    },
  },
})
