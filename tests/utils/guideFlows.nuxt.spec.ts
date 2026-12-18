import { describe, it, expect } from 'vitest'
import { GUIDE_ITEMS } from '~/composables/utils/guideFlows'
import th from '~/locales/guide/th'
import en from '~/locales/guide/en'

type Flow = { title?: string, steps?: string[], result?: string }
type Locale = { items: Record<string, Record<string, { flows: Record<string, Flow> }>> }

describe('guide contents page', () => {
  for (const [lang, locale] of [['th', th], ['en', en]] as const) {
    describe(lang, () => {
      for (const [role, items] of Object.entries(GUIDE_ITEMS)) {
        for (const item of items) {
          for (const flow of item.flows) {
            it(`${role}.${item.key}.${flow.key} has title, steps and result text`, () => {
              const text = (locale as unknown as Locale).items[role]?.[item.key]?.flows[flow.key]
              expect(text?.title).toBeTruthy()
              expect(text?.steps?.length).toBeGreaterThan(0)
              expect(text?.result).toBeTruthy()
            })
          }
        }
      }
    })
  }

  it('every flow of every role has a result target to open', () => {
    const missing = Object.entries(GUIDE_ITEMS).flatMap(([role, items]) =>
      items.flatMap(i => i.flows.filter(f => !f.result).map(f => `${role}.${i.key}.${f.key}`)))
    expect(missing).toEqual([])
  })
})
