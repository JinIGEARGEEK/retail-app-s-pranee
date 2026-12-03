// The `data` of an endpoint that answers either 200 with a body or 204
// (axios gives '' for an empty body).
export const optionalResponseData = <T>(body: ApiResponse<T> | '' | null | undefined): T | undefined =>
  body && typeof body === 'object' ? body.data : undefined

// GET <resourcePath>/:id, upserted into `items` — for a detail page and
// anything that needs one specific record whether or not it made the capped
// 200-row fetchAll cache. skipErrorRedirect: a missing record is the detail
// page's own NotFoundState, not the app-wide error page.
export const createFetchOneAction = <T extends { id: number }>(resourcePath: string, parseDates: (item: T) => T) => ({
  async fetchOne (this: { items: T[] }, id: number): Promise<T> {
    const { $api } = useNuxtApp()
    const response = await $api.get<ApiResponse<T>>(`${resourcePath}/${id}`, { skipErrorRedirect: true })
    const fetched = parseDates(response.data.data)
    this.items = [...this.items.filter(item => item.id !== id), fetched]
    return fetched
  },
})


export const nextId = <T extends { id: number }>(items: T[]): number => Math.max(0, ...items.map(item => item.id)) + 1

// Shared by every resource with a GET :resource/trash + POST :id/restore pair
// (soft-deleted entities). Spread the result into a store's `actions` — the explicit `this`
// typings below only require the bit of state each action actually touches, so
// they're satisfied by the full store instance without any other changes to
// the store.
export const createTrashActions = <T extends { id: number }>(
  resourcePath: string,
  parseDates: (item: T) => T,
) => ({
  async restore (this: { trashItems: T[] }, id: number): Promise<T> {
    const { $api } = useNuxtApp()
    const response = await $api.post<ApiResponse<T>>(`${resourcePath}/${id}/restore`)
    const restored = parseDates(response.data.data)
    this.trashItems = this.trashItems.filter(item => item.id !== id)
    return restored
  },
  async fetchTrash (this: { trashItems: T[], trashTotal: number, trashPage: number }, page = 1, perPage = 10, search?: string): Promise<T[]> {
    const { $api } = useNuxtApp()
    const response = await $api.get<ApiResponse<T[]>>(`${resourcePath}/trash`, {
      params: { page, per_page: perPage, search: search || undefined },
    })
    this.trashItems = response.data.data.map(parseDates)
    this.trashTotal = response.data.total
    this.trashPage = response.data.page
    return this.trashItems
  },
})
