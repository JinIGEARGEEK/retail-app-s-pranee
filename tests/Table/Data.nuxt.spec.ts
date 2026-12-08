import { describe, it, expect, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import TableData from '~/components/Table/Data.vue'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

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

describe('TableData icon actions', () => {
  const actionColumns: TableDataColumn[] = [
    { label: 'Name', field: 'name' },
    {
      label: 'Actions',
      field: 'actions',
      type: TABLE_CARD_TYPE.ACTION,
      rowName: r => String(r.name),
      actions: [
        { label: 'View', emitName: 'viewDetail', icon: 'material-symbols:visibility-outline', to: r => `/things/${r.id}` },
        { label: 'Delete', emitName: 'delete', icon: 'material-symbols:delete-outline', color: 'error', hideIf: r => r.id === 2 },
      ],
    },
  ]

  // UTooltip needs <UApp>'s TooltipProvider; only the button matters here.
  const global = { stubs: { UTooltip: { template: '<span><slot /></span>' } } }

  it('emits the action with its row, names the row for screen readers, and hides what hideIf says', async () => {
    const component = await mountSuspended(TableData, { props: { columns: actionColumns, rows, page: 1 }, global })
    const del = component.find('[data-cy="row-delete-1"]')
    expect(del.attributes('aria-label')).toBe('Delete: Alpha')
    await del.trigger('click')
    expect(component.emitted('delete')?.[0]).toEqual([rows[0]])
    expect(component.find('[data-cy="row-delete-2"]').exists()).toBe(false)
  })

  it('renders a `to` action as a link instead of emitting', async () => {
    const component = await mountSuspended(TableData, { props: { columns: actionColumns, rows, page: 1 }, global })
    const view = component.find('[data-cy="row-viewDetail-1"]')
    expect(view.element.tagName).toBe('A')
    expect(view.attributes('href')).toBe('/things/1')
    await view.trigger('click')
    expect(component.emitted('viewDetail')).toBeUndefined()
  })
})
