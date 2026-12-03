// Payment-slip file rules, shared by the upload component and the checkout
// page. Must match the API's (mocks/handlers.ts SLIP_TYPES / SLIP_MAX_BYTES).
export const SLIP_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const SLIP_ACCEPT = SLIP_ACCEPTED_TYPES.join(',')
export const SLIP_MAX_BYTES = 5 * 1024 * 1024

// A locale key under checkout.slip.errors, or null when the file is fine.
export const slipFileProblem = (file: File): 'type' | 'size' | null => {
  if (!SLIP_ACCEPTED_TYPES.includes(file.type)) return 'type'
  if (file.size > SLIP_MAX_BYTES) return 'size'
  return null
}
