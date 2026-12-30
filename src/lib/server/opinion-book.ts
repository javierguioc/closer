// The opinions, in Postgres. It signs as the app's own role, the only one that can reach the table
// (`migrations/…_create_opinions.sql`).
import 'server-only'

import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'

import type { Helps } from '../opinion'

export type Opinion = { helps: Helps; lang: 'en' | 'es'; place: 'demo' | 'account' | 'check' }
export type Change = { helps?: Helps; words?: string }

/** How long an answer can still be changed by the screen that gave it. */
const OPEN_MS = 3_600_000

export function opinionBook(url: string) {
  const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain() })
  const must = <T>(r: { data: T; error: { code?: string } | null }): T => {
    if (r.error) throw new Error(`opinions_${String(r.error.code ?? 'failed').toLowerCase()}`)
    return r.data
  }
  return {
    async add(opinion: Opinion): Promise<string> {
      const rows = must(await db.from('opinions').insert(opinion).select('id')) as { id: string }[]
      const { id } = rows[0]
      // Only the last of our own checks stays.
      if (opinion.place === 'check') must(await db.from('opinions').delete().eq('place', 'check').neq('id', id))
      return id
    },
    /** The id is the key: only the screen that gave the answer has it, and only for an hour. */
    async change(id: string, change: Change): Promise<boolean> {
      const since = new Date(Date.now() - OPEN_MS).toISOString()
      const rows = must(await db.from('opinions').update(change).eq('id', id).gte('created_at', since).select('id'))
      return ((rows ?? []) as unknown[]).length === 1
    },
  }
}
