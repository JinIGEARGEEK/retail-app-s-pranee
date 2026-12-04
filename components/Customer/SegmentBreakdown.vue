<template>
  <!-- How many customers sit in each segment; each row opens that list.
  Single-series bars in brand blue — the label names the row. -->
  <ul class="flex flex-col gap-1" data-cy="segment-breakdown">
    <li v-for="s in CUSTOMER_SEGMENTS" :key="s">
      <NuxtLink
        :to="linkTo(s)"
        class="group flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-(--color-light-gray-1)"
        :class="{ 'bg-(--color-primary-bg)': active === s }"
        :aria-current="active === s ? 'true' : undefined"
        :data-cy="`segment-${s}`"
      >
        <UIcon :name="SEGMENT_STYLE[s].icon" class="size-5 shrink-0 text-(--color-primary)" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline justify-between gap-3 text-sm">
            <span class="truncate">{{ label(s) }}</span>
            <span class="shrink-0 tabular-nums" :data-cy="`segment-${s}-count`">{{ t('customers.segments.count', { count: segments[s].customers }, segments[s].customers) }}</span>
          </div>
          <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
            <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${(segments[s].customers / max) * 100}%` }" />
          </div>
          <p class="mt-0.5 truncate text-xs text-(--color-gray)">{{ rule(s) }}</p>
        </div>
      </NuxtLink>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import { CUSTOMER_SEGMENTS, useSegmentText } from '~/composables/utils/useCustomerSegment'
import { SEGMENT_STYLE } from '~/constants/customerSegments'

const props = defineProps<{
  segments: CustomerReport['segments']
  linkTo: (segment: CustomerSegment) => RouteLocationRaw
  active?: string | null
}>()

const { t } = useI18n()
const { label, rule } = useSegmentText()
const max = computed(() => Math.max(1, ...CUSTOMER_SEGMENTS.map(s => props.segments[s].customers)))
</script>
