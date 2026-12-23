<template>
  <div class="flex min-h-screen print:bg-white" :class="isStaff ? 'bg-(--color-content-bg) md:[--sticky-top:0px]' : 'bg-(--color-customer-bg)'">
    <!-- Customers: soft blurred glows of the brand colours behind the
    page (orange top right, blue left, a touch of yellow), so the white
    cards float on a warm canvas. -->
    <div v-if="!isStaff" class="pointer-events-none fixed inset-0 overflow-hidden print:hidden" aria-hidden="true">
      <span class="absolute -top-48 -right-40 size-[32rem] rounded-full bg-(--color-brand-orange)/30 blur-3xl" />
      <span class="absolute -top-24 left-1/4 size-80 rounded-full bg-(--color-brand-yellow)/20 blur-3xl" />
      <span class="absolute top-40 -left-48 size-[30rem] rounded-full bg-(--color-brand-blue)/12 blur-3xl" />
    </div>
    <!-- Staff on desktop: the sidebar carries the brand and the account, so
    the top bar (empty there) is hidden and sticky table headers stick to
    the window top (`--sticky-top`, global.css). -->
    <!-- Staff, desktop: side menu (customers get top-bar links instead).
    Narrow (13rem) so the tables get the room, and collapsible to a 4rem icon
    strip (names as tooltips, badges as corner counts; remembered per
    browser). Deep indigo gradient with a warm glow from the logo orange,
    grouped links, the current page a white pill whose icon tile turns
    orange. -->
    <aside
      v-if="isStaff"
      class="dark-surface sticky top-0 hidden h-screen shrink-0 flex-col overflow-hidden bg-[linear-gradient(180deg,var(--color-brand-blue)_0%,var(--color-sidebar-bg)_100%)] text-white transition-[width] duration-200 md:flex print:hidden"
      :class="collapsed ? 'w-16' : 'w-52'"
      :data-collapsed="collapsed || undefined"
      data-cy="staff-sidebar"
    >
      <span class="pointer-events-none absolute -top-28 -left-20 size-64 rounded-full bg-(--color-brand-orange)/25 blur-3xl" aria-hidden="true" />
      <span class="pointer-events-none absolute -right-24 bottom-24 size-56 rounded-full bg-(--color-brand-yellow)/10 blur-3xl" aria-hidden="true" />

      <NuxtLink
        :to="homePath"
        class="relative flex h-(--layout-header-height) shrink-0 items-center gap-2.5 border-b border-white/10"
        :class="collapsed ? 'justify-center px-0' : 'px-2.5 py-2'"
        :aria-label="collapsed ? t('layout.appName') : undefined"
      >
        <!-- Brand logo on a white plate (its colours need a light ground):
        the horizontal logo when open, the mark alone when collapsed. -->
        <span v-if="collapsed" class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-sm shadow-black/20">
          <img src="/images/brand/logo-mark.png" alt="" class="h-auto w-full">
        </span>
        <span v-else class="flex size-full items-center justify-center rounded-lg bg-white px-2 shadow-sm shadow-black/20">
          <img src="/images/brand/logo-horizontal.png" :alt="t('layout.appName')" class="h-full max-h-9 w-full object-contain">
        </span>
      </NuxtLink>

      <nav class="relative flex flex-1 flex-col overflow-x-hidden overflow-y-auto px-2.5 py-4" :class="collapsed ? 'gap-2' : 'gap-4'" :aria-label="t('layout.navigationMenu')">
        <div v-for="(group, gi) in navGroups" :key="group.key" class="flex flex-col gap-0.5">
          <!-- Collapsed: a thin rule between groups instead of the name. -->
          <p v-if="!collapsed" class="px-2.5 pb-1 text-xs font-medium tracking-wide whitespace-nowrap text-white/50">{{ group.label }}</p>
          <span v-else-if="gi > 0" class="mx-2 mb-2 border-t border-white/15" aria-hidden="true" />
          <UTooltip
            v-for="item in group.items"
            :key="item.path"
            :text="item.badge ? `${item.label} (${item.badge})` : item.label"
            :disabled="!collapsed"
            :content="{ side: 'right', sideOffset: 10 }"
          >
            <NuxtLink
              :to="item.path"
              class="group relative flex h-10 items-center gap-2.5 rounded-lg px-1.5 text-sm transition-colors"
              :class="isActive(item) ? 'bg-white font-medium text-(--color-brand-blue) shadow-md shadow-black/20' : 'text-white/80 hover:bg-white/10 hover:text-white'"
              :aria-current="isActive(item) ? 'page' : undefined"
              :aria-label="collapsed ? item.label : undefined"
              :data-cy="`nav-${item.key}`"
            >
              <span
                class="flex size-7 shrink-0 items-center justify-center rounded-md transition-colors"
                :class="isActive(item) ? 'bg-(--color-brand-orange) text-white' : 'bg-white/10 group-hover:bg-white/15'"
              >
                <UIcon :name="isActive(item) ? item.activeIcon : item.icon" class="size-4.5" />
              </span>
              <span v-if="!collapsed" class="min-w-0 flex-1 truncate whitespace-nowrap">{{ item.label }}</span>
              <span
                v-if="item.badge"
                class="flex items-center justify-center rounded-full bg-(--color-brand-orange) leading-none font-semibold text-white tabular-nums"
                :class="collapsed ? 'absolute -top-1 right-0.5 h-4 min-w-4 px-1 text-[12px] ring-2 ring-(--color-brand-blue)' : 'h-5 min-w-5 px-1.5 text-[12px]'"
                :aria-label="item.badgeLabel"
                :data-cy="`nav-${item.key}-badge`"
              >{{ item.badge > 99 ? '99+' : item.badge }}</span>
            </NuxtLink>
          </UTooltip>
        </div>
      </nav>

      <div class="relative flex flex-col gap-1.5 p-2.5">
        <UTooltip :text="t('layout.expandMenu')" :disabled="!collapsed" :content="{ side: 'right', sideOffset: 10 }">
          <button
            type="button"
            class="flex h-8 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-xs whitespace-nowrap text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            :class="{ 'justify-center px-0': collapsed }"
            :aria-label="collapsed ? t('layout.expandMenu') : undefined"
            :aria-expanded="!collapsed"
            data-cy="sidebar-toggle"
            @click="toggleSidebar"
          >
            <UIcon :name="collapsed ? 'material-symbols:left-panel-open-outline' : 'material-symbols:left-panel-close-outline'" class="size-4.5 shrink-0" />
            <span v-if="!collapsed">{{ t('layout.collapseMenu') }}</span>
          </button>
        </UTooltip>
        <div
          class="flex items-center gap-1 rounded-xl bg-white/8 p-1 ring-1 ring-white/10 ring-inset"
          :class="{ 'flex-col': collapsed }"
        >
          <UTooltip :text="`${userDisplayName} · ${email}`" :content="{ side: 'right', sideOffset: 10 }">
            <NuxtLink
              to="/account"
              class="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1.5 transition-colors"
              :class="isActive(profileItem) ? 'bg-white/15' : 'hover:bg-white/10'"
              :aria-label="collapsed ? t('layout.nav.profile') : undefined"
              data-cy="sidebar-profile"
            >
              <UAvatar :text="userInitials" size="sm" class="shrink-0 bg-(--color-brand-yellow) font-medium text-(--color-brand-ink)" />
              <span v-if="!collapsed" class="min-w-0">
                <span class="block truncate text-[14px] leading-tight">{{ userDisplayName }}</span>
                <span class="mt-0.5 inline-block rounded-full bg-(--color-brand-yellow) px-2 py-0.5 text-xs leading-none font-medium whitespace-nowrap text-(--color-brand-ink)" data-cy="role-badge">{{ t(`global.roles.${role}`) }}</span>
              </span>
              <span v-else class="sr-only" data-cy="role-badge">{{ t(`global.roles.${role}`) }}</span>
            </NuxtLink>
          </UTooltip>
          <UTooltip :text="t('layout.logout')" :content="{ side: collapsed ? 'right' : 'top', sideOffset: 10 }">
            <button
              type="button"
              class="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              :aria-label="t('layout.logout')"
              data-cy="sidebar-logout"
              @click="logout()"
            >
              <UIcon name="material-symbols:logout" class="size-4.5" />
            </button>
          </UTooltip>
        </div>
      </div>
    </aside>

    <div class="relative flex min-w-0 flex-1 flex-col">
    <header
      class="sticky top-0 z-30 print:hidden"
      :class="isStaff ? 'bg-white shadow-[0_1px_0_0_var(--color-light-gray-2)] md:hidden' : 'bg-white/95 shadow-[0_1px_0_0_rgb(46_49_146/0.12),0_8px_24px_-16px_rgb(46_49_146/0.35)] backdrop-blur-xl'"
    >
      <div class="mx-auto flex h-(--layout-header-height) items-center gap-3 px-4 md:gap-6 md:px-5" :class="contentWidth">
        <NuxtLink :to="homePath" class="flex shrink-0 items-center gap-2" :class="{ 'md:hidden': isStaff }" data-cy="nav-home">
          <img src="/images/brand/logo-horizontal.png" :alt="t('layout.appName')" class="h-9 w-auto">
        </NuxtLink>

        <nav v-if="!isStaff" class="hidden items-center gap-1 md:flex" :aria-label="t('layout.navigationMenu')">
          <NuxtLink
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            class="flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors"
            :class="isActive(item) ? 'bg-(--color-brand-ink) text-white shadow-md shadow-(--color-brand-blue)/25' : 'text-(--color-brand-ink) hover:bg-(--color-primary-50)'"
            :data-cy="`nav-${item.key}`"
          >
            <UIcon :name="isActive(item) ? item.activeIcon : item.icon" class="size-4.5" />
            {{ item.label }}
          </NuxtLink>
        </nav>

        <div class="ml-auto flex items-center gap-3">
          <LayoutNotificationBell v-if="!isStaff" />

          <button
            v-if="!isStaff"
            type="button"
            class="relative flex size-10 cursor-pointer items-center justify-center rounded-full bg-white text-(--color-brand-blue) before:absolute before:-inset-0.5 shadow-soft ring-1 ring-(--color-brand-blue)/30 transition-colors hover:bg-(--color-primary-50)"
            :aria-label="t('layout.openCart', { count: cartStore.lineCount })"
            data-cy="header-cart"
            @click="() => { cartStore.drawerOpen = true }"
          >
            <UIcon name="material-symbols:shopping-cart-outline" class="size-6" />
            <span
              v-if="cartStore.lineCount > 0"
              class="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--color-brand-orange) px-1.5 text-[12px] leading-none font-medium text-(--color-brand-ink) tabular-nums ring-2 ring-white"
              aria-hidden="true"
              data-cy="header-cart-count"
            >{{ cartStore.lineCount > 99 ? '99+' : cartStore.lineCount }}</span>
          </button>

          <UDropdownMenu v-if="!isStaff" :items="userMenu" :content="{ align: 'end' }">
            <UButton variant="ghost" color="neutral" class="hidden rounded-lg md:inline-flex" :aria-label="t('layout.userMenu')" data-cy="header-user">
              <UAvatar :text="userInitials" size="sm" class="bg-(--color-primary-bg)" :ui="{ fallback: 'text-(--color-brand-ink)' }" />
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

    <main class="mx-auto w-full flex-1 px-4 py-5 md:px-5 md:pb-8 print:p-0" :class="[contentWidth, showTabBar ? (isStaff ? 'pb-24' : 'pb-32') : 'pb-8']">
      <slot />
    </main>

    <!-- Mobile bottom tab bar (hidden on full-screen flows like checkout). -->
    <!-- Staff: a plain bar along the bottom. Customers: a floating frosted
    pill, the current tab a deep-indigo pill inside it. -->
    <!-- Customers: a soft fade under the floating bar, so cards slide behind it
    instead of colliding with its edge. -->
    <div
      v-if="showTabBar && !isStaff"
      class="pointer-events-none fixed inset-x-0 bottom-0 z-5 h-28 bg-linear-to-t from-(--color-customer-bg) from-30% to-transparent md:hidden print:hidden"
      aria-hidden="true"
    />
    <nav
      v-if="showTabBar"
      class="fixed z-20 flex md:hidden"
      :class="isStaff
        ? 'inset-x-0 bottom-0 border-t border-(--color-light-gray-2) bg-white pb-[env(safe-area-inset-bottom)]'
        : 'inset-x-4 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] gap-1 rounded-full bg-white p-1.5 shadow-[0_8px_24px_-4px_rgb(46_49_146/0.35),0_2px_6px_rgb(27_34_51/0.12)] ring-1 ring-(--color-brand-blue)/15'"
      :aria-label="t('layout.navigationMenu')"
    >
      <NuxtLink
        v-for="item in tabItems"
        :key="item.path"
        :to="item.path"
        class="flex min-w-0 flex-1 flex-col items-center gap-1 text-center leading-tight font-medium transition-colors"
        :class="isStaff
          ? ['px-2 pt-2.5 pb-2 text-[12px]', isActive(item) ? 'text-(--color-primary)' : 'text-(--color-gray)']
          : ['min-h-16 justify-center rounded-full px-2 py-2 text-sm', isActive(item) ? 'bg-linear-to-r from-(--color-brand-ink) to-(--color-brand-blue) text-white shadow-md shadow-(--color-brand-blue)/30' : 'text-(--color-dark-gray) hover:text-(--color-primary)']"
        :aria-current="isActive(item) ? 'page' : undefined"
        :data-cy="`tab-${item.key}`"
      >
        <span class="relative">
          <UIcon :name="isActive(item) ? item.activeIcon : item.icon" :class="isStaff ? 'size-6' : 'size-7'" />
          <span
            v-if="item.badge"
            class="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-(--color-brand-orange) px-1 text-[12px] leading-none text-white tabular-nums ring-2 ring-white"
            aria-hidden="true"
          >{{ item.badge > 99 ? '99+' : item.badge }}</span>
        </span>
        <span class="max-w-full truncate">{{ item.shortLabel ?? item.label }}</span>
      </NuxtLink>
    </nav>

    </div>

    <ShopCartSlideover v-if="!isStaff" />
    <DemoBar />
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
  // The phone tab bar has ~70px per tab: a short name where the full one does not fit.
  shortLabel?: string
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
const { collapsed, toggle: toggleSidebar } = useSidebarCollapsed()
const userStore = useUserStore()
const branchStore = useBranchStore()
const cartStore = useCartStore()
const alertsStore = useAlertsStore()
const { info } = useNotify()
const { first_name, last_name, email, role, isStaff, isAdmin } = storeToRefs(userStore)

const userDisplayName = computed(() => `${first_name.value} ${last_name.value}`.trim() || t('layout.user.defaultName'))
const userInitials = computed(() => nameInitials(first_name.value, last_name.value))

const homePath = computed(() => (isStaff.value ? '/orders' : '/shop'))

const ordersToApprove = computed(() => (isAdmin.value ? alertsStore.pendingApproval : 0))
const ordersItem = computed<NavItem>(() => ({
  key: 'orders',
  icon: 'material-symbols:receipt-long-outline',
  activeIcon: 'material-symbols:receipt-long',
  label: isStaff.value ? t('layout.nav.manageOrders') : t('layout.nav.myOrders'),
  // The phone tab has room for one short word, not "คำสั่งซื้อของฉัน".
  shortLabel: isStaff.value ? undefined : t('layout.navShort.myOrders'),
  path: '/orders',
  // Slips to check, plus (Admin only) special orders waiting for a decision.
  badge: isStaff.value ? alertsStore.pendingReview + ordersToApprove.value : 0,
  badgeLabel: t('layout.badges.ordersToDo', { count: alertsStore.pendingReview + ordersToApprove.value }),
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
  shortLabel: t('layout.navShort.items'),
  path: '/items',
  badge: alertsStore.stockAttention,
  badgeTone: 'warn',
  badgeLabel: t('layout.badges.stock', { out: alertsStore.stock.out, low: alertsStore.stock.low }),
}))
// Staff: slips waiting for a check, same count as the orders badge.
const paymentsItem = computed<NavItem>(() => ({
  key: 'payments',
  icon: 'material-symbols:payments-outline',
  activeIcon: 'material-symbols:payments',
  label: t('layout.nav.payments'),
  shortLabel: t('layout.navShort.payments'),
  path: '/payments',
  badge: alertsStore.pendingReview,
  badgeLabel: t('layout.badges.pendingReview', { count: alertsStore.pendingReview }),
}))
const tripsItem = computed<NavItem>(() => ({
  key: 'trips',
  icon: 'material-symbols:local-shipping-outline',
  activeIcon: 'material-symbols:local-shipping',
  label: t('layout.nav.trips'),
  path: '/trips',
}))
const vehiclesItem = computed<NavItem>(() => ({
  key: 'vehicles',
  icon: 'material-symbols:airport-shuttle-outline',
  activeIcon: 'material-symbols:airport-shuttle',
  label: t('layout.nav.vehicles'),
  path: '/vehicles',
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
  also: ['/home', '/checkout'],
}))

// Desktop header links; the profile lives in the avatar menu there.
// Branches and staff accounts are the Admin's; Staff's dashboard covers
// their branches.
const navItems = computed(() => {
  if (!isStaff.value) return [homeItem.value, ordersItem.value]
  return isAdmin.value
    ? [dashboardItem.value, ordersItem.value, paymentsItem.value, itemsItem.value, customersItem.value, tripsItem.value, branchesItem.value, vehiclesItem.value, staffItem.value]
    : [ordersItem.value, paymentsItem.value, dashboardItem.value, itemsItem.value, customersItem.value, tripsItem.value]
})
// Sidebar sections (desktop). The flat `navItems` order still drives the
// mobile tab bar.
const navGroups = computed(() => isAdmin.value
  ? [
      { key: 'overview', label: t('layout.navGroups.overview'), items: [dashboardItem.value] },
      { key: 'sales', label: t('layout.navGroups.sales'), items: [ordersItem.value, paymentsItem.value, customersItem.value, itemsItem.value, tripsItem.value] },
      { key: 'settings', label: t('layout.navGroups.settings'), items: [branchesItem.value, vehiclesItem.value, staffItem.value] },
    ]
  : [
      { key: 'work', label: t('layout.navGroups.work'), items: [ordersItem.value, paymentsItem.value, itemsItem.value, customersItem.value, tripsItem.value] },
      { key: 'overview', label: t('layout.navGroups.overview'), items: [dashboardItem.value] },
    ])
// Staff screens are mostly wide tables: give them the room the narrow
// sidebar frees; the shop keeps its reading width.
const contentWidth = computed(() => (isStaff.value ? 'max-w-[100rem]' : 'max-w-7xl'))
// Mobile tab bar: at most four sections plus Profile (Staff reach Customers,
// Admin also Branches and Staff accounts, from the profile page on a phone).
const tabItems = computed(() => [...navItems.value.slice(0, 4), profileItem.value])

const showTabBar = computed(() => !route.meta.hideTabBar)
const branchBarOpen = useState('branch-bar-open', () => false)

const userMenu = computed<DropdownMenuItem[][]>(() => [
  [{ label: userDisplayName.value, description: email.value, type: 'label' }],
  [
    { label: t('layout.nav.profile'), icon: 'material-symbols:person-outline', onSelect: () => navigateTo('/account') },
    { label: t('layout.changePassword'), icon: 'material-symbols:lock-reset', onSelect: () => navigateTo('/account/change-password') },
  ],
  ...(userStore.isStaff
    ? [[
        { label: t('layout.nav.help'), icon: 'material-symbols:help-outline', onSelect: () => navigateTo('/help') },
        { label: t('layout.nav.roadmap'), icon: 'material-symbols:route', onSelect: () => navigateTo('/roadmap') },
      ]]
    : []),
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
      if (arrived.orders > 0) info(t('layout.badges.newOrders', { count: arrived.orders }))
      // Only an Admin can decide a special order, so only they are told.
      if (isAdmin.value && arrived.approvals > 0) info(t('layout.badges.newApprovals', { count: arrived.approvals }))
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
