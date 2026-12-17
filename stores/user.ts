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
    branch_ids: [],
    is_active: false,
    must_change_password: false,
    price_tier: 'general',
    preferred_branch_id: null,
    line: null,
    has_password: true,
    latest_login: null,
    created_at: null,
    updated_at: null,
  }),
  getters: {
    fullName: (state): string => `${state.first_name} ${state.last_name}`.trim(),
    // Staff and Admin both work the back office; Admin also runs the catalog,
    // branches and staff accounts.
    isStaff: (state): boolean => state.role === 'Staff' || state.role === 'Admin',
    isAdmin: (state): boolean => state.role === 'Admin',
    // Staff work their assigned branches; Admin works every branch.
    canAccessBranch: state => (branchId: number): boolean =>
      state.role === 'Admin' || (state.role === 'Staff' && state.branch_ids.includes(branchId)),
  },
  actions: {
    setUser (user: User) {
      this.$patch({ ...user })
    },
  },
})
