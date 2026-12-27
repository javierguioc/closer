// POST {text, lang, examples} → {entries, provider}. Words → expenses and incomes.
import { getAi, getFallbackAi } from '@/lib/ai'
import { readBody, langOf, examplesOf } from '@/lib/server/body'
import { aiRoute, codeOf } from '@/lib/server/watch'

export const POST = aiRoute('parse', async (request, seen) => {
  const body = await readBody(request)
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : ''
  if (!text) return Response.json({ error: 'empty' }, { status: 400 })
  const lang = langOf(body)
  const examples = examplesOf(body)
  const ai = getAi()
  seen.by = 'rules'
  try {
    const entries = await ai.parse(text, lang, examples)
    if (entries.length) {
      if (ai.name !== 'local') seen.by = 'model'
      return Response.json({ entries, provider: ai.name })
    }
  } catch (e) {
    seen.why = codeOf(e)
  }
  const entries = await getFallbackAi().parse(text, lang, examples)
  return Response.json({ entries, provider: 'local', fallback: ai.name !== 'local' })
})
