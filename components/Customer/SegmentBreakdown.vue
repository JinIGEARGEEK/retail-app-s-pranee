<template>
  <!-- Customers and sales per segment; each row opens that list. A customer
  in two segments counts in both. -->
  <p v-if="!segments.length" class="py-6 text-center text-sm text-(--color-gray)" data-cy="segment-breakdown-empty">{{ t('customers.segments.empty') }}</p>
  <ul v-else class="flex flex-col gap-1" data-cy="segment-breakdown">
    <li v-for="s in segments" :key="s.id">
      <NuxtLink
        :to="linkTo(s.id)"
        class="group flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-(--color-light-gray-1)"
        :data-cy="`segment-${s.id}`"
      >
        <div class="min-w-0 flex-1">
          <div class="flex items-baseline justify-between gap-3 text-sm">
            <span class="truncate">{{ s.name }}</span>
            <span class="shrink-0 tabular-nums" :data-cy="`segment-${s.id}-count`">{{ t('customers.segments.count', { count: s.customers }, s.customers) }}</span>
          </div>
          <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-1)">
            <div class="h-full rounded-full bg-(--color-brand-blue)" :style="{ width: `${(s.customers / max) * 100}%` }" />
          </div>
          <p class="mt-0.5 truncate text-xs text-(--color-gray)">{{ currency(s.sales) }}</p>
        </div>
      </NuxtLink>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

const props = defineProps<{
  segments: CustomerReport['segments']
  linkTo: (segmentId: number) => RouteLocationRaw
}>()

const { t } = useI18n()
const { currency } = useFormatter()
const max = computed(() => Math.max(1, ...props.segments.map(s => s.customers)))
</script>
