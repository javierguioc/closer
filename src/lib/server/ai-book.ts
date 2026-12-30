// The day's AI calls, counted in Postgres: one count however many servers are running. It signs as the
// app's own role, the only one that can reach the count (`migrations/…_create_ai_calls.sql`).
import 'server-only'

import { createHmac } from 'node:crypto'

import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'

export type Take = { caller: string; cap: number; sharedCap?: number }

/** A person waits behind this count, so a database that does not answer in time is a failure.
 *  Calls of one visitor that arrive together take turns: 1.5 s was too short for 60 of them. */
const PATIENCE_MS = 4000

/** Who called, as the table keeps it: a keyed hash that changes every day, so nobody can be followed or looked up. */
export function alias(caller: string, day: string, key: string): string {
  return createHmac('sha256', key).update(`${day}|${caller}`).digest('base64url')
}

let client: { url: string; db: ReturnType<typeof createClient> } | null = null

/** Counts one call and says whether it fits today's caps. Throws if the count cannot be reached. */
export async function takeCall(url: string, { caller, cap, sharedCap }: Take): Promise<boolean> {
  if (client?.url !== url) client = { url, db: createClient(url, { awsCredentialsProvider: fromNodeProviderChain() }) }
  const day = new Date().toISOString().slice(0, 10)
  const key = process.env.CLOSER_OWNER_KEY || process.env.CLOSER_CLOCK_KEY || url
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('too_slow')), PATIENCE_MS)
  })
  const ask = Promise.resolve(
    client.db.rpc('take_ai_call', { p_caller: alias(caller, day, key), p_cap: cap, ...(sharedCap === undefined ? {} : { p_shared: 'demo', p_shared_cap: sharedCap }) }),
  )
  try {
    const { data, error } = await Promise.race([ask, late])
    if (error) throw new Error(`count_${String(error.code ?? 'failed').toLowerCase()}`)
    return data === true
  } finally {
    clearTimeout(timer)
    ask.catch(() => {})
  }
}
