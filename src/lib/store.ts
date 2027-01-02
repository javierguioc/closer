'use client'
// Where the user's goal and entries live. One interface, three places:
//   demo  — Alex's invented data, in memory (judges try it with one click; nothing is sent anywhere)
//   local — this browser only, for trying Closer without an account or offline development
//   cloud — Amplify Gen 3: Postgres through the Data API, each row owned by its user (RLS);
//           the app reaches it through SyncedStore (sync.ts), which also works without a connection
import { returnUrl } from './arrival'
import type { Account, Deal, Entry, Goal, QuietDay, StartupProfile } from './types'

export type Snapshot = { goal: Goal | null; entries: Entry[]; quiet: QuietDay[]; accounts: Account[]; deals: Deal[] }

export const emptySnapshot = (): Snapshot => ({ goal: null, entries: [], quiet: [], accounts: [], deals: [] })

/** An entry to add; one that brings its own id is added once, however many times it is sent. */
export type NewEntry = Omit<Entry, 'id'> & { id?: string }
/** A deal to start, with or without its own id. */
export type NewDeal = Omit<Deal, 'id'> & { id?: string }

export interface Store {
  readonly mode: 'demo' | 'local' | 'cloud'
  load(): Promise<Snapshot>
  saveGoal(goal: Goal): Promise<Goal>
  addEntries(entries: NewEntry[]): Promise<Entry[]>
  deleteEntry(id: string): Promise<void>
  /** Undoes an import: every entry it added, at once. */
  deleteEntries(ids: string[]): Promise<void>
  updateEntry(entry: Entry): Promise<void>
  addQuiet(date: string): Promise<void>
  saveAccount(account: Account): Promise<Account>
  deleteAccount(id: string): Promise<void>
  /** Starts a deal of the week; a second one on the same day takes its place. */
  saveDeal(deal: NewDeal): Promise<void>
  deleteDeal(id: string): Promise<void>
}

export const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).toString()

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
  async addEntries(entries: NewEntry[]) {
    const added = entries.map((e) => ({ ...e, id: e.id ?? uid() }))
    const here = new Set(this.data.entries.map((e) => e.id))
    this.data.entries.push(...added.filter((e) => !here.has(e.id)))
    this.save()
    return added
  }
  async deleteEntry(id: string) {
    this.data.entries = this.data.entries.filter((e) => e.id !== id)
    this.save()
  }
  async deleteEntries(ids: string[]) {
    const gone = new Set(ids)
    this.data.entries = this.data.entries.filter((e) => !gone.has(e.id))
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
  async saveAccount(account: Account) {
    const saved = { ...account, id: account.id || uid() }
    const i = this.data.accounts.findIndex((a) => a.id === saved.id)
    if (i >= 0) this.data.accounts[i] = saved
    else this.data.accounts.push(saved)
    this.save()
    return saved
  }
  async deleteAccount(id: string) {
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id)
    // Its entries stay (they still count for the goal) but no longer point at it.
    this.data.entries = this.data.entries.map((e) =>
      e.accountId === id || e.toAccountId === id
        ? { ...e, accountId: e.accountId === id ? undefined : e.accountId, toAccountId: e.toAccountId === id ? undefined : e.toAccountId }
        : e,
    )
    this.save()
  }
  async saveDeal(deal: NewDeal) {
    this.data.deals = [...this.data.deals.filter((d) => d.start !== deal.start), { ...deal, id: deal.id ?? uid() }]
    this.save()
  }
  async deleteDeal(id: string) {
    this.data.deals = this.data.deals.filter((d) => d.id !== id)
    this.save()
  }
  private save() {
    this.persist?.(this.data)
  }
}

const LOCAL_KEY = 'closer.local.v1'

export function localStore(): MemoryStore {
  let data: Snapshot = emptySnapshot()
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    // Copies saved before accounts or deals existed simply start with none.
    if (raw) data = { ...emptySnapshot(), ...(JSON.parse(raw) as Partial<Snapshot>) }
  } catch {
    // A broken copy starts clean rather than blocking the app.
  }
  return new MemoryStore('local', data, (s) => localStorage.setItem(LOCAL_KEY, JSON.stringify(s)))
}

// ---- cloud: Amplify Gen 3 ------------------------------------------------------------------

type Backend = ReturnType<typeof import('@aws-amplifygen3/backend-client-js').createClient>
let client: Promise<Backend> | undefined

/** Whether this build has a backend (local development may not). */
export const hasBackend = () => Boolean(process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY)

/**
 * Whether this build's backend offers Google. Every deployed one does (tests/auth-config.test.ts);
 * the local stack does not, so running Closer on your computer asks for no Google project.
 */
export const hasGoogle = () => hasBackend() && new URL(process.env.AMPLIFY_BACKEND_URL!).hostname !== 'localhost'

/**
 * Closer's emails come in the language on screen at that moment, not the browser's. And whoever
 * leaves Google's page without signing in comes back to Closer: the library has no option for it,
 * and without it they would end on a page of the backend's.
 */
export const asWeAsk: typeof fetch = (input, init) => {
  const asked = String(input instanceof Request ? input.url : input)
  if (asked.endsWith('/auth/sign-in/social') && typeof init?.body === 'string') {
    const errorCallbackURL = returnUrl(window.location.origin, 'google', document.documentElement.lang === 'es' ? 'es' : 'en')
    return fetch(input, { ...init, body: JSON.stringify({ ...JSON.parse(init.body), errorCallbackURL }) })
  }
  if (!/\/auth\/(sign-in\/magic-link|request-password-reset)$/.test(asked)) return fetch(input, init)
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  headers.set('X-AmplifyGen3-Locale', document.documentElement.lang === 'es' ? 'es' : 'en')
  return fetch(input, { ...init, headers })
}

/**
 * The backend client, or null when this build has no backend. Its code loads on the first call:
 * a visitor who reads the landing or tries the demo never downloads it.
 */
export async function backend(): Promise<Backend | null> {
  const url = process.env.AMPLIFY_BACKEND_URL
  const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
  if (!url || !key) return null
  // The session lives in a cookie on this app's own host, so the AI routes can check the user.
  client ??= import('@aws-amplifygen3/backend-client-js').then(({ createClient }) => createClient(url, key, { auth: { sessionStore: 'cookie' }, global: { fetch: asWeAsk } }))
  // A download that failed (no signal) is tried again next time.
  client.catch(() => (client = undefined))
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
  mode?: Goal['mode'] | null
  members?: string[] | null
  startup?: StartupProfile | null
}

type EntryRow = {
  id: string
  day: string
  kind: Entry['kind']
  amount: number
  category: Entry['category']
  note: string
  source: Entry['source']
  account_id: string | null
  to_account_id: string | null
  tags: string[] | null
}

type AccountRow = { id: string; name: string; kind: Account['kind']; opening_balance: number }

type DealRow = { id: string; start_day: string; category: Deal['category']; usual: number; week_limit: number }

const ENTRY_COLUMNS = 'id, day, kind, amount, category, note, source, account_id, to_account_id, tags'

const fromAccount = (r: AccountRow): Account => ({ id: r.id, name: r.name, kind: r.kind, openingBalance: Number(r.opening_balance) })

const fromDeal = (r: DealRow): Deal => ({ id: r.id, start: r.start_day, category: r.category, usual: Number(r.usual), limit: Number(r.week_limit) })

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
  mode: r.mode ?? 'personal',
  members: r.members?.length ? r.members : undefined,
  startup: r.startup ?? undefined,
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
  mode: g.mode ?? 'personal',
  members: g.members ?? [],
  startup: g.startup ?? null,
})

const fromEntry = (r: EntryRow): Entry => ({
  id: r.id,
  date: r.day,
  kind: r.kind,
  amount: Number(r.amount),
  category: r.category,
  note: r.note,
  source: r.source,
  accountId: r.account_id ?? undefined,
  toAccountId: r.to_account_id ?? undefined,
  tags: r.tags?.length ? r.tags : undefined,
})

/** An edit never changes where an entry came from (text, photo, manual). */
function withoutSource<T extends { source: unknown }>(row: T): Omit<T, 'source'> {
  const copy: Partial<T> = { ...row }
  delete copy.source
  return copy as Omit<T, 'source'>
}

const toEntry = (e: NewEntry) => ({
  day: e.date,
  kind: e.kind,
  amount: e.amount,
  category: e.category,
  note: e.note,
  source: e.source,
  account_id: e.accountId ?? null,
  to_account_id: e.kind === 'transfer' ? (e.toAccountId ?? null) : null,
  tags: e.tags ?? [],
})

/** What the Data API answered instead of saving. `retry`: nobody refused it, so it can be sent again. */
export class CloudError extends Error {
  constructor(
    code: string,
    readonly retry: boolean,
  ) {
    super(code)
  }
}

type Answer = { error: { code?: string } | null; status?: number }

/** No answer (0), a session to renew (401), too many requests or a server that is down: try later. */
function failed(res: Answer, fallback: string): CloudError {
  const s = res.status
  return new CloudError(res.error?.code || fallback, s === 0 || s === 401 || s === 408 || s === 429 || (s ?? 0) >= 500)
}

// Every write can be sent twice with the same result (an id chosen here, an upsert, a delete), so a
// change whose answer was lost with the connection is simply sent again.
export class CloudStore implements Store {
  readonly mode = 'cloud' as const
  constructor(private readonly db: Backend) {}

  async load(): Promise<Snapshot> {
    const [g, e, q, a, d] = await Promise.all([
      this.db.from('goals').select('*').order('created_at', { ascending: false }).limit(1),
      this.db.from('entries').select(ENTRY_COLUMNS).order('day').limit(5000),
      this.db.from('quiet_days').select('day').limit(2000),
      this.db.from('accounts').select('id, name, kind, opening_balance').order('created_at').limit(200),
      this.db.from('deals').select('id, start_day, category, usual, week_limit').order('start_day', { ascending: false }).limit(60),
    ])
    for (const r of [g, e, q, a, d]) if (r.error) throw failed(r, 'load_failed')
    return {
      goal: g.data?.[0] ? fromGoal(g.data[0] as GoalRow) : null,
      entries: (e.data as EntryRow[]).map(fromEntry),
      quiet: (q.data as { day: string }[]).map((x) => ({ date: x.day })),
      accounts: (a.data as AccountRow[]).map(fromAccount),
      deals: (d.data as DealRow[]).map(fromDeal),
    }
  }

  async saveGoal(goal: Goal): Promise<Goal> {
    const row = toGoal(goal)
    const res = goal.id
      ? await this.db.from('goals').upsert({ id: goal.id, ...row }, { onConflict: 'id' }).select()
      : await this.db.from('goals').insert(row).select()
    if (res.error || !res.data?.[0]) throw failed(res, 'save_failed')
    return fromGoal(res.data[0] as GoalRow)
  }

  async addEntries(entries: NewEntry[]): Promise<Entry[]> {
    const added = entries.map((e) => ({ ...e, id: e.id ?? uid() }))
    const rows = added.map((e) => ({ id: e.id, ...toEntry(e) }))
    const res = await this.db.from('entries').upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
    if (res.error) throw failed(res, 'save_failed')
    return added
  }

  async deleteEntry(id: string) {
    const res = await this.db.from('entries').delete().eq('id', id)
    if (res.error) throw failed(res, 'delete_failed')
  }

  async deleteEntries(ids: string[]) {
    // The ids travel in the address of the request, so a long import goes in parts.
    for (let i = 0; i < ids.length; i += 100) {
      const res = await this.db.from('entries').delete().in('id', ids.slice(i, i + 100))
      if (res.error) throw failed(res, 'delete_failed')
    }
  }

  async updateEntry(entry: Entry) {
    const res = await this.db
      .from('entries')
      .update(withoutSource(toEntry(entry)))
      .eq('id', entry.id)
    if (res.error) throw failed(res, 'update_failed')
  }

  async addQuiet(date: string) {
    const res = await this.db.from('quiet_days').upsert({ day: date }, { onConflict: 'owner_id,day' })
    if (res.error) throw failed(res, 'save_failed')
  }

  async saveAccount(account: Account): Promise<Account> {
    const row = { name: account.name, kind: account.kind, opening_balance: account.openingBalance }
    const res = account.id
      ? await this.db.from('accounts').upsert({ id: account.id, ...row }, { onConflict: 'id' }).select('id, name, kind, opening_balance')
      : await this.db.from('accounts').insert(row).select('id, name, kind, opening_balance')
    if (res.error || !res.data?.[0]) throw failed(res, 'save_failed')
    return fromAccount(res.data[0] as AccountRow)
  }

  async deleteAccount(id: string) {
    // The foreign keys set the entries' account to null: they stay and keep counting for the goal.
    const res = await this.db.from('accounts').delete().eq('id', id)
    if (res.error) throw failed(res, 'delete_failed')
  }

  async saveDeal(deal: NewDeal) {
    const row = { ...(deal.id ? { id: deal.id } : {}), start_day: deal.start, category: deal.category, usual: deal.usual, week_limit: deal.limit }
    const res = await this.db.from('deals').upsert(row, { onConflict: 'owner_id,start_day' })
    if (res.error) throw failed(res, 'save_failed')
  }

  async deleteDeal(id: string) {
    const res = await this.db.from('deals').delete().eq('id', id)
    if (res.error) throw failed(res, 'delete_failed')
  }
}
