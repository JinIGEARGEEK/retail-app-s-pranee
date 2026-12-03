import { describe, expect, it } from 'vitest'
import { nameInitials } from '~/composables/utils/useInitials'

describe('nameInitials', () => {
  it('takes the first letter of each name', () => {
    expect(nameInitials('john', 'smith')).toBe('JS')
  })

  it('skips Thai leading vowels', () => {
    expect(nameInitials('สมชาย', 'ใจดี')).toBe('สจ')
    expect(nameInitials('เอก', 'ไชยา')).toBe('อช')
  })

  it('falls back when both names are empty', () => {
    expect(nameInitials('', '')).toBe('SP')
  })
})
