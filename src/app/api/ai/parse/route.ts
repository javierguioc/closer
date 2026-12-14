// POST {text, lang, examples} → {entries, provider}. Words → expenses and incomes.
import { getAi, getFallbackAi } from '@/lib/ai'
import { readBody, langOf, examplesOf } from '@/lib/server/body'
import { admit, refusal } from '@/lib/server/guard'

export async function POST(request: Request) {
  try {
    await admit(request)
  } catch (e) {
    return refusal(e) ?? Response.json({ error: 'failed' }, { status: 500 })
  }
  const body = await readBody(request)
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : ''
  if (!text) return Response.json({ error: 'empty' }, { status: 400 })
  const lang = langOf(body)
  const examples = examplesOf(body)
  const ai = getAi()
  try {
    const entries = await ai.parse(text, lang, examples)
    if (entries.length) return Response.json({ entries, provider: ai.name })
  } catch (e) {
    console.error('parse failed', ai.name, e instanceof Error ? e.name : e)
  }
  const entries = await getFallbackAi().parse(text, lang, examples)
  return Response.json({ entries, provider: 'local', fallback: ai.name !== 'local' })
}
