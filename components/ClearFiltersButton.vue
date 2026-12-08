<template>
  <!-- One tap back to everything; shown by the page only while a filter or
  search is on. -->
  <UButton
    color="primary"
    variant="ghost"
    size="md"
    class="h-9 shrink-0 rounded-lg"
    icon="material-symbols:filter-alt-off-outline"
    :label="t('global.table.empty.clearFilters')"
    data-cy="clear-filters"
  />
</template>

<script setup lang="ts">
const { t } = useI18n()
</script>
