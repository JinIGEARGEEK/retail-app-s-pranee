<template>
  <!-- A card whose body folds away behind its title (customers: the parts of
  an order they rarely need, like the slip or the history). Staff, or
  `collapsible` off: a plain card with a header. -->
  <UCard v-if="!collapsible" :ui="ui">
    <template #header>
      <p class="font-medium">{{ title }}</p>
    </template>
    <slot />
  </UCard>
  <UCard v-else :ui="ui">
    <UCollapsible v-model:open="open" :unmount-on-hide="false">
      <button type="button" class="flex w-full items-center justify-between gap-2 text-left" :data-cy="cy">
        <span class="font-medium">{{ title }}</span>
        <UIcon name="material-symbols:expand-more" class="size-5 shrink-0 text-(--color-gray) transition-transform" :class="{ 'rotate-180': open }" aria-hidden="true" />
      </button>
      <template #content>
        <div class="pt-3">
          <slot />
        </div>
      </template>
    </UCollapsible>
  </UCard>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  collapsible?: boolean
  ui?: Record<string, string>
  cy?: string
}>()

const open = ref(false)
</script>
