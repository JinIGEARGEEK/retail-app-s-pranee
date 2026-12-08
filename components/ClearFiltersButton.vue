<template>
  <!-- One tap back to everything; shown by the page only while a filter or
  search is on. A square icon button (36px, the row's height) with its name
  in a tooltip and for screen readers, so it doesn't crowd the filter row. -->
  <UTooltip :text="label">
    <UButton
      color="primary"
      variant="soft"
      size="md"
      square
      class="size-9 shrink-0 justify-center rounded-lg"
      icon="material-symbols:filter-alt-off-outline"
      :aria-label="label"
      data-cy="clear-filters"
      v-bind="$attrs"
    />
  </UTooltip>
</template>

<script setup lang="ts">
// The tooltip renders no element of its own: pass the page's class and
// @click straight to the button.
defineOptions({ inheritAttrs: false })

const { t } = useI18n()
const label = computed(() => t('global.table.empty.clearFilters'))
</script>
