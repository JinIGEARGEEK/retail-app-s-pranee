<template>
  <div class="flex min-h-[calc(100vh-var(--layout-header-height)-8rem)] flex-col">
    <div class="flex flex-1 flex-col items-center justify-center px-2 py-10 text-center" data-cy="order-placed">
      <div class="flex size-36 items-center justify-center rounded-full bg-white/70 shadow-soft ring-1 ring-white backdrop-blur">
        <!-- Placed without a slip: a blue "pay next" mark instead of the green tick. -->
        <div
          class="flex size-24 items-center justify-center rounded-full bg-linear-to-br shadow-lg ring-4 ring-white"
          :class="unpaid || awaitingApproval ? 'from-(--color-chart-1) to-(--color-brand-blue) shadow-(--color-brand-blue)/25' : 'from-(--color-success-toast) to-(--color-success-text) shadow-(--color-success-toast)/30'"
        >
          <UIcon :name="awaitingApproval ? 'material-symbols:approval-outline' : unpaid ? 'material-symbols:qr-code-2' : 'material-symbols:check-rounded'" class="size-14 text-white" />
        </div>
      </div>
      <h2 class="mt-6 text-xl font-medium text-(--color-brand-ink)">{{ awaitingApproval ? t('checkout.success.approvalTitle') : unpaid ? t('checkout.success.unpaidTitle') : t('checkout.success.title') }}</h2>
      <p class="mt-2 max-w-sm text-(--color-gray)" data-cy="order-placed-message">{{ awaitingApproval ? t('checkout.success.approvalDescription') : unpaid ? t('checkout.success.unpaidDescription') : t('checkout.success.description') }}</p>

      <dl v-if="order" class="mt-6 grid w-full max-w-sm grid-cols-2 gap-3">
        <div class="rounded-3xl bg-white/90 px-4 py-3.5 shadow-soft ring-1 ring-white backdrop-blur">
          <dt class="text-xs text-(--color-gray)">{{ t('checkout.success.number') }}</dt>
          <dd class="font-medium" data-cy="order-placed-number">{{ order.number }}</dd>
        </div>
        <div class="rounded-3xl bg-white/90 px-4 py-3.5 shadow-soft ring-1 ring-white backdrop-blur">
          <dt class="text-xs text-(--color-gray)">{{ t('checkout.success.total') }}</dt>
          <dd class="font-medium text-(--color-brand-ink)">{{ currency(order.total) }}</dd>
        </div>
      </dl>
    </div>

    <div class="fixed inset-x-0 bottom-0 z-20 rounded-t-3xl bg-white/85 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_30px_-10px_rgb(46_49_146/0.25)] backdrop-blur-xl md:static md:rounded-none md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
      <div class="mx-auto grid max-w-md grid-cols-2 gap-3">
        <ButtonPrimary cancel block pill :label="t('checkout.success.shopMore')" to="/shop" :loading-auto="false" data-cy="order-placed-shop" />
        <ButtonPrimary
          block
          pill
          :label="unpaid ? t('checkout.success.payNow') : t('checkout.success.track')"
          :to="orderId ? `/orders/${orderId}` : '/orders'"
          :loading-auto="false"
          data-cy="order-placed-track"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Shown once an order is placed (checkout replaces itself with this page,
// so Back doesn't return to an emptied checkout).
const { t } = useI18n()

definePageMeta({ hideTabBar: true })
useHead({ title: t('checkout.success.pageTitle') })

const route = useRoute()
const { currency } = useFormatter()
const ordersStore = useOrdersStore()

const orderId = computed(() => {
  const id = Number(route.query.order)
  return Number.isInteger(id) && id > 0 ? id : null
})
const order = ref<Order | null>(null)
// Placed without a slip: the next step is paying, on the order page.
const unpaid = computed(() => order.value?.status === 'awaiting_payment')
// Over the branch's limits: the shop approves it before any payment.
const awaitingApproval = computed(() => order.value?.status === 'pending_approval')

onMounted(async () => {
  if (!orderId.value) return
  // The number/amount are a nice-to-have; the buttons work without them.
  order.value = await ordersStore.fetchOne(orderId.value).catch(() => null)
})
</script>
