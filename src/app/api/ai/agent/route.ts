// POST {message, snapshot, history} → {answer, actions}. The snapshot is computed by the app; the
// model only words it and proposes actions, which are validated here and confirmed by the user.
import { getAi, getFallbackAi } from '@/lib/ai'
import type { ChatTurn, Snapshot } from '@/lib/ai/port'
import { readBody } from '@/lib/server/body'
import { admit, refusal } from '@/lib/server/guard'
import { ACCOUNT_KINDS, CATEGORIES, type AccountKind, type Category, type Currency } from '@/lib/types'

const CURRENCIES = new Set(['COP', 'USD', 'MXN', 'EUR'])
const KINDS = new Set<string>(ACCOUNT_KINDS)

export async function POST(request: Request) {
  try {
    await admit(request)
  } catch (e) {
    return refusal(e) ?? Response.json({ error: 'failed' }, { status: 500 })
  }
  const body = await readBody(request)
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 400) : ''
  const snapshot = toSnapshot(body.snapshot)
  if (!message || !snapshot) return Response.json({ error: 'bad_request' }, { status: 400 })
  const history = toHistory(body.history)
  const ai = getAi()
  try {
    return Response.json({ ...(await ai.agent(message, snapshot, history)), provider: ai.name })
  } catch (e) {
    console.error('agent failed', ai.name, e instanceof Error ? e.name : e)
    return Response.json({ ...(await getFallbackAi().agent(message, snapshot, history)), provider: 'local', fallback: true })
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e13 ? v : 0)
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

/** Only numbers and short labels go to the model: anything else is dropped. */
export function toSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const cats = new Set<string>(CATEGORIES)
  if (!CURRENCIES.has(String(s.currency))) return null
  const w = (s.netWorth && typeof s.netWorth === 'object' ? s.netWorth : {}) as Record<string, unknown>
  return {
    lang: s.lang === 'es' ? 'es' : 'en',
    goalTitle: str(s.goalTitle, 80),
    currency: s.currency as Currency,
    target: num(s.target),
    saved: num(s.saved),
    ratio: num(s.ratio),
    allowance: num(s.allowance),
    spentToday: num(s.spentToday),
    streak: num(s.streak),
    etaDate: typeof s.etaDate === 'string' ? s.etaDate.slice(0, 10) : null,
    topCategories: (Array.isArray(s.topCategories) ? s.topCategories : [])
      .filter((c): c is { category: string; amount: number } => !!c && cats.has(String((c as { category?: unknown }).category)))
      .slice(0, 5)
      .map((c) => ({ category: c.category as Category, amount: num(c.amount) })),
    bigExpenses: (Array.isArray(s.bigExpenses) ? s.bigExpenses : [])
      .filter((b): b is { note: string; amount: number } => !!b && typeof (b as { note?: unknown }).note === 'string')
      .slice(0, 3)
      .map((b) => ({ note: b.note.slice(0, 60), amount: num(b.amount) })),
    today: /^\d{4}-\d{2}-\d{2}$/.test(String(s.today)) ? String(s.today) : new Date().toISOString().slice(0, 10),
    monthlyIncome: num(s.monthlyIncome),
    monthlySpend: num(s.monthlySpend),
    accounts: (Array.isArray(s.accounts) ? s.accounts : [])
      .filter((a): a is Record<string, unknown> => !!a && typeof a === 'object' && typeof (a as { id?: unknown }).id === 'string' && KINDS.has(String((a as { kind?: unknown }).kind)))
      .slice(0, 40)
      .map((a) => ({ id: str(a.id, 64), name: str(a.name, 40) || 'Account', kind: a.kind as AccountKind, balance: num(a.balance) })),
    netWorth: {
      assets: num(w.assets),
      debts: num(w.debts),
      net: num(w.net),
      liquid: num(w.liquid),
      invested: num(w.invested),
      crypto: num(w.crypto),
      cryptoShare: Math.max(0, Math.min(1, num(w.cryptoShare))),
    },
    tags: (Array.isArray(s.tags) ? s.tags : []).filter((t): t is string => typeof t === 'string').map((t) => t.slice(0, 24)).slice(0, 20),
  }
}

function toHistory(raw: unknown): ChatTurn[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((t): t is { role: string; text: string } => !!t && typeof (t as { text?: unknown }).text === 'string')
    .slice(-6)
    .map((t) => ({ role: t.role === 'agent' ? 'agent' : 'user', text: t.text.slice(0, 400) }))
}
