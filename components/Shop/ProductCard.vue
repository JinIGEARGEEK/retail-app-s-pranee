<template>
  <article
    class="flex gap-1 rounded-3xl p-2 ring-1 backdrop-blur transition-shadow"
    :class="product.in_stock
      ? 'bg-white/90 shadow-soft ring-white hover:shadow-lg hover:shadow-(--color-brand-blue)/10'
      : 'bg-white/60 ring-(--color-light-gray-2)'"
    :aria-disabled="!product.in_stock || undefined"
    :data-cy="`product-card-${product.id}`"
  >
    <!-- Photo on a soft warm tile, like a product shot. -->
    <div class="relative w-24 shrink-0 self-stretch overflow-hidden rounded-2xl bg-linear-to-br from-(--color-secondary-50) via-white to-(--color-primary-50) sm:w-32">
      <!-- Out of stock: the photo goes gray and faded. -->
      <div class="absolute inset-0" :class="product.in_stock ? '' : 'opacity-50 grayscale'">
        <ShopProductImage :src="product.image_url" :alt="product.name" :icon="categoryIcon" />
      </div>
      <UBadge v-if="!product.in_stock" color="neutral" variant="solid" size="sm" class="absolute top-2 left-2 rounded-full">
        {{ t('shop.outOfStock') }}
      </UBadge>
    </div>

    <div class="flex min-w-0 flex-1 flex-col px-2.5 py-1.5 sm:px-3 sm:py-2">
      <!-- Name (what it is) → description (detail, up to two lines). The SKU
      sits on the price row, small and gray: contractors search by it, nobody
      needs it to stand out. -->
      <p class="line-clamp-2 text-sm leading-snug font-medium sm:text-base" :class="product.in_stock ? 'text-(--color-brand-ink)' : 'text-(--color-gray)'">{{ product.name }}</p>
      <UBadge v-if="isCustom" color="secondary" variant="subtle" size="sm" class="mt-1 w-fit rounded-full" :data-cy="`product-custom-${product.id}`">{{ t('shop.custom.badge') }}</UBadge>
      <p v-if="product.description" class="mt-0.5 line-clamp-2 text-xs text-(--color-gray) sm:text-sm">{{ product.description }}</p>
      <!-- Contractor accounts: their price, with the general one struck through. -->
      <p v-if="discounted" class="mt-auto flex flex-wrap items-center gap-x-1.5 pt-2 text-xs" :data-cy="`product-contractor-${product.id}`">
        <span class="rounded bg-(--color-primary-bg) px-1.5 py-0.5 text-xs leading-none text-(--color-primary)">{{ t('global.priceTier.contractor') }}</span>
        <s class="text-(--color-gray)" :aria-label="t('shop.generalPrice', { price: currency(product.general_price) })">{{ currency(product.general_price) }}</s>
      </p>
      <div class="flex flex-wrap items-baseline gap-x-1" :class="discounted ? 'pt-0.5' : 'mt-auto pt-2'">
        <span class="text-lg font-medium sm:text-xl" :class="product.in_stock ? 'text-(--color-brand-ink)' : 'text-(--color-gray)'" :data-cy="`product-price-${product.id}`">{{ currency(product.price) }}</span>
        <span class="text-xs text-(--color-gray)">/ {{ isCustom ? rateUnit(product.custom!, product.unit) : product.unit }}</span>
        <!-- Stock is only worth saying when it is short (or all of it is in
        the cart); "120 left" does not help anyone decide. -->
        <span
          v-if="!isCustom && product.in_stock && (allIn || isLow)"
          class="ml-auto text-xs font-medium"
          :class="allIn ? 'text-(--color-primary)' : 'text-(--color-danger-text)'"
          :data-cy="`product-remaining-${product.id}`"
        >{{ allIn ? t('shop.allInCart') : t('shop.remaining', { count: product.stock, unit: product.unit }) }}</span>
        <span
          v-else
          class="ml-auto text-xs tracking-wide text-(--color-gray)"
          :aria-label="t('shop.sku', { sku: product.sku })"
        >{{ product.sku }}</span>
      </div>
      <!-- One control: "Add" puts 1 in the cart, then it becomes the cart's
      own stepper (type 500 for 500 bricks; down to 0 takes it out). The
      stepper, the cart bar and the header count say it worked: no toast. -->
      <div class="mt-2 flex flex-wrap items-center justify-end gap-2">
        <!-- Made to order: pick the size and options first, each pick its own cart line. -->
        <template v-if="isCustom">
          <span v-if="picks" class="text-sm text-(--color-primary)" :data-cy="`product-picks-${product.id}`">{{ t('shop.custom.inCart', { n: picks }) }}</span>
          <ButtonPrimary
            pill
            soft
            class="px-6 ring-2! ring-(--color-primary)/50!"
            fit-content
            icon="material-symbols:straighten"
            :label="t('shop.custom.choose')"
            :loading-auto="false"
            :data-cy="`product-add-${product.id}`"
            @click="customOpen = true"
          />
          <ShopCustomizeModal v-model:open="customOpen" :product="product" @confirm="(config, quantity) => cartStore.add(branchId, product, quantity, config)" />
        </template>
        <ShopQuantityStepper
          v-else-if="inThisCart"
          :model-value="inThisCart"
          allow-zero
          :max="limit"
          class="ring-(--color-primary) ring-2"
          pill
          :data-cy="`product-qty-${product.id}`"
          @update:model-value="cartStore.setQuantity(product.id, $event)"
        />
        <ButtonPrimary
          v-else
          pill
          soft
          class="px-6 ring-2! ring-(--color-primary)/50!"
          fit-content
          :icon="product.in_stock ? 'material-symbols:add-shopping-cart' : undefined"
          :label="product.in_stock ? t('shop.add') : t('shop.outOfStock')"
          :disabled="!product.in_stock"
          :loading-auto="false"
          :data-cy="`product-add-${product.id}`"
          @click="cartStore.add(branchId, product, 1)"
        />
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { lineLimit } from '~/stores/cart'
import { rateUnit } from '~/composables/utils/useMadeToOrder'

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
const cartStore = useCartStore()

// Only this branch's cart counts: adding from another branch starts a new
// cart (cartStore.add), so the card shows "Add" until then.
const inThisCart = computed(() => (cartStore.branchId === props.branchId ? cartStore.quantityOf(props.product.id) : 0))
const limit = computed(() => lineLimit(props.product))
const allIn = computed(() => inThisCart.value > 0 && inThisCart.value >= limit.value)

const isCustom = computed(() => props.product.kind === 'custom' && !!props.product.custom)
const customOpen = ref(false)
const picks = computed(() => (cartStore.branchId === props.branchId ? cartStore.pickCount(props.product.id) : 0))

const LOW_STOCK = 10
const isLow = computed(() => props.product.stock <= LOW_STOCK)
</script>
