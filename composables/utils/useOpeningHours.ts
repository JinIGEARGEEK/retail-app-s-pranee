// A branch's weekly opening hours: one entry per day, Monday (1) to
// Sunday (7), each open or closed, with any number of breaks (up to
// MAX_BREAKS). Times are 'HH:MM' (24 h). The mock API validates with the
// same `openingDayProblem`.
export const WEEK_DAYS = [1, 2, 3, 4, 5, 6, 7] as const
export const MAX_BREAKS = 4

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export const openingDay = (day: number, overrides: Partial<BranchDayHours> = {}): BranchDayHours => ({
  day,
  is_open: true,
  open: '08:00',
  close: '17:00',
  breaks: [],
  ...overrides,
})

export const defaultOpeningHours = (): BranchDayHours[] => WEEK_DAYS.map(day => openingDay(day))

export const sortBreaks = (breaks: BranchBreak[]) => [...breaks].sort((a, b) => a.start.localeCompare(b.start))

// 'HH:MM' plus minutes, or null past midnight.
export const addMinutes = (time: string, minutes: number): string | null => {
  if (!TIME.test(time)) return null
  const [h, m] = time.split(':').map(Number) as [number, number]
  const total = h * 60 + m + minutes
  if (total >= 24 * 60) return null
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export type OpeningDayProblem = 'time' | 'order' | 'break' | 'overlap' | 'too_many'

// What's wrong with one day, if anything: a bad/missing time, closing
// before opening, a break not inside opening hours (or ending before it
// starts), breaks overlapping each other, or more than MAX_BREAKS.
export const openingDayProblem = (d: BranchDayHours): OpeningDayProblem | null => {
  if (!d.is_open) return null
  if (!TIME.test(d.open) || !TIME.test(d.close)) return 'time'
  if (d.open >= d.close) return 'order'
  const breaks = d.breaks ?? []
  if (breaks.length > MAX_BREAKS) return 'too_many'
  if (breaks.some(b => !TIME.test(b.start) || !TIME.test(b.end))) return 'time'
  if (breaks.some(b => !(d.open < b.start && b.start < b.end && b.end < d.close))) return 'break'
  const sorted = sortBreaks(breaks)
  if (sorted.some((b, i) => i > 0 && b.start < sorted[i - 1]!.end)) return 'overlap'
  return null
}

// A week is 7 days, Monday first, each valid.
export const openingHoursProblems = (days: unknown): Record<number, string> | 'shape' => {
  if (!Array.isArray(days) || days.length !== 7) return 'shape'
  const problems: Record<number, string> = {}
  days.forEach((d: BranchDayHours, i) => {
    if (!d || d.day !== i + 1) {
      problems[i] = 'time'
      return
    }
    const problem = openingDayProblem(d)
    if (problem) problems[i] = problem
  })
  return problems
}

const breaksKey = (d: BranchDayHours) => sortBreaks(d.breaks ?? []).map(b => `${b.start}-${b.end}`).join(',')
const sameHours = (a: BranchDayHours, b: BranchDayHours) =>
  a.is_open === b.is_open && (!a.is_open || (a.open === b.open && a.close === b.close && breaksKey(a) === breaksKey(b)))

// Groups consecutive days with the same hours: [[Mon..Fri], [Sat], [Sun]].
export const groupOpeningHours = (days: BranchDayHours[]): BranchDayHours[][] => {
  const groups: BranchDayHours[][] = []
  for (const d of [...days].sort((a, b) => a.day - b.day)) {
    const last = groups.at(-1)
    if (last && sameHours(last[0]!, d) && last.at(-1)!.day === d.day - 1) last.push(d)
    else groups.push([d])
  }
  return groups
}

export const useOpeningHours = () => {
  const { $i18n } = useNuxtApp()
  const t = (key: string, params?: Record<string, unknown>) => ($i18n as { t: (k: string, p?: Record<string, unknown>) => string }).t(key, params ?? {})

  const dayShort = (day: number) => t(`global.weekdayShort.${day}`)
  const dayLong = (day: number) => t(`global.weekday.${day}`)

  // "08:00–17:00 (break 10:00–10:15, 12:00–13:00)" or "Closed".
  const hoursText = (d: BranchDayHours) => {
    if (!d.is_open) return t('global.openingHours.closed')
    const base = `${d.open}–${d.close}`
    const breaks = sortBreaks(d.breaks ?? [])
    return breaks.length ? `${base} ${t('global.openingHours.break', { times: breaks.map(b => `${b.start}–${b.end}`).join(', ') })}` : base
  }

  // One line per group of days: "Mon–Fri 08:00–17:00", "Sun Closed".
  const summaryLines = (days: BranchDayHours[] | null | undefined): string[] => {
    if (!days?.length) return []
    const groups = groupOpeningHours(days)
    if (groups.length === 1 && groups[0]!.length === 7) return [`${t('global.openingHours.everyDay')} ${hoursText(groups[0]![0]!)}`]
    return groups.map((g) => {
      const label = g.length === 1 ? dayShort(g[0]!.day) : `${dayShort(g[0]!.day)}–${dayShort(g.at(-1)!.day)}`
      return `${label} ${hoursText(g[0]!)}`
    })
  }

  return { dayShort, dayLong, hoursText, summaryLines }
}
