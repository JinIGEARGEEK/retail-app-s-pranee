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

// Monday = 1 … Sunday = 7 for a Date (JS's getDay() has Sunday = 0).
export const isoWeekday = (date: Date) => ((date.getDay() + 6) % 7) + 1

const toHHMM = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

// Is the branch open at all on this date-only 'YYYY-MM-DD' day?
export const isOpenOnDate = (days: BranchDayHours[] | null | undefined, dateOnly: string): boolean => {
  if (!days?.length) return true
  const [y, m, d] = dateOnly.split('-').map(Number) as [number, number, number]
  const day = days.find(x => x.day === isoWeekday(new Date(y, m - 1, d)))
  return !!day?.is_open
}

export type OpenState =
  | { state: 'open', until: string } // open; next change (break or closing) at `until`
  | { state: 'break', until: string } // on a break; back at `until`
  | { state: 'closed', nextDay: number | null, nextTime: string | null } // closed; opens next on day/time

// Open, on a break, or closed at `at` (local time) — and when that changes.
export const openStateAt = (days: BranchDayHours[] | null | undefined, at: Date = new Date()): OpenState => {
  if (!days?.length) return { state: 'closed', nextDay: null, nextTime: null }
  const today = isoWeekday(at)
  const now = toHHMM(at)
  const d = days.find(x => x.day === today)
  if (d?.is_open && now >= d.open && now < d.close) {
    const breaks = sortBreaks(d.breaks ?? [])
    const current = breaks.find(b => now >= b.start && now < b.end)
    if (current) return { state: 'break', until: current.end }
    const nextBreak = breaks.find(b => b.start > now)
    return { state: 'open', until: nextBreak ? nextBreak.start : d.close }
  }
  // Closed now: later today, else the next open day (up to a week ahead).
  if (d?.is_open && now < d.open) return { state: 'closed', nextDay: today, nextTime: d.open }
  for (let i = 1; i <= 7; i++) {
    const day = ((today - 1 + i) % 7) + 1
    const next = days.find(x => x.day === day)
    if (next?.is_open) return { state: 'closed', nextDay: day, nextTime: next.open }
  }
  return { state: 'closed', nextDay: null, nextTime: null }
}

export const useOpeningHours = () => {
  const { $i18n } = useNuxtApp()
  const t = (key: string, params?: Record<string, unknown>) => ($i18n as { t: (k: string, p?: Record<string, unknown>) => string }).t(key, params ?? {})

  const dayShort = (day: number) => t(`global.weekdayShort.${day}`)
  const dayLong = (day: number) => t(`global.weekday.${day}`)

  // "08:00-17:00 (break 10:00-10:15, 12:00-13:00)" or "Closed".
  const hoursText = (d: BranchDayHours) => {
    if (!d.is_open) return t('global.openingHours.closed')
    const base = `${d.open}-${d.close}`
    const breaks = sortBreaks(d.breaks ?? [])
    return breaks.length ? `${base} ${t('global.openingHours.break', { times: breaks.map(b => `${b.start}-${b.end}`).join(', ') })}` : base
  }

  // One line per group of days: "Mon-Fri 08:00-17:00", "Sun Closed".
  const summaryLines = (days: BranchDayHours[] | null | undefined): string[] => {
    if (!days?.length) return []
    const groups = groupOpeningHours(days)
    if (groups.length === 1 && groups[0]!.length === 7) return [`${t('global.openingHours.everyDay')} ${hoursText(groups[0]![0]!)}`]
    return groups.map((g) => {
      const label = g.length === 1 ? dayShort(g[0]!.day) : `${dayShort(g[0]!.day)}-${dayShort(g.at(-1)!.day)}`
      return `${label} ${hoursText(g[0]!)}`
    })
  }

  // The same groups as summaryLines, split into parts for a table cell:
  // { days: 'Mon-Fri', hours: '08:00-17:00' | null (closed), breaks: ['12:00-13:00'] }.
  const summaryRows = (days: BranchDayHours[] | null | undefined) => {
    if (!days?.length) return []
    const groups = groupOpeningHours(days)
    return groups.map((g) => {
      const d = g[0]!
      const label = groups.length === 1 && g.length === 7
        ? t('global.openingHours.everyDay')
        : g.length === 1 ? dayShort(d.day) : `${dayShort(d.day)}-${dayShort(g.at(-1)!.day)}`
      return {
        days: label,
        hours: d.is_open ? `${d.open}-${d.close}` : null,
        breaks: d.is_open ? sortBreaks(d.breaks ?? []).map(b => `${b.start}-${b.end}`) : [],
      }
    })
  }

  // "Open now · until 17:30", "On a break · back 13:00", "Closed · opens Mon 07:30".
  const openStateText = (days: BranchDayHours[] | null | undefined, at: Date = new Date()) => {
    const s = openStateAt(days, at)
    if (s.state === 'open') return t('global.openingHours.openUntil', { time: s.until })
    if (s.state === 'break') return t('global.openingHours.breakUntil', { time: s.until })
    if (s.nextDay == null) return t('global.openingHours.closedNow')
    return s.nextDay === isoWeekday(at)
      ? t('global.openingHours.opensToday', { time: s.nextTime })
      : t('global.openingHours.opensOn', { day: dayShort(s.nextDay), time: s.nextTime })
  }

  return { dayShort, dayLong, hoursText, summaryLines, summaryRows, openStateText }
}
