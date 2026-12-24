// What the user pays again and again (rent, streaming, the phone), found in their own entries: the
// same note, on a monthly or weekly beat, for about the same amount. Nothing to set up. Pure
// TypeScript: Today shows it, the agent repeats it, the tests pin it down.
import { addDays, daysBetween, isoDay, parseDay } from './dates'
import type { Entry, SpendCategory } from './types'

export type Recurring = {
  /** The latest note, as the user wrote it. */
  note: string
  category: SpendCategory
  every: 'month' | 'week'
  /** What one payment costs: the last one, or the average when it varies (a power bill). */
  amount: number
  /** The same, per month: a weekly payment counts 52 times a year. */
  monthly: number
  /** The day the next one is due, today at the earliest. */
  next: string
  /** How much the last payment went up against the one before, when the price had been steady. */
  raised?: number
  /** Something one could cancel: not the home, the payroll or the taxes. */
  optional: boolean
}

const BEATS = {
  month: { min: 26, max: 35, late: 7, times: 12 },
  week: { min: 6, max: 8, late: 3, times: 52 },
} as const

const KEEP: ReadonlySet<string> = new Set(['home', 'payroll', 'taxes', 'giving', 'education', 'health'])
/** Everyday buying: a habit is not a commitment, so only a fixed price counts as one. */
const EVERYDAY: ReadonlySet<string> = new Set(['food', 'transport', 'shopping', 'other'])
const MONTHS =
  /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/g
const STEADY = 1.02

const cents = (n: number) => Math.round(n * 100) / 100
const spread = (list: number[]) => Math.max(...list) / Math.min(...list)

/** «Netflix.com 12/24» and «netflix» are the same payment. */
function keyOf(note: string): string {
  return note
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\.com\b/g, '')
    .replace(MONTHS, ' ')
    .replace(/[^\p{L}]+/gu, ' ')
    .trim()
}

/** The same day a month later; a payment of the 31st falls on the last day of a short month. */
function monthAfter(iso: string): string {
  const d = parseDay(iso)
  const last = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()
  return isoDay(new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), last)))
}

/** The payments that repeat and are still running, the biggest per month first. */
export function recurring(entries: Entry[], today: string): Recurring[] {
  const groups = new Map<string, Entry[]>()
  for (const e of entries) {
    if (e.kind !== 'expense' || e.date > today || e.amount <= 0) continue
    const key = keyOf(e.note)
    if (key) groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const out: Recurring[] = []
  for (const group of groups.values()) {
    const found = beatOf([...group].sort((a, b) => a.date.localeCompare(b.date)), today)
    if (found) out.push(found)
  }
  return out.sort((a, b) => b.monthly - a.monthly)
}

function beatOf(group: Entry[], today: string): Recurring | null {
  const last = group.at(-1)!
  for (const every of ['month', 'week'] as const) {
    const beat = BEATS[every]
    if (daysBetween(last.date, today) > beat.max + beat.late) continue // cancelled, or it was never one
    // Back from the last payment while the beat holds, half a year at most.
    const run = [last]
    for (let i = group.length - 2; i >= 0 && run.length < 6; i--) {
      const gap = daysBetween(group[i].date, run[0].date)
      if (gap < beat.min || gap > beat.max) break
      run.unshift(group[i])
    }
    const amounts = run.map((e) => e.amount)
    const steady = spread(amounts) <= STEADY
    const before = amounts.slice(0, -1)
    const raised = before.length >= 2 && spread(before) <= STEADY && last.amount > before.at(-1)! * STEADY ? cents(last.amount - before.at(-1)!) : 0
    // Two payments a month apart prove little unless they cost the same; a week needs four.
    const enough = every === 'month' ? run.length >= 3 || (run.length === 2 && amounts[0] === amounts[1]) : run.length >= 4
    const alike = steady || (raised > 0 && spread(amounts) <= 1.5) || (!EVERYDAY.has(last.category) && spread(amounts) <= 1.6)
    if (!enough || !alike) continue
    const amount = steady || raised ? last.amount : cents(amounts.reduce((s, n) => s + n, 0) / amounts.length)
    const due = every === 'month' ? monthAfter(last.date) : addDays(last.date, 7)
    return {
      note: last.note,
      category: last.category as SpendCategory,
      every,
      amount,
      monthly: cents((amount * beat.times) / 12),
      next: due < today ? today : due,
      ...(raised ? { raised } : {}),
      optional: !KEEP.has(last.category),
    }
  }
  return null
}

export const monthlyTotal = (list: Pick<Recurring, 'monthly'>[]): number => cents(list.reduce((s, r) => s + r.monthly, 0))
