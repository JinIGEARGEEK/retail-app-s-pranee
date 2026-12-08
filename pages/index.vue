<template>
  <div class="flex flex-col gap-5">
    <!-- Greeting + what this page is for -->
    <div>
      <p v-if="userStore.first_name" class="text-sm text-(--color-gray)" data-cy="home-greeting">{{ t('branches.home.greeting', { name: userStore.first_name }) }}</p>
      <h2 class="text-xl font-medium">{{ t('branches.heading') }}</h2>
      <p class="text-sm text-(--color-gray)">{{ t('branches.description') }}</p>
    </div>

    <!-- Returning customer: pick up where they left off -->
    <div v-if="!loading && !loadFailed && (resumeBranch || activeOrder)" class="grid gap-3" :class="resumeBranch && activeOrder ? 'md:grid-cols-2' : ''">
      <button
        v-if="resumeBranch"
        type="button"
        class="flex min-w-0 cursor-pointer items-center gap-3 rounded-xl bg-(--color-primary) px-4 py-3.5 text-left text-white transition-opacity hover:opacity-90"
        data-cy="home-resume"
        @click="choose(resumeBranch)"
      >
        <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15">
          <UIcon :name="cartStore.count ? 'material-symbols:shopping-cart-outline' : 'material-symbols:storefront-outline'" class="size-5" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="font-medium">{{ t('branches.continue') }}</p>
          <p class="truncate text-sm text-white/85">
            {{ resumeBranch.name }}<template v-if="cartStore.count"> · {{ t('branches.home.cart', { count: cartStore.count, total: currency(cartStore.total) }) }}</template>
          </p>
        </div>
        <UIcon name="material-symbols:arrow-forward" class="size-5 shrink-0" aria-hidden="true" />
      </button>

      <NuxtLink
        v-if="activeOrder"
        :to="`/orders/${activeOrder.id}`"
        class="flex min-w-0 items-center gap-3 rounded-xl bg-white px-4 py-3.5 ring ring-(--color-card-border) transition-shadow hover:ring-(--color-primary)"
        data-cy="home-active-order"
      >
        <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
          <UIcon name="material-symbols:receipt-long-outline" class="size-5 text-(--color-primary)" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span class="font-medium">{{ t('branches.home.activeOrder', { number: activeOrder.number }) }}</span>
            <OrderStatusBadge :status="activeOrder.status" size="sm" />
          </p>
          <p class="truncate text-xs text-(--color-gray)">
            {{ activeOrder.branch_name }} · {{ currency(activeOrder.total) }}
          </p>
          <p v-if="activeCount > 1" class="truncate text-xs text-(--color-gray)">{{ t('branches.home.moreActive', { count: activeCount - 1 }) }}</p>
        </div>
        <span class="flex shrink-0 items-center gap-1 text-sm text-(--color-primary)">
          <span class="hidden sm:inline">{{ t('branches.home.track') }}</span>
          <UIcon name="material-symbols:chevron-right" class="size-4" aria-hidden="true" />
        </span>
      </NuxtLink>
    </div>

    <div v-if="loading" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 3" :key="n" class="h-56 rounded-xl" />
    </div>

    <UAlert
      v-else-if="loadFailed"
      color="error"
      variant="subtle"
      icon="material-symbols:error-outline"
      :title="t('global.genericError')"
      :actions="[{ label: t('global.retry'), color: 'error', variant: 'outline', onClick: load }]"
    />

    <template v-else>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <!-- The whole card picks the branch; call/map/hours are separate controls. -->
        <article
          v-for="branch in sortedBranches"
          :key="branch.id"
          class="group relative flex cursor-pointer flex-col gap-3 rounded-xl bg-white p-4 ring transition-shadow hover:shadow-md sm:p-5"
          :class="branch.id === branchStore.selectedId ? 'ring-2 ring-(--color-primary)' : 'ring-(--color-card-border) hover:ring-(--color-primary)'"
          :data-cy="`branch-card-${branch.id}`"
          @click="choose(branch)"
        >
          <div class="flex items-start gap-3">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
              <UIcon name="material-symbols:storefront-outline" class="size-5 text-(--color-primary)" aria-hidden="true" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 class="font-medium">{{ branch.name }}</h3>
                <UBadge v-if="branch.id === branchStore.selectedId" color="secondary" variant="subtle" size="sm">
                  {{ t('branches.home.yourBranch') }}
                </UBadge>
              </div>
              <span
                class="mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs"
                :class="OPEN_PILL[openStateAt(branch.opening_hours).state]"
                :data-cy="`branch-open-${branch.id}`"
              >
                <span class="size-2 rounded-full" :class="OPEN_DOT[openStateAt(branch.opening_hours).state]" aria-hidden="true" />
                {{ openStateText(branch.opening_hours) }}
              </span>
            </div>
          </div>

          <ul class="space-y-1.5 text-sm text-(--color-dark-gray)">
            <li class="flex gap-2">
              <UIcon name="material-symbols:location-on-outline" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span class="line-clamp-2">{{ branch.address }}</span>
            </li>
            <li class="flex gap-2">
              <UIcon name="material-symbols:schedule-outline" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div class="min-w-0">
                <span>{{ t('branches.home.today', { hours: todayHours(branch) }) }}</span>
                <button
                  v-if="branch.opening_hours?.length"
                  type="button"
                  class="ml-1.5 cursor-pointer text-(--color-primary) hover:underline"
                  :aria-expanded="expanded.has(branch.id)"
                  :data-cy="`branch-hours-toggle-${branch.id}`"
                  @click.stop="toggleHours(branch.id)"
                >
                  {{ expanded.has(branch.id) ? t('branches.home.hideHours') : t('branches.home.allHours') }}
                </button>
                <span v-if="expanded.has(branch.id)" class="mt-1 block text-xs text-(--color-gray)" :data-cy="`branch-hours-${branch.id}`">
                  <span v-for="line in summaryLines(branch.opening_hours)" :key="line" class="block">{{ line }}</span>
                </span>
              </div>
            </li>
            <li class="flex gap-2" :data-cy="`branch-delivery-${branch.id}`">
              <UIcon :name="branch.delivery?.enabled ? 'material-symbols:local-shipping-outline' : 'material-symbols:storefront-outline'" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {{ deliveryText(branch) }}
            </li>
          </ul>

          <div class="mt-auto flex flex-col gap-2 pt-1">
            <div class="flex gap-2">
              <UButton
                :to="`tel:${branch.tel.replace(/[^\d+]/g, '')}`"
                color="primary"
                variant="soft"
                size="sm"
                class="flex-1 justify-center rounded-lg"
                icon="material-symbols:call-outline"
                :label="branch.tel"
                :aria-label="t('branches.home.call', { name: branch.name })"
                :data-cy="`branch-call-${branch.id}`"
                @click.stop
              />
              <UButton
                v-if="branch.map_url"
                :to="branch.map_url"
                target="_blank"
                color="primary"
                variant="soft"
                size="sm"
                class="rounded-lg"
                icon="material-symbols:map-outline"
                :label="t('branches.manage.map')"
                :data-cy="`branch-map-${branch.id}`"
                @click.stop
              />
            </div>
            <ButtonPrimary
              block
              trailing-icon="material-symbols:arrow-forward"
              :label="branch.id === branchStore.selectedId ? t('branches.continue') : t('branches.select')"
              :loading-auto="false"
              :data-cy="`branch-select-${branch.id}`"
              @click.stop="choose(branch)"
            />
          </div>
        </article>
      </div>

      <p class="flex items-start gap-2 text-sm text-(--color-dark-gray)" data-cy="home-anytime">
        <UIcon name="material-symbols:info-outline" class="mt-0.5 size-4 shrink-0 text-(--color-primary)" aria-hidden="true" />
        {{ t('branches.home.anytime') }}
      </p>

      <!-- First visit: how ordering works, in three steps. -->
      <section v-if="ordersChecked && !hasOrders" class="rounded-xl bg-white p-4 ring ring-(--color-card-border) sm:p-5" data-cy="home-steps">
        <h3 class="mb-3 font-medium">{{ t('branches.home.stepsTitle') }}</h3>
        <ol class="grid gap-3 sm:grid-cols-3">
          <li v-for="(step, i) in STEPS" :key="step.key" class="flex items-start gap-3">
            <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg) text-sm text-(--color-primary) tabular-nums">{{ i + 1 }}</span>
            <div class="min-w-0">
              <p class="flex items-center gap-1.5 text-sm font-medium">
                <UIcon :name="step.icon" class="size-4 text-(--color-primary)" aria-hidden="true" />
                {{ t(`branches.home.steps.${step.key}.title`) }}
              </p>
              <p class="text-xs text-(--color-gray)">{{ t(`branches.home.steps.${step.key}.body`) }}</p>
            </div>
          </li>
        </ol>
      </section>
    </template>

    <ConfirmDeleteModal
      v-model:open="confirmOpen"
      :title="t('branches.switchTitle')"
      :body="t('branches.switchBody', { count: cartCount })"
      :confirm-label="t('branches.switchConfirm')"
      confirm-color="primary"
      @confirm="confirmSwitch"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { isoWeekday, openStateAt } from '~/composables/utils/useOpeningHours'
import { TERMINAL_ORDER_STATUSES } from '~/composables/utils/useOrderStatus'

// Step 1 of ordering: pick the branch to order from. Prices, stock and the
// account to transfer to all come from the branch. Returning customers get
// a shortcut back to their branch/cart and to an order still in progress;
// first-time customers get a three-step "how it works".
const { t } = useI18n()
const { summaryLines, openStateText, hoursText } = useOpeningHours()
const { currency } = useFormatter()

useHead({ title: t('branches.pageTitle') })

const userStore = useUserStore()
const branchStore = useBranchStore()
const cartStore = useCartStore()
const ordersStore = useOrdersStore()
const { choose, confirmOpen, confirmSwitch, cartCount } = useBranchSwitch(() => navigateTo('/shop'))

const OPEN_DOT = { open: 'bg-(--color-success-toast)', break: 'bg-(--color-brand-yellow)', closed: 'bg-(--color-gray)' }
const OPEN_PILL = {
  open: 'bg-(--color-success-bg) text-(--color-success-text)',
  break: 'bg-(--color-warning-bg) text-(--color-black)',
  closed: 'bg-(--color-light-gray-1) text-(--color-dark-gray)',
}

const STEPS = [
  { key: 'branch', icon: 'material-symbols:storefront-outline' },
  { key: 'items', icon: 'material-symbols:shopping-cart-outline' },
  { key: 'pay', icon: 'material-symbols:qr-code-2' },
] as const

const deliveryText = (branch: Branch) => {
  const d = branch.delivery
  if (!d?.enabled) return t('branches.delivery.none')
  if (d.fee === 0) return t('branches.delivery.free')
  return d.free_over != null
    ? t('branches.delivery.feeFreeOver', { fee: currency(d.fee), over: currency(d.free_over) })
    : t('branches.delivery.fee', { fee: currency(d.fee) })
}

const todayHours = (branch: Branch) => {
  const day = branch.opening_hours?.find(d => d.day === isoWeekday(new Date()))
  return day ? hoursText(day) : '-'
}

const expanded = ref(new Set<number>())
const toggleHours = (id: number) => {
  const next = new Set(expanded.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expanded.value = next
}

// The customer's own branch first.
const sortedBranches = computed(() => [...branchStore.items].sort((a, b) =>
  Number(b.id === branchStore.selectedId) - Number(a.id === branchStore.selectedId)))
const resumeBranch = computed(() => branchStore.selected)

// Orders: the newest one still in progress, and whether they've ever ordered.
const activeOrders = ref<Order[]>([])
const activeOrder = computed(() => activeOrders.value[0] ?? null)
const activeCount = computed(() => activeOrders.value.length)
const hasOrders = ref(false)
const ordersChecked = ref(false)

const loadOrders = async () => {
  try {
    const { items, total } = await ordersStore.fetchList({ per_page: 20, sort: '-created_at' })
    activeOrders.value = items.filter(o => !TERMINAL_ORDER_STATUSES.includes(o.status))
    hasOrders.value = total > 0
  } catch {
    // Optional extras; the branch list still works without them.
  } finally {
    ordersChecked.value = true
  }
}

const loading = ref(true)
const loadFailed = ref(false)

const load = async () => {
  loading.value = true
  loadFailed.value = false
  try {
    await branchStore.fetchAll()
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  load()
  loadOrders()
})
</script>
