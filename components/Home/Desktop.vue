<template>
  <div class="flex flex-col gap-6">
    <!-- Welcome banner: greeting and where they are in the three ordering
    steps on the left, their cart (or what to do first) on the right. -->
    <section
      class="grid grid-cols-[minmax(0,1fr)_24rem] gap-8 overflow-hidden rounded-3xl bg-(--color-brand-ink) bg-[radial-gradient(90%_140%_at_100%_0%,rgb(240_127_60/0.65),rgb(46_49_146/0.55)_45%,transparent_75%)] p-8 text-white shadow-xl shadow-(--color-brand-blue)/25"
      data-cy="home-hero"
    >
      <div class="flex min-w-0 flex-col justify-center gap-6">
        <div>
          <p class="text-sm text-white/70" data-cy="home-greeting">
            {{ userStore.first_name ? t('branches.home.greeting', { name: userStore.first_name }) : t('branches.heading') }}
          </p>
          <h2 class="mt-1 text-xl leading-snug font-medium">{{ t('branches.home.desktop.headline') }}</h2>
          <p class="mt-2 max-w-xl text-sm text-white/75" data-cy="home-anytime">{{ t('branches.home.anytime') }}</p>
        </div>

        <ol class="grid grid-cols-3 gap-3" data-cy="home-steps">
          <li
            v-for="(step, i) in STEPS"
            :key="step"
            class="flex items-start gap-3 rounded-2xl p-3"
            :class="i === currentStep ? 'bg-white/12 ring-1 ring-white/25' : ''"
          >
            <span
              class="flex size-8 shrink-0 items-center justify-center rounded-full text-sm tabular-nums"
              :class="i < currentStep ? 'bg-white text-(--color-brand-ink)' : i === currentStep ? 'bg-(--color-brand-orange) text-(--color-brand-ink)' : 'bg-white/15 text-white/80'"
            >{{ i + 1 }}</span>
            <div class="min-w-0">
              <p class="text-sm font-medium" :class="i > currentStep ? 'text-white/75' : ''">{{ t(`branches.home.steps.${step}.title`) }}</p>
              <p class="text-xs text-white/65">{{ t(`branches.home.steps.${step}.body`) }}</p>
            </div>
          </li>
        </ol>
      </div>

      <!-- Cart panel -->
      <div class="flex flex-col rounded-2xl bg-white/10 p-5 ring-1 ring-white/15 backdrop-blur" data-cy="home-cart-panel">
        <template v-if="resumeBranch">
          <p class="text-sm text-white/70">{{ cartHere ? t('branches.home.desktop.cartTitle') : t('branches.home.groups.mine') }}</p>
          <p class="mt-0.5 truncate text-lg font-medium">{{ resumeBranch.name }}</p>

          <template v-if="cartHere">
            <div class="mt-4 flex items-center gap-2" aria-hidden="true">
              <span
                v-for="line in cartStore.lines.slice(0, CART_THUMBS)"
                :key="line.product.id"
                class="size-12 shrink-0 overflow-hidden rounded-xl bg-white"
              >
                <ShopProductImage :src="line.product.image_url" :alt="line.product.name" />
              </span>
              <span
                v-if="cartStore.lineCount > CART_THUMBS"
                class="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-sm tabular-nums"
              >+{{ cartStore.lineCount - CART_THUMBS }}</span>
            </div>
            <div class="mt-4 flex items-end justify-between gap-3">
              <span class="text-sm text-white/75">{{ t('branches.home.desktop.cartItems', { count: cartStore.lineCount }) }}</span>
              <span class="text-xl font-medium tabular-nums" data-cy="home-cart-total">{{ currency(cartStore.total) }}</span>
            </div>
          </template>
          <p v-else class="mt-2 text-sm text-white/75">{{ t('branches.home.desktop.cartEmpty') }}</p>

          <div class="mt-auto flex gap-2 pt-5">
            <button
              type="button"
              class="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-full bg-white px-4 text-sm font-medium text-(--color-brand-ink) transition hover:bg-white/90"
              data-cy="home-resume"
              @click="choose(resumeBranch)"
            >
              {{ cartHere ? t('branches.continue') : t('branches.home.desktop.startShopping') }}
            </button>
            <NuxtLink
              v-if="cartHere"
              to="/checkout"
              class="flex h-10 flex-1 items-center justify-center rounded-full px-4 text-sm font-medium text-white ring-1 ring-white/50 transition hover:bg-white/10"
              data-cy="home-checkout"
            >
              {{ t('branches.home.desktop.checkout') }}
            </NuxtLink>
          </div>
        </template>
        <template v-else-if="loading">
          <USkeleton class="h-5 w-2/3 bg-white/20" />
          <USkeleton class="mt-3 h-4 w-full bg-white/15" />
          <USkeleton class="mt-2 h-4 w-3/4 bg-white/15" />
        </template>
        <template v-else>
          <p class="text-lg font-medium">{{ t('branches.home.desktop.noBranch') }}</p>
          <p class="mt-2 text-sm text-white/75">{{ t('branches.home.desktop.noBranchBody') }}</p>
        </template>
      </div>
    </section>

    <HomeLineBanner />

    <div class="grid grid-cols-[minmax(0,1fr)_24rem] items-start gap-6">
      <!-- Branches: a list on the left, the picked branch's full details on
      the right (no dialog on desktop). Each row also orders straight away. -->
      <section class="overflow-hidden rounded-3xl bg-white/90 shadow-soft ring-1 ring-white backdrop-blur" data-cy="home-branches">
        <div class="flex items-end justify-between gap-4 px-6 pt-5 pb-4">
          <div class="min-w-0">
            <h3 class="text-lg font-medium text-(--color-brand-ink)">{{ t('branches.heading') }}</h3>
            <p class="text-sm text-(--color-gray)">{{ t('branches.description') }}</p>
          </div>
          <UInput
            v-if="branchStore.items.length > SEARCH_FROM"
            v-model="query"
            icon="material-symbols:search"
            size="lg"
            :ui="{ base: 'rounded-full bg-white' }"
            :placeholder="t('branches.home.search')"
            class="w-64 shrink-0"
            data-cy="branch-search"
          />
        </div>

        <div v-if="loading" class="grid grid-cols-[22rem_minmax(0,1fr)] gap-4 px-6 pb-6">
          <div class="flex flex-col gap-2">
            <USkeleton v-for="n in 2" :key="n" class="h-16 rounded-2xl" />
          </div>
          <USkeleton class="h-72 rounded-2xl" />
        </div>

        <div v-else-if="loadFailed" class="px-6 pb-6">
          <UAlert
            color="error"
            variant="subtle"
            icon="material-symbols:error-outline"
            :title="t('global.genericError')"
            :actions="[{ label: t('global.retry'), color: 'error', variant: 'outline', onClick: load }]"
          />
        </div>

        <p v-else-if="!sortedBranches.length" class="px-6 pb-6 text-sm text-(--color-gray)" data-cy="branch-no-match">{{ t('branches.home.noMatch') }}</p>

        <div v-else class="grid min-h-80 grid-cols-[22rem_minmax(0,1fr)] border-t border-(--color-light-gray-1)">
          <!-- List -->
          <ul class="flex flex-col gap-1.5 border-r border-(--color-light-gray-1) bg-(--color-light-gray-1)/40 p-3" role="list">
            <li
              v-for="branch in sortedBranches"
              :key="branch.id"
              class="flex items-center gap-2 rounded-2xl pr-2 transition-colors"
              :class="branch.id === focused?.id ? 'bg-white shadow-soft ring-1 ring-(--color-primary)/40' : 'hover:bg-white/80'"
              :data-cy="`branch-card-${branch.id}`"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1 py-3 pl-4 text-left"
                :aria-pressed="branch.id === focused?.id"
                :aria-label="t('branches.home.detailsOf', { name: branch.name })"
                :data-cy="`branch-info-${branch.id}`"
                @click="focusedId = branch.id"
              >
                <span class="flex max-w-full items-center gap-2">
                  <span class="truncate font-medium" :class="branch.id === focused?.id ? 'text-(--color-brand-ink)' : ''">{{ branch.name }}</span>
                </span>
                <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-(--color-dark-gray)" :data-cy="`branch-open-${branch.id}`">
                  <span class="flex items-center gap-1.5">
                    <span class="size-2 shrink-0 rounded-full" :class="OPEN_DOT[openStateAt(branch.opening_hours).state]" aria-hidden="true" />
                    {{ openStateText(branch.opening_hours) }}
                  </span>
                  <span
                    v-if="branch.id === branchStore.selectedId"
                    class="shrink-0 rounded-full bg-(--color-brand-yellow) px-2 py-px text-xs text-(--color-brand-ink)"
                  >{{ t('branches.home.groups.mine') }}</span>
                </span>
              </button>
              <UButton
                color="primary"
                :variant="branch.id === branchStore.selectedId ? 'solid' : 'outline'"
                size="sm"
                class="shrink-0 rounded-full px-3"
                :label="branch.id === branchStore.selectedId ? t('branches.home.desktop.continueShort') : t('branches.home.desktop.order')"
                :aria-label="`${branch.name}: ${branch.id === branchStore.selectedId ? t('branches.continue') : t('branches.select')}`"
                :data-cy="`branch-select-${branch.id}`"
                @click="choose(branch)"
              />
            </li>
          </ul>

          <!-- Details of the focused branch -->
          <div v-if="focused" class="flex min-w-0 flex-col p-6" :data-cy="`branch-details-${focused.id}`">
            <div class="flex items-start justify-between gap-4">
              <div class="min-w-0">
                <p class="truncate text-xl font-medium text-(--color-brand-ink)">{{ focused.name }}</p>
                <p class="mt-1 text-sm text-(--color-dark-gray)">{{ focused.address }}</p>
              </div>
              <span
                class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm"
                :class="OPEN_CHIP[openStateAt(focused.opening_hours).state]"
              >
                <span class="size-2 shrink-0 rounded-full" :class="OPEN_DOT[openStateAt(focused.opening_hours).state]" aria-hidden="true" />
                {{ openStateText(focused.opening_hours) }}
              </span>
            </div>

            <div class="mt-5 grid grid-cols-2 gap-6">
              <div class="flex min-w-0 flex-col gap-3 text-sm">
                <div>
                  <p class="text-(--color-gray)">{{ t('branches.home.labels.today') }}</p>
                  <div class="mt-0.5">
                    <template v-if="todayOf(focused)?.is_open">
                      <span class="text-(--color-brand-ink) tabular-nums">{{ todayOf(focused)!.open }}-{{ todayOf(focused)!.close }}</span>
                      <span
                        v-for="b in sortBreaks(todayOf(focused)!.breaks ?? [])"
                        :key="b.start"
                        class="block text-xs text-(--color-gray) tabular-nums"
                      >{{ t('global.openingHours.breakShort', { times: `${b.start}-${b.end}` }) }}</span>
                    </template>
                    <span v-else class="text-(--color-gray)">{{ t('global.openingHours.closed') }}</span>
                  </div>
                </div>
                <div v-if="focused.opening_hours?.length">
                  <p class="text-(--color-gray)">{{ t('branches.home.labels.week') }}</p>
                  <BranchHoursList
                    :hours="focused.opening_hours"
                    class="mt-1 rounded-2xl bg-(--color-light-gray-1) px-3 py-2"
                  />
                </div>
              </div>

              <dl class="flex min-w-0 flex-col gap-3 text-sm">
                <div>
                  <dt class="text-(--color-gray)">{{ t('branches.home.labels.delivery') }}</dt>
                  <dd class="mt-0.5 text-(--color-dark-gray)" :data-cy="`branch-delivery-${focused.id}`">
                    {{ deliveryText(focused) }}
                    <BranchDeliveryZones v-if="focused.delivery.enabled && focused.delivery.zones.length > 1" :zones="focused.delivery.zones" :per-km="focused.delivery.rate_per_km != null" class="mt-1.5" />
                  </dd>
                </div>
                <div>
                  <dt class="text-(--color-gray)">{{ t('branches.home.labels.tel') }}</dt>
                  <dd class="mt-0.5 text-(--color-dark-gray) tabular-nums">{{ focused.tel }}</dd>
                </div>
              </dl>
            </div>

            <div class="mt-auto flex items-center gap-2 pt-6">
              <UButton
                :to="`tel:${focused.tel.replace(/[^\d+]/g, '')}`"
                color="success"
                variant="soft"
                class="rounded-full px-4"
                icon="material-symbols:call-outline"
                :label="t('branches.home.desktop.call')"
                :aria-label="t('branches.home.call', { name: focused.name })"
                :data-cy="`branch-call-${focused.id}`"
              />
              <UButton
                v-if="focused.map_url"
                :to="focused.map_url"
                target="_blank"
                color="info"
                variant="soft"
                class="rounded-full px-4"
                icon="material-symbols:map-outline"
                :label="t('branches.manage.map')"
                :data-cy="`branch-map-${focused.id}`"
              />
              <ButtonPrimary
                pill
                class="ml-auto"
                trailing-icon="material-symbols:arrow-forward"
                :label="focused.id === branchStore.selectedId ? t('branches.continue') : t('branches.select')"
                :loading-auto="false"
                :data-cy="`branch-details-select-${focused.id}`"
                @click="choose(focused)"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Orders in progress, each with how far along it is. -->
      <aside class="sticky top-24 flex flex-col rounded-3xl bg-white/90 p-5 shadow-soft ring-1 ring-white backdrop-blur" data-cy="home-orders">
        <div class="flex items-baseline justify-between gap-3">
          <h3 class="font-medium text-(--color-brand-ink)">{{ t('branches.home.desktop.ordersTitle') }}</h3>
          <span v-if="activeCount" class="text-sm text-(--color-gray) tabular-nums">{{ activeCount }}</span>
        </div>

        <div v-if="!ordersChecked" class="mt-4 flex flex-col gap-2">
          <USkeleton v-for="n in 2" :key="n" class="h-24 rounded-2xl" />
        </div>

        <ul v-else-if="activeCount" class="mt-4 flex flex-col gap-2">
          <li v-for="(order, i) in shownOrders" :key="order.id">
            <NuxtLink
              :to="`/orders/${order.id}`"
              class="block rounded-2xl bg-(--color-light-gray-1)/60 p-4 ring-1 ring-transparent transition hover:bg-white hover:ring-(--color-primary)/40"
              :data-cy="i === 0 ? 'home-active-order' : `home-order-${order.id}`"
            >
              <div class="flex items-start justify-between gap-2">
                <p class="truncate text-sm font-medium text-(--color-brand-ink)">{{ order.number }}</p>
                <OrderStatusBadge :status="order.status" size="sm" />
              </div>
              <p class="mt-0.5 truncate text-xs text-(--color-gray)">{{ order.branch_name }} · <span class="tabular-nums">{{ currency(order.total) }}</span></p>
              <div
                class="mt-3 flex gap-1"
                role="img"
                :aria-label="t('branches.home.desktop.step', { current: orderProgress(order).reached + 1, total: orderProgress(order).steps.length })"
              >
                <span
                  v-for="(state, s) in orderProgress(order).steps"
                  :key="s"
                  class="h-1.5 flex-1 rounded-full"
                  :class="PROGRESS_FILL[state]"
                />
              </div>
            </NuxtLink>
          </li>
        </ul>

        <div v-else class="mt-3 rounded-2xl bg-(--color-light-gray-1)/60 p-4 text-sm">
          <p class="text-(--color-dark-gray)">{{ hasOrders ? t('branches.home.desktop.noActive') : t('branches.home.desktop.noOrdersYet') }}</p>
          <p v-if="!hasOrders" class="mt-1 text-xs text-(--color-gray)">{{ t('branches.home.desktop.noOrdersBody') }}</p>
        </div>

        <NuxtLink
          v-if="hasOrders"
          to="/orders"
          class="mt-4 text-center text-sm text-(--color-primary) hover:underline"
          data-cy="home-all-orders"
        >
          {{ activeCount > MAX_ORDERS ? t('branches.home.desktop.moreOrders', { count: activeCount - MAX_ORDERS }) : t('branches.home.desktop.allOrders') }}
        </NuxtLink>
      </aside>
    </div>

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
import { openStateAt, sortBreaks } from '~/composables/utils/useOpeningHours'
import { orderProgress, type OrderProgressState } from '~/composables/utils/useCustomerHome'

// Customer home on desktop (lg and up). Not the phone page stretched: a
// welcome banner with the ordering steps and the cart, then the branches as
// list + details side by side (the phone's details dialog becomes a panel),
// and the orders in progress in their own column. Phones: Home/Mobile.vue.
const { t } = useI18n()
const { openStateText } = useOpeningHours()
const { currency } = useFormatter()

const userStore = useUserStore()
const branchStore = useBranchStore()
const cartStore = useCartStore()
const {
  choose, confirmOpen, confirmSwitch, cartCount, deliveryText, todayOf,
  resumeBranch, cartHere, activeOrders, activeCount, hasOrders, ordersChecked, loading, loadFailed, load,
} = useCustomerHome()

const OPEN_DOT = { open: 'bg-(--color-success-toast)', break: 'bg-(--color-brand-yellow)', closed: 'bg-(--color-gray)' }
const OPEN_CHIP = {
  open: 'bg-(--color-success-toast-bg) text-(--color-dark-gray)',
  break: 'bg-(--color-brand-yellow)/20 text-(--color-dark-gray)',
  closed: 'bg-(--color-light-gray-1) text-(--color-gray)',
}
const PROGRESS_FILL: Record<OrderProgressState, string> = {
  done: 'bg-(--color-primary)',
  current: 'bg-(--color-brand-orange)',
  error: 'bg-(--color-danger-toast)',
  todo: 'bg-(--color-light-gray-2)',
}

const STEPS = ['branch', 'items', 'pay'] as const
// Where the customer is now: no branch yet → 1, a branch but no cart → 2,
// items in the cart → 3.
const currentStep = computed(() => (!resumeBranch.value ? 0 : cartHere.value ? 2 : 1))

const CART_THUMBS = 5
const MAX_ORDERS = 3
const shownOrders = computed(() => activeOrders.value.slice(0, MAX_ORDERS))

// Branch list: yours first; search once there are many.
const SEARCH_FROM = 6
const query = ref('')
const sortedBranches = computed(() => {
  const q = query.value.trim().toLowerCase()
  const list = q
    ? branchStore.items.filter(b => b.name.toLowerCase().includes(q) || b.address?.toLowerCase().includes(q))
    : branchStore.items
  return [
    ...list.filter(b => b.id === branchStore.selectedId),
    ...list.filter(b => b.id !== branchStore.selectedId),
  ]
})

// The branch whose details show: the one clicked, else the first listed.
const focusedId = ref<number | null>(null)
const focused = computed(() => sortedBranches.value.find(b => b.id === focusedId.value) ?? sortedBranches.value[0] ?? null)
</script>
