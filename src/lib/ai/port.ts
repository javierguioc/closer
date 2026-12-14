// The one door to the AI. Routes call this port; which model answers is configuration
// (`AI_PROVIDER=bedrock|local`), never code: the same rule Jarvis lives by — no lock-in to one AI.
import type { Category, Currency, ParsedEntry } from '../types'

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
}

export interface AiPort {
  readonly name: string
  /** «almuerzo 25 mil y uber 12k» → two expenses. */
  parse(text: string, lang: 'en' | 'es', examples: Example[]): Promise<ParsedEntry[]>
  /** A receipt photo → the expense it shows. */
  readReceipt(image: Uint8Array, mediaType: string, lang: 'en' | 'es'): Promise<ParsedEntry>
  /** Notes → categories, learning from the user's own past choices. */
  categorize(notes: string[], examples: Example[]): Promise<{ category: Category; confidence: number }[]>
  /** A short, warm answer built only from the snapshot's numbers. */
  coach(question: string, snapshot: Snapshot): Promise<string>
}

export class AiUnavailable extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AiUnavailable'
  }
}
