// The one door to the AI. Routes call this port; which model answers is configuration
// (`AI_PROVIDER=bedrock|local`), never code: the same rule Jarvis lives by — no lock-in to one AI.
import type { IdeaRequest } from '../week'
import type { AccountKind, Category, Currency, DealCategory, GoalMode, ParsedEntry } from '../types'

export type Example = { note: string; category: Category }

/** The numbers the coach is allowed to talk about: computed by the app, never by the model. */
export type Snapshot = {
  lang: 'en' | 'es'
  goalTitle: string
  currency: Currency
  target: number
  saved: number
  ratio: number
  allowance: number
  spentToday: number
  streak: number
  etaDate: string | null
  /** Spending by category over the last 30 days, biggest first. */
  topCategories: { category: Category; amount: number }[]
  /** The three biggest single expenses of the last 30 days. */
  bigExpenses: { note: string; amount: number }[]
  /** Today (yyyy-mm-dd), for «yesterday» and the like. */
  today: string
  monthlyIncome: number
  /** Average spending per month over the last 90 days. */
  monthlySpend: number
  /** The user's accounts with their current balance (negative = owed). */
  accounts: { id: string; name: string; kind: AccountKind; balance: number }[]
  netWorth: { assets: number; debts: number; net: number; liquid: number; invested: number; crypto: number; cryptoShare: number }
  /** Payments that repeat, biggest first, with what each costs a month (src/lib/recurring.ts). */
  recurring?: { note: string; monthly: number; optional: boolean }[]
  /** The deal of the week (src/lib/deal.ts): the one running, or how the last ended, and the next ones to offer. */
  deal?: {
    active?: { category: DealCategory; limit: number; spent: number; left: number; daysLeft: number }
    last?: { category: DealCategory; limit: number; spent: number; state: 'kept' | 'missed' | 'unclear' }
    offers: { category: DealCategory; usual: number; limit: number; sooner: number }[]
  }
  /** Labels in use, most used first. */
  tags: string[]
  /** Who the money is for; absent means personal. */
  mode?: GoalMode
  /** Family mode: the household's members. */
  members?: string[]
  /** Startup mode: the vital signs the app computed (runway null = profitable). */
  startup?: {
    cash: number
    burn: number
    revenue: number
    mrr: number
    netBurn: number
    runwayMonths: number | null
    runwayGoalMonths: number
    zeroCashDate: string | null
    cac: number | null
    arpu: number | null
    ltv: number | null
    ltvToCac: number | null
    paybackMonths: number | null
    /** cut10 / cut20: what cutting that category by 10 % / 20 % saves a month (the server computes them). */
    topBurn: { category: Category; amount: number; cut10?: number; cut20?: number }[]
    capTable: { holder: string; kind: string; pct: number }[]
  }
}

/** What the agent can do for the user. It proposes; the app shows it and the user confirms.
 * Balances are as the user says them: what is owed on a card or loan is a positive number here,
 * and the app stores it as negative. */
export type AgentAction =
  | {
      type: 'add_entries'
      entries: { kind: 'expense' | 'income'; amount: number; note: string; category: Category; accountId?: string; tags?: string[] }[]
    }
  | { type: 'transfer'; fromAccountId: string; toAccountId: string; amount: number; note: string }
  | { type: 'add_account'; name: string; kind: AccountKind; balance: number }
  /** Set an account's current value (an investment that moved, a card's new balance). */
  | { type: 'update_balance'; accountId: string; balance: number }
  /** Start the deal of the week: only the app's own rules propose it, with the figures the app computed. */
  | { type: 'start_deal'; category: DealCategory; usual: number; limit: number }
  | { type: 'open'; tab: 'home' | 'log' | 'insights' | 'wealth' | 'goal' }

export type AgentReply = {
  answer: string
  actions: AgentAction[]
  /** Set when the app's own rules worked the answer out and no model was asked. */
  by?: 'app'
}

export type ChatTurn = { role: 'user' | 'agent'; text: string }

export interface AiPort {
  readonly name: string
  /** «almuerzo 25 mil y uber 12k» → two expenses. */
  parse(text: string, lang: 'en' | 'es', examples: Example[]): Promise<ParsedEntry[]>
  /** A receipt photo → the expense it shows. */
  readReceipt(image: Uint8Array, mediaType: string, lang: 'en' | 'es'): Promise<ParsedEntry>
  /** Notes → categories, learning from the user's own past choices. */
  categorize(notes: string[], examples: Example[]): Promise<{ category: Category; confidence: number }[]>
  /** The agent: a short, warm answer built only from the snapshot's numbers, plus the actions it
   * proposes (logging, transfers, accounts). The app validates every action before showing it. */
  agent(message: string, snapshot: Snapshot, history: ChatTurn[]): Promise<AgentReply>
  /** «Your week»: one small idea from what the money went to. The figures are the app's (src/lib/week.ts). */
  idea(request: IdeaRequest, lang: 'en' | 'es'): Promise<string>
}

export class AiUnavailable extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AiUnavailable'
  }
}
