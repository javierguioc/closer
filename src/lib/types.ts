// The domain of Closer: one North Star goal, the accounts the money lives in, and the money that
// moves towards the goal or away from it. Amounts are plain numbers in the goal's currency
// (whole units: dollars, pesos).

export type Currency = 'COP' | 'USD' | 'MXN' | 'EUR'

/** Who the money is for: one person, a household, or a startup. It shapes the goals on offer,
 * the categories, the metrics and the advice. */
export type GoalMode = 'personal' | 'family' | 'startup'

export const GOAL_MODES: GoalMode[] = ['personal', 'family', 'startup']

export type GoalKind = 'million' | 'home' | 'safety' | 'trip' | 'custom' | 'car' | 'debt' | 'education' | 'runway'

/** The goals each mode offers first (any mode can still pick «custom»). */
export const KINDS_BY_MODE: Record<GoalMode, GoalKind[]> = {
  personal: ['million', 'safety', 'trip', 'custom'],
  family: ['home', 'car', 'debt', 'education', 'custom'],
  startup: ['runway', 'custom'],
}

export type CapTableRow = { holder: string; kind: 'founder' | 'investor' | 'pool' | 'other'; pct: number }

/** What a startup tracks besides money in and out. */
export type StartupProfile = {
  /** Paying customers today. */
  customers: number
  /** New paying customers in the last 30 days (for CAC). */
  newCustomers: number
  /** Share of customers lost per month, 0–1 (for LTV). */
  churn: number
  /** Who owns the company, in percent (0–100). */
  capTable: CapTableRow[]
}

export type Goal = {
  id: string
  /** Absent on goals saved before modes existed: they are personal. */
  mode?: GoalMode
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
  /** Family mode: the people in the household; entries are tagged with their names. */
  members?: string[]
  /** Startup mode: customers, churn and the cap table. Its monthly income is recurring revenue. */
  startup?: StartupProfile
}

export const goalMode = (g: Pick<Goal, 'mode'> | null | undefined): GoalMode => g?.mode ?? 'personal'

/** expense and income move the goal; a transfer moves money between two accounts; an adjustment
 * records a change of value (an investment or crypto that went up or down). */
export type EntryKind = 'expense' | 'income' | 'transfer' | 'adjustment'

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
  | 'payroll'
  | 'software'
  | 'marketing'
  | 'contractors'
  | 'taxes'
  | 'income'
  | 'transfer'
  | 'adjustment'

/** The categories an expense can have (income, transfers and value updates have their own). */
export type SpendCategory = Exclude<Category, 'income' | 'transfer' | 'adjustment'>

export const CATEGORIES: SpendCategory[] = [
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
  'payroll',
  'software',
  'marketing',
  'contractors',
  'taxes',
]

/** The spending categories each mode offers, most used first. */
export function categoriesFor(mode: GoalMode): SpendCategory[] {
  if (mode === 'startup') return ['payroll', 'software', 'marketing', 'contractors', 'home', 'transport', 'bills', 'taxes', 'food', 'other']
  return ['food', 'transport', 'home', 'shopping', 'fun', 'health', 'bills', 'education', 'giving', 'other']
}

export type Entry = {
  id: string
  /** ISO date (yyyy-mm-dd), the user's local day. */
  date: string
  kind: EntryKind
  amount: number
  category: Category
  note: string
  source: EntrySource
  /** The account the money left (expense, transfer) or arrived in (income, adjustment). */
  accountId?: string
  /** For a transfer: the account the money arrived in. */
  toAccountId?: string
  /** Free labels such as «work» or «trip», for filtering. Lower case, no «#». */
  tags?: string[]
}

export type AccountKind = 'cash' | 'checking' | 'savings' | 'investment' | 'crypto' | 'retirement' | 'property' | 'credit' | 'loan'

export const ACCOUNT_KINDS: AccountKind[] = ['cash', 'checking', 'savings', 'investment', 'crypto', 'retirement', 'property', 'credit', 'loan']

/** Kinds whose balance is money owed: stored as a negative number. */
export const LIABILITY_KINDS: ReadonlySet<AccountKind> = new Set(['credit', 'loan'])

/** Where money lives. Its balance is the opening balance plus every entry that touches it. */
export type Account = {
  id: string
  name: string
  kind: AccountKind
  /** Positive for what you own, negative for what you owe. */
  openingBalance: number
}

/** A day with no spending that the user marked on purpose: it keeps the streak alive. */
export type QuietDay = { date: string }

/** The everyday categories a deal of the week can be about. */
export type DealCategory = 'food' | 'transport' | 'shopping' | 'fun'

/** «The deal of the week» the user accepted: up to `limit` in one category, for seven days from
 * `start`, against a usual week of `usual`. Whether it was kept is read from the entries. */
export type Deal = { id: string; start: string; category: DealCategory; usual: number; limit: number }

/** What the AI reads back from words or a photo, before the user confirms it. */
export type ParsedEntry = {
  amount: number
  note: string
  category: Category
  kind: EntryKind
  /** 0–1: how sure the reader is. Below 0.6 the UI asks the user to check. */
  confidence: number
  /** The user's own past note the category was learned from, when their history decided it. */
  learnedFrom?: string
}
