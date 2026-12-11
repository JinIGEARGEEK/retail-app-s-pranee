<template>
  <HomeDesktop v-if="isDesktop" />
  <HomeMobile v-else />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Step 1 of ordering (Customer home): pick the branch to order from.
// Two designs, not one stretched: phones keep the compact list
// (Home/Mobile.vue); desktop gets a banner, list + details and an orders
// column (Home/Desktop.vue). Only one is mounted, so data-cy hooks stay unique.
const { t } = useI18n()
useHead({ title: t('branches.pageTitle') })

// Tailwind's lg breakpoint (1024px).
const query = window.matchMedia('(min-width: 1024px)')
const isDesktop = ref(query.matches)
const onChange = (e: MediaQueryListEvent) => { isDesktop.value = e.matches }
onMounted(() => query.addEventListener('change', onChange))
onBeforeUnmount(() => query.removeEventListener('change', onChange))
</script>
