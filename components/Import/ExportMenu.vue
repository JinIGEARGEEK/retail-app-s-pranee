<template>
  <!-- Export the list as filtered on the page, as Excel or CSV. -->
  <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
    <ButtonPrimary
      icon="material-symbols:download"
      :label="t('imports.export.button')"
      outline
      :small="small"
      :loading="working"
      :loading-auto="false"
      :data-cy="`${kind}-export`"
    />
  </UDropdownMenu>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DropdownMenuItem } from '@nuxt/ui'

const props = defineProps<{
  kind: ImportKind
  // The page's current filters and sort, read when the file is made.
  params: () => Record<string, unknown>
  small?: boolean
}>()

const { t } = useI18n()
const { working, exportFile } = useDataTransfer(props.kind)

const menuItems = computed<DropdownMenuItem[][]>(() => {
  const groups: DropdownMenuItem[][] = [[
    { label: t('imports.export.excel'), onSelect: () => { exportFile('xlsx', props.params()) }, 'data-cy': `${props.kind}-export-xlsx` },
    { label: t('imports.export.csv'), onSelect: () => { exportFile('csv', props.params()) }, 'data-cy': `${props.kind}-export-csv` },
  ]]
  return groups
})
</script>
