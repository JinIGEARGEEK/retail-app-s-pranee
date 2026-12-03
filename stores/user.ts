// The signed-in user. Hydrated by plugins/hydrate-auth.client.ts
// (GET /auth/me) on reload and by the login/register pages on sign-in.
export const useUserStore = defineStore('user', {
  state: (): User => ({
    id: 0,
    first_name: '',
    last_name: '',
    tel: '',
    email: '',
    role: 'Customer',
    is_active: false,
    must_change_password: false,
    latest_login: null,
    created_at: null,
    updated_at: null,
  }),
  getters: {
    fullName: (state): string => `${state.first_name} ${state.last_name}`.trim(),
    isStaff: (state): boolean => state.role === 'Staff',
  },
  actions: {
    setUser (user: User) {
      this.$patch({ ...user })
    },
  },
})
