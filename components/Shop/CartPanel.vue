<template>
  <div class="flex h-full flex-col" data-cy="cart-panel">
    <div v-if="cartStore.isEmpty" class="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
      <div class="flex size-12 items-center justify-center rounded-full bg-(--color-light-gray-1)">
        <UIcon name="material-symbols:shopping-cart-outline" class="size-5 text-(--color-gray)" />
      </div>
      <p class="text-sm font-medium">{{ t('cart.emptyTitle') }}</p>
      <p class="text-xs text-(--color-gray)">{{ t('cart.emptyDescription') }}</p>
    </div>

    <template v-else>
      <ul class="flex-1 divide-y divide-(--color-light-gray-2) overflow-y-auto">
        <li v-for="line in cartStore.lines" :key="line.product.id" class="flex gap-3 py-3" :data-cy="`cart-line-${line.product.id}`">
          <div class="size-14 shrink-0 overflow-hidden rounded-lg">
            <ShopProductImage :src="line.product.image_url" :alt="line.product.name" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="line-clamp-2 text-sm">{{ line.product.name }}</p>
            <p class="text-xs text-(--color-gray)">{{ currency(line.product.price) }} / {{ line.product.unit }}</p>
            <div class="mt-1 flex items-center justify-between gap-2">
              <ShopQuantityStepper
                :model-value="line.quantity"
                :max="lineLimit(line.product)"
                allow-zero
                @update:model-value="cartStore.setQuantity(line.product.id, $event)"
              />
              <span class="text-sm font-medium">{{ currency(line.product.price * line.quantity) }}</span>
            </div>
          </div>
          <UButton
            icon="material-symbols:delete-outline"
            variant="ghost"
            color="neutral"
            size="xs"
            class="self-start"
            :aria-label="t('cart.remove', { name: line.product.name })"
            @click="cartStore.remove(line.product.id)"
          />
        </li>
      </ul>

      <div class="border-t border-(--color-light-gray-2) pt-3">
        <div class="mb-1 flex justify-between text-sm text-(--color-gray)">
          <span>{{ t('cart.items', { count: cartStore.count }) }}</span>
          <span>{{ t('cart.vatIncluded') }}</span>
        </div>
        <div class="mb-3 flex items-baseline justify-between">
          <span class="font-medium">{{ t('cart.total') }}</span>
          <span class="text-xl font-medium text-(--color-primary)" data-cy="cart-total">{{ currency(cartStore.total) }}</span>
        </div>
        <ButtonPrimary
          v-if="showCheckout"
          block
          icon="material-symbols:shopping-cart-checkout"
          :label="t('cart.checkout')"
          :loading-auto="false"
          data-cy="cart-checkout"
          @click="emit('checkout')"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { lineLimit } from '~/stores/cart'

withDefaults(defineProps<{ showCheckout?: boolean }>(), { showCheckout: true })
const emit = defineEmits<{ checkout: [] }>()

const { t } = useI18n()
const { currency } = useFormatter()
const cartStore = useCartStore()
</script>
