import type { DropdownMenuItem } from '@nuxt/ui'

// A table row's actions as the groups of its ⋮ menu (TableData's ACTION
// column): every action the row may take, icon + text, in the order given.
// `isBorderBottom` ends a group; a destructive one (`color: 'error'`)
// always sits in its own last group, apart from the rest. `to` makes an
// item a link; otherwise selecting it calls `onAction(emitName)`.
export const rowActionMenu = (
  actions: TableDataColumnActions[] | undefined,
  row: TableRowData,
  onAction: (emitName: string) => void,
): DropdownMenuItem[][] => {
  const visible = (actions ?? []).filter(a => !a.hideIf?.(row))
  const toItem = (a: TableDataColumnActions): DropdownMenuItem => ({
    label: a.label,
    icon: a.icon,
    color: a.color === 'error' ? 'error' : undefined,
    ...(a.to ? { to: a.to(row) } : { onSelect: () => onAction(a.emitName) }),
  })

  const groups: DropdownMenuItem[][] = []
  let current: DropdownMenuItem[] = []
  for (const action of visible.filter(a => a.color !== 'error')) {
    current.push(toItem(action))
    if (action.isBorderBottom) {
      groups.push(current)
      current = []
    }
  }
  if (current.length) groups.push(current)
  const destructive = visible.filter(a => a.color === 'error').map(toItem)
  if (destructive.length) groups.push(destructive)
  return groups
}
