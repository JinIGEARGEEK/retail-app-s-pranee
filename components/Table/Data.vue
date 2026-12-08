<template>
  <div
    tabindex="-1"
    class="overflow-clip rounded-lg border border-(--color-light-gray-2) bg-white outline-none"
    @keydown="onTableKeydown"
  >
    <!-- Optional strip inside the card, above the rows (e.g. status tabs), so
    the filter it holds reads as part of the table. -->
    <div v-if="$slots.toolbar" class="border-b border-(--color-light-gray-2)">
      <slot name="toolbar" />
    </div>
    <!-- Mobile View -->
    <div class="p-3 md:hidden">
      <div v-if="!prop.loading">
        <div v-if="isShowSelect">
          <div class="pb-2">
            <UCheckbox
              v-model="isSelectAll"
              :label="t('global.table.selectAll')"
              @update:model-value="onSelectAll"
            />
          </div>
          <USeparator class="mb-2" />
        </div>
        <!-- Compact card per row: a two-column grid of small-label-over-value
        pairs (the first column — usually the record's name/link — spans the
        full width), with the row's checkbox/action menu alongside instead of
        taking a line of their own. Used to be one full-width label/value
        table row per column, which made each card very tall. -->
        <div
          v-for="(row, rowIndex) in paginatedRows"
          :key="`row-${rowIndex}`"
          class="flex items-start gap-2 border-b last:border-none border-(--color-light-gray-2) first:pt-0 py-2.5 last:pb-0"
          :class="{ 'cursor-pointer': rowClickable }"
          @click="onRowClick($event, row)"
        >
          <UCheckbox
            v-if="hasSelectColumn"
            :model-value="selected.includes(row)"
            :aria-label="t('global.table.selectRow', { n: rowIndex + 1 })"
            class="pt-0.5"
            @update:model-value="toggleRowSelection(row)"
          />
          <dl class="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-1.5">
            <div
              v-for="(column, columnIndex) in mobileDataColumns"
              :key="`column-${columnIndex}`"
              :class="['min-w-0', { 'col-span-2': columnIndex === 0 || column.type === TABLE_CARD_TYPE.MULTI_LINE }]"
            >
              <dt class="truncate text-xs text-(--color-gray)">{{ column.label }}</dt>
              <dd class="min-w-0 break-words text-sm text-(--color-black)">
                <!-- `#cell-<field>` replaces a column's default renderer
                (e.g. an inline status select); see the desktop cell below. -->
                <slot :name="`cell-${column.field}`" :row="row" :is-mobile="true">
                  <TableCardType
                    is-mobile
                    :type="column.type"
                    :item="row[column.field]"
                  />
                </slot>
              </dd>
            </div>
          </dl>
          <!-- Stacked so the field grid keeps its width on a phone. -->
          <div v-if="actionColumn && iconActions(actionColumn, row).length" class="flex shrink-0 flex-col gap-1">
            <UButton
              v-for="action in iconActions(actionColumn, row)"
              :key="action.emitName"
              :icon="action.icon"
              :color="action.color ?? 'neutral'"
              variant="soft"
              square
              class="size-8 justify-center rounded-lg"
              :to="action.to?.(row)"
              :aria-label="actionAriaLabel(actionColumn, action, row)"
              :title="action.label"
              :data-cy="`row-${action.emitName}-${row.id}-mobile`"
              @click="onIconAction(action, row)"
            />
          </div>
          <UDropdownMenu
            v-if="actionColumn && getActionMenuItems(actionColumn, row, rowIndex).length"
            :items="getActionMenuItems(actionColumn, row, rowIndex)"
          >
            <UButton
              data-cy="action-btn-mobile"
              icon="material-symbols:more-vert"
              variant="ghost"
              color="neutral"
              size="xs"
              :aria-label="t('global.table.actions')"
            />
          </UDropdownMenu>
        </div>
        <div v-if="paginatedRows.length === 0">
          <slot name="empty">
            <!-- Both layouts are always in the DOM (CSS toggles which shows),
            so the mobile copy gets suffixed data-cy hooks — like
            action-btn-mobile/-desktop — to keep "table-empty" unique. -->
            <TableEmpty
              v-bind="emptyStateProps"
              data-cy-suffix="-mobile"
              @action="emit('emptyAction')"
              @clear-filters="emit('clearFilters')"
            />
          </slot>
        </div>
      </div>
      <div v-else class="flex flex-col gap-2">
        <USkeleton v-for="i in SKELETON_ROWS" :key="`mobile-skeleton-${i}`" class="h-14 w-full rounded-lg" />
      </div>
    </div>

    <!-- Desktop View -->
    <!-- Header row sticks under the app header while the page scrolls, as
    long as the table fits the card's width: a horizontal scroller would
    become its scroll box and stop it sticking, so that only switches on
    when the columns overflow (measured below). -->
    <div class="hidden md:block">
      <div ref="scrollBox" :class="overflowsX ? 'overflow-x-auto' : ''">
        <table ref="tableEl" class="w-full">
          <thead>
            <tr class="h-9">
              <th
                v-for="col in prop.columns"
                :key="col.field"
                :class="[
                  'text-(--color-black) px-2 text-sm font-medium first:pl-4 last:pr-4 bg-(--color-light-gray-1)',
                  overflowsX ? '' : 'sticky top-(--sticky-top) z-10 shadow-[inset_0_-1px_0_var(--color-light-gray-2)]',
                  col.type === TABLE_CARD_TYPE.ACTION ? 'text-center' : 'text-left',
                  { 'whitespace-nowrap': prop.evenGaps },
                ]"
                :style="columnStyle(col)"
                :aria-sort="col.isSort ? ariaSort(col.field) : undefined"
              >
                <div v-if="col.type === TABLE_CARD_TYPE.SELECTED">
                  <UCheckbox
                    v-model="isSelectAll"
                    :aria-label="t('global.table.selectAllRows')"
                    @update:model-value="onSelectAll"
                  />
                </div>
                <div v-else class="flex items-center gap-1" :class="{ 'justify-center': col.type === TABLE_CARD_TYPE.ACTION }">
                  <button
                    v-if="col.isSort"
                    type="button"
                    class="flex cursor-pointer items-center gap-1 rounded focus-visible:outline-2 focus-visible:outline-(--color-primary)"
                    :data-cy="`sort-${col.field}`"
                    @click="onSort(col.field)"
                  >
                    <span>{{ col.label }}</span>
                    <UIcon :name="sortIcon(col.field)" class="inline size-4" aria-hidden="true" />
                  </button>
                  <span v-else>{{ col.label }}</span>
                  <!-- Nuxt UI's Tooltip defaults to a fixed-height, single-line
                  (`truncate`/`nowrap`) content box, sized for short labels —
                  a longer explanation (e.g. classificationTooltip's MQL/SQL
                  definitions) has nothing to wrap it, so it lays out as one
                  very long line and runs off narrow/mobile viewports instead
                  of wrapping responsively. Override to a capped width that
                  wraps normally, safe for short tooltips too. -->
                  <UTooltip
                    v-if="col.tooltip"
                    :text="col.tooltip"
                    :ui="{ content: 'h-auto max-w-[min(20rem,80vw)] px-2.5 py-1.5', text: 'whitespace-normal' }"
                  >
                    <!-- A real button so keyboard users can reach it (the
                    tooltip opens on focus too) and it has a name. -->
                    <button
                      type="button"
                      class="inline-flex rounded-full align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
                      :aria-label="t('global.infoAbout', { name: col.label })"
                    >
                      <UIcon name="material-symbols:info-outline" class="size-4 text-(--color-gray)" aria-hidden="true" />
                    </button>
                  </UTooltip>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-if="!prop.loading">
              <tr
                v-for="(row, rowIndex) in paginatedRows"
                :key="`row-${rowIndex}`"
                class="hover:bg-(--color-primary-bg) border-t border-(--color-light-gray-2)"
                :class="{ 'cursor-pointer': rowClickable }"
                @click="onRowClick($event, row)"
              >
                <td
                  v-for="col in prop.columns"
                  :key="col.field"
                  :class="[
                    'px-2 py-2 text-sm text-(--color-black) align-top first:pl-4 last:pr-4',
                    { 'text-center': col.type === TABLE_CARD_TYPE.ACTION },
                  ]"
                  :style="columnStyle(col)"
                >
                  <div v-if="col.type === TABLE_CARD_TYPE.ACTION" class="flex items-center justify-center gap-1">
                    <UTooltip v-for="action in iconActions(col, row)" :key="action.emitName" :text="action.label">
                      <UButton
                        :icon="action.icon"
                        :color="action.color ?? 'neutral'"
                        variant="soft"
                        square
                        class="size-8 justify-center rounded-lg"
                        :to="action.to?.(row)"
                        :aria-label="actionAriaLabel(col, action, row)"
                        :data-cy="`row-${action.emitName}-${row.id}`"
                        @click="onIconAction(action, row)"
                      />
                    </UTooltip>
                    <UDropdownMenu
                      v-if="getActionMenuItems(col, row, rowIndex).length"
                      :items="getActionMenuItems(col, row, rowIndex)"
                    >
                      <UButton
                        data-cy="action-btn-desktop"
                        icon="material-symbols:more-vert"
                        variant="ghost"
                        color="neutral"
                        size="xs"
                        :aria-label="t('global.table.actions')"
                      />
                    </UDropdownMenu>
                  </div>
                  <div v-else-if="col.type === TABLE_CARD_TYPE.SELECTED">
                    <UCheckbox
                      :model-value="selected.includes(row)"
                      :aria-label="t('global.table.selectRow', { n: rowIndex + 1 })"
                      @update:model-value="toggleRowSelection(row)"
                    />
                  </div>
                  <div v-else>
                    <slot :name="`cell-${col.field}`" :row="row" :is-mobile="false">
                      <TableCardType :type="col.type" :item="row[col.field]" />
                    </slot>
                  </div>
                </td>
              </tr>
            </template>
            <template v-if="prop.loading">
              <tr v-for="i in SKELETON_ROWS" :key="`desktop-skeleton-${i}`">
                <td v-for="col in prop.columns" :key="col.field" class="px-2 py-2 first:pl-4 last:pr-4" :style="columnStyle(col)">
                  <USkeleton class="h-5 w-full" />
                </td>
              </tr>
            </template>
            <tr v-else-if="paginatedRows.length === 0">
              <td :colspan="prop.columns.length">
                <slot name="empty">
                  <TableEmpty v-bind="emptyStateProps" @action="emit('emptyAction')" @clear-filters="emit('clearFilters')" />
                </slot>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="prop.page > 0 && prop.rows.length > 0" class="border-t border-(--color-light-gray-2) px-3 py-2.5 md:px-4">
      <TablePagination
        :page="prop.page"
        :total="prop.total"
        :total-page="prop.totalPage"
        :per-page="prop.perPage"
        @change-page="onChangePage"
        @change-per-page="onChangePerPage"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

const prop = defineProps({
  columns: {
    type: Array as PropType<TableDataColumn[]>,
    default: () => [],
  },
  rows: {
    type: Array as PropType<TableRowData[]>,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
  page: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 0,
  },
  totalPage: {
    type: Number,
    default: 0,
  },
  perPage: {
    type: Number,
    default: 10,
  },
  selectValue: {
    type: Array,
    default: () => [],
  },
  isShowSelect: {
    type: Boolean,
    default: false,
  },
  tableVerticalAlign: {
    type: String,
    default: 'top',
  },
  // When true, `rows` is assumed to already be just the current page (fetched
  // server-side) and is rendered as-is — `page`/`perPage` are only used to
  // drive TablePagination's controls/labels. When false (default), `rows` is
  // the full dataset and this component does the page slicing itself, as
  // every existing client-side-paginated caller expects.
  serverPaginated: {
    type: Boolean,
    default: false,
  },
  // ── Empty state (shown on both the desktop table and mobile cards when
  // there are no rows; a `#empty` slot replaces it entirely) ──
  // Heading — defaults to the generic "No data".
  emptyTitle: {
    type: String,
    default: undefined,
  },
  // Optional secondary line under the heading.
  emptyDescription: {
    type: String,
    default: undefined,
  },
  // Material Symbols icon name, e.g. 'material-symbols:person-add-outline'.
  emptyIcon: {
    type: String,
    default: undefined,
  },
  // Same gap between every column: each column is as wide as its content
  // and gets an equal share of the spare width, instead of the browser
  // handing more to the wordier columns. Column `width`s are ignored. Cells
  // that wrap should cap themselves (e.g. `md:w-max md:max-w-72`), or they
  // shrink to their longest word.
  evenGaps: {
    type: Boolean,
    default: false,
  },
  // Label of a call-to-action button (e.g. "Add Lead"). With `emptyActionTo`
  // it's a link; without, clicking emits `empty-action`.
  emptyActionLabel: {
    type: String,
    default: undefined,
  },
  emptyActionTo: {
    type: [String, Object] as PropType<RouteLocationRaw>,
    default: undefined,
  },
  // True while a search/filter is active: shows "No results match your
  // filters" with a Clear filters button (emits `clear-filters`) instead of
  // the title/description/CTA above.
  filtered: {
    type: Boolean,
    default: false,
  },
  // Controlled sort (added 2026-10-01): pass the page's current sort column
  // `field` ('' = unsorted) and direction — e.g. from useQuerySyncedSort, so
  // a sort restored from the URL shows on the headers. Left undefined, the
  // table tracks the last clicked header itself, as before.
  sortField: {
    type: String,
    default: undefined,
  },
  sortDir: {
    type: String as PropType<'asc' | 'desc'>,
    default: undefined,
  },
  // Whole-row click: where the row leads (Ctrl/Cmd or middle-click opens a
  // new tab) or, for rows that open a dialog, what to do. Clicks on the
  // row's own links, buttons and inputs keep their own meaning, and so does
  // selecting text.
  rowTo: {
    type: Function as PropType<(row: TableRowData) => RouteLocationRaw | undefined>,
    default: undefined,
  },
  rowClick: {
    type: Function as PropType<(row: TableRowData) => void>,
    default: undefined,
  },
})

const { t } = useI18n()

// Fixed row count for the loading skeleton — doesn't need to match `perPage`,
// just needs to read as "a table's worth of rows" without layout jumping once
// real data (any length) replaces it.
const SKELETON_ROWS = 5

const paginatedRows = computed(() => {
  if (prop.serverPaginated) return prop.rows
  const start = (Math.max(prop.page, 1) - 1) * prop.perPage
  return prop.rows.slice(start, start + prop.perPage)
})

const selected = ref(prop.selectValue)
const isSelectAll = ref<boolean | 'indeterminate'>(false)

watch(
  () => prop.selectValue,
  (value) => {
    selected.value = value
  },
)

const emit = defineEmits([
  'update:page',
  'changePage',
  'changePerPage',
  'sort',
  'update:selectValue',
  'viewDetail',
  'edit',
  'delete',
  'convert',
  'deactivate',
  'restore',
  'addToCampaign',
  'revoke',
  'viewDeal',
  'viewLead',
  'viewCompany',
  // Row-menu shortcuts (useRowQuickActions; createQuote on the Deals table).
  'logActivity',
  'addTask',
  'createQuote',
  // Empty state: the CTA button (when no `emptyActionTo`), and the filtered
  // variant's Clear filters button.
  'emptyAction',
  'clearFilters',
])

const emptyStateProps = computed(() => ({
  title: prop.emptyTitle,
  description: prop.emptyDescription,
  icon: prop.emptyIcon,
  actionLabel: prop.emptyActionLabel,
  actionTo: prop.emptyActionTo,
  filtered: prop.filtered,
}))

watch(
  () => selected.value,
  (value) => {
    if (selected.value.length > 0 && selected.value.length !== prop.rows.length) {
      isSelectAll.value = 'indeterminate'
    } else if (selected.value.length === prop.rows.length) {
      isSelectAll.value = true
    } else if (selected.value.length === 0) {
      isSelectAll.value = false
    }
    emit('update:selectValue', value)
  },
  { deep: true },
)

const onSelectAll = (val: boolean | 'indeterminate') => {
  selected.value = val ? [...prop.rows] : []
}

const toggleRowSelection = (row: TableRowData) => {
  const index = selected.value.indexOf(row)
  if (index > -1) {
    selected.value.splice(index, 1)
  } else {
    selected.value.push(row)
  }
}

// Mobile cards render the selection checkbox and action menu beside the
// field grid rather than as grid entries of their own.
const actionColumn = computed(() => prop.columns.find(e => e.type === TABLE_CARD_TYPE.ACTION))
const hasSelectColumn = computed(() => prop.columns.some(e => e.type === TABLE_CARD_TYPE.SELECTED))
const mobileDataColumns = computed(() => prop.columns.filter(e => e.type !== TABLE_CARD_TYPE.ACTION && e.type !== TABLE_CARD_TYPE.SELECTED))

// The Action column doesn't carry an explicit `width` on most pages — default
// it to one fixed value so the meatball-menu column looks identical (not
// 100px on one list page and 120px on another) everywhere it's used. Columns
// with no width at all (the common case for every non-Action column) get no
// inline style, same as before this default existed.
// Icon actions add 36px each (32px button + gap) so a row of them never wraps.
const ACTION_COLUMN_WIDTH = 110
const actionColumnWidth = (col: TableDataColumn) => {
  const icons = (col.actions ?? []).filter(a => a.icon).length
  const menu = (col.actions ?? []).some(a => !a.icon) ? 1 : 0
  return icons ? (icons + menu) * 36 + 28 : ACTION_COLUMN_WIDTH
}
const columnStyle = (col: TableDataColumn): string => {
  // Every column 1px wide: the table then grows them all by the same amount.
  if (prop.evenGaps) return 'width: 1px'
  const width = col.width || (col.type === TABLE_CARD_TYPE.ACTION ? actionColumnWidth(col) : undefined)
  return width ? `width: ${width}px` : ''
}

// `isBorderBottom: true` on an action marks it as the last item in its group —
// a divider renders after it (e.g. between "View Detail"/"Edit" and a
// destructive "Delete"/"Deactivate"). Nuxt UI's UDropdownMenu draws that
// divider automatically when `items` is an array of groups (array of arrays),
// so split the flat action list into groups at each isBorderBottom boundary.
type ActionMenuItem = { label: string, onSelect: () => void }
const getActionMenuItems = (col: TableDataColumn, row: TableRowData, _rowIndex: number) => {
  if (!col.actions) return []
  const visible = col.actions.filter(action => !action.icon && (!action.hideIf || !action.hideIf(row)))
  const groups: ActionMenuItem[][] = []
  let currentGroup: ActionMenuItem[] = []
  visible.forEach((action) => {
    currentGroup.push({
      label: action.label,
      onSelect: () => emit(action.emitName as never, row),
    })
    if (action.isBorderBottom) {
      groups.push(currentGroup)
      currentGroup = []
    }
  })
  if (currentGroup.length > 0) groups.push(currentGroup)
  return groups
}

// Actions with an icon: one button each, in the order given.
const iconActions = (col: TableDataColumn, row: TableRowData) =>
  (col.actions ?? []).filter(action => action.icon && (!action.hideIf || !action.hideIf(row)))
const actionAriaLabel = (col: TableDataColumn, action: TableDataColumnActions, row: TableRowData) => {
  const name = col.rowName?.(row)
  return name ? `${action.label}: ${name}` : action.label
}
const onIconAction = (action: TableDataColumnActions, row: TableRowData) => {
  if (action.to) return
  emit(action.emitName as never, row)
}

const innerField = ref(prop.sortField ?? '')
const innerSortBy = ref<string>(prop.sortDir ?? 'desc')

watch(() => [prop.sortField, prop.sortDir] as const, ([field, dir]) => {
  if (field !== undefined) innerField.value = field
  if (dir !== undefined) innerSortBy.value = dir
})

const onSort = (field: string) => {
  innerSortBy.value = innerField.value === field && innerSortBy.value === 'asc' ? 'desc' : 'asc'
  innerField.value = field
  emit('sort', field, innerSortBy.value)
}

// For the sortable <th>'s aria-sort — only the active sort column reports a
// direction; the other sortable columns are "none".
const ariaSort = (field: string): 'ascending' | 'descending' | 'none' => {
  if (innerField.value !== field) return 'none'
  return innerSortBy.value === 'asc' ? 'ascending' : 'descending'
}

const sortIcon = (field: string): string => {
  if (innerField.value !== field) return 'material-symbols:unfold-more'
  return innerSortBy.value === 'asc' ? 'material-symbols:arrow-upward' : 'material-symbols:arrow-downward'
}

const onChangePage = (value: number) => {
  emit('changePage', value)
}

const onChangePerPage = (value: number) => {
  emit('changePerPage', value)
}

// Esc clears the current selection; Cmd/Ctrl+A selects every row on the
// current page — only while the table itself (not some unrelated input) has
// focus, and only when row selection is actually enabled.
const rowClickable = computed(() => !!prop.rowTo || !!prop.rowClick)
const INTERACTIVE = 'a, button, input, select, textarea, label, [role="button"], [role="checkbox"], [role="switch"], [role="menuitem"], [role="combobox"]'
const router = useRouter()
const onRowClick = (event: MouseEvent, row: TableRowData) => {
  if (!rowClickable.value) return
  if ((event.target as HTMLElement | null)?.closest(INTERACTIVE)) return
  if (window.getSelection()?.toString()) return
  const to = prop.rowTo?.(row)
  if (to) {
    if (event.metaKey || event.ctrlKey) window.open(router.resolve(to).href, '_blank')
    else navigateTo(to)
    return
  }
  prop.rowClick?.(row)
}

// Does the table need more width than the card has? Then it scrolls
// sideways (and the header no longer sticks).
const scrollBox = ref<HTMLElement | null>(null)
const tableEl = ref<HTMLElement | null>(null)
const overflowsX = ref(false)
const measureOverflow = () => {
  const box = scrollBox.value
  const table = tableEl.value
  if (!box || !table) return
  overflowsX.value = table.scrollWidth > box.clientWidth + 1
}
let overflowObserver: ResizeObserver | undefined
onMounted(() => {
  overflowObserver = new ResizeObserver(measureOverflow)
  if (scrollBox.value) overflowObserver.observe(scrollBox.value)
  if (tableEl.value) overflowObserver.observe(tableEl.value)
  measureOverflow()
})
onBeforeUnmount(() => overflowObserver?.disconnect())

const onTableKeydown = (event: KeyboardEvent) => {
  if (!prop.isShowSelect) return
  if (event.key === 'Escape' && selected.value.length > 0) {
    selected.value = []
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault()
    selected.value = [...prop.rows]
  }
}
</script>
