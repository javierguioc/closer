// What the agent may propose, checked before the user ever sees it: accounts must be the user's
// own, amounts finite and sane, categories and kinds from the list. Anything else is dropped, so
// a confused (or manipulated) model can at worst propose nothing.
import { ACCOUNT_KINDS, CATEGORIES, type AccountKind, type Category } from '../types'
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
  const end = out.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      const raw = JSON.parse(out.slice(start, end + 1)) as { answer?: unknown; actions?: unknown }
      const answer = text(raw.answer, 1200)
      if (answer || Array.isArray(raw.actions)) return { answer, actions: sanitizeActions(raw.actions, s) }
    } catch {
      // Not JSON after all: fall through and keep the prose.
    }
  }
  return { answer: out.trim().slice(0, 1200), actions: [] }
}
