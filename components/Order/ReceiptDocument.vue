<template>
<!-- The document: A4-ish, plain, prints without the app chrome. -->
<article
  class="mx-auto rounded-xl bg-white text-(--color-black) ring ring-(--color-card-border)"
  :class="compact ? 'p-4 text-xs' : 'max-w-3xl p-6 text-sm sm:p-10 print:max-w-none print:rounded-none print:p-0 print:ring-0'"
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
        <th class="py-2 text-right font-normal" :class="compact ? '' : 'hidden sm:table-cell print:table-cell'">{{ t('orders.receipt.columns.price') }}</th>
        <th class="py-2 text-right font-normal">{{ t('orders.receipt.columns.amount') }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(item, i) in order.items" :key="i" class="border-b border-(--color-light-gray-1) align-top">
        <td class="py-2 text-(--color-gray)">{{ i + 1 }}</td>
        <td class="py-2">
          {{ item.name }}
          <span v-if="item.spec?.length" class="block text-xs text-(--color-gray)">{{ item.spec.map(r => `${r.label} ${r.value}`).join(' · ') }}</span>
          <span v-if="item.sku" class="block text-xs text-(--color-gray)">{{ item.sku }}</span>
        </td>
        <td class="py-2 text-right whitespace-nowrap tabular-nums">{{ item.quantity.toLocaleString('en-US') }} {{ item.unit }}</td>
        <td class="py-2 text-right tabular-nums" :class="compact ? '' : 'hidden sm:table-cell print:table-cell'">{{ priceFormat(item.unit_price) }}</td>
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
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { COMPANY } from '~/constants/company'
import { VAT_PERCENT } from '~/composables/utils/useMoney'

// The receipt / tax invoice document, for a real order (the receipt page) and
// for the order being drafted (the create page's live preview). Prices are
// VAT-inclusive, so the VAT is backed out of the total. Full form when the
// order carries tax-invoice details; abbreviated otherwise.
export type ReceiptData = Pick<Order, 'number' | 'branch_name' | 'tax_invoice' | 'contact_name' | 'contact_tel' | 'items' | 'subtotal' | 'delivery_fee' | 'total'>

const props = defineProps<{ order: ReceiptData, documentNumber: string, issuedAt: string | Date, compact?: boolean }>()

const { t } = useI18n()
const { dateFormat, phoneFormat, priceFormat } = useFormatter()

const vat = computed(() => roundSatang((props.order.total * VAT_PERCENT) / (100 + VAT_PERCENT)))
const beforeVat = computed(() => roundSatang(props.order.total - vat.value))
</script>
