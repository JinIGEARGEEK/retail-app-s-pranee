// Categories and the selected branch's products (price and stock are per
// branch, so products are always fetched for one branch).
export const useCatalogStore = defineStore('catalog', {
  state: () => ({
    categories: [] as Category[],
  }),
  actions: {
    async fetchCategories () {
      if (this.categories.length) return this.categories
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Category[]>>('/categories')
      this.categories = response.data.data
      return this.categories
    },
    async fetchProducts (branchId: number, params?: { search?: string, category_id?: number, price_tier?: PriceTier }) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Product[]>>(`/branches/${branchId}/products`, {
        params: { per_page: 200, ...params },
      })
      return response.data.data
    },
  },
})
