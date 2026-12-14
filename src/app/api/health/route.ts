// GET → which AI answers and whether a backend is wired. No secrets, no user data.
import { getAi } from '@/lib/ai'

export async function GET() {
  return Response.json({
    ok: true,
    ai: getAi().name,
    backend: Boolean(process.env.AMPLIFY_BACKEND_URL),
  })
}
