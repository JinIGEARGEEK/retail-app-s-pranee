<template>
  <div>
    <div class="flex items-baseline justify-between gap-2 text-sm">
      <span>{{ label }}</span>
      <span class="tabular-nums" :class="over ? 'font-medium text-(--color-danger-text)' : 'text-(--color-dark-gray)'">{{ text }}</span>
    </div>
    <!-- No bar when the vehicle has no limit to fill. -->
    <div
      v-if="max"
      class="mt-1 h-2 overflow-hidden rounded-full bg-(--color-light-gray-2)"
      role="meter"
      :aria-label="label"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.min(percent, 100)"
    >
      <div class="h-full rounded-full" :class="over ? 'bg-(--ui-error)' : percent >= 80 ? 'bg-(--ui-warning)' : 'bg-(--color-chart-1)'" :style="{ width: `${Math.min(percent, 100)}%` }" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { fillPercent } from '~/composables/utils/useTrips'

// How full one limit of a vehicle is: label, figures and a bar that turns
// amber near the limit and red over it.
const props = defineProps<{ label: string, used: number, max: number | null, text: string }>()
const percent = computed(() => fillPercent(props.used, props.max))
const over = computed(() => !!props.max && props.used > props.max)
</script>
