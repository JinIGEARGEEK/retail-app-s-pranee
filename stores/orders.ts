// Orders: a customer's own (GET /orders is scoped server-side) or, for
// Staff, every order. Detail pages read through fetchOne.
type ApiSlip = Omit<PaymentSlip, 'uploaded_at'> & { uploaded_at: string }
type ApiOrder = Omit<Order, 'created_at' | 'updated_at' | 'slip' | 'earlier_slips' | 'status_history'> & {
  created_at: string
  updated_at: string
  slip: ApiSlip | null
  earlier_slips?: ApiSlip[]
  status_history: (Omit<OrderStatusEvent, 'created_at'> & { created_at: string })[]
}

const parseOrder = (order: ApiOrder | Order): Order => ({
  ...order,
  created_at: new Date(order.created_at),
  updated_at: new Date(order.updated_at),
  slip: order.slip ? { ...order.slip, uploaded_at: new Date(order.slip.uploaded_at) } : null,
  earlier_slips: (order.earlier_slips ?? []).map(s => ({ ...s, uploaded_at: new Date(s.uploaded_at) })),
  amount_due: order.amount_due ?? null,
  status_history: order.status_history.map(event => ({ ...event, created_at: new Date(event.created_at) })),
})

const slipForm = (slip: File) => {
  const form = new FormData()
  form.append('slip', slip)
  return form
}

export const useOrdersStore = defineStore('orders', {
  actions: {
    // Admin: past orders from a CSV/Excel file (Import/Modal.vue).
    async importOrders (orders: OrderImportRecord[]): Promise<ImportResult> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ImportResult>>('/orders/import', { orders })
      return response.data.data
    },
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<ApiOrder[]>>('/orders', { params })
      return {
        items: response.data.data.map(parseOrder),
        total: response.data.total,
        totalPage: response.data.total_page,
      }
    },
    async fetchOne (id: number): Promise<Order> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<ApiOrder>>(`/orders/${id}`, { skipErrorRedirect: true })
      return parseOrder(response.data.data)
    },
    // multipart/form-data: the order fields + the payment slip file.
    // The slip is optional: without one the order waits for payment.
    async create (payload: OrderCreatePayload | StaffOrderCreatePayload, slip: File | null): Promise<Order> {
      const { $api } = useNuxtApp()
      const form = slip ? slipForm(slip) : new FormData()
      for (const [key, value] of Object.entries(payload)) {
        if (value === null || value === undefined) continue
        form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value))
      }
      const response = await $api.post<ApiResponse<ApiOrder>>('/orders', form)
      return parseOrder(response.data.data)
    },
    // After a rejected payment: attach a new slip → back to pending_review.
    async uploadSlip (id: number, slip: File): Promise<Order> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ApiOrder>>(`/orders/${id}/slip`, slipForm(slip))
      return parseOrder(response.data.data)
    },
    // Staff: run the slip through EasySlip (again); the result sits on `order.slip.verification`.
    async verifySlip (id: number): Promise<Order> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ApiOrder>>(`/payments/${id}/verify`)
      return parseOrder(response.data.data)
    },
    async cancel (id: number, note: string): Promise<Order> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ApiOrder>>(`/orders/${id}/cancel`, { note })
      return parseOrder(response.data.data)
    },
    // Staff only.
    // ── Staff-only workspace: pinned internal note + team comments ──
    async fetchInternal (id: number): Promise<OrderInternal> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<OrderInternal>>(`/orders/${id}/internal`, { skipErrorRedirect: true })
      return response.data.data
    },
    async saveInternalNote (id: number, body: string): Promise<OrderInternal> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<OrderInternal>>(`/orders/${id}/internal/note`, { body })
      return response.data.data
    },
    async addComment (id: number, body: string): Promise<OrderInternal> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<OrderInternal>>(`/orders/${id}/comments`, { body })
      return response.data.data
    },
    async deleteComment (id: number, commentId: number): Promise<OrderInternal> {
      const { $api } = useNuxtApp()
      const response = await $api.delete<ApiResponse<OrderInternal>>(`/orders/${id}/comments/${commentId}`)
      return response.data.data
    },
    // Fix contact / address / date / note / tax-invoice details (not once completed or cancelled).
    async update (id: number, payload: OrderUpdatePayload): Promise<Order> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<ApiOrder>>(`/orders/${id}`, payload)
      return parseOrder(response.data.data)
    },
    async updateStatus (id: number, payload: OrderStatusUpdatePayload): Promise<Order> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<ApiOrder>>(`/orders/${id}/status`, payload)
      return parseOrder(response.data.data)
    },
  },
})
