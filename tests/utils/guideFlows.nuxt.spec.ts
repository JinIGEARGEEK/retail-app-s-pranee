import { describe, it, expect } from 'vitest'
import { GUIDE_ITEMS, guidePackage } from '~/composables/utils/guideFlows'
import { db, resetDemoData } from '~/mocks/db'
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

  it('the finished example account for the branch and LINE flows really has them', () => {
    resetDemoData()
    const flows = GUIDE_ITEMS.Customer.flatMap(i => i.flows).filter(f => f.resultAs)
    expect(flows.map(f => f.key).sort()).toEqual(['branch', 'line'])
    const user = db().users.find(u => u.email === flows[0]!.resultAs)
    expect(user?.preferred_branch_id).toBeTruthy()
    expect(user?.line?.display_name).toBeTruthy()
  })

  it('the contractor flow finds an order priced for contractors', () => {
    resetDemoData()
    const flow = GUIDE_ITEMS.Customer.flatMap(i => i.flows).find(f => f.key === 'contractor')!
    const match = (flow.result as { match: (o: Order) => boolean }).match
    const owner = db().users.find(u => u.email === flow.as)!
    expect(db().orders.some(o => o.customer_id === owner.id && match(o as unknown as Order))).toBe(true)
  })

  it('every flow names its package: free extras are "bonus", only the automatic slip check is a priced add-on', () => {
    const pkgs = Object.entries(GUIDE_ITEMS).flatMap(([role, items]) => items.flatMap(i => i.flows.map(f => guidePackage(role as Role, i.key, f.key))))
    expect(pkgs.every(p => ['both', 'recommended', 'bonus', 'addon'].includes(p))).toBe(true)
    expect(guidePackage('Staff', 'trips', 'plan')).toBe('bonus')
    expect(guidePackage('Customer', 'order', 'custom')).toBe('bonus')
    expect(guidePackage('Staff', 'slips', 'auto')).toBe('addon')
    expect(guidePackage('Customer', 'account', 'line')).toBe('recommended')
    expect(guidePackage('Customer', 'order', 'pickup')).toBe('both')
  })
})
