<template>
  <img v-if="src" :src="src" :alt="alt" class="size-full object-cover" loading="lazy">
  <div v-else class="flex size-full items-center justify-center bg-(--color-primary-bg)" aria-hidden="true">
    <UIcon :name="icon || 'material-symbols:package-2-outline'" class="size-1/2 max-h-14 max-w-14 text-(--color-primary)/60" />
  </div>
</template>

<script setup lang="ts">
// A product photo, or its category icon when the catalog has no image yet.
defineProps<{
  src: string | null
  alt: string
  icon?: string
}>()
</script>
