<template>
  <div class="flex min-h-screen bg-(--color-content-bg) print:bg-white">
    <!-- Staff, desktop: side menu (customers get top-bar links instead). -->
    <aside
      v-if="isStaff"
      class="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-(--color-brand-blue) text-white md:flex print:hidden"
      data-cy="staff-sidebar"
    >
      <NuxtLink :to="homePath" class="flex h-(--layout-header-height) shrink-0 items-center gap-2 border-b border-white/10 px-5">
        <span class="flex size-8 items-center justify-center rounded-lg bg-white">
          <UIcon name="material-symbols:storefront" class="size-4.5 text-(--color-brand-orange)" />
        </span>
        <span class="text-lg font-medium">{{ t('layout.appName') }}</span>
        <span class="ml-auto rounded bg-(--color-brand-yellow) px-1.5 py-0.5 text-[11px] leading-none font-medium text-(--color-brand-ink)" data-cy="role-badge">{{ t(`global.roles.${role}`) }}</span>
      </NuxtLink>

      <nav class="flex flex-1 flex-col gap-1 overflow-y-auto p-3" :aria-label="t('layout.navigationMenu')">
        <NuxtLink
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors"
          :class="isActive(item) ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/8 hover:text-white'"
          :aria-current="isActive(item) ? 'page' : undefined"
          :data-cy="`nav-${item.key}`"
        >
          <span v-if="isActive(item)" class="absolute inset-y-2 left-0 w-1 rounded-r bg-(--color-brand-yellow)" aria-hidden="true" />
          <UIcon :name="isActive(item) ? item.activeIcon : item.icon" class="size-5" />
          {{ item.label }}
          <span
            v-if="item.badge"
            class="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-medium tabular-nums"
            :class="item.badgeTone === 'warn' ? 'bg-white/20 text-white' : 'bg-(--color-brand-orange) text-white'"
            :aria-label="item.badgeLabel"
            :data-cy="`nav-${item.key}-badge`"
          >{{ item.badge > 99 ? '99+' : item.badge }}</span>
        </NuxtLink>
      </nav>

      <div class="flex flex-col gap-1 border-t border-white/10 p-3">
        <NuxtLink
          to="/account"
          class="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors"
          :class="isActive(profileItem) ? 'bg-white/15' : 'hover:bg-white/8'"
          data-cy="sidebar-profile"
        >
          <UAvatar :text="userInitials" size="sm" class="bg-white/15 text-white" />
          <span class="min-w-0">
            <span class="block truncate text-sm">{{ userDisplayName }}</span>
            <span class="block truncate text-xs text-white/60">{{ email }}</span>
          </span>
        </NuxtLink>
        <button
          type="button"
          class="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/75 transition-colors hover:bg-white/8 hover:text-white"
          data-cy="sidebar-logout"
          @click="logout()"
        >
          <UIcon name="material-symbols:logout" class="size-5" />
          {{ t('layout.logout') }}
        </button>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
    <header class="sticky top-0 z-30 bg-white shadow-[0_1px_0_0_var(--color-light-gray-2)] print:hidden">
      <div class="mx-auto flex h-(--layout-header-height) max-w-7xl items-center gap-3 px-4 md:gap-6 md:px-5">
        <NuxtLink :to="homePath" class="flex shrink-0 items-center gap-2" :class="{ 'md:hidden': isStaff }" data-cy="nav-home">
          <span class="flex size-8 items-center justify-center rounded-lg bg-(--color-brand-blue)">
            <UIcon name="material-symbols:storefront" class="size-4.5 text-(--color-brand-orange)" />
          </span>
          <span class="text-lg font-medium text-(--color-brand-blue)">{{ t('layout.appName') }}</span>
        </NuxtLink>

        <nav v-if="!isStaff" class="hidden items-center gap-1 md:flex" :aria-label="t('layout.navigationMenu')">
          <NuxtLink
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            class="flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition-colors"
            :class="isActive(item) ? 'bg-(--color-primary-bg) text-(--color-primary)' : 'text-(--color-dark-gray) hover:bg-(--color-light-gray-1)'"
            :data-cy="`nav-${item.key}`"
          >
            <UIcon :name="isActive(item) ? item.activeIcon : item.icon" class="size-4.5" />
            {{ item.label }}
          </NuxtLink>
        </nav>

        <div class="ml-auto flex items-center gap-2">
          <LayoutNotificationBell v-if="!isStaff" />

          <button
            v-if="!isStaff"
            type="button"
            class="relative flex size-10 cursor-pointer items-center justify-center rounded-lg bg-(--color-light-gray-1) text-(--color-black) transition-colors hover:bg-(--color-primary-bg)"
            :aria-label="t('layout.openCart', { count: cartStore.count })"
            data-cy="header-cart"
            @click="() => { cartStore.drawerOpen = true }"
          >
            <UIcon name="material-symbols:shopping-cart-outline" class="size-5" />
            <span
              v-if="cartStore.count > 0"
              class="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--color-brand-orange) px-1.5 text-[11px] leading-none font-medium text-(--color-brand-ink) tabular-nums ring-2 ring-white"
              aria-hidden="true"
              data-cy="header-cart-count"
            >{{ cartStore.count > 99 ? '99+' : cartStore.count }}</span>
          </button>

          <LayoutLangMenu />

          <UDropdownMenu v-if="!isStaff" :items="userMenu" :content="{ align: 'end' }">
            <UButton variant="ghost" color="neutral" class="hidden rounded-lg md:inline-flex" :aria-label="t('layout.userMenu')" data-cy="header-user">
              <UAvatar :text="userInitials" size="sm" class="bg-(--color-primary-bg) text-(--color-primary)" />
              <span class="hidden max-w-32 truncate text-sm lg:inline">{{ userDisplayName }}</span>
            </UButton>
          </UDropdownMenu>
        </div>
      </div>

      <LayoutBranchBar v-if="!isStaff && route.meta.branchBar" />
    </header>

    <!-- Dims the page under the open branch list (the header stays above). -->
    <Transition enter-active-class="transition-opacity duration-150" enter-from-class="opacity-0" leave-active-class="transition-opacity duration-100" leave-to-class="opacity-0">
      <div v-if="branchBarOpen" class="fixed inset-0 z-20 bg-black/50" aria-hidden="true" data-cy="branch-bar-overlay" @click="branchBarOpen = false" />
    </Transition>

    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-5 md:pb-8 print:p-0" :class="showTabBar ? 'pb-24' : 'pb-8'">
      <slot />
    </main>

    <!-- Mobile bottom tab bar (hidden on full-screen flows like checkout). -->
    <nav
      v-if="showTabBar"
      class="fixed inset-x-0 bottom-0 z-20 flex border-t border-(--color-light-gray-2) bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      :aria-label="t('layout.navigationMenu')"
    >
      <NuxtLink
        v-for="item in tabItems"
        :key="item.path"
        :to="item.path"
        class="flex flex-1 flex-col items-center gap-1 px-2 pt-2.5 pb-2 text-xs transition-colors"
        :class="isActive(item) ? 'text-(--color-primary)' : 'text-(--color-gray)'"
        :aria-current="isActive(item) ? 'page' : undefined"
        :data-cy="`tab-${item.key}`"
      >
        <span class="relative">
          <UIcon :name="isActive(item) ? item.activeIcon : item.icon" class="size-6" />
          <span
            v-if="item.badge"
            class="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-(--color-brand-orange) px-1 text-[10px] leading-none text-white tabular-nums ring-2 ring-white"
            aria-hidden="true"
          >{{ item.badge > 99 ? '99+' : item.badge }}</span>
        </span>
        {{ item.label }}
      </NuxtLink>
    </nav>

    </div>

    <ShopCartSlideover v-if="!isStaff" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DropdownMenuItem } from '@nuxt/ui'

interface NavItem {
  key: string
  icon: string
  activeIcon: string
  label: string
  path: string
  // Extra paths that light up this item (e.g. Home covers the branch picker).
  also?: string[]
  badge?: number
  badgeTone?: 'alert' | 'warn'
  badgeLabel?: string
}

const { t } = useI18n()
const route = useRoute()
const { logout } = useAuth()
const userStore = useUserStore()
const branchStore = useBranchStore()
const cartStore = useCartStore()
const alertsStore = useAlertsStore()
const { info } = useNotify()
const { first_name, last_name, email, role, isStaff, isAdmin } = storeToRefs(userStore)

const userDisplayName = computed(() => `${first_name.value} ${last_name.value}`.trim() || t('layout.user.defaultName'))
const userInitials = computed(() => nameInitials(first_name.value, last_name.value))

const homePath = computed(() => (isStaff.value ? '/orders' : '/shop'))

const ordersItem = computed<NavItem>(() => ({
  key: 'orders',
  icon: 'material-symbols:receipt-long-outline',
  activeIcon: 'material-symbols:receipt-long',
  label: isStaff.value ? t('layout.nav.manageOrders') : t('layout.nav.myOrders'),
  path: '/orders',
  badge: isStaff.value ? alertsStore.pendingReview : 0,
  badgeLabel: t('layout.badges.pendingReview', { count: alertsStore.pendingReview }),
}))
const profileItem = computed<NavItem>(() => ({
  key: 'profile',
  icon: 'material-symbols:person-outline',
  activeIcon: 'material-symbols:person',
  label: t('layout.nav.profile'),
  path: '/account',
}))
const itemsItem = computed<NavItem>(() => ({
  key: 'items',
  icon: 'material-symbols:inventory-2-outline',
  activeIcon: 'material-symbols:inventory-2',
  label: t('layout.nav.items'),
  path: '/items',
  badge: alertsStore.stockAttention,
  badgeTone: 'warn',
  badgeLabel: t('layout.badges.stock', { out: alertsStore.stock.out, low: alertsStore.stock.low }),
}))
const dashboardItem = computed<NavItem>(() => ({
  key: 'dashboard',
  icon: 'material-symbols:monitoring',
  activeIcon: 'material-symbols:monitoring',
  label: t('layout.nav.dashboard'),
  path: '/dashboard',
}))
const customersItem = computed<NavItem>(() => ({
  key: 'customers',
  icon: 'material-symbols:group-outline',
  activeIcon: 'material-symbols:group',
  label: t('layout.nav.customers'),
  path: '/customers',
}))
const staffItem = computed<NavItem>(() => ({
  key: 'staff',
  icon: 'material-symbols:badge-outline',
  activeIcon: 'material-symbols:badge',
  label: t('layout.nav.staff'),
  path: '/staff',
}))
const branchesItem = computed<NavItem>(() => ({
  key: 'branches',
  icon: 'material-symbols:store-outline',
  activeIcon: 'material-symbols:store',
  label: t('layout.nav.branches'),
  path: '/branches',
}))
const homeItem = computed<NavItem>(() => ({
  key: 'shop',
  icon: 'material-symbols:home-outline',
  activeIcon: 'material-symbols:home',
  label: t('layout.nav.home'),
  path: '/shop',
  also: ['/', '/checkout'],
}))

// Desktop header links; the profile lives in the avatar menu there.
// Branches and staff accounts are the Admin's; Staff's dashboard covers
// their branches.
const navItems = computed(() => {
  if (!isStaff.value) return [homeItem.value, ordersItem.value]
  return isAdmin.value
    ? [dashboardItem.value, ordersItem.value, itemsItem.value, customersItem.value, branchesItem.value, staffItem.value]
    : [ordersItem.value, dashboardItem.value, itemsItem.value, customersItem.value]
})
// Mobile tab bar: at most four sections plus Profile (Admin reaches
// Branches and Staff accounts from the profile page on a phone).
const tabItems = computed(() => [...navItems.value.slice(0, 4), profileItem.value])

const showTabBar = computed(() => !route.meta.hideTabBar)
const branchBarOpen = useState('branch-bar-open', () => false)

const userMenu = computed<DropdownMenuItem[][]>(() => [
  [{ label: userDisplayName.value, description: email.value, type: 'label' }],
  [
    { label: t('layout.nav.profile'), icon: 'material-symbols:person-outline', onSelect: () => navigateTo('/account') },
    { label: t('layout.changePassword'), icon: 'material-symbols:lock-reset', onSelect: () => navigateTo('/account/change-password') },
  ],
  [{ label: t('layout.logout'), icon: 'material-symbols:logout', color: 'error', onSelect: () => logout() }],
])

const matches = (path: string, prefix: string) => (prefix === '/' ? path === '/' : path === prefix || path.startsWith(`${prefix}/`))
const isActive = (item: NavItem) => [item.path, ...(item.also ?? [])].some(p => matches(route.path, p))

// Badges: staff see orders waiting and stock running low; customers see
// unread updates. Polled while the tab is visible; a new order pops a toast.
const POLL_MS = 30_000
const refreshAlerts = async () => {
  if (!userStore.id || document.visibilityState === 'hidden') return
  try {
    if (isStaff.value) {
      const arrived = await alertsStore.refreshStaff()
      if (arrived > 0) info(t('layout.badges.newOrders', { count: arrived }))
    } else {
      await alertsStore.fetchNotifications()
    }
  } catch {
    // A missed poll is retried on the next tick.
  }
}
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  // The branch bar and cart slideover need the branch names.
  if (!isStaff.value) branchStore.ensureLoaded().catch(() => {})
  refreshAlerts()
  timer = setInterval(refreshAlerts, POLL_MS)
  document.addEventListener('visibilitychange', refreshAlerts)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', refreshAlerts)
})
// Signing in as someone else without a reload.
watch(() => userStore.id, () => refreshAlerts())
</script>
