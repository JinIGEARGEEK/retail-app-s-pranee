import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h, type Component } from 'vue'
import { UApp } from '#components'
import Pagination from '~/components/Table/Pagination.vue'

// USelect needs Nuxt UI's provider, so mount inside UApp.
const mountAt = (page: number, totalPage = 10) => mountSuspended(defineComponent({
  render: () => h(UApp as unknown as Component, null, () => h(Pagination, { page, totalPage, total: totalPage * 10, perPage: 10 })),
}))

// What the page bar shows: numbers, "…" for skipped runs.
const slots = async (page: number, totalPage = 10) => {
  const wrapper = await mountAt(page, totalPage)
  return wrapper.find('[data-cy="pagination"]').findAll('button[data-cy^="pagination-page-"], span').map(el => el.text()).filter(Boolean)
}

describe('Table/Pagination', () => {
  it('numbers the pages, keeping 7 slots once there are more than 7', async () => {
    expect(await slots(1)).toEqual(['1', '2', '3', '4', '5', '…', '10'])
    expect(await slots(5)).toEqual(['1', '…', '4', '5', '6', '…', '10'])
    expect(await slots(10)).toEqual(['1', '…', '6', '7', '8', '9', '10'])
    expect(await slots(2, 4)).toEqual(['1', '2', '3', '4'])
  })

  it('marks the current page and moves to a picked one', async () => {
    const wrapper = await mountAt(1)
    expect(wrapper.find('[data-cy="pagination-page-1"]').attributes('aria-current')).toBe('page')
    await wrapper.find('[data-cy="pagination-page-10"]').trigger('click')
    expect(wrapper.findComponent(Pagination).emitted('changePage')).toEqual([[10]])
    await wrapper.find('[data-cy="pagination-prev"]').trigger('click')
    expect(wrapper.findComponent(Pagination).emitted('changePage')).toEqual([[10], [9]])
  })
})
