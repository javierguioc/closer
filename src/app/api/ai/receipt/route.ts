// POST multipart {image, lang} → {entry}. A receipt photo → its total, merchant and category.
import { getAi } from '@/lib/ai'
import { AiUnavailable } from '@/lib/ai/port'
import { aiRoute, codeOf } from '@/lib/server/watch'

const MAX_BYTES = 4 * 1024 * 1024 // under the 6 MB request cap of Amplify's compute
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export const POST = aiRoute('receipt', async (request, seen) => {
  const form = await request.formData().catch(() => null)
  const file = form?.get('image')
  if (!(file instanceof File)) return Response.json({ error: 'no_image' }, { status: 400 })
  if (file.size > MAX_BYTES) return Response.json({ error: 'too_large' }, { status: 413 })
  if (!TYPES.has(file.type)) return Response.json({ error: 'bad_type' }, { status: 415 })
  const lang = form?.get('lang') === 'es' ? 'es' : 'en'
  const ai = getAi()
  try {
    const entry = await ai.readReceipt(new Uint8Array(await file.arrayBuffer()), file.type, lang)
    seen.by = 'model'
    return Response.json({ entry, provider: ai.name })
  } catch (e) {
    seen.why = codeOf(e)
    if (e instanceof AiUnavailable) return Response.json({ error: 'ai_offline' }, { status: 503 })
    if (e instanceof Error && e.message === 'not_a_receipt') {
      seen.by = 'model'
      return Response.json({ error: 'not_a_receipt' }, { status: 422 })
    }
    return Response.json({ error: 'failed' }, { status: 502 })
  }
})
