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
      <!-- Each line its own soft card, like the checkout's item list. -->
      <ul class="-mx-1 flex flex-1 flex-col gap-2 overflow-y-auto px-1 py-1">
        <li v-for="line in cartStore.lines" :key="lineKey(line)" class="flex gap-3 rounded-2xl bg-white p-2.5 ring-1 ring-(--color-brand-blue)/8" :data-cy="`cart-line-${line.product.id}`">
          <div class="size-16 shrink-0 overflow-hidden rounded-xl bg-linear-to-br from-(--color-secondary-50) via-white to-(--color-primary-50)">
            <ShopProductImage :src="line.product.image_url" :alt="line.product.name" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="line-clamp-2 text-sm text-(--color-brand-ink)">{{ line.product.name }}</p>
            <!-- Made to order: what was picked, in plain rows. -->
            <p v-if="line.spec?.length" class="text-xs text-(--color-gray)" :data-cy="`cart-spec-${line.product.id}`">{{ line.spec.map(r => `${r.label} ${r.value}`).join(' · ') }}</p>
            <p class="text-xs text-(--color-gray)">{{ currency(lineUnitPrice(line)) }} / {{ line.product.unit }}</p>
            <div class="mt-1 flex items-center justify-between gap-2">
              <ShopQuantityStepper
                :model-value="line.quantity"
                :max="lineLimit(line.product)"
                allow-zero
                pill
                @update:model-value="cartStore.setLineQuantity(lineKey(line), $event)"
              />
              <span class="font-medium text-(--color-brand-ink)">{{ currency(lineUnitPrice(line) * line.quantity) }}</span>
            </div>
          </div>
          <UButton
            icon="material-symbols:delete-outline"
            variant="ghost"
            color="error"
            size="lg"
            class="size-10 shrink-0 justify-center self-start rounded-full"
            :aria-label="t('cart.remove', { name: line.product.name })"
            @click="askRemove({ key: lineKey(line), name: line.product.name })"
          />
        </li>
      </ul>

      <div class="pt-4">
        <div class="mb-1 flex justify-between text-sm text-(--color-gray)">
          <span>{{ t('cart.items', { count: cartStore.lineCount }) }}</span>
          <span>{{ t('cart.vatIncluded') }}</span>
        </div>
        <div class="mb-3 flex items-baseline justify-between">
          <span class="font-medium">{{ t('cart.total') }}</span>
          <span class="text-xl font-medium text-(--color-brand-ink)" data-cy="cart-total">{{ currency(cartStore.total) }}</span>
        </div>
        <ButtonPrimary
          v-if="showCheckout"
          block
          pill
          icon="material-symbols:shopping-cart-checkout"
          :label="t('cart.checkout')"
          :loading-auto="false"
          data-cy="cart-checkout"
          @click="emit('checkout')"
        />
      </div>
    </template>
    <ConfirmDeleteModal v-model:open="removeOpen" :name="removeName" @confirm="confirmRemove" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { lineKey, lineLimit, lineUnitPrice } from '~/stores/cart'

withDefaults(defineProps<{ showCheckout?: boolean }>(), { showCheckout: true })
const emit = defineEmits<{ checkout: [] }>()

const { t } = useI18n()
const { currency } = useFormatter()
const cartStore = useCartStore()

// Removing an item from the cart asks first.
const { open: removeOpen, targetName: removeName, request: askRemove, confirm: confirmRemove } = useConfirmRemove<{ key: string, name: string }>({
  remove: ({ key }) => cartStore.removeLine(key),
  name: ({ name }) => name,
})
</script>
