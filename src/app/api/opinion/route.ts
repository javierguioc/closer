// POST {helps, lang} → {id}: one tap on «Would Closer help you?». POST {id, helps?, words?} → {id}: the
// same person changes the answer or adds what is missing. Anonymous: neither who nor from where is kept.
import { takeCall } from '@/lib/server/ai-book'
import { langOf, readBody } from '@/lib/server/body'
import { identify, refusal } from '@/lib/server/guard'
import { opinionBook, type Change } from '@/lib/server/opinion-book'
import { cleanWords, isHelps } from '@/lib/opinion'

const PLACE = { user: 'account', demo: 'demo', dev: 'demo', owner: 'check' } as const
/** Taps and texts a day: from one visitor, and from everybody, so a script cannot fill the table. */
const EACH = 20
const ALL = 1000
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const no = (error: string, status: number) => Response.json({ error }, { status })

export async function POST(request: Request): Promise<Response> {
  const url = process.env.AMPLIFY_BACKEND_URL
  if (!url) return no('off', 503)
  try {
    const caller = await identify(request)
    const body = await readBody(request)
    const words = cleanWords(body.words)
    const helps = isHelps(body.helps) ? body.helps : undefined
    const id = typeof body.id === 'string' && UUID.test(body.id) ? body.id : undefined
    if (body.id === undefined ? !helps : !id || (!helps && !words)) return no('bad_request', 400)

    if (!(await takeCall(url, { caller: `opinion:${caller.kind}:${caller.id}`, cap: EACH }))) return no('too_many', 429)
    if (!(await takeCall(url, { caller: 'opinion:*', cap: ALL }))) return no('too_many', 429)

    const book = opinionBook(url)
    if (!id) return Response.json({ id: await book.add({ helps: helps!, lang: langOf(body), place: PLACE[caller.kind] }) }, { status: 201 })
    const change: Change = { ...(helps && { helps }), ...(words && { words }) }
    return (await book.change(id, change)) ? Response.json({ id }) : no('not_found', 404)
  } catch (e) {
    const refused = refusal(e)
    if (refused) return refused
    // The code of the error, never what the person wrote.
    console.error(JSON.stringify({ event: 'opinion', error: e instanceof Error && /^[a-z0-9_]{3,40}$/.test(e.message) ? e.message : 'unknown' }))
    return no('not_saved', 503)
  }
}
