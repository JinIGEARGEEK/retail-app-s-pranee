<template>
  <div class="flex min-h-[calc(100vh-var(--layout-header-height)-8rem)] flex-col">
    <div class="flex flex-1 flex-col items-center justify-center px-2 py-10 text-center" data-cy="order-placed">
      <div class="flex size-36 items-center justify-center rounded-full bg-(--color-success-toast-bg)">
        <div class="flex size-24 items-center justify-center rounded-full bg-(--color-success-toast) ring-4 ring-white">
          <UIcon name="material-symbols:check-rounded" class="size-14 text-white" />
        </div>
      </div>
      <h2 class="mt-6 text-xl font-medium">{{ t('checkout.success.title') }}</h2>
      <p class="mt-2 max-w-sm text-(--color-gray)">{{ t('checkout.success.description') }}</p>

      <dl v-if="order" class="mt-6 grid w-full max-w-sm grid-cols-2 gap-px overflow-hidden rounded-xl bg-(--color-light-gray-2) ring ring-(--color-card-border)">
        <div class="bg-white px-4 py-3">
          <dt class="text-xs text-(--color-gray)">{{ t('checkout.success.number') }}</dt>
          <dd class="font-medium" data-cy="order-placed-number">{{ order.number }}</dd>
        </div>
        <div class="bg-white px-4 py-3">
          <dt class="text-xs text-(--color-gray)">{{ t('checkout.success.total') }}</dt>
          <dd class="font-medium text-(--color-primary)">{{ currency(order.total) }}</dd>
        </div>
      </dl>
    </div>

    <div class="fixed inset-x-0 bottom-0 z-20 border-t border-(--color-light-gray-2) bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0">
      <div class="mx-auto grid max-w-md grid-cols-2 gap-3">
        <ButtonPrimary cancel block :label="t('checkout.success.shopMore')" to="/shop" :loading-auto="false" data-cy="order-placed-shop" />
        <ButtonPrimary
          block
          :label="t('checkout.success.track')"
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

onMounted(async () => {
  if (!orderId.value) return
  // The number/amount are a nice-to-have; the buttons work without them.
  order.value = await ordersStore.fetchOne(orderId.value).catch(() => null)
})
</script>
