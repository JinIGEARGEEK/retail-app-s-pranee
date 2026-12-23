import { CUSTOMER_ONLY_PATHS, STAFF_ONLY_PREFIXES } from '~/constants/roles'

const PUBLIC_URL = [
  '/login',
  '/register',
]

// LINE Login's return trip: signs in (signed out) or links (signed in), so
// it is open either way. The demo consent page likewise.
const LINE_URL = [
  '/auth/line/callback',
  '/auth/line/demo',
]

const CHANGE_PASSWORD_URL = '/change-password'

export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated } = useAuth()
  const userStore = useUserStore()

  if (LINE_URL.includes(to.path)) return

  // The role picker's old address.
  if (to.path === '/welcome') return navigateTo('/', { replace: true })

  const authenticated = isAuthenticated()
  const isPublicPage = PUBLIC_URL.includes(to.path)

  // Demo: "/" is the welcome page (pages/index.vue), open signed in or not.
  // Without the demo API there is nothing to welcome to: home, or sign in.
  if (to.path === '/') {
    if (useRuntimeConfig().public.MOCK_API) return
    return navigateTo(authenticated ? '/home' : '/login', { replace: true })
  }

  if (!authenticated && !isPublicPage) {
    return navigateTo({ path: '/login', query: to.fullPath !== '/home' ? { redirect: to.fullPath } : undefined })
  }

  if (authenticated && isPublicPage) {
    return navigateTo('/home')
  }

  // Mirrors a server-side "must change password" block, so the user lands on
  // the change-password screen instead of a page full of 403s.
  if (authenticated && userStore.must_change_password && to.path !== CHANGE_PASSWORD_URL) {
    return navigateTo(CHANGE_PASSWORD_URL)
  }

  if (authenticated && !userStore.must_change_password && to.path === CHANGE_PASSWORD_URL) {
    return navigateTo('/home')
  }

  // Staff don't shop; their home is the order management list.
  if (authenticated && userStore.isStaff && CUSTOMER_ONLY_PATHS.includes(to.path)) {
    return navigateTo('/orders')
  }

  if (authenticated && !userStore.isStaff && STAFF_ONLY_PREFIXES.some(p => to.path === p || to.path.startsWith(`${p}/`))) {
    return navigateTo('/shop')
  }

  // Catalog editing, branches and staff accounts are the Admin's.
  if (authenticated && userStore.isStaff && !userStore.isAdmin && to.meta.adminOnly) {
    return navigateTo('/orders')
  }
})
