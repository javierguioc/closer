// The reminders of everybody, for the hourly clock only. It signs as the app's own role, which reads
// across users, so it lives on the server and is reached through one route that asks for the clock's key.
import 'server-only'

import { createClient } from '@aws-amplifygen3/backend-client-js'
import { fromNodeProviderChain } from '@aws-sdk/credential-providers'

import type { Reminder } from '../reminder'
import type { ReminderBook } from './clock'

function must<T>(r: { data: T; error: { code?: string; message: string } | null }): T {
  if (r.error) throw new Error(`reminders: ${r.error.code ?? ''} ${r.error.message}`)
  return r.data
}

export function reminderBook(url: string): ReminderBook {
  const db = createClient(url, { awsCredentialsProvider: fromNodeProviderChain() })
  return {
    async due(now, limit) {
      const rows = must(await db.from('reminders').select('id,owner_id,endpoint,hour,zone,next_at').lte('next_at', new Date(now).toISOString()).order('next_at').limit(limit))
      return (rows ?? []) as Reminder[]
    },
    async move(r, next) {
      const rows = must(await db.from('reminders').update({ next_at: new Date(next).toISOString() }).eq('id', r.id).eq('next_at', r.next_at).select('id'))
      return (rows ?? []).length === 1
    },
    async putBack(r, moved) {
      must(await db.from('reminders').update({ next_at: r.next_at }).eq('id', r.id).eq('next_at', new Date(moved).toISOString()))
    },
    async logged(owner, day) {
      const [entries, quiet] = await Promise.all([
        db.from('entries').select('id').eq('owner_id', owner).eq('day', day).limit(1),
        db.from('quiet_days').select('day').eq('owner_id', owner).eq('day', day).limit(1),
      ])
      return (must(entries) ?? []).length > 0 || (must(quiet) ?? []).length > 0
    },
    async remove(id) {
      must(await db.from('reminders').delete().eq('id', id))
    },
  }
}
