// Who may spend the AI: a signed-in user (their session cookie, checked with the backend), or the
// demo, which has its own small cap per address. Every AI route calls `admit` first.
// The owner (live checks, evaluations, the video's recording) sends a secret key in
// `x-closer-owner`, set as the secret `CLOSER_OWNER_KEY` of the deployment: it skips the visitors'
// caps and gets its own, larger one, so a leaked key still can't run up a bill.
import 'server-only'

import { createHash, timingSafeEqual } from 'node:crypto'

import { createServerAuth } from '@aws-amplifygen3/auth-js/server'
import { cookies, headers } from 'next/headers'

export type Caller = { id: string; kind: 'user' | 'demo' | 'dev' | 'owner' }

const USER_DAILY = Number(process.env.AI_USER_DAILY ?? 80)
const DEMO_DAILY = Number(process.env.AI_DEMO_DAILY ?? 30)
const DEMO_GLOBAL_DAILY = Number(process.env.AI_DEMO_GLOBAL_DAILY ?? 1500)
const OWNER_DAILY = Number(process.env.AI_OWNER_DAILY ?? 1000)

// Per server instance: enough to stop a loop or a curious script; the hard ceiling on spend is
// the AWS Budgets alarm described in the README.
const counts = new Map<string, number>()
let countsDay = ''

export class Refused extends Error {
  constructor(
    readonly status: 401 | 429,
    readonly code: 'sign_in' | 'too_many',
  ) {
    super(code)
  }
}

export async function admit(request: Request): Promise<Caller> {
  const caller = await identify(request)
  const day = new Date().toISOString().slice(0, 10)
  if (day !== countsDay) {
    counts.clear()
    countsDay = day
  }
  const key = `${caller.kind}:${caller.id}`
  const used = (counts.get(key) ?? 0) + 1
  const limit = caller.kind === 'demo' ? DEMO_DAILY : caller.kind === 'owner' ? OWNER_DAILY : USER_DAILY
  if (used > limit) throw new Refused(429, 'too_many')
  if (caller.kind === 'demo') {
    const all = (counts.get('demo:*') ?? 0) + 1
    if (all > DEMO_GLOBAL_DAILY) throw new Refused(429, 'too_many')
    counts.set('demo:*', all)
  }
  counts.set(key, used)
  return caller
}

async function identify(request: Request): Promise<Caller> {
  const url = process.env.AMPLIFY_BACKEND_URL
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  const demo = request.headers.get('x-closer-demo') === '1'
  if (isOwner(request.headers.get('x-closer-owner'))) return { id: 'owner', kind: 'owner' }

  if (url && key && !demo) {
    const auth = createServerAuth({
      baseUrl: `${url}/auth`,
      publishableKey: key,
      cookies: await cookies(),
      secureCookies: !url.startsWith('http://'),
    })
    const { data } = await auth.getUser()
    if (data?.user?.id) return { id: data.user.id, kind: 'user' }
    throw new Refused(401, 'sign_in')
  }
  if (demo) {
    const h = await headers()
    const ip = (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown'
    return { id: ip, kind: 'demo' }
  }
  // No backend configured: local development only.
  if (process.env.NODE_ENV !== 'production') return { id: 'dev', kind: 'dev' }
  throw new Refused(401, 'sign_in')
}

/** Whether a request carries the owner's key. Compared in constant time; no key configured, no owner. */
function isOwner(sent: string | null): boolean {
  const key = process.env.CLOSER_OWNER_KEY
  if (!key || key.length < 32 || !sent) return false
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(sent), digest(key))
}

export function refusal(error: unknown): Response | null {
  if (error instanceof Refused) return Response.json({ error: error.code }, { status: error.status })
  return null
}
