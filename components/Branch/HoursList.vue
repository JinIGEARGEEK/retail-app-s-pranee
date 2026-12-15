<template>
  <!-- A branch's opening hours as a small table: one row per group of days
  with the same hours, a hairline between groups, days on the left (fixed
  column so the times line up), the hours then each break on a line of its
  own (breaks small and gray), closed days gray. -->
  <dl v-if="rows.length" class="grid max-w-full grid-cols-[auto_1fr] gap-x-3 text-sm" :class="full ? 'w-full' : 'w-max'" data-cy="branch-hours">
    <template v-for="(row, i) in rows" :key="row.days">
      <dt class="py-1 whitespace-nowrap text-(--color-gray)" :class="rowClass(i)">{{ row.days }}</dt>
      <dd class="py-1" :class="rowClass(i)">
        <span v-if="row.hours" class="block whitespace-nowrap tabular-nums">{{ row.hours }}</span>
        <span v-else class="block text-(--color-gray)">{{ t('global.openingHours.closed') }}</span>
        <span
          v-for="b in row.breaks"
          :key="b"
          class="mt-0.5 block border-t border-dashed border-(--color-light-gray-2) pt-0.5 text-xs whitespace-nowrap text-(--color-gray) tabular-nums"
        >{{ t('global.openingHours.breakShort', { times: b }) }}</span>
      </dd>
    </template>
  </dl>
  <span v-else class="text-(--color-gray)">-</span>
</template>

<script setup lang="ts">
// `full`: stretch to the width of its container (the branch details dialog).
const props = defineProps<{ hours: BranchDayHours[] | null | undefined, full?: boolean }>()
const { t } = useI18n()
const { summaryRows } = useOpeningHours()
const rows = computed(() => summaryRows(props.hours))
// First row flush with the cell top, last with its bottom; a line between.
const rowClass = (i: number) => [
  i === 0 ? 'pt-0' : 'border-t border-(--color-light-gray-2)',
  i === rows.value.length - 1 ? 'pb-0' : '',
]
</script>
