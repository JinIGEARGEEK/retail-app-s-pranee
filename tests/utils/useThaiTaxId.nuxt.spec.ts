import { describe, it, expect } from 'vitest'
import { isValidThaiTaxId, normalizeTaxId } from '~/composables/utils/useThaiTaxId'

describe('useThaiTaxId', () => {
  it('accepts a 13-digit ID with a valid check digit', () => {
    expect(isValidThaiTaxId('0107544000108')).toBe(true)
  })

  it('accepts grouped input with dashes and spaces', () => {
    expect(normalizeTaxId('0-1075-44000-10-8')).toBe('0107544000108')
    expect(isValidThaiTaxId('0 1075 44000 10 8')).toBe(true)
  })

  it('rejects a wrong check digit or length', () => {
    expect(isValidThaiTaxId('0107544000109')).toBe(false)
    expect(isValidThaiTaxId('010754400010')).toBe(false)
  })
})
