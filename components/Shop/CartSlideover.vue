<template>
  <USlideover v-model:open="cartStore.drawerOpen" side="right" :title="t('cart.title')" :description="branchName || undefined" :ui="{ content: 'bg-(--color-customer-bg)', header: 'border-b-0' }">
    <template #body>
      <ShopCartPanel @checkout="goCheckout" />
    </template>
  </USlideover>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const cartStore = useCartStore()
const branchStore = useBranchStore()

const branchName = computed(() => branchStore.items.find(b => b.id === cartStore.branchId)?.name ?? '')

const goCheckout = () => {
  cartStore.drawerOpen = false
  navigateTo('/checkout')
}
</script>
