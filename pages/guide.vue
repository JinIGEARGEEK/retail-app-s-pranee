<template>
  <div class="min-h-screen bg-[linear-gradient(135deg,#15164a_0%,#2E3192_55%,#5257c4_100%)] px-4 py-6 sm:py-10" data-cy="guide">
    <div class="mx-auto flex max-w-6xl flex-col gap-6 lg:flex-row lg:items-start lg:justify-center">
      <div class="flex min-w-0 flex-1 flex-col gap-4 lg:max-w-2xl">
        <header class="text-white">
          <h1 class="text-xl font-medium">{{ t('guide.heading') }}</h1>
          <p class="mt-1 text-base text-white/90">{{ t('guide.description') }}</p>
          <p class="mt-1 text-base text-white/90" data-cy="guide-result-note">{{ t('guide.resultNote') }}</p>
          <div class="mt-3 flex flex-wrap items-center gap-3">
            <span class="rounded-full bg-(--color-brand-yellow) px-3 py-1 text-sm font-medium text-(--color-brand-ink)" data-cy="guide-role">
              {{ t('guide.playingAs') }} {{ t(`guide.roles.${role}`) }}
            </span>
            <button
              type="button"
              class="cursor-pointer rounded-full bg-white px-4 py-1.5 text-sm font-medium text-(--color-brand-blue) transition hover:bg-white/90"
              data-cy="guide-change-role"
              @click="logout()"
            >
              {{ t('guide.changeRole') }}
            </button>
          </div>
        </header>

        <ol class="flex flex-col gap-3">
          <li
            v-for="(item, index) in items"
            :key="item.key"
            class="rounded-3xl bg-white p-4 shadow-soft sm:p-5"
            :data-cy="`guide-item-${item.key}`"
          >
            <div class="flex items-start gap-3">
              <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-(--color-primary) text-base font-medium text-white tabular-nums">{{ index + 1 }}</span>
              <div class="min-w-0 flex-1">
                <h2 class="text-base font-medium text-(--color-brand-ink)">{{ t(`guide.items.${role}.${item.key}.title`) }}</h2>
                <p class="text-sm text-(--color-gray)">{{ t(`guide.items.${role}.${item.key}.hint`) }}</p>
              </div>
            </div>

            <!-- Sub-flows: each a short way to try the same job, with its own
            steps (tap the name to read them) and a button that opens the page. -->
            <ul class="mt-3 flex flex-col gap-2 sm:pl-12">
              <li
                v-for="(flow, n) in item.flows"
                :key="flow.key"
                class="rounded-2xl bg-(--color-light-gray-1) p-3"
                :class="showFrame && frameSrc === flow.to ? 'ring-2 ring-(--color-brand-orange)' : ''"
                :data-cy="`guide-flow-${item.key}-${flow.key}`"
              >
                <UCollapsible>
                  <div class="flex flex-wrap items-center gap-2">
                    <button type="button" class="group flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left" :data-cy="`guide-flow-toggle-${item.key}-${flow.key}`">
                      <span class="shrink-0 text-sm text-(--color-gray) tabular-nums">{{ index + 1 }}.{{ n + 1 }}</span>
                      <span class="min-w-0 flex-1 text-base font-medium text-(--color-brand-ink)">{{ t(`guide.items.${role}.${item.key}.flows.${flow.key}.title`) }}</span>
                      <UIcon name="material-symbols:expand-more" class="size-5 shrink-0 text-(--color-gray) transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                    </button>
                    <ButtonPrimary
                      pill
                      soft
                      :label="showFrame && frameSrc === flow.to ? t('guide.here') : t('guide.go')"
                      :loading-auto="false"
                      :loading="busy"
                      :data-cy="`guide-go-${item.key}-${flow.key}`"
                      @click="openFlow(flow)"
                    />
                  </div>
                  <div class="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-(--ui-success)/40" :data-cy="`guide-result-${item.key}-${flow.key}`">
                    <p class="min-w-0 flex-1 text-base text-(--color-dark-gray)">
                      <span class="mr-1 font-medium text-(--ui-success)">{{ t('guide.result') }}:</span>{{ t(`guide.items.${role}.${item.key}.flows.${flow.key}.result`) }}
                    </p>
                    <ButtonPrimary
                      v-if="flow.result"
                      pill
                      soft
                      color="success"
                      :label="t('guide.seeResult')"
                      :loading-auto="false"
                      :loading="busy"
                      :data-cy="`guide-see-${item.key}-${flow.key}`"
                      @click="openResult(flow)"
                    />
                  </div>
                  <template #content>
                    <ol class="mt-2 flex flex-col gap-1.5 pl-9">
                      <li v-for="(step, i) in steps(item.key, flow.key)" :key="i" class="list-decimal text-base text-(--color-dark-gray) marker:text-(--color-gray)">{{ step }}</li>
                    </ol>
                  </template>
                </UCollapsible>
              </li>
            </ul>
          </li>
        </ol>

        <section class="rounded-3xl bg-white/15 p-4 text-white ring-1 ring-white/30">
          <h2 class="text-base font-medium">{{ t('guide.otherSide.title') }}</h2>
          <p class="mt-1 text-base text-white/90">{{ t(`guide.otherSide.${role}`) }}</p>
        </section>
      </div>

      <!-- Customer on a wide screen: the phone sits beside the contents, and a
      button there changes what it shows. -->
      <div v-if="showFrame" class="mx-auto lg:sticky lg:top-6">
        <div class="h-[min(844px,calc(100vh-3rem))] w-[390px] max-w-full overflow-hidden rounded-[2.5rem] border-8 border-[#0b0c2a] bg-white shadow-[0_8px_40px_rgba(2,8,31,0.45)]">
          <iframe :key="frameKey" :src="frameSrc" :title="t('guide.frameTitle')" class="size-full border-0" data-cy="guide-frame" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Demo only: a contents page (สารบัญ) shown after the role is picked, so
// someone who is not technical can try the system on their own: each task has
// a few plain steps and a button that opens the page. A customer who asked for
// the phone view sees it beside the list (like pages/phone.vue).
definePageMeta({ layout: 'blank' })

const { t, tm, rt } = useI18n()
const { toDateInputValue } = useFormatter()
useHead({ title: t('guide.pageTitle') })

if (!useRuntimeConfig().public.MOCK_API) await navigateTo('/', { replace: true })

const route = useRoute()
const { logout } = useAuth()
const userStore = useUserStore()

const role = computed(() => userStore.role)

// Each task and its sub-flows: where a flow opens (and, for one, which demo
// account it signs in as first). Keys match locales/guide.
// Where a flow ends: a page that already shows the finished result, so someone
// who does not walk the steps can still see it. A string is a path; `order`
// finds a demo order in that status (and fulfillment) and opens it.
type ResultTarget = string | { order: OrderStatus, fulfillment?: FulfillmentMethod }
interface GuideFlow { key: string, to: string, as?: string, result?: ResultTarget }
const CONTRACTOR = 'prasert@example.com'
const ORDERS = '/orders'
const SLIPS = '/payments?state=to_check'
const TRIPS = '/trips'
// The trips board of a day (0 = today, 1 = tomorrow): the demo has trips on both.
const tripsOn = (offset: number): ResultTarget => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${TRIPS}?date=${toDateInputValue(d)}`
}
const order = (status: OrderStatus, fulfillment?: FulfillmentMethod): ResultTarget => ({ order: status, fulfillment })
const ITEMS: Record<Role, { key: string, flows: GuideFlow[] }[]> = {
  Customer: [
    { key: 'order', flows: [
      { key: 'pickup', to: '/', result: order('pending_review') },
      { key: 'delivery', to: '/', result: order('out_for_delivery') },
      { key: 'promo', to: '/' },
      { key: 'later', to: '/', result: order('awaiting_payment') },
      { key: 'contractor', to: '/', as: CONTRACTOR, result: ORDERS },
    ] },
    { key: 'track', flows: [
      { key: 'pay', to: ORDERS, result: order('awaiting_payment') },
      { key: 'rejected', to: ORDERS, result: order('payment_rejected') },
      { key: 'receipt', to: ORDERS, result: order('out_for_delivery') },
      { key: 'again', to: ORDERS, result: order('completed') },
    ] },
    { key: 'account', flows: [{ key: 'branch', to: '/account' }, { key: 'line', to: '/account' }] },
  ],
  Staff: [
    { key: 'slips', flows: [{ key: 'confirm', to: SLIPS, result: order('confirmed') }, { key: 'reject', to: SLIPS, result: order('payment_rejected') }] },
    { key: 'orders', flows: [
      { key: 'pickup', to: ORDERS, result: order('completed', 'pickup') },
      { key: 'ship', to: ORDERS, result: order('out_for_delivery') },
      { key: 'cancel', to: ORDERS, result: order('cancelled') },
      { key: 'edit', to: ORDERS, result: order('confirmed') },
    ] },
    { key: 'create', flows: [{ key: 'paid', to: '/orders/new', result: ORDERS }, { key: 'manual', to: '/orders/new' }] },
    { key: 'trips', flows: [{ key: 'plan', to: TRIPS, result: tripsOn(1) }, { key: 'time', to: TRIPS, result: tripsOn(1) }, { key: 'send', to: TRIPS, result: tripsOn(0) }] },
    { key: 'items', flows: [{ key: 'receive', to: '/items', result: '/items/1' }, { key: 'count', to: '/items', result: '/items/1' }] },
    { key: 'dashboard', flows: [{ key: 'period', to: '/dashboard' }, { key: 'customers', to: '/dashboard?tab=customers' }] },
    { key: 'customers', flows: [{ key: 'note', to: '/customers', result: '/customers/10' }, { key: 'tag', to: '/customers', result: '/customers?segment=1' }] },
  ],
  Admin: [
    { key: 'dashboard', flows: [{ key: 'period', to: '/dashboard' }, { key: 'customers', to: '/dashboard?tab=customers' }] },
    { key: 'slips', flows: [{ key: 'confirm', to: SLIPS, result: order('confirmed') }, { key: 'reject', to: SLIPS, result: order('payment_rejected') }] },
    { key: 'orders', flows: [{ key: 'status', to: ORDERS, result: `${ORDERS}?status=confirmed` }, { key: 'export', to: ORDERS }, { key: 'import', to: ORDERS }] },
    { key: 'trips', flows: [{ key: 'plan', to: TRIPS, result: tripsOn(1) }, { key: 'time', to: TRIPS, result: tripsOn(1) }, { key: 'send', to: TRIPS, result: tripsOn(0) }] },
    { key: 'items', flows: [
      { key: 'create', to: '/items/new', result: '/items' },
      { key: 'price', to: '/items', result: '/items/1' },
      { key: 'stock', to: '/items', result: '/items?stock=low' },
      { key: 'size', to: '/items/new', result: '/items/5' },
    ] },
    { key: 'branches', flows: [{ key: 'hours', to: '/branches' }, { key: 'delivery', to: '/branches' }, { key: 'promo', to: '/branches' }, { key: 'accounts', to: '/branches' }] },
    { key: 'vehicles', flows: [{ key: 'types', to: '/vehicles' }, { key: 'example', to: '/vehicles' }] },
    { key: 'staff', flows: [{ key: 'add', to: '/staff' }, { key: 'password', to: '/staff' }] },
    { key: 'customers', flows: [{ key: 'segments', to: '/customers', result: '/customers?segment=2' }, { key: 'disable', to: '/customers' }] },
  ],
}
const items = computed(() => ITEMS[role.value])

const steps = (item: string, flow: string) => (tm(`guide.items.${role.value}.${item}.flows.${flow}.steps`) as unknown[]).map(m => rt(m as Parameters<typeof rt>[0]))

// The phone beside the list: a customer who chose the phone view, on a screen wide enough for both.
const wide = ref(import.meta.client && window.innerWidth >= 1024)
const onResize = () => { wide.value = window.innerWidth >= 1024 }
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
const showFrame = computed(() => role.value === 'Customer' && route.query.view === 'phone' && wide.value)

const frameSrc = ref('/')
// A new key reloads the phone, e.g. after signing in as another account.
const frameKey = ref(0)
const busy = ref(false)
const { setAccessToken } = useAuth()
const { error } = useNotify()
const { post } = useMutateApi<AuthResponse, { email: string, password: string }>('/auth/login')

// One flow needs another demo account (the contractor): sign in as it first.
const signInAs = async (email: string): Promise<boolean> => {
  busy.value = true
  try {
    const response = await post({ email, password: 'demo1234' })
    setAccessToken(response.data.access_token)
    userStore.setUser(response.data.user)
    return true
  } catch {
    error(t('global.welcome.failed'))
    return false
  } finally {
    busy.value = false
  }
}
const show = async (path: string) => {
  if (showFrame.value) {
    frameSrc.value = path
    frameKey.value++
  } else {
    await navigateTo(path)
  }
}

const openFlow = async (flow: GuideFlow) => {
  if (busy.value) return
  if (flow.as && !await signInAs(flow.as)) return
  await show(flow.to)
}

// The page that already shows the flow's result; for an order, the first demo
// order in that status.
const { $api } = useNuxtApp()
const openResult = async (flow: GuideFlow) => {
  const target = flow.result
  if (busy.value || !target) return
  if (flow.as && !await signInAs(flow.as)) return
  if (typeof target === 'string') return show(target)
  busy.value = true
  try {
    const response = await $api.get<ApiResponse<Order[]>>('/orders', { params: { status: target.order, per_page: 100 } })
    const found = response.data.data.find(o => !target.fulfillment || o.fulfillment === target.fulfillment)
    if (!found) {
      error(t('guide.noResult'))
      return
    }
    await show(`/orders/${found.id}`)
  } catch {
    error(t('guide.noResult'))
  } finally {
    busy.value = false
  }
}
</script>
