import { describe, it, expect, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import TableData from '~/components/Table/Data.vue'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { rowActionMenu } from '~/composables/utils/tableRowActions'

// Same reasoning as tests/AccessGate: mountSuspended doesn't install the i18n
// plugin, and these tests only care about selection, not labels.
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const columns = [
  { label: '', field: 'select', type: TABLE_CARD_TYPE.SELECTED },
  { label: 'Name', field: 'name' },
]
const rows = [
  { id: 1, name: 'Alpha' },
  { id: 2, name: 'Beta' },
]

// The mobile card list (md:hidden) is rendered in the DOM alongside the
// desktop table — happy-dom doesn't apply the breakpoint — so scope to it.
// Its first checkbox is Select all, then one per row.
const mobileCheckboxes = (component: Awaited<ReturnType<typeof mountSuspended>>) =>
  component.find('.md\\:hidden').findAll('[role="checkbox"]')

describe('TableData selection', () => {
  it('adds the tapped row on mobile instead of replacing the selection', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows, isShowSelect: true, selectValue: [] },
    })

    await mobileCheckboxes(component)[1]!.trigger('click')

    const emitted = component.emitted('update:selectValue')
    expect(emitted?.at(-1)?.[0]).toEqual([rows[0]])
  })

  it('shows Select all as indeterminate when only some rows are selected', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows, isShowSelect: true, selectValue: [] },
    })

    await mobileCheckboxes(component)[1]!.trigger('click')

    expect(mobileCheckboxes(component)[0]!.attributes('aria-checked')).toBe('mixed')
  })
})

describe('TableData row actions', () => {
  const actions: TableDataColumnActions[] = [
    { label: 'View', emitName: 'viewDetail', icon: 'material-symbols:visibility-outline', to: r => `/things/${r.id}` },
    { label: 'Delete', emitName: 'delete', icon: 'material-symbols:delete-outline', color: 'error', hideIf: r => r.id === 2 },
    { label: 'Edit', emitName: 'edit', icon: 'material-symbols:edit-outline', color: 'primary' },
  ]
  const actionColumns: TableDataColumn[] = [
    { label: 'Name', field: 'name' },
    { label: 'Actions', field: 'actions', type: TABLE_CARD_TYPE.ACTION, rowName: r => String(r.name), actions },
  ]

  it('shows one ⋮ button per row, named after the row', async () => {
    const component = await mountSuspended(TableData, { props: { columns: actionColumns, rows, page: 1 } })
    const button = component.find('[data-cy="row-actions-1"]')
    expect(button.attributes('aria-label')).toMatch(/: Alpha$/)
    expect(component.findAll('[data-cy^="row-actions-"]:not([data-cy$="-mobile"])')).toHaveLength(rows.length)
  })

  it('builds the menu: icon + text, links for `to`, destructive last, hideIf respected', () => {
    const onAction = vi.fn()
    const groups = rowActionMenu(actions, rows[0]!, onAction)
    expect(groups.map(g => g.map(i => i.label))).toEqual([['View', 'Edit'], ['Delete']])
    expect(groups[0]![0]).toMatchObject({ icon: 'material-symbols:visibility-outline', to: '/things/1' })
    expect(groups[1]![0]).toMatchObject({ color: 'error' })
    ;(groups[1]![0]!.onSelect as () => void)()
    expect(onAction).toHaveBeenCalledWith('delete')
    expect(rowActionMenu(actions, rows[1]!, onAction).flat().map(i => i.label)).toEqual(['View', 'Edit'])
  })
})
