// GET → the public key a browser needs to subscribe to the daily reminder; null where it is off.
import { push } from '@/lib/server/push'

export const dynamic = 'force-dynamic'

export function GET() {
  return Response.json({ key: push()?.publicKey ?? null })
}
