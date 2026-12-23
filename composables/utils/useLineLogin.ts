// LINE Login (OAuth 2.1 authorization code). `start()` sends the browser to
// LINE (in demo mode: the simulated consent page, pages/auth/line/demo.vue);
// LINE comes back to /auth/line/callback, which `consume()`s the saved
// attempt and posts the code to the API (POST /auth/line or /auth/line/link).
//
// `state` guards against a forged callback: a random value kept in
// sessionStorage for this tab, checked once and then cleared.
// A finished LINE sign-in for someone new (`needs_registration`) is parked in
// sessionStorage too, for /register?via=line to finish.

export type LineLoginMode = 'login' | 'link'

interface LineAttempt {
  state: string
  mode: LineLoginMode
  // Where to land after signing in (same-origin path only).
  redirect: string
}

export interface LineSignup {
  line_token: string
  profile: LineProfile
}

const ATTEMPT_KEY = 'line-login'
const SIGNUP_KEY = 'line-signup'
export const LINE_CALLBACK_PATH = '/auth/line/callback'
export const LINE_DEMO_PATH = '/auth/line/demo'
const LINE_AUTHORIZE_URL = 'https://access.line.me/oauth2/v2.1/authorize'

const randomState = () => {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

const readJson = <T>(key: string): T | null => {
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? JSON.parse(raw) as T : null
  } catch {
    return null
  }
}

export const safeRedirect = (target: unknown, fallback = '/home'): string =>
  typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') ? target : fallback

export const useLineLogin = () => {
  const config = useRuntimeConfig().public
  const isDemo = !!config.MOCK_API
  const channelId = String(config.LINE_CHANNEL_ID || '')
  // Demo mode always offers LINE; a real deploy needs its channel.
  const enabled = isDemo || !!channelId

  const redirectUri = () => `${window.location.origin}${LINE_CALLBACK_PATH}`

  const start = async (mode: LineLoginMode, redirect = '/home') => {
    const attempt: LineAttempt = { state: randomState(), mode, redirect: safeRedirect(redirect) }
    sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt))
    if (isDemo) {
      await navigateTo({ path: LINE_DEMO_PATH, query: { state: attempt.state, mode } })
      return
    }
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: channelId,
      redirect_uri: redirectUri(),
      state: attempt.state,
      scope: 'profile openid email',
      // Offers to add the shop's LINE OA as a friend, so status messages arrive.
      bot_prompt: 'aggressive',
    })
    await navigateTo(`${LINE_AUTHORIZE_URL}?${params}`, { external: true })
  }

  // The attempt this callback belongs to, or null when `state` doesn't match
  // (stale tab, forged link). Single use.
  const consume = (state: unknown): LineAttempt | null => {
    const attempt = readJson<LineAttempt>(ATTEMPT_KEY)
    sessionStorage.removeItem(ATTEMPT_KEY)
    return attempt && typeof state === 'string' && state && attempt.state === state ? attempt : null
  }

  const saveSignup = (signup: LineSignup) => sessionStorage.setItem(SIGNUP_KEY, JSON.stringify(signup))
  const pendingSignup = (): LineSignup | null => (import.meta.client ? readJson<LineSignup>(SIGNUP_KEY) : null)
  const clearSignup = () => sessionStorage.removeItem(SIGNUP_KEY)

  return { enabled, isDemo, redirectUri, start, consume, saveSignup, pendingSignup, clearSignup }
}
