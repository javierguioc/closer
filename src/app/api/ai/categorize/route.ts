// POST {notes, examples} → {categories}. The embedding categorizer, learning from the user's history.
import { getAi, getFallbackAi } from '@/lib/ai'
import { examplesOf, readBody } from '@/lib/server/body'
import { admit, refusal } from '@/lib/server/guard'

export async function POST(request: Request) {
  try {
    await admit(request)
  } catch (e) {
    return refusal(e) ?? Response.json({ error: 'failed' }, { status: 500 })
  }
  const body = await readBody(request)
  const notes = (Array.isArray(body.notes) ? body.notes : [])
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .slice(0, 20)
    .map((n) => n.slice(0, 80))
  if (notes.length === 0) return Response.json({ categories: [] })
  const examples = examplesOf(body)
  const ai = getAi()
  try {
    return Response.json({ categories: await ai.categorize(notes, examples), provider: ai.name })
  } catch (e) {
    console.error('categorize failed', ai.name, e instanceof Error ? e.name : e)
    return Response.json({ categories: await getFallbackAi().categorize(notes, examples), provider: 'local', fallback: true })
  }
}
