<template>
  <component
    :is="to ? NuxtLink : 'div'"
    :to="to"
    class="flex min-w-0 flex-col gap-1 rounded-xl px-3 py-3 ring sm:px-4 sm:py-3.5"
    :class="[TONE[tone], to ? 'transition-shadow hover:ring-(--color-primary)' : '']"
    :data-cy="dataCy"
    :data-tone="tone"
  >
    <span class="text-xs text-(--color-dark-gray) sm:text-sm">{{ label }}</span>
    <span class="text-lg font-medium tabular-nums sm:text-2xl" :data-cy="dataCy ? `${dataCy}-value` : undefined">{{ value }}</span>
    <!-- The change leads in a tinted chip (green up, red down, gray flat);
    the sign in the text says the direction too, so colour is never alone. -->
    <span v-if="trend?.delta" class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-(--color-gray)">
      <span class="rounded-md px-1.5 py-0.5 font-medium tabular-nums" :class="DELTA[trend.direction]">{{ trend.delta }}</span>
      {{ trend.text }}
    </span>
    <span v-else-if="trend" class="text-xs" :class="TREND_TEXT[trend.direction]">{{ trend.text }}</span>
    <span v-else-if="hint" class="text-xs" :class="tone === 'warning' ? 'text-(--color-dark-gray)' : 'text-(--color-gray)'">{{ hint }}</span>
  </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'

// One headline figure, with how it moved against the previous period.
// No icon: the label names it; colour carries meaning only where there is
// one (the trend chip, a tile that needs action).
export interface StatTrend {
  direction: 'up' | 'down' | 'flat'
  // The full sentence, or — with `delta` — the words after the chip.
  text: string
  // e.g. "+9%": shown as a coloured chip before `text`.
  delta?: string
}

withDefaults(defineProps<{
  label: string
  value: string
  // Deprecated, ignored: tiles carry no icon.
  icon?: string
  trend?: StatTrend | null
  hint?: string
  to?: string
  // `warning`: something waits for staff (amber tint).
  tone?: 'default' | 'warning'
  dataCy?: string
}>(), { icon: undefined, trend: null, hint: undefined, to: undefined, tone: 'default', dataCy: undefined })

const TONE = {
  default: 'bg-white ring-(--color-card-border)',
  warning: 'bg-(--color-warning-bg) ring-(--color-warning-hover)/50 border-l-4 border-(--color-warning-toast)',
}
const DELTA = {
  up: 'bg-(--color-success-bg) text-(--color-success-text)',
  down: 'bg-(--color-error-bg) text-(--color-danger-text)',
  flat: 'bg-(--color-light-gray-1) text-(--color-dark-gray)',
}
const TREND_TEXT = { up: 'text-(--color-success-text)', down: 'text-(--color-danger-text)', flat: 'text-(--color-gray)' }
</script>
