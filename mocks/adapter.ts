// Axios adapter that answers every API call in the browser from mocks/db.ts,
// so the app is fully usable as a demo without a backend. Enabled by
// runtimeConfig.public.MOCK_API (on by default when API_URL is unset) — see
// plugins/axios.ts. Delete this folder once the real API is live.
import { AxiosError } from 'axios'
import type { AxiosAdapter, AxiosResponse } from 'axios'
import { handle } from './handlers'

const LATENCY_MS = 250

export const mockAdapter: AxiosAdapter = async (config) => {
  await new Promise(resolve => setTimeout(resolve, LATENCY_MS))

  const url = new URL(config.url || '/', 'http://mock.local')
  const params: Record<string, string | undefined> = Object.fromEntries(url.searchParams)
  for (const [key, value] of Object.entries((config.params ?? {}) as Record<string, unknown>)) {
    if (value !== undefined && value !== null && value !== '') params[key] = String(value)
  }

  let body: unknown = config.data
  if (typeof body === 'string' && body) {
    try {
      body = JSON.parse(body)
    } catch { /* leave as text */ }
  }

  const auth = String(config.headers?.Authorization ?? '')
  const result = await handle({
    method: (config.method || 'get').toUpperCase(),
    path: url.pathname,
    params,
    body,
    token: auth.startsWith('Bearer ') ? auth.slice(7) : null,
  })

  const response: AxiosResponse = {
    data: result.body,
    status: result.status,
    statusText: String(result.status),
    headers: {},
    config,
    request: {},
  }
  if (result.status >= 400) {
    const message = (result.body as { error?: { message?: string } })?.error?.message ?? 'Request failed'
    throw new AxiosError(message, result.status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST, config, response.request, response)
  }
  return response
}
