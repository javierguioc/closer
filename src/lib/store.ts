'use client'
// Where the user's goal and entries live. One interface, three places:
//   demo  — Alex's invented data, in memory (judges try it with one click; nothing is sent anywhere)
//   local — this browser only, for trying Rumbo without an account or offline development
//   cloud — Amplify Gen 3: Postgres through the Data API, each row owned by its user (RLS)
import { createClient } from '@aws-amplifygen3/backend-client-js'

import type { Entry, Goal, QuietDay } from './types'

export type Snapshot = { goal: Goal | null; entries: Entry[]; quiet: QuietDay[] }

export interface Store {
  readonly mode: 'demo' | 'local' | 'cloud'
  load(): Promise<Snapshot>
  saveGoal(goal: Goal): Promise<Goal>
  addEntries(entries: Omit<Entry, 'id'>[]): Promise<Entry[]>
  deleteEntry(id: string): Promise<void>
  updateEntry(entry: Entry): Promise<void>
  addQuiet(date: string): Promise<void>
}

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).toString()

export class MemoryStore implements Store {
  constructor(
    readonly mode: 'demo' | 'local',
    private data: Snapshot,
    private readonly persist?: (s: Snapshot) => void,
  ) {}
  async load() {
    return structuredClone(this.data)
  }
  async saveGoal(goal: Goal) {
    this.data.goal = { ...goal, id: goal.id || uid() }
    this.save()
    return this.data.goal
  }
  async addEntries(entries: Omit<Entry, 'id'>[]) {
    const added = entries.map((e) => ({ ...e, id: uid() }))
    this.data.entries.push(...added)
    this.save()
    return added
  }
  async deleteEntry(id: string) {
    this.data.entries = this.data.entries.filter((e) => e.id !== id)
    this.save()
  }
  async updateEntry(entry: Entry) {
    this.data.entries = this.data.entries.map((e) => (e.id === entry.id ? entry : e))
    this.save()
  }
  async addQuiet(date: string) {
    if (!this.data.quiet.some((q) => q.date === date)) this.data.quiet.push({ date })
    this.save()
  }
  private save() {
    this.persist?.(this.data)
  }
}

const LOCAL_KEY = 'rumbo.local.v1'

export function localStore(): MemoryStore {
  let data: Snapshot = { goal: null, entries: [], quiet: [] }
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    if (raw) data = JSON.parse(raw) as Snapshot
  } catch {
    // A broken copy starts clean rather than blocking the app.
  }
  return new MemoryStore('local', data, (s) => localStorage.setItem(LOCAL_KEY, JSON.stringify(s)))
}

// ---- cloud: Amplify Gen 3 ------------------------------------------------------------------

type Backend = ReturnType<typeof createClient>
let client: Backend | undefined

/** The backend client, or null when this build has no backend (local development). */
export function backend(): Backend | null {
  const url = process.env.AMPLIFY_BACKEND_URL
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  if (!url || !key) return null
  // The session lives in a cookie on this app's own host, so the AI routes can check the user.
  client ??= createClient(url, key, { auth: { sessionStore: 'cookie' } })
  return client
}

type GoalRow = {
  id: string
  kind: Goal['kind']
  title: string
  target: number
  currency: Goal['currency']
  starting_amount: number
  monthly_income: number
  savings_rate: number
  start_date: string
  target_date: string | null
  pledge_rate: number
  cause: string | null
}

type EntryRow = {
  id: string
  day: string
  kind: Entry['kind']
  amount: number
  category: Entry['category']
  note: string
  source: Entry['source']
}

const fromGoal = (r: GoalRow): Goal => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  target: Number(r.target),
  currency: r.currency,
  startingAmount: Number(r.starting_amount),
  monthlyIncome: Number(r.monthly_income),
  savingsRate: Number(r.savings_rate),
  startDate: r.start_date,
  targetDate: r.target_date ?? undefined,
  pledgeRate: Number(r.pledge_rate),
  cause: r.cause ?? undefined,
})

const toGoal = (g: Goal) => ({
  kind: g.kind,
  title: g.title,
  target: g.target,
  currency: g.currency,
  starting_amount: g.startingAmount,
  monthly_income: g.monthlyIncome,
  savings_rate: g.savingsRate,
  start_date: g.startDate,
  target_date: g.targetDate ?? null,
  pledge_rate: g.pledgeRate,
  cause: g.cause ?? null,
})

const fromEntry = (r: EntryRow): Entry => ({
  id: r.id,
  date: r.day,
  kind: r.kind,
  amount: Number(r.amount),
  category: r.category,
  note: r.note,
  source: r.source,
})

export class CloudStore implements Store {
  readonly mode = 'cloud' as const
  constructor(private readonly db: Backend) {}

  async load(): Promise<Snapshot> {
    const [g, e, q] = await Promise.all([
      this.db.from('goals').select('*').order('created_at', { ascending: false }).limit(1),
      this.db.from('entries').select('id, day, kind, amount, category, note, source').order('day').limit(5000),
      this.db.from('quiet_days').select('day').limit(2000),
    ])
    for (const r of [g, e, q]) if (r.error) throw new Error(r.error.code ?? 'load_failed')
    return {
      goal: g.data?.[0] ? fromGoal(g.data[0] as GoalRow) : null,
      entries: (e.data as EntryRow[]).map(fromEntry),
      quiet: (q.data as { day: string }[]).map((x) => ({ date: x.day })),
    }
  }

  async saveGoal(goal: Goal): Promise<Goal> {
    const row = toGoal(goal)
    const res = goal.id
      ? await this.db.from('goals').update(row).eq('id', goal.id).select()
      : await this.db.from('goals').insert(row).select()
    if (res.error || !res.data?.[0]) throw new Error(res.error?.code ?? 'save_failed')
    return fromGoal(res.data[0] as GoalRow)
  }

  async addEntries(entries: Omit<Entry, 'id'>[]): Promise<Entry[]> {
    const rows = entries.map((e) => ({ day: e.date, kind: e.kind, amount: e.amount, category: e.category, note: e.note, source: e.source }))
    const res = await this.db.from('entries').insert(rows).select('id, day, kind, amount, category, note, source')
    if (res.error) throw new Error(res.error.code ?? 'save_failed')
    return (res.data as EntryRow[]).map(fromEntry)
  }

  async deleteEntry(id: string) {
    const res = await this.db.from('entries').delete().eq('id', id)
    if (res.error) throw new Error(res.error.code ?? 'delete_failed')
  }

  async updateEntry(entry: Entry) {
    const res = await this.db
      .from('entries')
      .update({ day: entry.date, kind: entry.kind, amount: entry.amount, category: entry.category, note: entry.note })
      .eq('id', entry.id)
    if (res.error) throw new Error(res.error.code ?? 'update_failed')
  }

  async addQuiet(date: string) {
    const res = await this.db.from('quiet_days').upsert({ day: date }, { onConflict: 'owner_id,day' })
    if (res.error) throw new Error(res.error.code ?? 'save_failed')
  }
}
