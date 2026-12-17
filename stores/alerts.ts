// The little numbers that pull people back: for staff, orders waiting on
// them and stock running low; for customers, unread status updates. The
// layout polls refresh() every 30 s while the tab is visible.
export const useAlertsStore = defineStore('alerts', {
  state: () => ({
    orderCounts: {} as OrderStatusCounts,
    stock: { out: 0, low: 0 } as StockAlerts,
    notifications: [] as AppNotification[],
    unread: 0,
    // Highest pending_review count seen, so a rise can say "new order".
    lastPending: null as number | null,
    // Same for special orders waiting for an Admin.
    lastApprovals: null as number | null,
  }),
  getters: {
    pendingReview: state => state.orderCounts.pending_review ?? 0,
    // Special orders waiting for an Admin to decide.
    pendingApproval: state => state.orderCounts.pending_approval ?? 0,
    stockAttention: state => state.stock.out + state.stock.low,
  },
  actions: {
    async fetchOrderCounts () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<OrderStatusCounts>>('/orders/summary')
      this.orderCounts = response.data.data
      return this.orderCounts
    },
    async fetchStockAlerts () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<StockAlerts>>('/products/stock-alerts')
      this.stock = response.data.data
      return this.stock
    },
    async fetchNotifications () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<NotificationList>>('/notifications')
      this.notifications = response.data.data.items
      this.unread = response.data.data.unread
      return response.data.data
    },
    async markRead (id: number) {
      const { $api } = useNuxtApp()
      const target = this.notifications.find(n => n.id === id)
      if (!target || target.read_at) return
      target.read_at = new Date().toISOString()
      this.unread = Math.max(0, this.unread - 1)
      await $api.post(`/notifications/${id}/read`)
    },
    async markAllRead () {
      const { $api } = useNuxtApp()
      const now = new Date().toISOString()
      for (const n of this.notifications) n.read_at ??= now
      this.unread = 0
      await $api.post('/notifications/read-all')
    },
    // Staff: how many orders (slips to check) and special orders (to approve)
    // arrived since the last refresh.
    async refreshStaff (): Promise<{ orders: number, approvals: number }> {
      const [counts] = await Promise.all([this.fetchOrderCounts(), this.fetchStockAlerts()])
      const pending = counts.pending_review ?? 0
      const approvals = counts.pending_approval ?? 0
      const orders = this.lastPending === null ? 0 : Math.max(0, pending - this.lastPending)
      const newApprovals = this.lastApprovals === null ? 0 : Math.max(0, approvals - this.lastApprovals)
      this.lastPending = pending
      this.lastApprovals = approvals
      return { orders, approvals: newApprovals }
    },
    reset () {
      this.$reset()
    },
  },
})
