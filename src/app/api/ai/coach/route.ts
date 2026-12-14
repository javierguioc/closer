// POST {question, snapshot} → {answer}. The snapshot is computed by the app; the model only words it.
import { getAi, getFallbackAi } from '@/lib/ai'
import type { Snapshot } from '@/lib/ai/port'
import { readBody } from '@/lib/server/body'
import { admit, refusal } from '@/lib/server/guard'
import { CATEGORIES, type Category, type Currency } from '@/lib/types'

const CURRENCIES = new Set(['COP', 'USD', 'MXN', 'EUR'])

export async function POST(request: Request) {
  try {
    await admit(request)
  } catch (e) {
    return refusal(e) ?? Response.json({ error: 'failed' }, { status: 500 })
  }
  const body = await readBody(request)
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 400) : ''
  const snapshot = toSnapshot(body.snapshot)
  if (!question || !snapshot) return Response.json({ error: 'bad_request' }, { status: 400 })
  const ai = getAi()
  try {
    return Response.json({ answer: await ai.coach(question, snapshot), provider: ai.name })
  } catch (e) {
    console.error('coach failed', ai.name, e instanceof Error ? e.name : e)
    return Response.json({ answer: await getFallbackAi().coach(question, snapshot), provider: 'local', fallback: true })
  }
}

/** Only numbers and short labels go to the model: anything else is dropped. */
function toSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const cats = new Set<string>(CATEGORIES)
  if (!CURRENCIES.has(String(s.currency))) return null
  return {
    lang: s.lang === 'es' ? 'es' : 'en',
    goalTitle: String(s.goalTitle ?? '').slice(0, 80),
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
  }
}
