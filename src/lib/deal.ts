// «The deal of the week»: advice that comes back to ask. Closer reads a usual week from the user's
// own entries, offers one small cut in one everyday category, and once the user accepts it follows the
// seven days: what is left, whether it was kept, and an easier deal after a miss. It only judges a week
// it could see: with too few days logged it says so instead of cheering. Pure TypeScript: the code
// sets every figure, the user says yes, the agent only repeats it.
import { smallCut } from './cheer'
import { addDays, daysBetween } from './dates'
import { shortcut } from './forecast'
import type { Deal, DealCategory, Entry, QuietDay } from './types'

export const DEAL_DAYS = 7
/** Days of the week that must be logged (or marked quiet) before a deal can count as kept. */
export const DEAL_MIN_LOGGED = 4
/** Only what one decides every day. Never the rent, the health, the studies or what one gives. */
export const DEAL_CATEGORIES: DealCategory[] = ['food', 'transport', 'shopping', 'fun']

const SHARE = 0.2
const EASIER = 0.1
const WEEKS = 4

export type DealOffer = Omit<Deal, 'id' | 'start'>

export type DealStatus = {
  deal: Deal
  /** going / over: the week is running. kept / missed / unclear: it ended. */
  state: 'going' | 'over' | 'kept' | 'missed' | 'unclear'
  /** 1–7. */
  day: number
  /** Days still to live, today included; 0 once it ended. */
  daysLeft: number
  spent: number
  /** Limit minus spent: negative when over. */
  left: number
  /** A usual week minus this one: what the deal kept in the user's pocket (can be negative). */
  saved: number
  /** Days of the week with something logged or marked quiet. */
  logged: number
}

export const dealEnd = (d: Pick<Deal, 'start'>): string => addDays(d.start, DEAL_DAYS - 1)

const spentIn = (entries: Entry[], category: DealCategory, from: string, to: string) =>
  Math.round(entries.filter((e) => e.kind === 'expense' && e.category === category && e.date >= from && e.date <= to).reduce((s, e) => s + e.amount, 0) * 100) / 100

const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export function dealStatus(deal: Deal, entries: Entry[], quiet: QuietDay[], today: string): DealStatus {
  const end = dealEnd(deal)
  const ended = today > end
  const upTo = ended ? end : today
  const spent = spentIn(entries, deal.category, deal.start, upTo)
  const inWeek = (day: string) => day >= deal.start && day <= upTo
  const logged = new Set([...entries.map((e) => e.date), ...quiet.map((q) => q.date)].filter(inWeek)).size
  const over = spent > deal.limit
  return {
    deal,
    state: !ended ? (over ? 'over' : 'going') : over ? 'missed' : logged >= DEAL_MIN_LOGGED ? 'kept' : 'unclear',
    day: Math.min(DEAL_DAYS, Math.max(1, daysBetween(deal.start, today) + 1)),
    daysLeft: ended ? 0 : Math.min(DEAL_DAYS, daysBetween(today, end) + 1),
    spent,
    left: Math.round((deal.limit - spent) * 100) / 100,
    saved: Math.round((deal.usual - spent) * 100) / 100,
    logged,
  }
}

/** The deals Closer can offer today, the one that frees the most money first. A usual week is the
 * median of the last four, so one weekend away does not pass for a habit. Nothing is offered before
 * two whole weeks of history. */
export function dealOffers(entries: Entry[], today: string, past: DealStatus[] = []): DealOffer[] {
  const first = entries.reduce((d, e) => (e.date < d ? e.date : d), today)
  const weeks = Math.min(WEEKS, Math.floor(daysBetween(first, today) / 7))
  if (weeks < 2) return []
  return DEAL_CATEGORIES.map((category) => {
    const usual = Math.round(median(Array.from({ length: weeks }, (_, k) => spentIn(entries, category, addDays(today, -7 * (k + 1)), addDays(today, -7 * k - 1)))))
    // After a deal that was missed, the next one in that category asks for half as much.
    const last = past.filter((s) => s.deal.category === category && s.daysLeft === 0).sort((a, b) => (a.deal.start < b.deal.start ? 1 : -1))[0]
    const share = last?.state === 'missed' ? EASIER : SHARE
    const step = smallCut(usual / 1.5) // a round number: about a fifteenth of the week
    return { category, usual, limit: Math.floor((usual * (1 - share)) / step) * step }
  })
    .filter((o) => o.limit > 0 && o.limit < o.usual)
    .sort((a, b) => b.usual - b.limit - (a.usual - a.limit))
}

export type DealBoard = {
  /** The deal whose week is running. */
  active: DealStatus | null
  /** The last one that ended, while it is still news. */
  last: DealStatus | null
  /** What to offer next; empty while one is running. `sooner`: days off the arrival if every week were like it. */
  offers: (DealOffer & { sooner: number })[]
  /** How many ended with an answer, and how many of those were kept. */
  kept: number
  ended: number
}

const NEWS_DAYS = 14

export function dealBoard(x: { deals: Deal[]; entries: Entry[]; quiet: QuietDay[]; today: string; series: { day: string; net: number }[]; remaining: number }): DealBoard {
  const all = x.deals.map((d) => dealStatus(d, x.entries, x.quiet, x.today)).sort((a, b) => (a.deal.start < b.deal.start ? 1 : -1))
  const sooner = (perWeek: number) => (perWeek > 0 ? (shortcut(x.series, x.remaining, x.today, perWeek / DEAL_DAYS).daysSaved ?? 0) : 0)
  const active = all[0]?.daysLeft ? all[0] : null
  const past = all.filter((s) => s.daysLeft === 0)
  const last = !active && past[0] && daysBetween(dealEnd(past[0].deal), x.today) <= NEWS_DAYS ? past[0] : null
  return {
    active,
    last,
    offers: active ? [] : dealOffers(x.entries, x.today, past).map((o) => ({ ...o, sooner: sooner(o.usual - o.limit) })),
    kept: past.filter((s) => s.state === 'kept').length,
    ended: past.filter((s) => s.state !== 'unclear').length,
  }
}
