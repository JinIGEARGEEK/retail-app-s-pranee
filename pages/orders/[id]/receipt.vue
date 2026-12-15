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

    <!-- The document: A4-ish, plain, prints without the app chrome. -->
    <article
      v-else
      class="mx-auto max-w-3xl rounded-xl bg-white p-6 text-sm text-(--color-black) ring ring-(--color-card-border) sm:p-10 print:max-w-none print:rounded-none print:p-0 print:ring-0"
      data-cy="receipt"
    >
      <header class="flex flex-wrap items-start justify-between gap-4 border-b border-(--color-light-gray-2) pb-5">
        <div class="min-w-0">
          <p class="text-xs text-(--color-gray)">{{ t('orders.receipt.seller') }}</p>
          <p class="font-medium">{{ COMPANY.legalName }}</p>
          <p>{{ t('orders.receipt.taxId', { id: COMPANY.taxId }) }} · {{ t('orders.receipt.headOffice') }}</p>
          <p class="text-(--color-dark-gray)">{{ COMPANY.headOffice }}</p>
          <p class="text-(--color-dark-gray)">{{ t('orders.receipt.branch', { name: order.branch_name }) }} · {{ t('orders.receipt.tel', { tel: COMPANY.tel }) }}</p>
        </div>
        <div class="text-right">
          <p class="text-lg font-medium text-(--color-primary)" data-cy="receipt-title">{{ order.tax_invoice ? t('orders.receipt.titleFull') : t('orders.receipt.titleShort') }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('orders.receipt.original') }}</p>
          <dl class="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3 gap-y-0.5">
            <dt class="text-(--color-gray)">{{ t('orders.receipt.number') }}</dt>
            <dd data-cy="receipt-number">{{ documentNumber }}</dd>
            <dt class="text-(--color-gray)">{{ t('orders.receipt.date') }}</dt>
            <dd>{{ dateFormat(issuedAt) }}</dd>
            <dt class="text-(--color-gray)">{{ t('orders.receipt.order') }}</dt>
            <dd>{{ order.number }}</dd>
          </dl>
        </div>
      </header>

      <section class="border-b border-(--color-light-gray-2) py-4">
        <p class="text-xs text-(--color-gray)">{{ t('orders.receipt.buyer') }}</p>
        <template v-if="order.tax_invoice">
          <p class="font-medium" data-cy="receipt-buyer">{{ order.tax_invoice.name }}</p>
          <p>{{ t('orders.receipt.taxId', { id: order.tax_invoice.tax_id }) }} · {{ order.tax_invoice.branch_label }}</p>
          <p class="whitespace-pre-line text-(--color-dark-gray)">{{ order.tax_invoice.address }}</p>
        </template>
        <template v-else>
          <p class="font-medium" data-cy="receipt-buyer">{{ order.contact_name }}</p>
          <p class="text-(--color-dark-gray)">{{ phoneFormat(order.contact_tel) }}</p>
        </template>
      </section>

      <table class="mt-4 w-full border-collapse">
        <thead>
          <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
            <th class="w-10 py-2 font-normal">{{ t('orders.receipt.columns.no') }}</th>
            <th class="py-2 font-normal">{{ t('orders.receipt.columns.item') }}</th>
            <th class="py-2 text-right font-normal">{{ t('orders.receipt.columns.qty') }}</th>
            <th class="hidden py-2 text-right font-normal sm:table-cell print:table-cell">{{ t('orders.receipt.columns.price') }}</th>
            <th class="py-2 text-right font-normal">{{ t('orders.receipt.columns.amount') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, i) in order.items" :key="i" class="border-b border-(--color-light-gray-1) align-top">
            <td class="py-2 text-(--color-gray)">{{ i + 1 }}</td>
            <td class="py-2">
              {{ item.name }}
              <span v-if="item.sku" class="block text-xs text-(--color-gray)">{{ item.sku }}</span>
            </td>
            <td class="py-2 text-right whitespace-nowrap tabular-nums">{{ item.quantity.toLocaleString('en-US') }} {{ item.unit }}</td>
            <td class="hidden py-2 text-right tabular-nums sm:table-cell print:table-cell">{{ priceFormat(item.unit_price) }}</td>
            <td class="py-2 text-right tabular-nums">{{ priceFormat(item.line_total) }}</td>
          </tr>
        </tbody>
      </table>

      <dl class="mt-4 ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums" data-cy="receipt-totals">
        <dt>{{ t('orders.receipt.subtotal') }}</dt>
        <dd class="text-right">{{ priceFormat(order.subtotal) }}</dd>
        <template v-if="order.delivery_fee">
          <dt>{{ t('orders.receipt.delivery') }}</dt>
          <dd class="text-right">{{ priceFormat(order.delivery_fee) }}</dd>
        </template>
        <dt class="text-(--color-dark-gray)">{{ t('orders.receipt.beforeVat') }}</dt>
        <dd class="text-right text-(--color-dark-gray)">{{ priceFormat(beforeVat) }}</dd>
        <dt class="text-(--color-dark-gray)">{{ t('orders.receipt.vat', { rate: VAT_PERCENT }) }}</dt>
        <dd class="text-right text-(--color-dark-gray)" data-cy="receipt-vat">{{ priceFormat(vat) }}</dd>
        <dt class="mt-1 border-t border-(--color-light-gray-2) pt-2 font-medium">{{ t('orders.receipt.total') }}</dt>
        <dd class="mt-1 border-t border-(--color-light-gray-2) pt-2 text-right font-medium text-(--color-primary)" data-cy="receipt-total">{{ priceFormat(order.total) }}</dd>
      </dl>

      <p class="mt-6 text-xs text-(--color-gray)">{{ t('orders.receipt.paidBy') }}</p>
      <p class="mt-4 rounded-lg bg-(--color-warning-bg) px-3 py-2 text-center text-xs" data-cy="receipt-demo">{{ t('orders.receipt.demo') }}</p>
    </article>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { COMPANY } from '~/constants/company'
import { VAT_PERCENT } from '~/composables/utils/useMoney'
import { orderHasReceipt } from '~/composables/utils/useOrderStatus'

// Receipt / tax invoice for a paid order. Prices are VAT-inclusive, so the
// VAT is backed out of the total. Full form when the customer asked for a
// tax invoice at checkout; abbreviated otherwise. Print = browser PDF.
const { t } = useI18n()
const route = useRoute()

definePageMeta({ hideTabBar: true })

const { dateFormat, phoneFormat, priceFormat } = useFormatter()
const { notifyLoadError } = useApiErrorNotifier()
const ordersStore = useOrdersStore()

const order = ref<Order | null>(null)
const loading = ref(true)

useHead({ title: computed(() => (order.value ? t('orders.receipt.pageTitle', { number: order.value.number }) : t('orders.detail.pageTitle'))) })

const available = computed(() => !!order.value && orderHasReceipt(order.value.status))
const documentNumber = computed(() => `RC-${order.value?.number.replace(/^SP-?/, '') ?? ''}`)
// Issued when the payment was accepted.
const issuedAt = computed(() => order.value?.status_history.find(h => h.status === 'confirmed')?.created_at ?? order.value?.created_at ?? new Date())
const vat = computed(() => roundSatang(((order.value?.total ?? 0) * VAT_PERCENT) / (100 + VAT_PERCENT)))
const beforeVat = computed(() => roundSatang((order.value?.total ?? 0) - vat.value))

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
