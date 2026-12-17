<template>
  <UModal v-model:open="open" :title="product ? product.name : t('shop.custom.title')" :description="description">
    <template #body>
      <div v-if="product?.custom" class="flex flex-col gap-4">
        <ShopCustomizeForm :key="resetKey" v-model="config" :spec="product.custom" :rate="product.price" :unit="product.unit" />
        <div class="flex items-center justify-between gap-3">
          <span class="text-sm text-(--color-brand-ink)">{{ t('shop.custom.quantity') }} ({{ product.unit }})</span>
          <ShopQuantityStepper v-model="quantity" pill data-cy="customize-quantity" />
        </div>
        <p v-if="total != null" class="flex items-baseline justify-between gap-3 border-t border-(--color-light-gray-2) pt-3">
          <span class="text-sm text-(--color-gray)">{{ t('shop.custom.total') }}</span>
          <span class="text-xl font-medium text-(--color-brand-ink)" data-cy="customize-total">{{ currency(total) }}</span>
        </p>
      </div>
    </template>
    <template #footer>
      <div class="grid w-full grid-cols-2 gap-3">
        <ButtonPrimary cancel pill block :label="t('items.form.cancel')" :loading-auto="false" data-cy="customize-cancel" @click="open = false" />
        <ButtonPrimary pill block :label="confirmLabel ?? t('shop.custom.addToCart')" :disabled="unit == null" :loading-auto="false" data-cy="customize-confirm" @click="confirm" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { configProblem, customUnitPrice } from '~/composables/utils/useMadeToOrder'

// The dialog for a made-to-order item: sizes and options, how many, and the
// price as it adds up. Used by the shop card and the staff order form.
const props = defineProps<{ product: Product | null, confirmLabel?: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [config: LineConfig, quantity: number] }>()

const { t } = useI18n()
const { currency } = useFormatter()

const config = ref<LineConfig>({ sizes: {}, options: {} })
const quantity = ref(1)
const resetKey = ref(0)
// A fresh question each time it opens.
watch(open, (isOpen) => {
  if (!isOpen) return
  config.value = { sizes: {}, options: {} }
  quantity.value = 1
  resetKey.value++
})

const unit = computed(() => (props.product?.custom && !configProblem(props.product.custom, config.value) ? customUnitPrice(props.product.custom, props.product.price, config.value) : null))
const total = computed(() => (unit.value == null ? null : roundSatang(unit.value * quantity.value)))
const description = computed(() => {
  const lead = props.product?.custom?.lead_days
  return lead != null ? t('shop.custom.lead', { n: lead }) : undefined
})

const confirm = () => {
  if (unit.value == null) return
  emit('confirm', config.value, quantity.value)
  open.value = false
}
</script>
