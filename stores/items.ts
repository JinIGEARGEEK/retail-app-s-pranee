// Item & stock management (Staff): the catalog across all branches, with
// each branch's stock. The shop reads products through stores/catalog.ts.
type ApiManagedProduct = Omit<ManagedProduct, 'created_at' | 'updated_at'> & {
  created_at: string
  updated_at: string
}

const parseProduct = (p: ApiManagedProduct | ManagedProduct): ManagedProduct => ({
  ...p,
  created_at: new Date(p.created_at),
  updated_at: new Date(p.updated_at),
})

// Multipart body: the fields, stock as JSON, and the photo when one was
// picked (or remove_image=1 to clear it).
const productForm = (payload: ProductSavePayload, image: File | null, removeImage: boolean) => {
  const form = new FormData()
  form.append('kind', payload.kind)
  form.append('custom', payload.custom ? JSON.stringify(payload.custom) : '')
  form.append('sku', payload.sku)
  form.append('name', payload.name)
  form.append('description', payload.description)
  form.append('category_id', String(payload.category_id))
  form.append('unit', payload.unit)
  form.append('price', String(payload.price))
  form.append('contractor_price', payload.contractor_price == null ? '' : String(payload.contractor_price))
  form.append('is_active', payload.is_active ? 'true' : 'false')
  for (const key of ['weight_kg', 'length_cm', 'width_cm', 'height_cm'] as const) form.append(key, payload[key] == null ? '' : String(payload[key]))
  form.append('needs_crane', payload.needs_crane ? 'true' : 'false')
  form.append('stock', JSON.stringify(payload.stock))
  if (image) form.append('image', image)
  else if (removeImage) form.append('remove_image', '1')
  return form
}

export const useItemsStore = defineStore('items', {
  actions: {
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<ApiManagedProduct[]>>('/products', { params })
      return {
        items: response.data.data.map(parseProduct),
        total: response.data.total,
        totalPage: response.data.total_page,
      }
    },
    async fetchOne (id: number): Promise<ManagedProduct> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<ApiManagedProduct>>(`/products/${id}`, { skipErrorRedirect: true })
      return parseProduct(response.data.data)
    },
    async create (payload: ProductSavePayload, image: File | null): Promise<ManagedProduct> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ApiManagedProduct>>('/products', productForm(payload, image, false))
      return parseProduct(response.data.data)
    },
    async update (id: number, payload: ProductSavePayload, image: File | null, removeImage: boolean): Promise<ManagedProduct> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<ApiManagedProduct>>(`/products/${id}`, productForm(payload, image, removeImage))
      return parseProduct(response.data.data)
    },
    async remove (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/products/${id}`)
    },
    // Admin: the CSV/Excel import (Import/Modal.vue), upserted by SKU.
    async importRows (rows: ItemImportRecord[]): Promise<ImportResult> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ImportResult>>('/products/import', { rows })
      return response.data.data
    },
    // One branch's stock: mode 'set' is a stock count (the new on-hand
    // number), 'add' is goods received. Both land in the item's history.
    async adjustStock (id: number, payload: StockAdjustPayload): Promise<ManagedProduct> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<ApiManagedProduct>>(`/products/${id}/stock`, payload)
      return parseProduct(response.data.data)
    },
    async fetchMovements (id: number, params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<StockMovement[]>>(`/products/${id}/stock-movements`, { params })
      return { items: response.data.data, total: response.data.total, totalPage: response.data.total_page }
    },
  },
})
