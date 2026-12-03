/**
 * On app init, rehydrates the user store from the backend when an access
 * token already exists in localStorage (e.g. after a page refresh) — without
 * this the token survives but the store (name/role) is empty.
 */
export default defineNuxtPlugin(async () => {
  const { isAuthenticated, removeAccessToken } = useAuth()

  if (!isAuthenticated()) {
    return
  }

  const userStore = useUserStore()
  const { $api } = useNuxtApp()

  try {
    const response = await $api.get<ApiResponse<User>>('/auth/me')
    userStore.setUser(response.data.data)
  } catch {
    // Expired/invalid token — clear it and let the auth middleware redirect
    // to /login on the next navigation.
    removeAccessToken()
  }
})
