<template>
  <UTooltip :text="description || segment.name" :delay-duration="0">
    <UBadge
      color="primary"
      variant="subtle"
      :size="size"
      class="rounded-lg whitespace-nowrap"
      :data-cy="dataCy"
      :data-segment="segment.id"
    >
      {{ segment.name }}
    </UBadge>
  </UTooltip>
</template>

<script setup lang="ts">
// One segment tag: its name; hover/focus for its description.
withDefaults(defineProps<{ segment: CustomerSegmentRef, description?: string, size?: 'sm' | 'md', dataCy?: string }>(), { description: '', size: 'md', dataCy: undefined })
</script>
