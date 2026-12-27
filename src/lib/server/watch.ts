// Every AI route goes through here: who may call, how long the person waited, who answered (the model or
// the app's own rules) and what it cost, in one log line per request. The line never says who the person
// is, what they wrote or any of their amounts: `scripts/usage.mjs` adds the lines up.
import 'server-only'

import { metered, type Spend } from '../ai/meter'
import { dollars } from '../ai/prices'
import { admit, refusal, Refused, type Caller } from './guard'

export type Seen = {
  /** `model`: the AI answered. `app`: a question the app answers by itself. `rules`: the rules stood in. */
  by?: 'model' | 'app' | 'rules'
  /** Why the model's answer was not used. */
  why?: string
}

export type AiCall = {
  event: 'ai_call'
  route: string
  who: Caller['kind'] | 'nobody'
  status: number
  by: 'model' | 'app' | 'rules' | 'none'
  why?: string
  ms: number
  tokensIn: number
  tokensOut: number
  usd: number | null
}

/** A short code for a failure. An error's message can carry what the person wrote, so only our own codes pass. */
export function codeOf(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown'
  if (error.name === 'Error' && /^[a-z_]{3,30}$/.test(error.message)) return error.message
  // After its retries the SDK wraps the last answer; its status tells a throttle (429) from a missing permission (403).
  const last = 'lastError' in error && error.lastError instanceof Error ? error.lastError : error
  const status = 'statusCode' in last && typeof last.statusCode === 'number' ? `_${last.statusCode}` : ''
  return last.name.slice(0, 40) + status
}

export function aiRoute(route: string, work: (request: Request, seen: Seen) => Promise<Response>): (request: Request) => Promise<Response> {
  return async (request) => {
    const started = performance.now()
    const seen: Seen = {}
    const bill: Spend[] = []
    let who: AiCall['who'] = 'nobody'
    let response: Response
    try {
      who = (await admit(request)).kind
      response = await metered(bill, () => work(request, seen))
    } catch (e) {
      seen.why = e instanceof Refused ? e.code : codeOf(e)
      response = refusal(e) ?? Response.json({ error: 'failed' }, { status: 500 })
    }
    const call: AiCall = {
      event: 'ai_call',
      route,
      who,
      status: response.status,
      by: seen.by ?? 'none',
      ...(seen.why ? { why: seen.why } : {}),
      ms: Math.round(performance.now() - started),
      tokensIn: bill.reduce((n, s) => n + s.in, 0),
      tokensOut: bill.reduce((n, s) => n + s.out, 0),
      usd: dollars(bill),
    }
    // A refusal is the guard doing its work; a model that failed is worth waking up for.
    const failed = response.status >= 500 || (seen.by === 'rules' && seen.why !== undefined)
    console[failed ? 'error' : 'log'](JSON.stringify(call))
    return response
  }
}
