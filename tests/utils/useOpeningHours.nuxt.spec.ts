import { describe, it, expect } from 'vitest'

describe('opening hours', () => {
  it('flags bad times, closing before opening, and a break outside hours', () => {
    expect(openingDayProblem(openingDay(1))).toBeNull()
    expect(openingDayProblem(openingDay(1, { is_open: false, open: '' }))).toBeNull()
    expect(openingDayProblem(openingDay(1, { open: '' }))).toBe('time')
    expect(openingDayProblem(openingDay(1, { open: '17:00', close: '08:00' }))).toBe('order')
    expect(openingDayProblem(openingDay(1, { breaks: [{ start: '12:00', end: '' }] }))).toBe('time')
    expect(openingDayProblem(openingDay(1, { breaks: [{ start: '07:00', end: '09:00' }] }))).toBe('break')
    expect(openingDayProblem(openingDay(1, { breaks: [{ start: '13:00', end: '12:00' }] }))).toBe('break')
    expect(openingDayProblem(openingDay(1, { breaks: [{ start: '12:00', end: '13:00' }, { start: '12:30', end: '12:45' }] }))).toBe('overlap')
    expect(openingDayProblem(openingDay(1, { breaks: ['09', '10', '11', '13', '14'].map(h => ({ start: `${h}:00`, end: `${h}:10` })) }))).toBe('too_many')
    // Several breaks, in any order, are fine.
    expect(openingDayProblem(openingDay(1, { breaks: [{ start: '15:00', end: '15:15' }, { start: '10:00', end: '10:15' }, { start: '12:00', end: '13:00' }] }))).toBeNull()
  })

  it('summarises a week by grouping consecutive days with the same hours', () => {
    const { summaryLines } = useOpeningHours()
    const week = WEEK_DAYS.map(day => openingDay(day, day === 7
      ? { is_open: false }
      : day === 6 ? { close: '12:00' } : { breaks: [{ start: '15:00', end: '15:15' }, { start: '12:00', end: '13:00' }] }))
    expect(summaryLines(week)).toEqual([
      'Mon-Fri 08:00-17:00 (break 12:00-13:00, 15:00-15:15)',
      'Sat 08:00-12:00',
      'Sun Closed',
    ])
    expect(summaryLines(defaultOpeningHours())).toEqual(['Every day 08:00-17:00'])
  })

  it('does not merge equal days that are not next to each other', () => {
    const week = WEEK_DAYS.map(day => openingDay(day, { is_open: day !== 3 }))
    expect(groupOpeningHours(week).map(g => g.map(d => d.day))).toEqual([[1, 2], [3], [4, 5, 6, 7]])
  })
})
