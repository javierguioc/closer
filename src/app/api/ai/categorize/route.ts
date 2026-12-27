// POST {notes, examples} → {categories}. The embedding categorizer, learning from the user's history.
import { getAi, getFallbackAi } from '@/lib/ai'
import { examplesOf, readBody } from '@/lib/server/body'
import { aiRoute, codeOf } from '@/lib/server/watch'

export const POST = aiRoute('categorize', async (request, seen) => {
  const body = await readBody(request)
  const notes = (Array.isArray(body.notes) ? body.notes : [])
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .slice(0, 20)
    .map((n) => n.slice(0, 80))
  if (notes.length === 0) return Response.json({ categories: [] })
  const examples = examplesOf(body)
  const ai = getAi()
  try {
    const categories = await ai.categorize(notes, examples)
    seen.by = ai.name === 'local' ? 'rules' : 'model'
    return Response.json({ categories, provider: ai.name })
  } catch (e) {
    Object.assign(seen, { by: 'rules', why: codeOf(e) })
    return Response.json({ categories: await getFallbackAi().categorize(notes, examples), provider: 'local', fallback: true })
  }
})
