// What the agent may propose, checked before the user ever sees it: accounts must be the user's
// own, amounts finite and sane, categories and kinds from the list. Anything else is dropped, so
// a confused (or manipulated) model can at worst propose nothing.
import { ACCOUNT_KINDS, CATEGORIES, type AccountKind, type Category } from '../types'
import { formatMoney } from '../money'
import type { AgentAction, Snapshot } from './port'

const TABS = new Set(['home', 'log', 'insights', 'wealth', 'goal'])
const KINDS = new Set<string>(ACCOUNT_KINDS)
const SPEND = new Set<string>(CATEGORIES)
const MAX = 1e12

const amountOf = (v: unknown, allowNegative = false): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  if (!Number.isFinite(n) || Math.abs(n) >= MAX) return null
  if (!allowNegative && n <= 0) return null
  return Math.round(n * 100) / 100
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const tagsOf = (v: unknown) =>
  Array.isArray(v)
    ? [...new Set(v.map((t) => text(t, 24).replace(/^#/, '').toLowerCase()).filter((t) => /^[\p{L}\p{N}_-]+$/u.test(t)))].slice(0, 5)
    : []

export function sanitizeActions(raw: unknown, s: Snapshot): AgentAction[] {
  if (!Array.isArray(raw)) return []
  const ids = new Set(s.accounts.map((a) => a.id))
  const account = (v: unknown) => (typeof v === 'string' && ids.has(v) ? v : undefined)
  const out: AgentAction[] = []
  for (const r of raw.slice(0, 6)) {
    if (!r || typeof r !== 'object') continue
    const a = r as Record<string, unknown>
    if (a.type === 'add_entries' && Array.isArray(a.entries)) {
      const entries = a.entries
        .slice(0, 12)
        .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
        .map((x) => {
          const kind = x.kind === 'income' ? 'income' : 'expense'
          const amount = amountOf(x.amount)
          const category: Category = kind === 'income' ? 'income' : SPEND.has(String(x.category)) ? (x.category as Category) : 'other'
          const tags = tagsOf(x.tags)
          return amount === null
            ? null
            : { kind, amount, note: text(x.note, 80) || (kind === 'income' ? 'Income' : 'Expense'), category, accountId: account(x.accountId), ...(tags.length ? { tags } : {}) }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
      if (entries.length) out.push({ type: 'add_entries', entries: entries as Extract<AgentAction, { type: 'add_entries' }>['entries'] })
    } else if (a.type === 'transfer') {
      const from = account(a.fromAccountId)
      const to = account(a.toAccountId)
      const amount = amountOf(a.amount)
      if (from && to && from !== to && amount !== null) out.push({ type: 'transfer', fromAccountId: from, toAccountId: to, amount, note: text(a.note, 80) || 'Transfer' })
    } else if (a.type === 'add_account') {
      const name = text(a.name, 40)
      const balance = amountOf(a.balance ?? 0, true) ?? 0
      if (name && KINDS.has(String(a.kind))) out.push({ type: 'add_account', name, kind: a.kind as AccountKind, balance })
    } else if (a.type === 'update_balance') {
      const id = account(a.accountId)
      const balance = amountOf(a.balance, true)
      if (id && balance !== null) out.push({ type: 'update_balance', accountId: id, balance })
    } else if (a.type === 'open' && TABS.has(String(a.tab))) {
      out.push({ type: 'open', tab: a.tab as Extract<AgentAction, { type: 'open' }>['tab'] })
    }
  }
  return out
}

/** The JSON object inside a model's answer: `{answer, actions}`, or the whole text as the answer. */
export function readAgentReply(out: string, s: Snapshot): { answer: string; actions: AgentAction[] } {
  const start = out.indexOf('{')
  if (start >= 0) {
    // The first balanced object (prose with its own braces may follow it), then the same text with
    // the usual model slips repaired: code fences and trailing commas.
    const object = balanced(out, start)
    for (const candidate of [object, object?.replace(/,\s*([}\]])/g, '$1')]) {
      if (!candidate) continue
      try {
        const raw = JSON.parse(candidate) as { answer?: unknown; actions?: unknown }
        const answer = text(raw.answer, 1200)
        if (answer || Array.isArray(raw.actions)) return { answer, actions: sanitizeActions(raw.actions, s) }
      } catch {
        // Try the next candidate.
      }
    }
    // Broken or cut-off JSON: keep the answer if it can be read, and never show the user raw JSON.
    const quoted = /"answer"\s*:\s*"((?:\\.|[^"\\])*)"/.exec(out)?.[1]
    if (quoted !== undefined) {
      try {
        return { answer: text(JSON.parse(`"${quoted}"`), 1200), actions: [] }
      } catch {
        return { answer: text(quoted.replace(/\\"/g, '"'), 1200), actions: [] }
      }
    }
    if (/^\s*(```(json)?\s*)?\{\s*"/.test(out)) return { answer: '', actions: [] }
  }
  return { answer: out.trim().slice(0, 1200), actions: [] }
}

/** The text of the JSON object that opens at `start`, braces inside strings ignored; null if it never closes. */
function balanced(out: string, start: number): string | null {
  let depth = 0
  let inString = false
  for (let i = start; i < out.length; i++) {
    const c = out[i]
    if (inString) {
      if (c === '\\') i++
      else if (c === '"') inString = false
    } else if (c === '"') inString = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) return out.slice(start, i + 1)
  }
  return null
}

/** An investing question gets education only: whatever the model proposed, nothing is moved. A
 *  question («what should we cut?») logs nothing: entries are only for money the user says moved. */
const INVESTING = /\b(invest\w*|invert\w*|inversi\w*|etfs?|index funds?|fondos? indexados?|stocks?|acciones)\b/i
const QUESTION = /\?\s*$|^\s*¿|^\s*(how|what|where|when|why|which|should|could|can|do|does|is|are|cómo|qué|dónde|cuándo|cuánto|cuánta|por qué|debo|debería|puedo)\b/i
/** The user's own numbers, computed here and put first in an investing answer: the model's general
 *  guidance then always sits on top of real figures, never on figures it made up. */
export function investingFacts(s: Snapshot): string {
  const m = (n: number) => formatMoney(Math.round(n), s.currency, s.lang)
  const w = s.netWorth
  const pct = Math.round(w.cryptoShare * 1000) / 10
  // Only figures the Wealth page shows, split the same way (investments, then crypto).
  return s.lang === 'es'
    ? `Tus números: patrimonio ${m(w.net)}, ${m(w.liquid)} líquidos, ${m(w.invested - w.crypto)} en inversiones y ${m(w.crypto)} en cripto (${pct} %).`
    : `Your numbers: net worth ${m(w.net)}, ${m(w.liquid)} liquid, ${m(w.invested - w.crypto)} in investments and ${m(w.crypto)} in crypto (${pct}%).`
}

/** How compounding works, stated the same way every time: a fixed rule of thumb (the rule of 72),
 *  labelled hypothetical, so it teaches the idea without projecting the user's own returns. */
export function compoundingNote(lang: Snapshot['lang']): string {
  return lang === 'es'
    ? 'Interés compuesto: los rendimientos generan sus propios rendimientos, así que el tiempo pesa más que el momento; a un 7 % anual hipotético, el dinero se duplica en unos 10 años (regla del 72).'
    : 'Compound interest: returns earn their own returns, so time matters more than timing; at a hypothetical 7% a year, money doubles in about 10 years (the rule of 72).'
}

/** Investing education stays impersonal even when the model slips into a suggestion addressed to
 *  the user («You could invest in…» → «Common options include…»). */
export function impersonal(text: string): string {
  return text
    .replace(/\bYou (?:could|might|can|may) (?:invest in|consider(?: investing in)?|look (?:at|into)|put (?:your )?money (?:in|into))\s+/g, 'Common options include ')
    .replace(/\bPodrías (?:invertir en|considerar(?: invertir en)?)\s+/g, 'Opciones comunes son ')
}

export function isInvestingQuestion(message: string): boolean {
  return INVESTING.test(message)
}

export function educationOnly<R extends { answer: string; actions: AgentAction[] }>(message: string, reply: R): R {
  if (INVESTING.test(message)) return { ...reply, actions: [] }
  if (QUESTION.test(message)) return { ...reply, actions: reply.actions.filter((a) => a.type !== 'add_entries') }
  return reply
}
