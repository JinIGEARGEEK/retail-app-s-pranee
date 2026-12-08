<template>
  <UTooltip :text="rule(segment)" :delay-duration="0">
    <UBadge
      :color="SEGMENT_STYLE[segment].color"
      :variant="segment === 'prospect' ? 'outline' : 'subtle'"
      :size="size"
      class="rounded-lg whitespace-nowrap"
      :data-cy="dataCy"
      :data-segment="segment"
    >
      {{ label(segment) }}
    </UBadge>
  </UTooltip>
</template>

<script setup lang="ts">
import { useSegmentText } from '~/composables/utils/useCustomerSegment'
import { SEGMENT_STYLE } from '~/constants/customerSegments'

// A customer's CRM segment: its colour + name, no icon; hover/focus for the
// rule behind it.
withDefaults(defineProps<{ segment: CustomerSegment, size?: 'sm' | 'md', dataCy?: string }>(), { size: 'md', dataCy: undefined })
const { label, rule } = useSegmentText()
</script>
