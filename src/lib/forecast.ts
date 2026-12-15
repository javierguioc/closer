// When will the user get there? An exponentially weighted estimate of the daily net (recent days
// count more: a half-life of 14 days), its spread, and the arrival date with a band. The spread is
// winsorized: the 5 % most extreme days on each side (rent day, payday) are clipped before
// measuring it, so one monthly bill does not stretch the band by decades; the mean keeps them all. The
// «shortcut» re-runs it with a few pesos less spent per day. Pure TypeScript, unit tested.
import { addDays } from './dates'

export type Forecast =
  | { kind: 'reached' }
  | { kind: 'not-yet'; rate: number } // saving nothing or losing: no date to promise
  | {
      kind: 'eta'
      /** Expected net per day. */
      rate: number
      days: number
      date: string
      /** The band: from the optimistic to the cautious date. */
      early: string
      late: string
      /** 0–1: how much the estimate can be trusted (more days, less noise → higher). */
      confidence: number
      /** Days of history behind it; under SETTLED_DAYS the screen calls it an early estimate. */
      sample: number
    }

/** Days of history after which the forecast is no longer «early». */
export const SETTLED_DAYS = 7

const HALF_LIFE_DAYS = 14
const MAX_DAYS = 365 * 80
/** Share of days clipped on each side when measuring the spread (not the mean). */
const WINSOR = 0.05

export function forecast(
  series: { day: string; net: number }[],
  remaining: number,
  today: string,
  extraPerDay = 0,
): Forecast {
  if (remaining <= 0) return { kind: 'reached' }
  if (series.length === 0) return { kind: 'not-yet', rate: 0 }

  const decay = Math.log(2) / HALF_LIFE_DAYS
  let wSum = 0
  let mean = 0
  const n = series.length
  series.forEach((d, i) => {
    const w = Math.exp(-decay * (n - 1 - i))
    wSum += w
    mean += w * d.net
  })
  mean /= wSum

  const sorted = series.map((d) => d.net).sort((a, b) => a - b)
  const lo = sorted[Math.floor(WINSOR * (n - 1))]
  const hi = sorted[Math.ceil((1 - WINSOR) * (n - 1))]
  let variance = 0
  let w2Sum = 0
  series.forEach((d, i) => {
    const w = Math.exp(-decay * (n - 1 - i))
    variance += w * (Math.min(hi, Math.max(lo, d.net)) - mean) ** 2
    w2Sum += w * w
  })
  variance /= wSum
  const effectiveN = (wSum * wSum) / w2Sum // how many independent days the weights are worth
  // With few days the spread is unknown, not zero: assume at least 30 % of the mean per
  // effective day, so one good day never promises a date to the week.
  const stdError = Math.max(Math.sqrt(variance / Math.max(1, effectiveN)), (Math.abs(mean) * 0.3) / Math.sqrt(effectiveN))

  const rate = mean + extraPerDay
  if (rate <= 0) return { kind: 'not-yet', rate }

  const days = Math.min(MAX_DAYS, Math.ceil(remaining / rate))
  const fast = rate + 1.64 * stdError
  const slow = rate - 1.64 * stdError
  const early = Math.min(days, Math.ceil(remaining / fast))
  const late = slow > 0 ? Math.min(MAX_DAYS, Math.ceil(remaining / slow)) : MAX_DAYS
  const noise = rate > 0 ? Math.min(1, stdError / rate) : 1
  const confidence = Math.max(0.05, Math.min(0.95, (1 - noise) * Math.min(1, effectiveN / 20)))

  return {
    kind: 'eta',
    rate,
    days,
    date: addDays(today, days),
    early: addDays(today, early),
    late: addDays(today, late),
    confidence,
    sample: n,
  }
}

/** How many days earlier the goal arrives if the user spends `perDay` less every day. */
export function shortcut(
  series: { day: string; net: number }[],
  remaining: number,
  today: string,
  perDay: number,
): { before: Forecast; after: Forecast; daysSaved: number | null } {
  const before = forecast(series, remaining, today)
  const after = forecast(series, remaining, today, perDay)
  const daysSaved =
    before.kind === 'eta' && after.kind === 'eta' ? Math.max(0, before.days - after.days) : null
  return { before, after, daysSaved }
}
