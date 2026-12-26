// POST {message, snapshot, history} → {answer, actions}. The snapshot is computed by the app; the
// model only words it and proposes actions, which are validated here and confirmed by the user.
import { getAi, getFallbackAi } from '@/lib/ai'
import type { ChatTurn, Snapshot } from '@/lib/ai/port'
import { DEAL_CATEGORIES } from '@/lib/deal'
import { readBody } from '@/lib/server/body'
import { admit, refusal } from '@/lib/server/guard'
import { ACCOUNT_KINDS, CATEGORIES, type AccountKind, type Category, type Currency, type DealCategory } from '@/lib/types'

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
    const { by, ...reply } = await ai.agent(message, snapshot, history)
    return Response.json({ ...reply, provider: by ?? ai.name })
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
    ...(Array.isArray(s.recurring)
      ? {
          recurring: s.recurring
            .filter((r): r is Record<string, unknown> => !!r && typeof (r as { note?: unknown }).note === 'string')
            .slice(0, 12)
            .map((r) => ({ note: str(r.note, 60), monthly: num(r.monthly), optional: r.optional === true })),
        }
      : {}),
    ...dealField(s.deal),
    ...modeFields(s),
  }
}

/** The deal of the week: amounts, days and a category from the list; anything else is dropped. */
function dealField(raw: unknown): Pick<Snapshot, 'deal'> {
  if (!raw || typeof raw !== 'object') return {}
  const d = raw as Record<string, unknown>
  const known = (x: unknown): x is Record<string, unknown> & { category: DealCategory } => !!x && typeof x === 'object' && (DEAL_CATEGORIES as string[]).includes(String((x as { category?: unknown }).category))
  const state = known(d.last) && ['kept', 'missed', 'unclear'].includes(String(d.last.state)) ? (d.last.state as 'kept' | 'missed' | 'unclear') : null
  return {
    deal: {
      ...(known(d.active) ? { active: { category: d.active.category, limit: num(d.active.limit), spent: num(d.active.spent), left: num(d.active.left), daysLeft: num(d.active.daysLeft) } } : {}),
      ...(known(d.last) && state ? { last: { category: d.last.category, limit: num(d.last.limit), spent: num(d.last.spent), state } } : {}),
      offers: (Array.isArray(d.offers) ? d.offers : [])
        .filter(known)
        .slice(0, 4)
        .map((o) => ({ category: o.category, usual: num(o.usual), limit: num(o.limit), sooner: num(o.sooner) }))
        .filter((o) => o.limit > 0 && o.limit < o.usual),
    },
  }
}

const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e13 ? v : null)

/** The mode, the household's members and a startup's metrics: numbers and short labels only. */
function modeFields(s: Record<string, unknown>): Pick<Snapshot, 'mode' | 'members' | 'startup'> {
  const mode = s.mode === 'family' || s.mode === 'startup' ? s.mode : 'personal'
  const out: Pick<Snapshot, 'mode' | 'members' | 'startup'> = { mode }
  if (mode === 'family' && Array.isArray(s.members)) {
    out.members = s.members.filter((m): m is string => typeof m === 'string').map((m) => m.slice(0, 24)).slice(0, 8)
  }
  const st = s.startup && typeof s.startup === 'object' ? (s.startup as Record<string, unknown>) : null
  if (mode === 'startup' && st) {
    const cats = new Set<string>(CATEGORIES)
    out.startup = {
      cash: num(st.cash),
      burn: num(st.burn),
      revenue: num(st.revenue),
      mrr: num(st.mrr),
      netBurn: num(st.netBurn),
      runwayMonths: numOrNull(st.runwayMonths),
      runwayGoalMonths: num(st.runwayGoalMonths),
      zeroCashDate: typeof st.zeroCashDate === 'string' ? st.zeroCashDate.slice(0, 10) : null,
      cac: numOrNull(st.cac),
      arpu: numOrNull(st.arpu),
      ltv: numOrNull(st.ltv),
      ltvToCac: numOrNull(st.ltvToCac),
      paybackMonths: numOrNull(st.paybackMonths),
      topBurn: (Array.isArray(st.topBurn) ? st.topBurn : [])
        .filter((c): c is { category: string; amount: number } => !!c && cats.has(String((c as { category?: unknown }).category)))
        .slice(0, 5)
        // What a 10 % or 20 % cut saves a month, computed here so the model never does the arithmetic.
        .map((c) => ({ category: c.category as Category, amount: num(c.amount), cut10: Math.round(num(c.amount) * 0.1), cut20: Math.round(num(c.amount) * 0.2) })),
      capTable: (Array.isArray(st.capTable) ? st.capTable : [])
        .filter((r): r is { holder: string; kind: string; pct: number } => !!r && typeof (r as { holder?: unknown }).holder === 'string')
        .slice(0, 12)
        .map((r) => ({ holder: r.holder.slice(0, 40), kind: ['founder', 'investor', 'pool', 'other'].includes(r.kind) ? r.kind : 'other', pct: num(r.pct) })),
    }
  }
  return out
}

function toHistory(raw: unknown): ChatTurn[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((t): t is { role: string; text: string } => !!t && typeof (t as { text?: unknown }).text === 'string')
    .slice(-6)
    .map((t) => ({ role: t.role === 'agent' ? 'agent' : 'user', text: t.text.slice(0, 400) }))
}
