import { describe, it, expect, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h, type Component } from 'vue'
import { UApp } from '#components'
import Rhythm from '~/components/Customer/Rhythm.vue'

// Tooltips need Nuxt UI's provider, so mount inside UApp.
const mountRhythm = (rhythm: Partial<CustomerRhythm> = {}) => mountSuspended(defineComponent({
  render: () => h(UApp as unknown as Component, null, () => h(Rhythm, {
    from: '2026-09-10',
    to: '2026-12-08',
    timeline: [
      { order_id: 1, number: 'SP-1', created_at: '2026-11-01T10:00:00Z', total: 500, branch_name: 'A' },
      { order_id: 2, number: 'SP-2', created_at: '2026-11-02T14:00:00Z', total: 900, branch_name: 'A' },
    ],
    rhythm: { average_days: 1.8, median_days: 1.2, shortest_days: 0, longest_days: 7.2, last_order_at: '2026-11-02T14:00:00Z', days_since_last: 0, next_expected_at: '2999-01-01', ...rhythm },
    weekdays: [1, 2, 3, 4, 5, 6, 7].map(weekday => ({ weekday, orders: weekday === 7 ? 2 : 0, sales: weekday === 7 ? 1400 : 0 })),
  })),
}))

describe('Customer/Rhythm', () => {
  afterEach(async () => { await useNuxtApp().$i18n.setLocale('th') })

  // vue-i18n treats a placeholder named `n`/`count` as the plural count: a
  // decimal there (1.2 days) used to throw and blank the card.
  it('renders decimal and zero-day gaps in English', async () => {
    await useNuxtApp().$i18n.setLocale('en')
    const wrapper = await mountRhythm()
    expect(wrapper.find('[data-cy="customer-rhythm-typical"]').text()).toBe('1.2 days')
    expect(wrapper.find('[data-cy="customer-rhythm-shortest"]').text()).toBe('0 days')
    expect(wrapper.find('[data-cy="customer-rhythm-status"]').text()).toContain('On track')
    expect(wrapper.findAll('[data-cy^="customer-timeline-"]')).toHaveLength(2)
  })

  it('says when a customer is overdue, in words', async () => {
    const wrapper = await mountRhythm({ next_expected_at: '2026-01-01', days_since_last: 40 })
    expect(wrapper.find('[data-cy="customer-rhythm-status"]').text()).toContain('เลยรอบมา')
  })
})
