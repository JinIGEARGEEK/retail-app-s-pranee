<template>
  <!-- One whole split in two, read beside its figures: a thin segmented
  bar (no text on it) over a row per part — swatch, name, amount, share. -->
  <div :data-cy="dataCy">
    <p class="mb-2 text-sm font-medium">{{ title }}</p>
    <div
      class="flex h-2 gap-0.5 overflow-hidden rounded-full"
      :class="{ 'bg-(--color-light-gray-1)': !hasData }"
      role="img"
      :aria-label="parts.map(p => `${p.label} ${format(p.value)} (${share(p.value)}%)`).join(', ')"
    >
      <template v-for="(p, i) in parts" :key="p.label">
        <UTooltip v-if="p.value > 0" :text="`${p.label}: ${format(p.value)} · ${share(p.value)}%`" :delay-duration="0">
          <div class="h-full" :class="SLOT[i]" :style="{ width: `${(p.value / total) * 100}%` }" />
        </UTooltip>
      </template>
    </div>
    <dl class="mt-2 grid grid-cols-2 gap-3">
      <div v-for="(p, i) in parts" :key="p.label" class="min-w-0">
        <dt class="flex items-center gap-1.5 text-xs text-(--color-dark-gray)">
          <span class="size-2 shrink-0 rounded-full" :class="SLOT[i]" aria-hidden="true" />
          <span class="truncate">{{ p.label }}</span>
        </dt>
        <dd class="tabular-nums">
          {{ format(p.value) }}
          <span class="text-xs text-(--color-gray)">· {{ share(p.value) }}%</span>
        </dd>
        <dd v-if="p.hint" class="text-xs text-(--color-gray)">{{ p.hint }}</dd>
      </div>
    </dl>
  </div>
</template>

<script setup lang="ts">
// Part-to-whole for two parts: slot 1 / slot 2 of the chart palette, in a
// fixed order (the first part is always slot 1), never cycled by size.
const props = defineProps<{
  title: string
  parts: [{ label: string, value: number, hint?: string }, { label: string, value: number, hint?: string }]
  format: (value: number) => string
  dataCy?: string
}>()

const SLOT = ['bg-(--color-chart-1)', 'bg-(--color-chart-2)']
// The 2px gap between parts is the card surface, not a track colour.
const hasData = computed(() => props.parts.some(p => p.value > 0))
const total = computed(() => props.parts.reduce((t, p) => t + p.value, 0) || 1)
const share = (value: number) => Math.round((value / total.value) * 100)
</script>
