// The domain of Rumbo: one North Star goal and the money that moves towards it or away from it.
// Amounts are plain numbers in the goal's currency (whole units: pesos, dollars).

export type Currency = 'COP' | 'USD' | 'MXN' | 'EUR'

export type GoalKind = 'million' | 'home' | 'safety' | 'trip' | 'custom'

export type Goal = {
  id: string
  kind: GoalKind
  title: string
  target: number
  currency: Currency
  /** What is already saved towards it when the goal starts. */
  startingAmount: number
  /** Monthly income: what can go to the goal before spending. */
  monthlyIncome: number
  /** Share of the income the user wants to keep for the goal (0–0.9). Sets the daily allowance. */
  savingsRate: number
  /** ISO date (yyyy-mm-dd) the goal started. */
  startDate: string
  /** Optional deadline the user dreams of. */
  targetDate?: string
  /** Give-back pledge: share of each 10 % milestone the user promises to give (0–0.1). */
  pledgeRate: number
  cause?: string
}

export type EntryKind = 'expense' | 'income'

export type EntrySource = 'text' | 'photo' | 'manual' | 'demo'

export type Category =
  | 'food'
  | 'transport'
  | 'home'
  | 'shopping'
  | 'fun'
  | 'health'
  | 'bills'
  | 'education'
  | 'giving'
  | 'other'
  | 'income'

export const CATEGORIES: Category[] = [
  'food',
  'transport',
  'home',
  'shopping',
  'fun',
  'health',
  'bills',
  'education',
  'giving',
  'other',
]

export type Entry = {
  id: string
  /** ISO date (yyyy-mm-dd), the user's local day. */
  date: string
  kind: EntryKind
  amount: number
  category: Category
  note: string
  source: EntrySource
}

/** A day with no spending that the user marked on purpose: it keeps the streak alive. */
export type QuietDay = { date: string }

/** What the AI reads back from words or a photo, before the user confirms it. */
export type ParsedEntry = {
  amount: number
  note: string
  category: Category
  kind: EntryKind
  /** 0–1: how sure the reader is. Below 0.6 the UI asks the user to check. */
  confidence: number
}
