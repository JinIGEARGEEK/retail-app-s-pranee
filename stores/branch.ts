// Branches and the customer's selected branch. The selection is remembered
// in localStorage so a reload (or the next visit) skips the branch picker.
const STORAGE_KEY = 'selected_branch_id'

const readSelected = (): number | null => {
  if (!import.meta.client) return null
  const id = Number(localStorage.getItem(STORAGE_KEY))
  return Number.isFinite(id) && id > 0 ? id : null
}

export const useBranchStore = defineStore('branch', {
  state: () => ({
    items: [] as Branch[],
    selectedId: readSelected(),
    loaded: false,
  }),
  getters: {
    selected: (state): Branch | null => state.items.find(b => b.id === state.selectedId) ?? null,
    // The branch the home page lists first: the account's regular branch,
    // else the one last picked on this device.
    homeId: (state): number | null => useUserStore().preferred_branch_id ?? state.selectedId,
  },
  actions: {
    async fetchAll () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Branch[]>>('/branches')
      this.items = response.data.data
      this.loaded = true
      // A remembered branch that no longer exists is dropped.
      if (this.selectedId && !this.items.some(b => b.id === this.selectedId)) this.select(null)
      // A new phone starts at the customer's regular branch.
      const regular = useUserStore().preferred_branch_id
      if (!this.selectedId && regular && this.items.some(b => b.id === regular)) this.select(regular)
      return this.items
    },
    // Loads the list once; pages that only need the selected branch call this.
    async ensureLoaded () {
      if (!this.loaded) await this.fetchAll()
    },
    // --- Staff: branch management ---
    async fetchOne (id: number): Promise<Branch> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Branch>>(`/branches/${id}`, { skipErrorRedirect: true })
      return response.data.data
    },
    async create (payload: BranchSavePayload): Promise<Branch> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Branch>>('/branches', payload)
      await this.fetchAll()
      return response.data.data
    },
    async update (id: number, payload: BranchSavePayload): Promise<Branch> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<Branch>>(`/branches/${id}`, payload)
      await this.fetchAll()
      return response.data.data
    },
    async remove (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/branches/${id}`)
      await this.fetchAll()
    },
    select (id: number | null) {
      this.selectedId = id
      if (id) localStorage.setItem(STORAGE_KEY, String(id))
      else localStorage.removeItem(STORAGE_KEY)
    },
  },
})
