import { CUSTOMER_ONLY_PATHS, STAFF_ONLY_PREFIXES } from '~/constants/roles'

const PUBLIC_URL = [
  '/login',
  '/register',
]

const CHANGE_PASSWORD_URL = '/change-password'

export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated } = useAuth()
  const userStore = useUserStore()

  const authenticated = isAuthenticated()
  const isPublicPage = PUBLIC_URL.includes(to.path)

  if (!authenticated && !isPublicPage) {
    return navigateTo({ path: '/login', query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined })
  }

  if (authenticated && isPublicPage) {
    return navigateTo('/')
  }

  // Mirrors a server-side "must change password" block, so the user lands on
  // the change-password screen instead of a page full of 403s.
  if (authenticated && userStore.must_change_password && to.path !== CHANGE_PASSWORD_URL) {
    return navigateTo(CHANGE_PASSWORD_URL)
  }

  if (authenticated && !userStore.must_change_password && to.path === CHANGE_PASSWORD_URL) {
    return navigateTo('/')
  }

  // Staff don't shop; their home is the order management list.
  if (authenticated && userStore.isStaff && CUSTOMER_ONLY_PATHS.includes(to.path)) {
    return navigateTo('/orders')
  }

  if (authenticated && !userStore.isStaff && STAFF_ONLY_PREFIXES.some(p => to.path === p || to.path.startsWith(`${p}/`))) {
    return navigateTo('/shop')
  }
})
