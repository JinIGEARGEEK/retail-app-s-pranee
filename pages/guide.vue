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
              {{ t('guide.playingAs') }} {{ t(`guide.roles.${role}`) }}<template v-if="signedInAsOther"> ({{ userStore.fullName }})</template>
            </span>
            <button
              v-if="signedInAsOther"
              type="button"
              class="cursor-pointer rounded-full bg-white px-4 py-1.5 text-sm font-medium text-(--color-brand-blue) transition hover:bg-white/90 disabled:opacity-60"
              :disabled="busy"
              data-cy="guide-back-to-demo"
              @click="backToDemoAccount"
            >
              {{ t('guide.backToDemo', { role: t(`guide.roles.${role}`) }) }}
            </button>
            <button
              type="button"
              class="cursor-pointer rounded-full bg-white px-4 py-1.5 text-sm font-medium text-(--color-brand-blue) transition hover:bg-white/90"
              data-cy="guide-change-role"
              @click="logout()"
            >
              {{ t('guide.changeRole') }}
            </button>
            <button
              type="button"
              class="cursor-pointer rounded-full bg-white/15 px-4 py-1.5 text-sm font-medium text-white ring-1 ring-white/40 transition hover:bg-white/25"
              data-cy="guide-reset"
              @click="resetOpen = true"
            >
              {{ t('guide.reset.button') }}
            </button>
          </div>
          <p class="mt-3 text-sm text-white/90" data-cy="guide-progress">{{ t('guide.progress', { done: doneCount, total: totalCount }) }}</p>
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
                <div class="flex flex-wrap items-center gap-x-2 gap-y-2">
                  <span class="shrink-0 text-sm text-(--color-gray) tabular-nums">{{ index + 1 }}.{{ n + 1 }}</span>
                  <h3 class="min-w-0 flex-1 basis-40 text-base font-medium text-(--color-brand-ink)">{{ t(`guide.items.${role}.${item.key}.flows.${flow.key}.title`) }}</h3>
                  <span
                    class="rounded-full px-2 py-0.5 text-sm font-medium"
                    :class="PKG_CLASS[guidePackage(role, item.key, flow.key)]"
                    :data-cy="`guide-pkg-${item.key}-${flow.key}`"
                  >{{ t(`guide.pkg.${guidePackage(role, item.key, flow.key)}`) }}</span>
                  <span
                    v-if="isVisited(item.key, flow.key)"
                    class="rounded-full bg-(--ui-success)/10 px-2 py-0.5 text-sm font-medium text-(--ui-success)"
                    :data-cy="`guide-visited-${item.key}-${flow.key}`"
                  >{{ t('guide.visited') }}</span>
                  <ButtonPrimary
                    pill
                    soft
                    class="w-full sm:w-auto"
                    :label="showFrame && frameSrc === flow.to ? t('guide.here') : t('guide.go')"
                    :loading-auto="false"
                    :loading="busy"
                    :data-cy="`guide-go-${item.key}-${flow.key}`"
                    @click="openFlow(item.key, flow)"
                  />
                </div>
                <!-- The result comes first: what the system does, and a button to see it. -->
                <div class="mt-2 flex flex-col gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-(--ui-success)/40 sm:flex-row sm:items-center sm:justify-between" :data-cy="`guide-result-${item.key}-${flow.key}`">
                  <p class="min-w-0 flex-1 text-base text-(--color-dark-gray)">
                    <span class="mr-1 font-medium text-(--ui-success)">{{ t('guide.result') }}:</span>{{ t(`guide.items.${role}.${item.key}.flows.${flow.key}.result`) }}
                  </p>
                  <ButtonPrimary
                    v-if="showSeeResult(flow)"
                    pill
                    soft
                    class="w-full sm:w-auto"
                    color="success"
                    :label="resultLabel(flow.result!)"
                    :loading-auto="false"
                    :loading="busy"
                    :data-cy="`guide-see-${item.key}-${flow.key}`"
                    @click="openResult(item.key, flow)"
                  />
                </div>
                <button
                  type="button"
                  class="mt-2 flex w-full cursor-pointer items-center gap-1 text-left text-sm font-medium text-(--color-brand-blue)"
                  :aria-expanded="isOpen(item.key, flow.key)"
                  :data-cy="`guide-flow-toggle-${item.key}-${flow.key}`"
                  @click="toggleSteps(item.key, flow.key)"
                >
                  <UIcon name="material-symbols:expand-more" class="size-5 shrink-0 transition-transform" :class="isOpen(item.key, flow.key) ? 'rotate-180' : ''" aria-hidden="true" />
                  {{ isOpen(item.key, flow.key) ? t('guide.hideSteps') : t('guide.showSteps', { total: steps(item.key, flow.key).length }) }}
                </button>
                <ol v-if="isOpen(item.key, flow.key)" class="mt-2 flex flex-col gap-1.5 pl-9">
                  <li v-for="(step, i) in steps(item.key, flow.key)" :key="i" class="list-decimal text-base text-(--color-dark-gray) marker:text-(--color-gray)">{{ step }}</li>
                </ol>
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

    <ConfirmDeleteModal
      v-model:open="resetOpen"
      :title="t('guide.reset.title')"
      :body="t('guide.reset.description')"
      :confirm-label="t('guide.reset.confirm')"
      confirm-color="primary"
      @confirm="resetDemo"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GUIDE_ITEMS, ORDERS, guidePackage, type GuideFlow, type GuidePackage, type ResultTarget } from '~/composables/utils/guideFlows'

// Demo only: a contents page (สารบัญ) shown after the role is picked, so
// someone who is not technical can try the system on their own: each task has
// a few plain steps and a button that opens the page. A customer who asked for
// the phone view sees it beside the list (like pages/phone.vue).
definePageMeta({ layout: 'blank' })

const { t, tm, rt } = useI18n()
useHead({ title: t('guide.pageTitle') })

if (!useRuntimeConfig().public.MOCK_API) await navigateTo('/', { replace: true })

const route = useRoute()
const { logout } = useAuth()
const userStore = useUserStore()

const role = computed(() => userStore.role)

const items = computed(() => GUIDE_ITEMS[role.value])

const steps = (item: string, flow: string) => (tm(`guide.items.${role.value}.${item}.flows.${flow}.steps`) as unknown[]).map(m => rt(m as Parameters<typeof rt>[0]))

// The phone beside the list: a customer who chose the phone view, on a screen wide enough for both.
const wide = ref(import.meta.client && window.innerWidth >= 1024)
const onResize = () => { wide.value = window.innerWidth >= 1024 }
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => window.removeEventListener('resize', onResize))
const showFrame = computed(() => role.value === 'Customer' && route.query.view === 'phone' && wide.value)

const frameSrc = ref('/home')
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

// Package badge colours: base = quiet gray, Recommended = blue, included free = green, add-on = amber (priced apart).
const PKG_CLASS: Record<GuidePackage, string> = {
  both: 'bg-(--color-light-gray-2) text-(--color-dark-gray)',
  recommended: 'bg-(--color-brand-blue)/10 text-(--color-brand-blue)',
  bonus: 'bg-(--ui-success)/15 text-(--ui-success)',
  addon: 'bg-(--ui-warning)/15 text-(--ui-warning)',
}

// ── Progress: which flows this browser has opened (kept per role) ──
const VISITED_KEY = 'guide-visited'
const visited = ref<string[]>([])
onMounted(() => {
  try {
    const stored = JSON.parse(localStorage.getItem(VISITED_KEY) || '[]')
    if (Array.isArray(stored)) visited.value = stored.filter((v): v is string => typeof v === 'string')
  } catch { /* corrupt: start again */ }
})
const visitedId = (itemKey: string, flowKey: string) => `${role.value}.${itemKey}.${flowKey}`
const isVisited = (itemKey: string, flowKey: string) => visited.value.includes(visitedId(itemKey, flowKey))
const markVisited = (itemKey: string, flowKey: string) => {
  const id = visitedId(itemKey, flowKey)
  if (visited.value.includes(id)) return
  visited.value = [...visited.value, id]
  localStorage.setItem(VISITED_KEY, JSON.stringify(visited.value))
}
const totalCount = computed(() => items.value.reduce((sum, i) => sum + i.flows.length, 0))
const doneCount = computed(() => items.value.reduce((sum, i) => sum + i.flows.filter(f => isVisited(i.key, f.key)).length, 0))

// ── Steps: folded under the result line ──
const opened = ref<string[]>([])
const isOpen = (itemKey: string, flowKey: string) => opened.value.includes(`${itemKey}.${flowKey}`)
const toggleSteps = (itemKey: string, flowKey: string) => {
  const id = `${itemKey}.${flowKey}`
  opened.value = opened.value.includes(id) ? opened.value.filter(v => v !== id) : [...opened.value, id]
}

// ── Signed in as someone other than the role's own demo account (the contractor) ──
const DEMO_ACCOUNT: Record<Role, string> = { Customer: 'customer@spranee.demo', Staff: 'bpl@spranee.demo', Admin: 'admin@spranee.demo' }
const signedInAsOther = computed(() => !!userStore.email && userStore.email !== DEMO_ACCOUNT[role.value])
// Each button runs as the account its flow names, else as the role's own demo
// account: an earlier flow that signed in as the contractor must not leak into
// the next one (his orders are not the demo customer's).
const runAs = async (email?: string): Promise<boolean> => {
  const wanted = email ?? DEMO_ACCOUNT[role.value]
  return userStore.email === wanted || await signInAs(wanted)
}
const backToDemoAccount = async () => {
  if (busy.value || !await signInAs(DEMO_ACCOUNT[role.value])) return
  if (showFrame.value) frameKey.value++
}

// ── Reset: the seed again, an empty cart, no progress ──
const resetOpen = ref(false)
const resetDemo = async () => {
  const { resetDemoData } = await import('~/mocks/db')
  resetDemoData()
  localStorage.removeItem(VISITED_KEY)
  localStorage.removeItem('cart')
  resetOpen.value = false
  reloadNuxtApp({ path: '/guide', persistState: false })
}

// ── Result buttons ──
const PATH_LABELS: [RegExp, string][] = [
  [/^\/orders/, 'orders'], [/^\/dashboard/, 'dashboard'], [/^\/customers/, 'customers'], [/^\/items/, 'items'], [/^\/trips/, 'trips'],
  [/^\/branches/, 'branches'], [/^\/vehicles/, 'vehicles'], [/^\/staff/, 'staff'], [/^\/payments/, 'payments'], [/^\/shop/, 'shop'],
  [/^\/account/, 'account'], [/^\/checkout/, 'checkout'], [/^\/home$/, 'home'],
]
// The button names where it goes, e.g. "ดูออเดอร์ \"ยืนยันแล้ว\"" or "ดูแดชบอร์ด".
const resultLabel = (target: ResultTarget): string => {
  if (typeof target === 'string') {
    const key = PATH_LABELS.find(([re]) => re.test(target.split('?')[0]!))?.[1]
    return key ? t(`guide.seeAt.${key}`) : t('guide.seeResult')
  }
  if ('cart' in target) return t('guide.seeCart')
  return target.order ? t('guide.seeOrder', { status: orderStatusLabel(target.order) }) : t('guide.seeAt.orders')
}
// A result that is the very page the flow already opens needs no second button.
const showSeeResult = (flow: GuideFlow) => !!flow.result && !(typeof flow.result === 'string' && flow.result === flow.to && !flow.resultAs)

const openFlow = async (itemKey: string, flow: GuideFlow) => {
  if (busy.value) return
  if (flow.signOutFirst) {
    markVisited(itemKey, flow.key)
    await logout()
    await navigateTo(flow.to)
    return
  }
  if (!await runAs(flow.as)) return
  markVisited(itemKey, flow.key)
  await show(flow.to)
}

// The example cart of the promotion flow: items the promotion leaves out of
// its spend, and others that carry it past the limit.
const PROMO_CART = { branchId: 1, lines: [[1, 40], [6, 40], [13, 8], [8, 5]] as [number, number][] }
const fillPromoCart = async () => {
  const response = await $api.get<ApiResponse<Product[]>>(`/branches/${PROMO_CART.branchId}/products`)
  const cart = useCartStore()
  const products = response.data.data
  cart.$patch({ branchId: PROMO_CART.branchId, lines: [] })
  for (const [id, quantity] of PROMO_CART.lines) {
    const product = products.find(p => p.id === id)
    if (product) cart.add(PROMO_CART.branchId, product, quantity)
  }
  if (cart.isEmpty) throw new Error('no products')
}

// The page that already shows the flow's result; for an order, the first demo
// order that fits the flow. Nothing fits: the orders list, not a dead end.
const { $api } = useNuxtApp()
const openResult = async (itemKey: string, flow: GuideFlow) => {
  const target = flow.result
  if (busy.value || !target) return
  if (!await runAs(flow.resultAs ?? flow.as)) return
  markVisited(itemKey, flow.key)
  if (typeof target === 'string') return show(target)
  busy.value = true
  try {
    if ('cart' in target) {
      await fillPromoCart()
      await show('/checkout')
      return
    }
    const response = await $api.get<ApiResponse<Order[]>>('/orders', { params: { ...(target.order ? { status: target.order } : {}), per_page: 100 } })
    // The best fit first (how it is received, who it is priced for); any order in that status is better than none.
    const orders = response.data.data
    const found = orders.find(o => (!target.fulfillment || o.fulfillment === target.fulfillment) && (!target.match || target.match(o))) ?? (target.order ? orders[0] : undefined)
    if (!found) {
      // Nothing in that status (e.g. after a reseed): show the list instead of a dead end.
      error(t('guide.noResult'))
      await show(ORDERS)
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
