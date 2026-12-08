<template>
  <UApp :toaster="{ position: 'top-right' }">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>

<script setup lang="ts">
// Every page sets only its own name (useHead({ title })); the brand is added
// here so tabs read "Orders | ส.ปราณี". A page without a title shows the brand alone.
const BRAND = 'ส.ปราณี'
useHead({
  titleTemplate: (title?: string) => (title ? `${title} | ${BRAND}` : BRAND),
})
</script>
