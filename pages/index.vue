<template>
  <div class="flex flex-col gap-5">
    <!-- Greeting + what this page is for -->
    <div>
      <p v-if="userStore.first_name" class="inline-flex rounded-full bg-white/80 px-3 py-1 text-xs text-(--color-dark-gray) shadow-xs ring-1 ring-(--color-brand-orange)/25" data-cy="home-greeting">{{ t('branches.home.greeting', { name: userStore.first_name }) }}</p>
      <h2 class="mt-2.5 text-xl leading-tight tracking-tight text-(--color-brand-ink)">{{ t('branches.heading') }}</h2>
      <p class="mt-1 text-sm text-(--color-gray)">{{ t('branches.description') }}</p>
    </div>

    <!-- Returning customer: pick up where they left off -->
    <div v-if="!loading && !loadFailed && (resumeBranch || activeOrder)" class="grid gap-3" :class="resumeBranch && activeOrder ? 'md:grid-cols-2' : ''">
      <button
        v-if="resumeBranch"
        type="button"
        class="relative flex min-w-0 cursor-pointer items-center gap-3 overflow-hidden rounded-3xl bg-(--color-brand-ink) bg-[radial-gradient(120%_160%_at_100%_0%,rgb(240_127_60/0.75),rgb(46_49_146/0.6)_45%,transparent_75%)] px-4 py-4 text-left text-white shadow-xl shadow-(--color-brand-blue)/25 transition hover:brightness-110"
        data-cy="home-resume"
        @click="choose(resumeBranch)"
      >
        <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/15">
          <UIcon :name="cartStore.count ? 'material-symbols:shopping-cart-outline' : 'material-symbols:storefront-outline'" class="size-5" aria-hidden="true" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="font-medium">{{ t('branches.continue') }}</p>
          <p class="truncate text-sm text-white/85">
            {{ resumeBranch.name }}<template v-if="cartStore.count"> · {{ t('branches.home.cart', { count: cartStore.lineCount, total: currency(cartStore.total) }) }}</template>
          </p>
        </div>
        <span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-(--color-brand-ink)" aria-hidden="true">
          <UIcon name="material-symbols:arrow-forward" class="size-5" />
        </span>
      </button>

      <NuxtLink
        v-if="activeOrder"
        :to="`/orders/${activeOrder.id}`"
        class="flex min-w-0 items-center gap-3 rounded-3xl bg-white/90 px-4 py-4 shadow-soft ring-1 ring-white backdrop-blur transition-shadow hover:ring-(--color-primary)"
        data-cy="home-active-order"
      >
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium">{{ t('branches.home.activeOrder', { number: activeOrder.number }) }}</p>
          <p class="truncate text-xs text-(--color-gray)">
            {{ activeOrder.branch_name }} · {{ currency(activeOrder.total) }}
          </p>
        </div>
        <div class="flex shrink-0 flex-col items-end gap-1">
          <OrderStatusBadge :status="activeOrder.status" size="sm" />
          <span v-if="activeCount > 1" class="text-xs text-(--color-gray)">{{ t('branches.home.moreActive', { count: activeCount - 1 }) }}</span>
        </div>
        <UIcon name="material-symbols:chevron-right" class="size-5 shrink-0 text-(--color-primary)" aria-hidden="true" />
      </NuxtLink>
    </div>

    <div v-if="loading" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <USkeleton v-for="n in 2" :key="n" class="h-28 rounded-3xl bg-white/70" />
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
      <!-- Every branch as a plain list, grouped (yours first): one short row
      each, tap to order there; address, hours and contact in the details
      dialog. Search appears once the list gets long. -->
      <UInput
        v-if="branchStore.items.length > SEARCH_FROM"
        v-model="query"
        icon="material-symbols:search"
        size="lg"
        :ui="{ base: 'rounded-full bg-white/90 shadow-soft ring-white' }"
        :placeholder="t('branches.home.search')"
        class="w-full md:max-w-sm"
        data-cy="branch-search"
      />

      <div class="grid items-start gap-4 lg:grid-cols-2">
        <section
          v-for="group in groups"
          :key="group.key"
          class="rounded-3xl bg-white/60 p-2.5 shadow-soft ring-1 ring-white backdrop-blur"
          :data-cy="`branch-group-${group.key}`"
        >
          <h3 class="px-2 pt-1 pb-2 text-sm font-medium text-(--color-primary)">
            {{ group.title }} <span class="text-(--color-gray) tabular-nums">({{ group.items.length }})</span>
          </h3>
          <ul class="flex flex-col gap-2">
            <li
              v-for="branch in group.items"
              :key="branch.id"
              class="flex items-center rounded-2xl bg-white ring transition-shadow hover:shadow-md hover:shadow-(--color-brand-blue)/10"
              :class="branch.id === branchStore.selectedId ? 'ring-2 ring-(--color-primary)' : 'ring-transparent hover:ring-(--color-primary)'"
              :data-cy="`branch-card-${branch.id}`"
            >
              <button
                type="button"
                class="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1 py-3 pl-4 text-left"
                :aria-label="`${branch.name}: ${branch.id === branchStore.selectedId ? t('branches.continue') : t('branches.select')}`"
                :data-cy="`branch-select-${branch.id}`"
                @click="choose(branch)"
              >
                <span class="max-w-full truncate font-medium">{{ branch.name }}</span>
                <span class="flex items-center gap-1.5 text-xs text-(--color-dark-gray)" :data-cy="`branch-open-${branch.id}`">
                  <span class="size-2 shrink-0 rounded-full" :class="OPEN_DOT[openStateAt(branch.opening_hours).state]" aria-hidden="true" />
                  {{ openStateText(branch.opening_hours) }}
                </span>
              </button>
              <UButton
                color="neutral"
                variant="ghost"
                size="lg"
                class="shrink-0 rounded-lg"
                icon="material-symbols:info-outline"
                :aria-label="t('branches.home.detailsOf', { name: branch.name })"
                :data-cy="`branch-info-${branch.id}`"
                @click="openDetail(branch)"
              />
              <UIcon name="material-symbols:chevron-right" class="mr-3 size-5 shrink-0 text-(--color-primary)" aria-hidden="true" />
            </li>
          </ul>
        </section>
      </div>

      <p v-if="!groups.length" class="text-sm text-(--color-gray)" data-cy="branch-no-match">{{ t('branches.home.noMatch') }}</p>

      <UModal
        :open="!!detail"
        :title="detail?.name ?? ''"
        :description="detail ? openStateText(detail.opening_hours) : ''"
        @update:open="(v: boolean) => { if (!v) detail = null }"
      >
        <template #body>
          <div v-if="detail" class="flex flex-col gap-4" :data-cy="`branch-details-${detail.id}`">
            <!-- Facts as label | value rows (no decorative icons). -->
            <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
              <dt class="text-(--color-gray)">{{ t('branches.home.labels.address') }}</dt>
              <dd class="text-(--color-dark-gray)">{{ detail.address }}</dd>

              <dt class="text-(--color-gray)">{{ t('branches.home.labels.today') }}</dt>
              <dd class="min-w-0">
                <template v-if="todayOf(detail)?.is_open">
                  <span class="tabular-nums">{{ todayOf(detail)!.open }}-{{ todayOf(detail)!.close }}</span>
                  <span
                    v-for="b in sortBreaks(todayOf(detail)!.breaks ?? [])"
                    :key="b.start"
                    class="block text-xs text-(--color-gray) tabular-nums"
                  >{{ t('global.openingHours.breakShort', { times: `${b.start}-${b.end}` }) }}</span>
                </template>
                <span v-else class="text-(--color-gray)">{{ t('global.openingHours.closed') }}</span>
              </dd>

              <template v-if="detail.opening_hours?.length">
                <dt class="text-(--color-gray)">{{ t('branches.home.labels.week') }}</dt>
                <dd class="min-w-0">
                  <BranchHoursList
                    :hours="detail.opening_hours"
                    class="rounded-lg bg-(--color-light-gray-1) px-2.5 py-1.5"
                    :data-cy="`branch-hours-${detail.id}`"
                  />
                </dd>
              </template>

              <dt class="text-(--color-gray)">{{ t('branches.home.labels.delivery') }}</dt>
              <dd class="text-(--color-dark-gray)" :data-cy="`branch-delivery-${detail.id}`">{{ deliveryText(detail) }}</dd>
            </dl>

            <div class="flex gap-2">
              <UButton
                :to="`tel:${detail.tel.replace(/[^\d+]/g, '')}`"
                color="success"
                variant="soft"
                class="flex-1 justify-center rounded-lg"
                icon="material-symbols:call-outline"
                :label="detail.tel"
                :aria-label="t('branches.home.call', { name: detail.name })"
                :data-cy="`branch-call-${detail.id}`"
              />
              <UButton
                v-if="detail.map_url"
                :to="detail.map_url"
                target="_blank"
                color="info"
                variant="soft"
                class="rounded-lg"
                icon="material-symbols:map-outline"
                :label="t('branches.manage.map')"
                :data-cy="`branch-map-${detail.id}`"
              />
            </div>
            <ButtonPrimary
              block
              pill
              trailing-icon="material-symbols:arrow-forward"
              :label="detail.id === branchStore.selectedId ? t('branches.continue') : t('branches.select')"
              :loading-auto="false"
              :data-cy="`branch-details-select-${detail.id}`"
              @click="pick(detail)"
            />
          </div>
        </template>
      </UModal>

      <p class="flex items-start gap-2 text-sm text-(--color-dark-gray)" data-cy="home-anytime">
        <UIcon name="material-symbols:info-outline" class="mt-0.5 size-4 shrink-0 text-(--color-primary)" aria-hidden="true" />
        {{ t('branches.home.anytime') }}
      </p>

      <!-- First visit: how ordering works, in three steps. -->
      <section v-if="ordersChecked && !hasOrders" class="rounded-3xl bg-white/90 p-4 shadow-soft ring-1 ring-white backdrop-blur sm:p-5" data-cy="home-steps">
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
import { isoWeekday, openStateAt, sortBreaks } from '~/composables/utils/useOpeningHours'
import { TERMINAL_ORDER_STATUSES } from '~/composables/utils/useOrderStatus'

// Step 1 of ordering: pick the branch to order from. Prices, stock and the
// account to transfer to all come from the branch. Returning customers get
// a shortcut back to their branch/cart and to an order still in progress;
// first-time customers get a three-step "how it works".
const { t } = useI18n()
const { openStateText } = useOpeningHours()
const { currency } = useFormatter()

useHead({ title: t('branches.pageTitle') })

const userStore = useUserStore()
const branchStore = useBranchStore()
const cartStore = useCartStore()
const ordersStore = useOrdersStore()
const { choose, confirmOpen, confirmSwitch, cartCount } = useBranchSwitch(() => navigateTo('/shop'))

const OPEN_DOT = { open: 'bg-(--color-success-toast)', break: 'bg-(--color-brand-yellow)', closed: 'bg-(--color-gray)' }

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

const todayOf = (branch: Branch) => branch.opening_hours?.find(d => d.day === isoWeekday(new Date()))

// Branch list: yours first, then the rest; search once there are many.
const SEARCH_FROM = 6
const query = ref('')
const groups = computed(() => {
  const q = query.value.trim().toLowerCase()
  const list = q
    ? branchStore.items.filter(b => b.name.toLowerCase().includes(q) || b.address?.toLowerCase().includes(q))
    : branchStore.items
  const mine = list.filter(b => b.id === branchStore.selectedId)
  const others = list.filter(b => b.id !== branchStore.selectedId)
  return [
    { key: 'mine', title: t('branches.home.groups.mine'), items: mine },
    { key: 'others', title: branchStore.selectedId ? t('branches.home.groups.others') : t('branches.home.groups.all'), items: others },
  ].filter(g => g.items.length)
})

// Details dialog.
const detail = ref<Branch | null>(null)
const openDetail = (branch: Branch) => { detail.value = branch }
const pick = (branch: Branch) => {
  detail.value = null
  choose(branch)
}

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
