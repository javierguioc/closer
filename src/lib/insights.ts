// The numbers behind «Insights»: spending by month, the last 30 days against the allowance, where
// the money goes, income against spending, the road to the goal and net worth over time. Pure
// functions over the goal, its entries and its accounts, so the screen and the tests read the
// same series. Only expenses and income count as spending and earning: transfers move money
// between accounts and adjustments are changes of value, so neither belongs in these charts.
import { allTags, movesGoal, netWorth } from './accounts'
import { addDays, daysBetween } from './dates'
import type { Forecast } from './forecast'
import { CATEGORIES, type Account, type Entry, type Goal, type SpendCategory } from './types'

export type Point = { day: string; value: number }

// ---------------------------------------------------------------- filters

/** Which entries feed the spending charts; `null` means «all». */
export type EntryFilter = { accountId: string | null; tag: string | null }

export const NO_FILTER: EntryFilter = { accountId: null, tag: null }

export function isFiltered(f: EntryFilter): boolean {
  return f.accountId !== null || f.tag !== null
}

export function filterEntries(entries: Entry[], f: EntryFilter): Entry[] {
  if (!isFiltered(f)) return entries
  return entries.filter(
    (e) =>
      (f.accountId === null || e.accountId === f.accountId || e.toAccountId === f.accountId) &&
      (f.tag === null || (e.tags ?? []).includes(f.tag)),
  )
}

/** The chips worth offering: accounts and labels that some expense or income actually uses, so a
 * chip never empties every chart. Accounts keep the user's order; labels go most used first. */
export function filterOptions(accounts: Account[], entries: Entry[]): { accounts: Account[]; tags: string[] } {
  const flows = entries.filter(movesGoal)
  const used = new Set(flows.map((e) => e.accountId))
  return { accounts: accounts.filter((a) => used.has(a.id)), tags: allTags(flows) }
}

/** The first day there is anything to chart: the first entry, or the goal's start while there is
 * none. Months between the goal and the first entry are unknown, not free: counted as $0 they made
 * an ordinary month look like «187 % more than usual». */
export function trackingStart(goal: Goal, entries: Entry[]): string {
  if (entries.length === 0) return goal.startDate
  return entries.reduce((min, e) => (e.date < min ? e.date : min), entries[0].date)
}

// ---------------------------------------------------------------- months

/** «2026-12-14» → «2026-12». */
export const monthKey = (iso: string): string => iso.slice(0, 7)

export function daysInMonth(key: string): number {
  const [y, m] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function addMonths(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

export const monthStart = (key: string): string => `${key}-01`
export const monthEnd = (key: string): string => `${key}-${String(daysInMonth(key)).padStart(2, '0')}`

/** The last `n` months up to today's, oldest first. Months before `since` are left out: an empty
 * bar for a month nobody was tracking says nothing true. Today's month is always there. */
export function recentMonths(today: string, n: number, since?: string): string[] {
  const current = monthKey(today)
  const first = since ? monthKey(since) : null
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const key = addMonths(current, -i)
    if (first === null || key >= first || key === current) out.push(key)
  }
  return out
}

/** Whole days from `from` to `to`, both included (0 when the range is empty). */
function spanDays(from: string, to: string): number {
  return Math.max(0, daysBetween(from, to) + 1)
}

const later = (a: string, b: string) => (a > b ? a : b)
const earlier = (a: string, b: string) => (a < b ? a : b)

// ---------------------------------------------------------------- spending by month

/** The average month, in days: a monthly average from tracked days, fair to 28- and 31-day months. */
export const AVG_MONTH_DAYS = 365.25 / 12
/** Below this many tracked days in complete months there is no average worth drawing. */
export const MIN_AVERAGE_DAYS = 14

export type MonthSpend = { month: string; amount: number; partial: boolean }

export type SpendingByMonth = {
  months: MonthSpend[]
  current: MonthSpend
  /** The monthly average over the complete months shown; null with too little history. */
  average: number | null
  /** What the complete months had spent by this day of the month, on average: the fair yardstick
   * for a month in progress (rent paid on the 6th makes any straight-line pace lie). Null with no
   * complete month to compare. */
  byThisDay: number | null
}

export function spentBetween(entries: Entry[], from: string, to: string): number {
  return round2(entries.reduce((s, e) => (e.kind === 'expense' && e.date >= from && e.date <= to ? s + e.amount : s), 0))
}

export function spendingByMonth(entries: Entry[], today: string, opts: { months?: number; since?: string } = {}): SpendingByMonth {
  const since = opts.since ?? '0000-01-01'
  const keys = recentMonths(today, opts.months ?? 6, opts.since)
  const months = keys.map((month) => ({
    month,
    amount: spentBetween(entries, monthStart(month), earlier(monthEnd(month), today)),
    partial: month === monthKey(today),
  }))
  const current = months[months.length - 1]

  let total = 0
  let days = 0
  for (const m of months) {
    if (m.partial) continue
    const tracked = spanDays(later(monthStart(m.month), since), monthEnd(m.month))
    if (tracked === 0) continue
    total += m.amount
    days += tracked
  }
  const average = days >= MIN_AVERAGE_DAYS ? round2((total / days) * AVG_MONTH_DAYS) : null

  const dayOfMonth = Number(today.slice(8, 10))
  let sum = 0
  let count = 0
  for (const m of months) {
    if (m.partial) continue
    const to = `${m.month}-${String(Math.min(dayOfMonth, daysInMonth(m.month))).padStart(2, '0')}`
    const from = later(monthStart(m.month), since)
    const full = spanDays(monthStart(m.month), to)
    const tracked = spanDays(from, to)
    // A month tracked for under half of the span says more about when tracking began than spending.
    if (tracked * 2 < full) continue
    sum += (spentBetween(entries, from, to) * full) / tracked
    count += 1
  }
  return { months, current, average, byThisDay: count > 0 ? round2(sum / count) : null }
}

// ---------------------------------------------------------------- the last 30 days

export type DaySpend = { day: string; amount: number; over: boolean }

export type RecentDays = {
  days: DaySpend[]
  total: number
  /** Days that went over the allowance. */
  overDays: number
  /** The top of the value axis: one rent day must not flatten the other 29 (see `scaleCap`). */
  cap: number
}

export function recentDays(entries: Entry[], today: string, allowance: number, n = 30): RecentDays {
  const from = addDays(today, -(n - 1))
  const byDay = new Map<string, number>()
  for (const e of entries) {
    if (e.kind !== 'expense' || e.date < from || e.date > today) continue
    byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.amount)
  }
  const days = Array.from({ length: n }, (_, i) => {
    const day = addDays(from, i)
    const amount = round2(byDay.get(day) ?? 0)
    return { day, amount, over: amount > allowance }
  })
  return {
    days,
    total: round2(days.reduce((s, d) => s + d.amount, 0)),
    overDays: days.filter((d) => d.over).length,
    cap: scaleCap(
      days.map((d) => d.amount),
      allowance,
    ),
  }
}

/** The top of a bar chart's axis. When a few outliers (rent, a flight) dwarf the rest, the axis
 * stops just above the typical day and the reference line, and the outliers are drawn clipped
 * with their value printed; otherwise the axis simply reaches the largest bar. */
export function scaleCap(values: number[], reference = 0): number {
  const positive = values.filter((v) => v > 0).sort((a, b) => a - b)
  const max = Math.max(reference, positive.at(-1) ?? 0)
  if (positive.length === 0) return max
  const p90 = positive[Math.floor((positive.length - 1) * 0.9)]
  const cap = Math.max(reference * 1.5, p90 * 1.15)
  return max <= cap * 1.25 ? max : cap
}

// ---------------------------------------------------------------- where it goes

export type CategoryShare = { category: SpendCategory; amount: number; share: number }

export function categoryBreakdown(entries: Entry[], from: string, to: string): { rows: CategoryShare[]; total: number } {
  const byCat = new Map<SpendCategory, number>()
  for (const e of entries) {
    if (e.kind !== 'expense' || e.date < from || e.date > to) continue
    // An expense filed under a non-spending category still has to land somewhere visible.
    const c = (CATEGORIES as string[]).includes(e.category) ? (e.category as SpendCategory) : 'other'
    byCat.set(c, (byCat.get(c) ?? 0) + e.amount)
  }
  const total = round2([...byCat.values()].reduce((s, v) => s + v, 0))
  const rows = [...byCat]
    .map(([category, amount]) => ({ category, amount: round2(amount), share: total > 0 ? amount / total : 0 }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category))
  return { rows, total }
}

// ---------------------------------------------------------------- income vs. spending

export type MonthFlow = { month: string; income: number; spending: number; net: number; partial: boolean }

/** The salary is the goal's monthly income, never an entry, so each month earns it in proportion
 * to the days it covers between the goal's start and today (a full month earns it whole), plus
 * any extra income logged. With a filter on, the salary belongs to no account or label, so only
 * logged income counts (`baseIncome: false`). */
export function incomeVsSpending(
  goal: Goal,
  entries: Entry[],
  today: string,
  opts: { months?: number; since?: string; baseIncome?: boolean } = {},
): MonthFlow[] {
  const keys = recentMonths(today, opts.months ?? 6, opts.since)
  return keys.map((month) => {
    const from = monthStart(month)
    const to = earlier(monthEnd(month), today)
    const covered = spanDays(later(from, goal.startDate), to)
    const base = opts.baseIncome === false ? 0 : (goal.monthlyIncome * covered) / daysInMonth(month)
    const extra = entries.reduce((s, e) => (e.kind === 'income' && e.date >= from && e.date <= to ? s + e.amount : s), 0)
    const income = round2(base + extra)
    const spending = spentBetween(entries, from, to)
    return { month, income, spending, net: round2(income - spending), partial: month === monthKey(today) }
  })
}

// ---------------------------------------------------------------- the road to the goal

/** The saved amount at the end of each day: the starting amount plus the running net (never shown
 * below zero, the same floor `progress()` uses, so the last point is today's «saved»). */
export function savedSeries(goal: Goal, series: { day: string; net: number }[]): Point[] {
  let run = goal.startingAmount
  return series.map((d) => {
    run += d.net
    return { day: d.day, value: round2(Math.max(0, run)) }
  })
}

/** The value of a polyline at `day`, interpolated by days and held flat outside its ends. */
export function valueAt(line: Point[], day: string): number {
  if (line.length === 0) return 0
  if (day <= line[0].day) return line[0].value
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]
    const b = line[i]
    if (day <= b.day) {
      const span = daysBetween(a.day, b.day)
      return span === 0 ? b.value : a.value + ((b.value - a.value) * daysBetween(a.day, day)) / span
    }
  }
  return line[line.length - 1].value
}

/** How far past today the chart looks, in multiples of the expected wait: far enough to show the
 * band, not so far that a near-zero cautious rate (an 80-year «late») squeezes everything left. */
export const PROJECTION_HORIZON = 1.5

export type Projection =
  | { kind: 'reached'; actual: Point[]; target: number; saved: number; start: string; end: string; reachedOn: string | null }
  | { kind: 'not-yet'; actual: Point[]; target: number; saved: number; start: string; end: string; rate: number }
  | {
      kind: 'eta'
      actual: Point[]
      target: number
      saved: number
      start: string
      /** The right edge of the chart: the cautious date, or the horizon when that is too far. */
      end: string
      arrival: string
      early: string
      late: string
      /** The cautious date lies past `end`, so the band is cut there. */
      lateClipped: boolean
      rate: number
      confidence: number
      sample: number
      /** Today → arrival at the expected rate. */
      expected: Point[]
      /** Today → target at the optimistic and the cautious rate (the 90 % band's edges). */
      fast: Point[]
      slow: Point[]
      /** The band as a closed polygon. */
      band: Point[]
    }

export function projection(goal: Goal, series: { day: string; net: number }[], f: Forecast, today: string): Projection {
  const actual = savedSeries(goal, series)
  const saved = actual.at(-1)?.value ?? Math.max(0, goal.startingAmount)
  const start = actual[0]?.day ?? today
  const target = goal.target
  if (f.kind === 'reached') {
    return { kind: 'reached', actual, target, saved, start, end: today, reachedOn: actual.find((p) => p.value >= target)?.day ?? null }
  }
  if (f.kind === 'not-yet') return { kind: 'not-yet', actual, target, saved, start, end: today, rate: f.rate }

  const horizon = addDays(today, Math.max(30, f.days * PROJECTION_HORIZON))
  const lateClipped = f.late > horizon
  const end = lateClipped ? horizon : f.late
  const from = { day: today, value: saved }
  const reach = (day: string) => ({ day, value: target })
  const slowFull = [from, reach(f.late)]
  const slowEnd = lateClipped ? { day: end, value: round2(valueAt(slowFull, end)) } : reach(f.late)
  return {
    kind: 'eta',
    actual,
    target,
    saved,
    start,
    end,
    arrival: f.date,
    early: f.early,
    late: f.late,
    lateClipped,
    rate: f.rate,
    confidence: f.confidence,
    sample: f.sample,
    expected: [from, reach(f.date)],
    fast: [from, reach(f.early)],
    slow: [from, slowEnd],
    band: [from, reach(f.early), reach(end), slowEnd],
  }
}

// ---------------------------------------------------------------- net worth over time

/** Net worth at the end of each of the last `months` complete months, then today. Month-ends
 * before tracking began are left out, except the one just before it: the opening balances. */
export function netWorthSeries(accounts: Account[], entries: Entry[], today: string, opts: { months?: number; since?: string } = {}): Point[] {
  if (accounts.length === 0) return []
  const current = monthKey(today)
  const n = opts.months ?? 6
  const floor = opts.since ? monthEnd(addMonths(monthKey(opts.since), -1)) : null
  const days: string[] = []
  for (let i = n; i >= 1; i--) {
    const end = monthEnd(addMonths(current, -i))
    if (floor === null || end >= floor) days.push(end)
  }
  days.push(today)
  return days.map((day) => ({ day, value: netWorth(accounts, entries, day).net }))
}

// ---------------------------------------------------------------- scales and shapes

export type Scale = { min: number; max: number; step: number; ticks: number[] }

/** Round axis bounds and about `count` ticks on 1, 2 or 5 × 10ⁿ (no 2.5: compact labels would
 * print 12.5k as «$13k»). */
export function niceScale(lo: number, hi: number, count = 4): Scale {
  let a = Math.min(lo, hi)
  let b = Math.max(lo, hi)
  if (b === a) {
    const pad = Math.abs(b) * 0.1 || 1
    a = a === 0 ? 0 : a - pad
    b += pad
  }
  const step = niceStep((b - a) / Math.max(1, count))
  const min = Math.floor(a / step + 1e-9) * step
  const max = Math.ceil(b / step - 1e-9) * step
  const ticks: number[] = []
  for (let i = 0; min + i * step <= max + step / 2; i++) ticks.push(Number((min + i * step).toPrecision(12)))
  return { min: Number(min.toPrecision(12)), max: Number(max.toPrecision(12)), step, ticks }
}

function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw))
  const f = raw / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
}

/** A column grown from its baseline: square at the bottom, 4px-rounded at the data end. */
export function barPath(x: number, top: number, width: number, height: number, radius = 4): string {
  if (height <= 0 || width <= 0) return ''
  const r = Math.min(radius, width / 2, height)
  const bottom = top + height
  const right = x + width
  return `M${f1(x)},${f1(bottom)}V${f1(top + r)}Q${f1(x)},${f1(top)} ${f1(x + r)},${f1(top)}H${f1(right - r)}Q${f1(right)},${f1(top)} ${f1(right)},${f1(top + r)}V${f1(bottom)}Z`
}

/** (value − base) / |base|: +0.12 is «12 % more»; null when there is nothing to compare with. */
export function relativeChange(value: number, base: number | null): number | null {
  if (base === null || base === 0) return null
  return (value - base) / Math.abs(base)
}

const f1 = (n: number) => Math.round(n * 10) / 10

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
