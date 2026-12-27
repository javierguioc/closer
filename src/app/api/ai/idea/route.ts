// POST {category, places, lang} → {idea}. For «Your week»: what was bought in one category becomes one
// small thing to try. No amount ever leaves the browser for this, so none can come back wrong.
import { getAi, getFallbackAi } from '@/lib/ai'
import { DEAL_CATEGORIES } from '@/lib/deal'
import { readBody } from '@/lib/server/body'
import { aiRoute, codeOf } from '@/lib/server/watch'
import type { DealCategory } from '@/lib/types'
import type { IdeaRequest } from '@/lib/week'

/** The demo's people buy the same things on every visit, and the card asks by itself: their ideas are kept
 * here, so opening the demo neither spends nor uses up a visitor's daily calls. Only the demo's: what a
 * signed-in person bought is never kept. */
const demo = new Map<string, string>()
const MOST = 50
const isDemo = (request: Request) => request.headers.get('x-closer-demo') === '1'
const keyOf = (wanted: IdeaRequest, lang: string) => JSON.stringify([lang, wanted])

export async function POST(request: Request): Promise<Response> {
  if (isDemo(request) && demo.size > 0) {
    const body = await readBody(request.clone()).catch(() => null)
    const wanted = body && toIdeaRequest(body)
    const idea = wanted && demo.get(keyOf(wanted, body.lang === 'es' ? 'es' : 'en'))
    if (idea) return Response.json({ idea, provider: getAi().name, kept: true })
  }
  return ask(request)
}

const ask = aiRoute('idea', async (request, seen) => {
  const body = await readBody(request)
  const wanted = toIdeaRequest(body)
  if (!wanted) return Response.json({ error: 'bad_request' }, { status: 400 })
  const lang = body.lang === 'es' ? 'es' : 'en'
  const ai = getAi()
  try {
    const idea = await ai.idea(wanted, lang)
    seen.by = ai.name === 'local' ? 'rules' : 'model'
    if (isDemo(request) && seen.by === 'model' && demo.size < MOST) demo.set(keyOf(wanted, lang), idea)
    return Response.json({ idea, provider: ai.name })
  } catch (e) {
    Object.assign(seen, { by: 'rules', why: codeOf(e) })
    return Response.json({ idea: await getFallbackAi().idea(wanted, lang), provider: 'local', fallback: true })
  }
})

/** A category from the list and up to four short notes; anything else is dropped. */
export function toIdeaRequest(body: Record<string, unknown>): IdeaRequest | null {
  if (!(DEAL_CATEGORIES as unknown[]).includes(body.category)) return null
  const places = (Array.isArray(body.places) ? body.places : [])
    .slice(0, 4)
    .filter((p): p is { note: string; times?: unknown } => !!p && typeof (p as { note?: unknown }).note === 'string')
    .map((p) => ({ note: p.note.replace(/\s+/g, ' ').trim().slice(0, 60), times: typeof p.times === 'number' && p.times > 1 ? 2 : 1 }))
    .filter((p) => p.note)
  return places.length ? { category: body.category as DealCategory, places } : null
}
