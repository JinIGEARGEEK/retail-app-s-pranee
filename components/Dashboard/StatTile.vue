<template>
  <component
    :is="to ? NuxtLink : 'div'"
    :to="to"
    class="flex min-w-0 flex-col gap-1 rounded-xl bg-white px-3 py-3 ring ring-(--color-card-border) sm:px-4 sm:py-3.5"
    :class="to ? 'transition-shadow hover:ring-(--color-primary)' : ''"
    :data-cy="dataCy"
  >
    <span class="flex items-center gap-2 text-xs text-(--color-dark-gray) sm:text-sm">
      <UIcon :name="icon" class="size-5 text-(--color-primary)" aria-hidden="true" />
      {{ label }}
    </span>
    <span class="text-lg font-medium tabular-nums sm:text-2xl" :data-cy="dataCy ? `${dataCy}-value` : undefined">{{ value }}</span>
    <span v-if="trend" class="flex items-start gap-1 text-xs" :class="TREND_TEXT[trend.direction]">
      <UIcon :name="TREND_ICON[trend.direction]" class="size-4 shrink-0" aria-hidden="true" />
      {{ trend.text }}
    </span>
    <span v-else-if="hint" class="text-xs text-(--color-gray)">{{ hint }}</span>
  </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'

// One headline figure, with how it moved against the previous period
// (arrow + words, never colour alone).
export interface StatTrend {
  direction: 'up' | 'down' | 'flat'
  text: string
}

defineProps<{
  label: string
  value: string
  icon: string
  trend?: StatTrend | null
  hint?: string
  to?: string
  dataCy?: string
}>()

const TREND_ICON = { up: 'material-symbols:trending-up', down: 'material-symbols:trending-down', flat: 'material-symbols:trending-flat' }
const TREND_TEXT = { up: 'text-(--color-success-text)', down: 'text-(--color-danger-text)', flat: 'text-(--color-gray)' }
</script>
