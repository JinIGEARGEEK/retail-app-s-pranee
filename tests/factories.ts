// Shared test-data builders for `tests/stores/*` and `tests/utils/*` specs.
// Add a builder here only once a shape is reused by a second spec file; a
// one-off factory used by a single spec stays local to it.

import { AxiosError } from 'axios'
import type { AxiosResponse } from 'axios'

// The paginated `{ data: ApiResponse<T> }` an axios call resolves to.
export const apiResponse = <T>(data: T, extra: Partial<ApiResponse<T>> = {}): { data: ApiResponse<T> } => ({
  data: {
    data,
    page: 1,
    per_page: 200,
    total: Array.isArray(data) ? data.length : 1,
    total_page: 1,
    next: 0,
    prev: 0,
    ...extra,
  },
})

// An axios error carrying the API's `{ error: { code, message, fields } }`
// envelope — what getApiErrorCode / getApiErrorFields / isAxiosError read.
export const apiError = (status: number, error: { code?: string, message?: string, fields?: Record<string, string[]> }): AxiosError =>
  new AxiosError(error.message ?? 'Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: {} as AxiosResponse['config'],
    data: { error: { code: 'ERROR', message: '', ...error } },
  } as AxiosResponse)

export const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  kind: 'stock',
  custom: null,
  id: 1,
  sku: 'CEM-50',
  name: 'Portland cement 50 kg',
  description: '',
  category_id: 1,
  unit: 'bag',
  price: 145,
  general_price: 145,
  image_url: null,
  stock: 100,
  in_stock: true,
  ...overrides,
})

export const makeOrder = (overrides: Partial<Order> = {}): Order => ({
  id: 1,
  number: 'SP261203-0001',
  branch_id: 1,
  branch_name: 'Branch 1',
  customer_id: 1,
  price_tier: 'general',
  contact_name: 'Test Customer',
  contact_tel: '0812345678',
  fulfillment: 'pickup',
  delivery_address: null,
  preferred_date: null,
  note: '',
  items: [{ product_id: 1, sku: 'CEM-50', name: 'Portland cement 50 kg', unit: 'bag', unit_price: 145, quantity: 2, line_total: 290 }],
  subtotal: 290,
  distance_km: null,
  delivery_fee: 0,
  total: 290,
  tax_invoice: null,
  slip: null,
  shipment: null,
  status: 'pending_review',
  approval: null,
  status_history: [{ status: 'pending_review', note: '', created_at: new Date('2026-12-03T03:00:00Z'), created_by_name: 'Test Customer' }],
  created_at: new Date('2026-12-03T03:00:00Z'),
  updated_at: new Date('2026-12-03T03:00:00Z'),
  earlier_slips: [],
  amount_due: null,
  delivery_zone: null,
  ...overrides,
})
