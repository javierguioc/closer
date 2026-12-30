// Who may spend the AI: a signed-in user (their session cookie, checked with the backend), or the
// demo, which has its own small cap per address. Every AI route calls `admit` first.
// The owner (live checks, evaluations, the video's recording) sends a secret key in
// `x-closer-owner`, set as the secret `CLOSER_OWNER_KEY` of the deployment: it skips the visitors'
// caps and gets its own, larger one, so a leaked key still can't run up a bill.
import 'server-only'

import { createServerAuth } from '@aws-amplifygen3/auth-js/server'
import { cookies, headers } from 'next/headers'

import { takeCall } from './ai-book'
import { sameSecret } from './secret'
import { visitorOf } from './visitor'

export type Caller = { id: string; kind: 'user' | 'demo' | 'dev' | 'owner' }

const USER_DAILY = Number(process.env.AI_USER_DAILY ?? 80)
const DEMO_DAILY = Number(process.env.AI_DEMO_DAILY ?? 30)
const DEMO_GLOBAL_DAILY = Number(process.env.AI_DEMO_GLOBAL_DAILY ?? 1500)
const OWNER_DAILY = Number(process.env.AI_OWNER_DAILY ?? 1000)

// The count lives in Postgres, one for every server. This one, per server, is for when there is no
// backend, or it does not answer: then each server gives a tenth of the day, since it cannot know what
// the others gave. With the whole day, 60 calls at once let 41 in on the preview (2026-12-30): eleven
// had waited too long for their turn. The hard ceiling on spend is the AWS Budgets alarm of the README.
const BLIND_SHARE = 10
const counts = new Map<string, number>()
let countsDay = ''
/** Who already heard «no more today», so a stubborn script does not keep the database busy. */
const spent = new Set<string>()
let spentDay = ''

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
  const id = `${caller.kind}:${caller.id}`
  const cap = caller.kind === 'demo' ? DEMO_DAILY : caller.kind === 'owner' ? OWNER_DAILY : USER_DAILY
  const sharedCap = caller.kind === 'demo' ? DEMO_GLOBAL_DAILY : undefined
  if (!(await fits(id, cap, sharedCap))) throw new Refused(429, 'too_many')
  return caller
}

async function fits(caller: string, cap: number, sharedCap?: number): Promise<boolean> {
  const url = process.env.AMPLIFY_BACKEND_URL
  if (url) {
    const day = new Date().toISOString().slice(0, 10)
    if (day !== spentDay) {
      spent.clear()
      spentDay = day
    }
    if (spent.has(caller)) return false
    try {
      const fits = await takeCall(url, { caller, cap, sharedCap })
      if (!fits) spent.add(caller)
      return fits
    } catch (e) {
      // A count that is down must not take the app down with it.
      console.error(JSON.stringify({ event: 'ai_count', error: e instanceof Error && /^[a-z0-9_]{3,30}$/.test(e.message) ? e.message : 'unknown' }))
    }
    return fitsHere(caller, Math.ceil(cap / BLIND_SHARE), sharedCap === undefined ? undefined : Math.ceil(sharedCap / BLIND_SHARE))
  }
  return fitsHere(caller, cap, sharedCap)
}

function fitsHere(caller: string, cap: number, sharedCap?: number): boolean {
  const day = new Date().toISOString().slice(0, 10)
  if (day !== countsDay) {
    counts.clear()
    countsDay = day
  }
  const used = (counts.get(caller) ?? 0) + 1
  const all = (counts.get('demo:*') ?? 0) + 1
  if (used > cap || (sharedCap !== undefined && all > sharedCap)) return false
  if (sharedCap !== undefined) counts.set('demo:*', all)
  counts.set(caller, used)
  return true
}

/** Who is calling, without counting it. Throws `Refused` for a stranger outside the demo. */
export async function identify(request: Request): Promise<Caller> {
  const url = process.env.AMPLIFY_BACKEND_URL
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  const demo = request.headers.get('x-closer-demo') === '1'
  if (sameSecret(process.env.CLOSER_OWNER_KEY, request.headers.get('x-closer-owner'))) return { id: 'owner', kind: 'owner' }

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
    return { id: visitorOf(await headers()), kind: 'demo' }
  }
  // No backend configured: local development only.
  if (process.env.NODE_ENV !== 'production') return { id: 'dev', kind: 'dev' }
  throw new Refused(401, 'sign_in')
}

export function refusal(error: unknown): Response | null {
  if (error instanceof Refused) return Response.json({ error: error.code }, { status: error.status })
  return null
}
