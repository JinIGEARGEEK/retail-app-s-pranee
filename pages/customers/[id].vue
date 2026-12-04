<template>
  <div>
    <PageHeader :title="t('customers.detail.pageTitle')" @back="navigateTo('/customers')">
      <template v-if="customer && !customer.is_active" #actions>
        <UBadge color="neutral" variant="outline" data-cy="customer-disabled-badge">{{ t('customers.status.inactive') }}</UBadge>
      </template>
    </PageHeader>

    <DetailSkeleton v-if="loading" />
    <NotFoundState v-else-if="!customer" :message="t('customers.detail.notFound')" back-to="/customers" />

    <div v-else class="flex flex-col gap-4" data-cy="customer-detail">
      <UAlert
        v-if="!customer.is_active"
        color="neutral"
        variant="subtle"
        icon="material-symbols:block"
        :title="t('customers.detail.disabled')"
        :description="t('customers.detail.disabledHint')"
        data-cy="customer-disabled"
      />

      <!-- Who they are + one-tap contact -->
      <div class="flex flex-wrap items-center gap-4 rounded-xl bg-white p-4 ring ring-(--color-card-border) sm:p-5">
        <UAvatar :text="nameInitials(customer.first_name, customer.last_name)" size="xl" class="bg-(--color-primary-bg) text-(--color-primary)" />
        <div class="min-w-0 flex-1 basis-56">
          <p class="flex flex-wrap items-center gap-2">
            <span class="text-lg font-medium" data-cy="customer-name">{{ fullName }}</span>
            <CustomerSegmentBadge :segment="customer.segment" data-cy="customer-segment" />
            <UBadge v-if="customer.price_tier === 'contractor'" color="primary" variant="subtle" icon="material-symbols:engineering-outline" data-cy="customer-tier-badge">
              {{ t('global.priceTier.contractor') }}
            </UBadge>
          </p>
          <p class="text-sm text-(--color-dark-gray)">{{ phoneFormat(customer.tel) }} · {{ customer.email }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('customers.detail.memberSince', { date: dateFormat(customer.created_at) }) }}</p>
        </div>
        <div class="flex gap-2">
          <UButton :to="`tel:${customer.tel}`" color="neutral" variant="soft" class="rounded-lg" icon="material-symbols:call-outline" :label="t('customers.detail.call')" data-cy="customer-call" />
          <UButton :to="`mailto:${customer.email}`" color="neutral" variant="soft" class="rounded-lg" icon="material-symbols:mail-outline" :label="t('customers.detail.email')" />
          <UButton color="neutral" variant="outline" class="rounded-lg" icon="material-symbols:edit-outline" :label="t('customers.edit.open')" data-cy="customer-edit" @click="() => { editOpen = true }" />
        </div>
      </div>

      <div class="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <DashboardStatTile
          :label="t('customers.detail.tiles.orders')"
          :value="numberFormat(customer.orders)"
          icon="material-symbols:receipt-long-outline"
          :hint="ordersHint"
          data-cy="customer-tile-orders"
        />
        <DashboardStatTile :label="t('customers.detail.tiles.spent')" :value="currency(customer.total_spent)" icon="material-symbols:payments-outline" :hint="t('customers.detail.tiles.spentHint')" data-cy="customer-tile-spent" />
        <DashboardStatTile :label="t('customers.detail.tiles.average')" :value="currency(customer.average_order)" icon="material-symbols:shopping-basket-outline" />
        <DashboardStatTile
          :label="t('customers.detail.tiles.lastOrder')"
          :value="customer.last_order_at ? dateFormat(customer.last_order_at) : '–'"
          icon="material-symbols:event-outline"
          :hint="customer.last_order_at ? undefined : t('customers.never')"
        />
      </div>

      <!-- How they buy: per month and per branch -->
      <div class="grid gap-4 lg:grid-cols-2">
        <UCard>
          <template #header>
            <p class="font-medium">{{ t('customers.detail.monthly.title') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('customers.detail.monthly.hint') }}</p>
          </template>
          <CustomerMonthlyChart :months="customer.by_month" />
        </UCard>

        <UCard :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <p class="font-medium">{{ t('customers.detail.branches.title') }}</p>
            <p class="text-xs text-(--color-gray)">{{ t('customers.detail.branches.hint') }}</p>
          </template>
          <p v-if="!customer.by_branch.length" class="px-4 py-10 text-center text-sm text-(--color-gray)">{{ t('customers.detail.branches.empty') }}</p>
          <ul v-else class="divide-y divide-(--color-light-gray-2)" data-cy="customer-branches">
            <li v-for="b in customer.by_branch" :key="b.branch_id" class="px-4 py-3" :data-cy="`customer-branch-${b.branch_id}`">
              <div class="flex items-baseline justify-between gap-3 text-sm">
                <span class="flex min-w-0 items-center gap-1.5">
                  <UIcon name="material-symbols:storefront-outline" class="size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
                  <span class="truncate">{{ b.branch_name }}</span>
                </span>
                <span class="shrink-0 font-medium tabular-nums" :data-cy="`customer-branch-${b.branch_id}-spent`">{{ currency(b.total_spent) }}</span>
              </div>
              <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
                <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${b.share}%` }" />
              </div>
              <dl class="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
                <div>
                  <dt class="text-(--color-gray)">{{ t('customers.detail.branches.orders') }}</dt>
                  <dd class="tabular-nums">{{ numberFormat(b.orders) }}</dd>
                </div>
                <div>
                  <dt class="text-(--color-gray)">{{ t('customers.detail.branches.average') }}</dt>
                  <dd class="tabular-nums">{{ currency(b.average_order) }}</dd>
                </div>
                <div>
                  <dt class="text-(--color-gray)">{{ t('customers.detail.branches.last') }}</dt>
                  <dd class="tabular-nums">{{ b.last_order_at ? dateFormat(b.last_order_at) : '–' }}</dd>
                </div>
                <div>
                  <dt class="text-(--color-gray)">{{ t('customers.detail.branches.spent') }}</dt>
                  <dd class="tabular-nums">{{ t('customers.detail.branches.share', { pct: b.share }) }}</dd>
                </div>
              </dl>
            </li>
          </ul>
        </UCard>
      </div>

      <div class="grid gap-4 lg:grid-cols-3">
        <!-- Order history -->
        <UCard class="lg:col-span-2" :ui="{ body: 'p-0 sm:p-0' }">
          <template #header>
            <p class="font-medium">{{ t('customers.detail.orders') }}</p>
          </template>
          <div v-if="ordersLoading && !orders.length" class="flex flex-col gap-2 p-4">
            <USkeleton v-for="n in 3" :key="n" class="h-12 rounded-lg" />
          </div>
          <p v-else-if="!orders.length" class="px-4 py-10 text-center text-sm text-(--color-gray)">{{ t('customers.detail.ordersEmpty') }}</p>
          <ul v-else class="divide-y divide-(--color-light-gray-2)" data-cy="customer-orders">
            <li v-for="order in orders" :key="order.id">
              <NuxtLink :to="`/orders/${order.id}`" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 transition-colors hover:bg-(--color-light-gray-1)" :data-cy="`customer-order-${order.id}`">
                <div class="min-w-0 flex-1 basis-40">
                  <p class="text-sm font-medium text-(--color-primary)">{{ order.number }}</p>
                  <p class="truncate text-xs text-(--color-gray)">
                    {{ dateTimeFormat(order.created_at) }} · {{ order.branch_name }} · {{ t(`global.fulfillment.${order.fulfillment}`) }}
                  </p>
                </div>
                <span class="text-sm tabular-nums">{{ currency(order.total) }}</span>
                <OrderStatusBadge :status="order.status" size="sm" />
              </NuxtLink>
            </li>
          </ul>
          <div v-if="orders.length < ordersTotal" class="border-t border-(--color-light-gray-2) p-3 text-center">
            <UButton color="neutral" variant="ghost" class="rounded-lg" :label="t('global.loadMore')" :loading="ordersLoading" data-cy="customer-orders-more" @click="loadOrders(ordersPage + 1)" />
          </div>
        </UCard>

        <!-- Phone: the note and profile before the (long) order history. -->
        <div class="order-first flex flex-col gap-4 lg:order-none">
          <CustomerNotePanel v-model:note="customer.note" :customer-id="customer.id" />

          <UCard>
            <template #header>
              <p class="font-medium">{{ t('customers.detail.profile') }}</p>
            </template>
            <dl class="flex flex-col gap-3 text-sm">
              <div>
                <dt class="text-xs text-(--color-gray)">{{ t('customers.detail.segment') }}</dt>
                <dd class="mt-0.5">
                  <span class="flex items-center gap-1.5">
                    <UIcon :name="SEGMENT_STYLE[customer.segment].icon" class="size-4 text-(--color-primary)" aria-hidden="true" />
                    {{ segmentLabel(customer.segment) }}
                  </span>
                  <span class="text-xs text-(--color-gray)">{{ segmentRule(customer.segment) }}</span>
                </dd>
              </div>
              <div v-if="customer.first_order_at" class="grid grid-cols-2 gap-3">
                <div>
                  <dt class="text-xs text-(--color-gray)">{{ t('customers.detail.firstOrder') }}</dt>
                  <dd>{{ dateFormat(customer.first_order_at) }}</dd>
                </div>
                <div>
                  <dt class="text-xs text-(--color-gray)">{{ t('customers.detail.recent') }}</dt>
                  <dd class="tabular-nums" data-cy="customer-orders-90d">{{ numberFormat(customer.orders_90d) }}</dd>
                </div>
                <div class="col-span-2">
                  <dt class="text-xs text-(--color-gray)">{{ t('customers.detail.frequency') }}</dt>
                  <dd data-cy="customer-frequency">
                    {{ customer.days_between_orders == null
                      ? t('customers.detail.frequencyNone')
                      : t('customers.detail.frequencyValue', { days: frequencyDays }, Math.max(1, Math.round(customer.days_between_orders))) }}
                  </dd>
                </div>
              </div>
              <div v-if="customer.favourite_branch">
                <dt class="text-xs text-(--color-gray)">{{ t('customers.detail.favouriteBranch') }}</dt>
                <dd>{{ customer.favourite_branch }}</dd>
              </div>
              <div v-if="customer.orders">
                <dt class="text-xs text-(--color-gray)">{{ t('customers.detail.delivery') }}</dt>
                <dd>
                  {{ t('customers.detail.deliveryShare', { pct: customer.delivery_share }) }}
                  <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
                    <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${customer.delivery_share}%` }" />
                  </div>
                </dd>
              </div>
              <div>
                <dt class="text-xs text-(--color-gray)">{{ t('customers.detail.addresses') }}</dt>
                <dd v-if="!customer.addresses.length" class="text-(--color-gray)">{{ t('customers.detail.noAddresses') }}</dd>
                <dd v-for="address in customer.addresses" v-else :key="address" class="mt-1 flex gap-2 whitespace-pre-line">
                  <UIcon name="material-symbols:location-on-outline" class="mt-0.5 size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
                  {{ address }}
                </dd>
              </div>
            </dl>
          </UCard>

          <UCard>
            <template #header>
              <p class="font-medium">{{ t('customers.detail.products.title') }}</p>
              <p class="text-xs text-(--color-gray)">{{ t('customers.detail.products.hint') }}</p>
            </template>
            <p v-if="!customer.top_products.length" class="text-sm text-(--color-gray)">{{ t('customers.detail.products.empty') }}</p>
            <ol v-else class="flex flex-col gap-2.5" data-cy="customer-products">
              <li v-for="p in customer.top_products" :key="p.product_id" class="text-sm">
                <div class="flex items-baseline justify-between gap-3">
                  <NuxtLink :to="`/items/${p.product_id}`" class="truncate text-(--color-primary) hover:underline">{{ p.name }}</NuxtLink>
                  <span class="shrink-0 tabular-nums">{{ currency(p.sales) }}</span>
                </div>
                <p class="text-xs text-(--color-gray)">{{ t('customers.detail.products.bought', { quantity: numberFormat(p.quantity), unit: p.unit }) }}</p>
              </li>
            </ol>
          </UCard>

          <UCard v-if="userStore.isAdmin">
            <template #header>
              <p class="font-medium">{{ t('customers.detail.account.heading') }}</p>
            </template>
            <!-- Which price list they buy at; saves straight away. -->
            <fieldset class="mb-4">
              <legend class="mb-1 text-sm">{{ t('customers.detail.tier.label') }}</legend>
              <p class="mb-2 text-xs text-(--color-gray)">{{ t('customers.detail.tier.hint') }}</p>
              <div class="grid grid-cols-2 gap-1 rounded-lg bg-(--color-light-gray-1) p-1" role="radiogroup" :aria-label="t('customers.detail.tier.label')">
                <button
                  v-for="tier in (['general', 'contractor'] as const)"
                  :key="tier"
                  type="button"
                  role="radio"
                  :aria-checked="customer.price_tier === tier"
                  :disabled="savingTier"
                  class="cursor-pointer rounded-lg px-3 py-2 text-sm transition-colors disabled:cursor-wait"
                  :class="customer.price_tier === tier ? 'bg-white text-(--color-primary) shadow-sm' : 'text-(--color-dark-gray) hover:text-(--color-black)'"
                  :data-cy="`customer-tier-${tier}`"
                  @click="setTier(tier)"
                >
                  {{ t(`global.priceTier.${tier}`) }}
                </button>
              </div>
            </fieldset>
            <UButton
              v-if="customer.is_active"
              block
              color="error"
              variant="outline"
              class="rounded-lg"
              icon="material-symbols:block"
              :label="t('customers.detail.account.disable')"
              data-cy="customer-disable"
              @click="() => { disableOpen = true }"
            />
            <UButton
              v-else
              block
              color="primary"
              variant="outline"
              class="rounded-lg"
              icon="material-symbols:check-circle-outline"
              :label="t('customers.detail.account.enable')"
              :loading="toggling"
              data-cy="customer-enable"
              @click="setActive(true)"
            />
          </UCard>
        </div>
      </div>
    </div>

    <CustomerEditModal v-if="customer" v-model:open="editOpen" :customer="customer" @saved="(saved) => { customer = saved }" />
    <ConfirmDeleteModal
      v-model:open="disableOpen"
      :title="t('customers.detail.account.disableTitle', { name: customer?.first_name ?? '' })"
      :body="t('customers.detail.account.disableBody')"
      :confirm-label="t('customers.detail.account.disable')"
      @confirm="setActive(false)"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { nameInitials } from '~/composables/utils/useInitials'
import { useSegmentText } from '~/composables/utils/useCustomerSegment'
import { SEGMENT_STYLE } from '~/constants/customerSegments'

// Staff → one customer: contact, how they buy, their orders (only those at
// the viewer's branches) and a team note. Admin can disable the account.
const { t } = useI18n()
const route = useRoute()

const { currency, numberFormat, dateFormat, dateTimeFormat, phoneFormat } = useFormatter()
const { success } = useNotify()
const { notifyApiError, notifyLoadError } = useApiErrorNotifier()
const customersStore = useCustomersStore()
const ordersStore = useOrdersStore()
const userStore = useUserStore()
const { label: segmentLabel, rule: segmentRule } = useSegmentText()

const id = computed(() => Number(route.params.id))
const customer = ref<CustomerDetail | null>(null)
const loading = ref(true)
const fullName = computed(() => (customer.value ? `${customer.value.first_name} ${customer.value.last_name}`.trim() : ''))

useHead({ title: computed(() => fullName.value || t('customers.detail.pageTitle')) })

const frequencyDays = computed(() => {
  const d = customer.value?.days_between_orders
  return d == null ? '' : (d < 10 ? String(Math.round(d * 10) / 10) : String(Math.round(d)))
})

const ordersHint = computed(() => {
  const c = customer.value
  if (!c) return undefined
  const parts = [
    c.open_orders ? t('customers.detail.tiles.openHint', { count: c.open_orders }) : '',
    c.cancelled_orders ? t('customers.detail.tiles.cancelledHint', { count: c.cancelled_orders }) : '',
  ].filter(Boolean)
  return parts.join(' · ') || undefined
})

// ── Orders, newest first, 10 at a time ──
const orders = ref<Order[]>([])
const ordersTotal = ref(0)
const ordersPage = ref(1)
const ordersLoading = ref(false)

const loadOrders = async (pageNo = 1) => {
  ordersLoading.value = true
  try {
    const { items, total } = await ordersStore.fetchList({ customer_id: id.value, per_page: 10, page: pageNo, sort: '-created_at' })
    orders.value = pageNo === 1 ? items : [...orders.value, ...items]
    ordersTotal.value = total
    ordersPage.value = pageNo
  } catch (err) {
    notifyApiError(err)
  } finally {
    ordersLoading.value = false
  }
}

const load = async () => {
  loading.value = true
  try {
    customer.value = await customersStore.fetchOne(id.value)
    loadOrders()
  } catch (err) {
    customer.value = null
    if (getApiErrorStatus(err) !== 404) notifyLoadError(err, load)
  } finally {
    loading.value = false
  }
}
onMounted(load)

// ── Admin: price tier ──
const savingTier = ref(false)
const setTier = async (tier: PriceTier) => {
  if (!customer.value || savingTier.value || customer.value.price_tier === tier) return
  savingTier.value = true
  try {
    customer.value = await customersStore.setPriceTier(customer.value.id, tier)
    success(t('customers.detail.tier.saved', { name: customer.value.first_name, tier: t(`global.priceTier.${tier}`) }))
  } catch (err) {
    notifyApiError(err)
  } finally {
    savingTier.value = false
  }
}

// ── Admin: disable / enable ──
// ── Staff: edit name / phone / email ──
const editOpen = ref(false)

const disableOpen = ref(false)
const toggling = ref(false)

const setActive = async (isActive: boolean) => {
  if (!customer.value || toggling.value) return
  toggling.value = true
  try {
    customer.value = await customersStore.setActive(customer.value.id, isActive)
    disableOpen.value = false
    success(t(isActive ? 'customers.detail.account.enabledDone' : 'customers.detail.account.disabledDone', { name: customer.value.first_name }))
  } catch (err) {
    notifyApiError(err)
  } finally {
    toggling.value = false
  }
}
</script>
