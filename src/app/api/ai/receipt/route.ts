// POST multipart {image, lang} → {entry}. A receipt photo → its total, merchant and category.
import { getAi } from '@/lib/ai'
import { AiUnavailable } from '@/lib/ai/port'
import { admit, refusal } from '@/lib/server/guard'

const MAX_BYTES = 4 * 1024 * 1024 // under the 6 MB request cap of Amplify's compute
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export async function POST(request: Request) {
  try {
    await admit(request)
  } catch (e) {
    return refusal(e) ?? Response.json({ error: 'failed' }, { status: 500 })
  }
  const form = await request.formData().catch(() => null)
  const file = form?.get('image')
  if (!(file instanceof File)) return Response.json({ error: 'no_image' }, { status: 400 })
  if (file.size > MAX_BYTES) return Response.json({ error: 'too_large' }, { status: 413 })
  if (!TYPES.has(file.type)) return Response.json({ error: 'bad_type' }, { status: 415 })
  const lang = form?.get('lang') === 'es' ? 'es' : 'en'
  const ai = getAi()
  try {
    const entry = await ai.readReceipt(new Uint8Array(await file.arrayBuffer()), file.type, lang)
    return Response.json({ entry, provider: ai.name })
  } catch (e) {
    if (e instanceof AiUnavailable) return Response.json({ error: 'ai_offline' }, { status: 503 })
    if (e instanceof Error && e.message === 'not_a_receipt') {
      return Response.json({ error: 'not_a_receipt' }, { status: 422 })
    }
    console.error('receipt failed', e instanceof Error ? e.name : e)
    return Response.json({ error: 'failed' }, { status: 502 })
  }
}
