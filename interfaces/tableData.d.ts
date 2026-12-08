// A table row can be any domain record (Company, Contact, Deal, ...) — the
// table itself only ever accesses fields dynamically by name, so it doesn't
// need (and shouldn't assume) a concrete shape.
type TableRowData = Record<string, unknown>

interface TableDataColumn {
  label: string
  align?: string
  field: string
  actions?: TableDataColumnActions[]
  width?: number
  isSort?: boolean
  type?: string
  // Explanatory text for column headers whose values aren't self-evident
  // (e.g. abbreviations like MQL/SQL) — rendered as an info icon + UTooltip
  // next to the label. Omit for self-explanatory columns.
  tooltip?: string
  // ACTION column: names the row in each icon button's accessible name
  // ("Delete: Cement 50 kg"), since the icon alone repeats on every row.
  rowName?: (row: TableRowData) => string
}

// An ACTION column's entries. With an `icon` they render as a row of icon
// buttons (label as tooltip); without, as items of the row's "more" menu.
// `to` makes the entry a link (no emit); otherwise it emits `emitName` with
// the row: `viewDetail`, `edit`, `delete`, … (see TableData's emits). A
// `delete` handler must ask first: ConfirmDeleteModal via useConfirmDelete.
interface TableDataColumnActions {
  label: string
  emitName: string
  isBorderBottom?: boolean
  hideIf?: (row: TableRowData) => boolean
  icon?: string
  color?: 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'
  to?: (row: TableRowData) => import('vue-router').RouteLocationRaw
}

interface TableTypeLink {
  path: string
  label: string
}

interface TableTypeUpdatedAt {
  updatedAt: string
  updatedById: number
  updatedByName: string
  path: string
}