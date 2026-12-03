<template>
  <UBadge :color="orderStatusColor(status)" variant="subtle" :size="size" :data-cy="`order-status-${status}`">
    {{ orderStatusLabel(status) }}
  </UBadge>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  status: OrderStatus
  size?: 'sm' | 'md' | 'lg'
}>(), { size: 'md' })
</script>
