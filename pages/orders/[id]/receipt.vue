<template>
  <div>
    <div class="print:hidden">
      <PageHeader :title="order ? t('orders.receipt.pageTitle', { number: order.number }) : t('orders.detail.pageTitle')" @back="navigateTo(`/orders/${route.params.id}`)">
        <template v-if="order && available" #actions>
          <ButtonPrimary icon="material-symbols:print-outline" small :label="t('orders.receipt.print')" :loading-auto="false" data-cy="receipt-print" @click="print" />
        </template>
      </PageHeader>
    </div>

    <DetailSkeleton v-if="loading" :header="false" />
    <NotFoundState v-else-if="!order" :message="t('orders.detail.notFound')" back-to="/orders" />
    <UAlert v-else-if="!available" color="warning" variant="subtle" icon="material-symbols:info-outline" :title="t('orders.receipt.notAvailable')" data-cy="receipt-unavailable" />

    <OrderReceiptDocument v-else :order="order" :document-number="documentNumber" :issued-at="issuedAt" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { orderHasReceipt } from '~/composables/utils/useOrderStatus'

// Receipt / tax invoice for a paid order. Prices are VAT-inclusive, so the
// VAT is backed out of the total. Full form when the customer asked for a
// tax invoice at checkout; abbreviated otherwise. Print = browser PDF.
const { t } = useI18n()
const route = useRoute()

definePageMeta({ hideTabBar: true })

const { notifyLoadError } = useApiErrorNotifier()
const ordersStore = useOrdersStore()

const order = ref<Order | null>(null)
const loading = ref(true)

useHead({ title: computed(() => (order.value ? t('orders.receipt.pageTitle', { number: order.value.number }) : t('orders.detail.pageTitle'))) })

const available = computed(() => !!order.value && orderHasReceipt(order.value.status))
const documentNumber = computed(() => `RC-${order.value?.number.replace(/^SP-?/, '') ?? ''}`)
// Issued when the payment was accepted.
const issuedAt = computed(() => order.value?.status_history.find(h => h.status === 'confirmed')?.created_at ?? order.value?.created_at ?? new Date())

const print = () => window.print()

onMounted(async () => {
  try {
    order.value = await ordersStore.fetchOne(Number(route.params.id))
  } catch (err) {
    if (getApiErrorStatus(err) !== 404) notifyLoadError(err, () => {})
  } finally {
    loading.value = false
  }
})
</script>
