// How far the user is from the goal, how long the streak is, which milestones fell and what the
// give-back pledge adds up to. Pure functions: the same numbers on the server, the browser and
// in the tests.
import { daysBetween, eachDay } from './dates'
import type { Entry, Goal, QuietDay } from './types'

/** What the user can spend per day and still keep the savings rate. */
export function dailyAllowance(goal: Goal): number {
  return (goal.monthlyIncome * (1 - goal.savingsRate)) / 30
}

/** What one day adds to the goal: a 30th of the monthly income, plus extra income, minus spending. */
export function dailyNet(goal: Goal, entries: Entry[], day: string): number {
  let net = goal.monthlyIncome / 30
  for (const e of entries) {
    if (e.date !== day) continue
    if (e.kind === 'income') net += e.amount
    else if (e.kind === 'expense') net -= e.amount
    // Transfers between accounts and changes of value do not move the goal.
  }
  return net
}

export function spentOn(entries: Entry[], day: string): number {
  return entries.filter((e) => e.date === day && e.kind === 'expense').reduce((s, e) => s + e.amount, 0)
}

/** Planned monthly costs: paying them on their day is not a slip, so they never break a streak. */
export const FIXED_CATEGORIES: ReadonlySet<Entry['category']> = new Set(['home', 'bills'])

/** Everyday spending on a day: what the streak compares with the daily allowance. */
export function everydaySpentOn(entries: Entry[], day: string): number {
  return entries
    .filter((e) => e.date === day && e.kind === 'expense' && !FIXED_CATEGORIES.has(e.category))
    .reduce((s, e) => s + e.amount, 0)
}

/** The net of every day from the goal's start to `today` (both included), oldest first. */
export function netSeries(goal: Goal, entries: Entry[], today: string): { day: string; net: number }[] {
  if (today < goal.startDate) return []
  return eachDay(goal.startDate, today).map((day) => ({ day, net: dailyNet(goal, entries, day) }))
}

export type Progress = {
  saved: number
  remaining: number
  /** 0–1, capped at 1. */
  ratio: number
  /** What today added (can be negative). */
  today: number
  spentToday: number
  allowance: number
  /** Allowance left for today; negative when over. */
  leftToday: number
}

export function progress(goal: Goal, entries: Entry[], today: string): Progress {
  const series = netSeries(goal, entries, today)
  const saved = Math.max(0, goal.startingAmount + series.reduce((s, d) => s + d.net, 0))
  const remaining = Math.max(0, goal.target - saved)
  const allowance = dailyAllowance(goal)
  const spentToday = spentOn(entries, today)
  return {
    saved,
    remaining,
    ratio: goal.target > 0 ? Math.min(1, saved / goal.target) : 0,
    today: series.at(-1)?.net ?? 0,
    spentToday,
    allowance,
    leftToday: allowance - spentToday,
  }
}

/** One missed day in this many is forgiven. */
export const FREE_DAY_EVERY = 7

export type Streak = {
  /** Days on track; a forgiven day keeps the streak alive but never adds to it. */
  current: number
  best: number
  todayCounts: boolean
  /** The last missed day this streak forgave, or null when it has none. */
  forgiven: string | null
  /** Missing today would be forgiven too. */
  spare: boolean
}

/** A day counts for the streak when the user logged something (or marked it quiet) and kept
 * everyday spending within the allowance (rent and bills are planned: they don't count). One missed
 * day in seven is forgiven, because one bad day should not erase twenty good ones; a second one
 * within the week ends the streak. Today is still «in play»: it adds only once it is on track, and
 * an empty today neither breaks the streak nor uses the free day. */
export function streak(goal: Goal, entries: Entry[], quiet: QuietDay[], today: string): Streak {
  const allowance = dailyAllowance(goal)
  const logged = new Set([...entries.map((e) => e.date), ...quiet.map((q) => q.date)])
  const onTrack = (day: string) => logged.has(day) && everydaySpentOn(entries, day) <= allowance

  let best = 0
  let run = 0
  let forgiven: string | null = null
  const free = (day: string) => run > 0 && (!forgiven || daysBetween(forgiven, day) >= FREE_DAY_EVERY)
  let spare = false
  for (const day of eachDay(goal.startDate, today)) {
    if (day === today) spare = free(day)
    if (onTrack(day)) {
      run += 1
      best = Math.max(best, run)
    } else if (day !== today) {
      if (free(day)) forgiven = day
      else {
        run = 0
        forgiven = null
      }
    }
  }
  return { current: run, best, todayCounts: onTrack(today), forgiven, spare }
}

export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 365]

export function nextStreakMilestone(current: number): number {
  return STREAK_MILESTONES.find((m) => m > current) ?? current + 100
}

/** Every 10 % reached, with the give-back pledge it unlocks. */
export function milestones(goal: Goal, saved: number): { pct: number; reached: boolean; pledge: number }[] {
  return Array.from({ length: 10 }, (_, i) => {
    const pct = (i + 1) * 10
    return { pct, reached: saved >= (goal.target * pct) / 100, pledge: (goal.target * 0.1) * goal.pledgeRate }
  })
}

/** The give-back the user has promised so far, from the milestones already reached. */
export function impact(goal: Goal, saved: number): { promised: number; reached: number; next: number | null } {
  const list = milestones(goal, saved)
  const reached = list.filter((m) => m.reached)
  const next = list.find((m) => !m.reached)?.pct ?? null
  return { promised: reached.reduce((s, m) => s + m.pledge, 0), reached: reached.length, next }
}

/** Days since the goal started, for copy such as «day 42 of your journey». */
export function journeyDay(goal: Goal, today: string): number {
  return Math.max(1, daysBetween(goal.startDate, today) + 1)
}
