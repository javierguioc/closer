'use client'
// Closer without a connection. The cloud store behind a queue: every change is written down in this
// browser first, then sent. With no signal the change waits its turn, the screens show it already
// counted, and it reaches the cloud when the connection is back. Nothing is lost if the page is
// closed in between, and nothing is saved twice: each change can be sent again with the same result.
import type { Account, Deal, Entry, Goal } from './types'
import { CloudError, emptySnapshot, MemoryStore, uid, type NewDeal, type NewEntry, type Snapshot, type Store } from './store'

type Change =
  | { type: 'goal'; goal: Goal }
  | { type: 'add'; entries: Entry[] }
  | { type: 'remove'; ids: string[] }
  | { type: 'edit'; entry: Entry }
  | { type: 'quiet'; date: string }
  | { type: 'account'; account: Account }
  | { type: 'closeAccount'; id: string }
  | { type: 'deal'; deal: Deal }
  | { type: 'dropDeal'; id: string }

type Queued = Change & { key: string }

export type SyncState = {
  /** Changes written down here that the cloud does not have yet. */
  pending: number
  /** Why they wait: no connection (or no answer), or a session that ended. */
  waiting: null | 'offline' | 'signin'
  /** Changes the cloud refused for good (an account deleted on another device…). */
  refused: number
}

const LAST_USER = 'closer.cloud.user'
const copyKey = (user: string) => `closer.cloud.copy.${user}`
const queueKey = (user: string) => `closer.cloud.queue.${user}`

const SESSION_WAIT = 5_000
const DATA_WAIT = 12_000
/** After a failed try, how long the next screens go straight to this device's copy. */
const REST = 5_000

/** The same change on any store: the cloud, or the copy the screens read. */
async function apply(store: Store, c: Change): Promise<void> {
  switch (c.type) {
    case 'goal':
      return void (await store.saveGoal(c.goal))
    case 'add':
      return void (await store.addEntries(c.entries))
    case 'remove':
      return store.deleteEntries(c.ids)
    case 'edit':
      return store.updateEntry(c.entry)
    case 'quiet':
      return store.addQuiet(c.date)
    case 'account':
      return void (await store.saveAccount(c.account))
    case 'closeAccount':
      return store.deleteAccount(c.id)
    case 'deal':
      return store.saveDeal(c.deal)
    case 'dropDeal':
      return store.deleteDeal(c.id)
  }
}

/** A connection that never answers counts as no connection. */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new CloudError('timeout', true)), ms)
    work.then(resolve, reject).finally(() => clearTimeout(id))
  })
}

/** Whether sending it again later may work. Anything that is not an answer from the cloud is «no signal». */
const canRetry = (e: unknown) => !(e instanceof CloudError) || e.retry

type Box = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export class SyncedStore implements Store {
  readonly mode = 'cloud' as const
  /** This page's copy, for when the browser has no room to keep it. */
  private copy: Snapshot | null = null
  private restUntil = 0
  private refused = 0
  private waiting: SyncState['waiting'] = null
  private turn: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly cloud: Store,
    readonly user: string,
    /** Whose session this is now: null when it ended; it throws when nobody answers. */
    private readonly whoami: () => Promise<string | null>,
    private readonly onChange: (s: SyncState) => void = () => {},
    private readonly box: Box = localStorage,
  ) {}

  /** What the screens show: the cloud's rows, or this device's copy, with the waiting changes on top. */
  async load(): Promise<Snapshot> {
    const { error } = await this.sync(true)
    const copy = this.copy ?? this.read<Snapshot>(copyKey(this.user))
    if (!copy) throw error ?? new CloudError('load_failed', true)
    const view = new MemoryStore('local', structuredClone({ ...emptySnapshot(), ...copy }))
    for (const c of this.queue()) await apply(view, c)
    return view.load()
  }

  /** Tries now, without the pause that follows a failed try: the connection may be back. */
  retry(): Promise<Snapshot> {
    this.restUntil = 0
    return this.load()
  }

  get state(): SyncState {
    return { pending: this.queue().length, waiting: this.waiting, refused: this.refused }
  }

  /** Signing out: this browser forgets the copy. Changes still waiting stay for the same person. */
  forget() {
    this.copy = null
    forgetPerson(this.user, this.box)
  }

  async saveGoal(goal: Goal) {
    const saved = { ...goal, id: goal.id || uid() }
    await this.change({ type: 'goal', goal: saved })
    return saved
  }
  async addEntries(entries: NewEntry[]) {
    const added = entries.map((e) => ({ ...e, id: e.id ?? uid() }))
    if (added.length) await this.change({ type: 'add', entries: added })
    return added
  }
  deleteEntry(id: string) {
    return this.change({ type: 'remove', ids: [id] })
  }
  deleteEntries(ids: string[]) {
    return this.change({ type: 'remove', ids })
  }
  updateEntry(entry: Entry) {
    return this.change({ type: 'edit', entry })
  }
  addQuiet(date: string) {
    return this.change({ type: 'quiet', date })
  }
  async saveAccount(account: Account) {
    const saved = { ...account, id: account.id || uid() }
    await this.change({ type: 'account', account: saved })
    return saved
  }
  deleteAccount(id: string) {
    return this.change({ type: 'closeAccount', id })
  }
  saveDeal(deal: NewDeal) {
    return this.change({ type: 'deal', deal: { ...deal, id: deal.id ?? uid() } })
  }
  deleteDeal(id: string) {
    return this.change({ type: 'dropDeal', id })
  }

  private async change(c: Change) {
    const key = uid()
    this.write([...this.queue(), { ...c, key }])
    const { no } = await this.sync(false, key)
    // The person is looking at this one: the screen says it failed, as it would without a queue.
    if (no) throw no
  }

  /** Sends what waits, in order, then reads the cloud. One at a time, across tabs too. */
  private sync(read: boolean, mine?: string): Promise<{ no?: unknown; error?: unknown }> {
    const go = async () => {
      const result = await this.exchange(read, mine)
      this.onChange(this.state)
      return result
    }
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
    const run = this.turn.then(async () => await (locks ? locks.request(`closer.sync.${this.user}`, go) : go()))
    this.turn = run.catch(() => {})
    return run
  }

  private async exchange(read: boolean, mine?: string): Promise<{ no?: unknown; error?: unknown }> {
    let no: unknown
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new CloudError('offline', true)
      if (Date.now() < this.restUntil) return { error: new CloudError('offline', true) }
      // Never send one person's changes with another's session.
      if ((await within(SESSION_WAIT, this.whoami())) !== this.user) {
        this.waiting = 'signin'
        return { error: new CloudError('sign_in', false) }
      }
      for (let next = this.queue()[0]; next; next = this.queue()[0]) {
        const refusal = await this.send(next)
        if (refusal) {
          if (next.key === mine) no = refusal
          else this.refused++
        }
        const done = next.key
        this.write(this.queue().filter((c) => c.key !== done))
      }
      if (read) {
        this.copy = await within(DATA_WAIT, this.cloud.load())
        this.keep(copyKey(this.user), this.copy)
      }
      this.waiting = null
      return { no }
    } catch (error) {
      if (!canRetry(error)) return { no, error }
      this.waiting = 'offline'
      this.restUntil = Date.now() + REST
      return { no, error }
    }
  }

  /** Sends one change. Returns the refusal, if the cloud said no; throws when it should wait. */
  private async send(c: Change): Promise<unknown> {
    try {
      await within(DATA_WAIT, apply(this.cloud, c))
    } catch (error) {
      if (canRetry(error)) throw error
      // Its account was deleted on another device meanwhile: the money was still spent.
      if (c.type === 'add' && (error as Error).message === '23503' && c.entries.some((e) => e.accountId || e.toAccountId)) {
        return this.send({ type: 'add', entries: c.entries.map((e) => ({ ...e, accountId: undefined, toAccountId: undefined })) })
      }
      return error
    }
  }

  private queue(): Queued[] {
    return this.read<Queued[]>(queueKey(this.user)) ?? []
  }

  private write(queue: Queued[]) {
    if (this.keep(queueKey(this.user), queue)) return
    // No room left: the copy can be read again from the cloud, a change cannot.
    this.box.removeItem(copyKey(this.user))
    if (!this.keep(queueKey(this.user), queue)) throw new CloudError('no_room', false)
  }

  private keep(key: string, value: unknown): boolean {
    try {
      this.box.setItem(key, JSON.stringify(value))
      return true
    } catch {
      return false
    }
  }

  private read<T>(key: string): T | null {
    try {
      return JSON.parse(this.box.getItem(key) ?? 'null') as T | null
    } catch {
      return null
    }
  }
}

function forgetPerson(user: string, box: Box) {
  box.removeItem(copyKey(user))
  box.removeItem(LAST_USER)
  if ((box.getItem(queueKey(user)) ?? '[]') === '[]') box.removeItem(queueKey(user))
}

const LEAVING = 'closer.leaving'

/** Written down before the server is asked to end the session: whoever taps «Sign out» and closes
 *  the page at once has left, even if the answer never came back to this browser. */
export const startLeaving = (box: Box = localStorage) => box.setItem(LEAVING, '1')

/** A new session began here: there is nothing left to end. */
export const doneLeaving = (box: Box = localStorage) => box.removeItem(LEAVING)

/** Ends the session of someone who left without waiting for it. Throws when nobody answers, and
 *  then it is still to do. */
export function finishLeaving(end: () => Promise<{ error?: unknown } | null | undefined | void>, box: Box = localStorage): Promise<void> {
  if (ending) return ending
  if (!box.getItem(LEAVING)) return Promise.resolve()
  const user = box.getItem(LAST_USER)
  if (user) forgetPerson(user, box)
  const go = async () => {
    const answer = await end()
    if (answer && answer.error) throw answer.error
    doneLeaving(box)
  }
  return (ending = go().finally(() => (ending = null)))
}
let ending: Promise<void> | null = null

/** A new sign-in waits for this: a late «session ended» would take the new session with it. */
export const leavingSettled = () => (ending ?? Promise.resolve()).catch(() => {})

type Auth = {
  getSession(): Promise<{ data: { session: { user: { id: string } } | null }; error: unknown }>
}

/** Opens the signed-in person's store, or null when nobody is signed in. Without a connection it
 *  opens the last person's copy: with no session cookie in this browser the library answers «nobody»
 *  without asking the network, so a failure means the cookie is still here. */
export async function openCloud(cloud: Store, auth: Auth, onChange: (s: SyncState) => void): Promise<SyncedStore | null> {
  const whoami = async () => {
    const { data, error } = await auth.getSession()
    if (error) throw error
    return data.session?.user.id ?? null
  }
  let user: string | null
  try {
    user = await within(SESSION_WAIT, whoami())
  } catch {
    user = localStorage.getItem(LAST_USER)
  }
  if (!user) return null
  localStorage.setItem(LAST_USER, user)
  return new SyncedStore(cloud, user, whoami, onChange)
}
