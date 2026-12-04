<template>
  <article
    class="flex overflow-hidden rounded-xl bg-white ring ring-(--color-card-border)"
    :data-cy="`product-card-${product.id}`"
  >
    <div class="relative w-24 shrink-0 self-stretch sm:w-36">
      <div class="absolute inset-0">
        <ShopProductImage :src="product.image_url" :alt="product.name" :icon="categoryIcon" />
      </div>
      <UBadge v-if="!product.in_stock" color="neutral" variant="solid" size="sm" class="absolute top-1.5 left-1.5">
        {{ t('shop.outOfStock') }}
      </UBadge>
      <UBadge v-else-if="inCart" variant="solid" size="sm" class="absolute top-1.5 left-1.5 bg-(--color-brand-yellow) text-(--color-brand-ink) shadow-sm" data-cy="product-in-cart">
        {{ t('shop.inCart', { count: inCart }) }}
      </UBadge>
    </div>

    <div class="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
      <!-- Name (what it is) → description (detail, one line) → SKU (a code
      tag, so it never reads as more description). -->
      <p class="line-clamp-2 text-sm leading-snug font-medium sm:text-base">{{ product.name }}</p>
      <p v-if="product.description" class="mt-0.5 line-clamp-1 text-xs text-(--color-gray) sm:text-sm">{{ product.description }}</p>
      <span
        class="mt-1.5 inline-flex w-fit items-center gap-1 rounded bg-(--color-light-gray-1) px-1.5 py-0.5 text-[11px] leading-none tracking-wide text-(--color-dark-gray) ring ring-(--color-light-gray-2)"
        :aria-label="t('shop.sku', { sku: product.sku })"
      >
        <UIcon name="material-symbols:barcode" class="size-3" aria-hidden="true" />
        {{ product.sku }}
      </span>
      <!-- Contractor accounts: their price, with the general one struck through. -->
      <p v-if="discounted" class="mt-auto flex flex-wrap items-center gap-x-1.5 pt-2 text-xs" :data-cy="`product-contractor-${product.id}`">
        <span class="rounded bg-(--color-primary-bg) px-1.5 py-0.5 text-[11px] leading-none text-(--color-primary)">{{ t('global.priceTier.contractor') }}</span>
        <s class="text-(--color-gray)" :aria-label="t('shop.generalPrice', { price: currency(product.general_price) })">{{ currency(product.general_price) }}</s>
      </p>
      <div class="flex flex-wrap items-baseline gap-x-1" :class="discounted ? 'pt-0.5' : 'mt-auto pt-2'">
        <span class="text-base font-medium text-(--color-primary) sm:text-lg" :data-cy="`product-price-${product.id}`">{{ currency(product.price) }}</span>
        <span class="text-xs text-(--color-gray)">/ {{ product.unit }}</span>
        <span
          v-if="product.in_stock"
          class="ml-auto text-xs"
          :class="isLow ? 'font-medium text-(--color-danger-text)' : 'text-(--color-gray)'"
          :data-cy="`product-remaining-${product.id}`"
        >{{ t('shop.remaining', { count: product.stock, unit: product.unit }) }}</span>
      </div>
      <div class="mt-1.5 flex items-center gap-2">
        <ShopQuantityStepper v-model="quantity" compact :max="addable" :disabled="!canAdd" />
        <ButtonPrimary
          class="ml-auto px-4"
          fit-content
          icon="material-symbols:add-shopping-cart"
          :label="product.in_stock && !canAdd ? t('shop.allInCart') : t('shop.add')"
          :disabled="!canAdd"
          :loading-auto="false"
          small
          :data-cy="`product-add-${product.id}`"
          @click="onAdd"
        />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MAX_LINE_QUANTITY } from '~/stores/cart'

// One catalog row: photo on the left, name/description/price and the add
// controls on the right — reads well one-per-row on a phone.
const props = defineProps<{
  product: Product
  branchId: number
  categoryIcon?: string
}>()

// Contractor accounts get a lower price on some items (general_price is the
// list price; older cart snapshots may not carry it).
const discounted = computed(() => (props.product.general_price ?? props.product.price) > props.product.price)

const { t } = useI18n()
const { currency } = useFormatter()
const { success } = useNotify()
const cartStore = useCartStore()

const quantity = ref(1)
const inCart = computed(() => cartStore.quantityOf(props.product.id))

// Stock left to add: what the branch has minus what this branch's cart
// already holds (another branch's cart gets replaced on add, so it doesn't count).
const LOW_STOCK = 10
const isLow = computed(() => props.product.stock <= LOW_STOCK)
const inThisCart = computed(() => (cartStore.branchId === props.branchId ? inCart.value : 0))
const addable = computed(() => Math.max(0, Math.min(MAX_LINE_QUANTITY, props.product.stock ?? MAX_LINE_QUANTITY) - inThisCart.value))
const canAdd = computed(() => props.product.in_stock && addable.value > 0)
watch(addable, (max) => {
  if (quantity.value > max) quantity.value = Math.max(1, max)
})

const onAdd = () => {
  const count = Math.min(quantity.value, addable.value)
  if (count < 1) return
  cartStore.add(props.branchId, props.product, count)
  success(t('shop.added', { name: props.product.name, count }))
  quantity.value = 1
}
</script>
