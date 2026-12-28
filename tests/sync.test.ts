// Closer without a connection: what is logged waits here, shows at once, and reaches the cloud once.
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CloudError, CloudStore, MemoryStore, type Snapshot, type Store } from '@/lib/store'
import { finishLeaving, openCloud, startLeaving, SyncedStore, type SyncState } from '@/lib/sync'
import type { Entry } from '@/lib/types'

const lunch = (over: Partial<Entry> = {}): Omit<Entry, 'id'> => ({ date: '2026-12-26', kind: 'expense', amount: 14, category: 'food', note: 'lunch', source: 'text', ...over })
const empty = (): Snapshot => ({ goal: null, entries: [], quiet: [], accounts: [], deals: [] })
const NO_SIGNAL = new CloudError('', true)

/** A browser's storage, with a limit on what fits. */
function box(room = Infinity) {
  const kept = new Map<string, string>()
  return {
    kept,
    getItem: (k: string) => kept.get(k) ?? null,
    removeItem: (k: string) => void kept.delete(k),
    setItem: (k: string, v: string) => {
      const others = [...kept].reduce((n, [key, x]) => n + (key === k ? 0 : x.length), 0)
      if (others + v.length > room) throw new Error('QuotaExceededError')
      kept.set(k, v)
    },
  }
}

/** The cloud, a switch for the connection, and a phone that uses it. */
function world(storage = box(), who: () => string | null = () => 'ana') {
  const rows = new MemoryStore('local', empty())
  const net = { up: true, loseAnswer: false, sent: 0 }
  const cloud = new Proxy(rows as Store, {
    get: (target, name: keyof Store) => {
      if (typeof target[name] !== 'function') return target[name]
      return async (...args: unknown[]) => {
        if (!net.up) throw NO_SIGNAL
        if (name !== 'load') net.sent++
        const result = await (target[name] as (...a: unknown[]) => Promise<unknown>).apply(target, args)
        if (net.loseAnswer) throw NO_SIGNAL
        return result
      }
    },
  })
  const seen: SyncState[] = []
  const open = (user = 'ana') =>
    new SyncedStore(cloud, user, async () => {
      if (!net.up) throw new TypeError('Failed to fetch')
      return who()
    }, (s) => seen.push(s), storage)
  return { rows, net, open, seen, storage, cloud }
}

beforeEach(() => void vi.useRealTimers())

describe('SyncedStore', () => {
  it('with a connection it saves like the cloud store, and nothing waits', async () => {
    const { rows, open } = world()
    const phone = open()
    const [e] = await phone.addEntries([lunch()])
    expect((await rows.load()).entries).toEqual([e])
    expect((await phone.load()).entries).toEqual([e])
    expect(phone.state).toEqual({ pending: 0, waiting: null, refused: 0 })
  })

  it('without one, what is logged shows at once, survives closing the page, and goes out later', async () => {
    const { rows, net, open, seen } = world()
    const phone = open()
    await phone.saveGoal({ id: '', kind: 'home', title: 'Home', target: 10_000, currency: 'USD', startingAmount: 0, monthlyIncome: 3_000, savingsRate: 0.3, startDate: '2026-12-01', pledgeRate: 0 })
    await phone.load()
    net.up = false
    const [e] = await phone.addEntries([lunch()])
    await phone.updateEntry({ ...e, amount: 15 })
    await phone.addQuiet('2026-12-25')
    expect((await phone.load()).entries).toMatchObject([{ id: e.id, amount: 15 }])
    expect(seen.at(-1)).toEqual({ pending: 3, waiting: 'offline', refused: 0 })
    expect((await rows.load()).entries).toEqual([])

    const again = open() // the page was closed and opened with no signal
    expect(await again.load()).toMatchObject({ goal: { title: 'Home' }, entries: [{ amount: 15 }], quiet: [{ date: '2026-12-25' }] })
    net.up = true
    await again.retry()
    expect(await rows.load()).toMatchObject({ entries: [{ id: e.id, amount: 15 }], quiet: [{ date: '2026-12-25' }] })
    expect(again.state).toEqual({ pending: 0, waiting: null, refused: 0 })
  })

  it('an entry whose answer was lost is sent again and saved once', async () => {
    const { rows, net, open } = world()
    const phone = open()
    net.loseAnswer = true
    await phone.addEntries([lunch()])
    expect(phone.state.pending).toBe(1)
    expect((await rows.load()).entries).toHaveLength(1)
    net.loseAnswer = false
    expect((await phone.retry()).entries).toHaveLength(1)
    expect((await rows.load()).entries).toHaveLength(1)
  })

  it('an account and what is paid with it can both be new, and arrive in order', async () => {
    const { rows, net, open } = world()
    const phone = open()
    await phone.load()
    net.up = false
    const bank = await phone.saveAccount({ id: '', name: 'Bank', kind: 'checking', openingBalance: 100 })
    await phone.addEntries([lunch({ accountId: bank.id })])
    await phone.saveDeal({ start: '2026-12-26', category: 'food', usual: 117, limit: 90 })
    const { deals } = await phone.load()
    await phone.deleteDeal(deals[0].id)
    net.up = true
    await phone.retry()
    const s = await rows.load()
    expect(s.entries[0].accountId).toBe(s.accounts[0].id)
    expect(s.deals).toEqual([])
  })

  it('after a failed try it does not ask the network again for a few seconds, unless told to', async () => {
    const { net, open } = world()
    const phone = open()
    await phone.load()
    net.up = false
    await phone.addEntries([lunch()])
    net.up = true
    await phone.load()
    expect(phone.state.pending).toBe(1)
    await phone.retry()
    expect(phone.state.pending).toBe(0)
  })

  it('never sends one person’s changes with another’s session, nor shows them', async () => {
    let user: string | null = 'ana'
    const { rows, net, open } = world(box(), () => user)
    const ana = open()
    await ana.load()
    net.up = false
    await ana.addEntries([lunch()])
    net.up = true
    user = 'leo'
    await ana.retry()
    expect(ana.state).toMatchObject({ pending: 1, waiting: 'signin' })
    expect((await rows.load()).entries).toEqual([])
    expect((await open('leo').load()).entries).toEqual([])
    user = 'ana'
    await open().retry()
    expect((await rows.load()).entries).toHaveLength(1)
  })

  it('a change the cloud refuses fails on screen now, and is counted if it had been waiting', async () => {
    const { rows, net, open } = world()
    const phone = open()
    await phone.load()
    vi.spyOn(rows, 'updateEntry').mockRejectedValue(new CloudError('23514', false))
    await expect(phone.updateEntry({ ...lunch(), id: 'x', amount: -1 })).rejects.toThrow('23514')
    expect(phone.state).toEqual({ pending: 0, waiting: null, refused: 0 })
    net.up = false
    await phone.updateEntry({ ...lunch(), id: 'x', amount: -1 })
    await phone.addEntries([lunch()])
    net.up = true
    await phone.retry()
    expect(phone.state).toEqual({ pending: 0, waiting: null, refused: 1 })
    expect((await rows.load()).entries).toHaveLength(1) // the one behind it still got through
  })

  it('an expense keeps counting when its account was deleted elsewhere meanwhile', async () => {
    const { rows, net, open } = world()
    const phone = open()
    await phone.load()
    net.up = false
    await phone.addEntries([lunch({ accountId: 'gone' })])
    net.up = true
    const add = rows.addEntries.bind(rows)
    vi.spyOn(rows, 'addEntries').mockImplementation(async (all) => {
      if (all.some((e) => e.accountId)) throw new CloudError('23503', false)
      return add(all)
    })
    await phone.retry()
    expect((await rows.load()).entries).toMatchObject([{ amount: 14, note: 'lunch', accountId: undefined }])
    expect(phone.state.refused).toBe(0)
  })

  it('signing out forgets the copy; a full browser gives up the copy before a change', async () => {
    const { net, open, storage } = world(box(700))
    const phone = open()
    await phone.addEntries([lunch({ note: 'x'.repeat(60) })])
    await phone.load()
    net.up = false
    for (let i = 0; i < 3; i++) await phone.addEntries([lunch()])
    expect(phone.state.pending).toBe(3)
    await expect((async () => { for (let i = 0; i < 9; i++) await phone.addEntries([lunch()]) })()).rejects.toThrow('no_room')
    net.up = true
    await phone.retry()
    phone.forget()
    expect([...storage.kept.keys()]).toEqual([])
  })
})

describe('openCloud', () => {
  const session = (id: string | null) => ({ getSession: async () => ({ data: { session: id ? { user: { id } } : null }, error: null }) })
  const down = { getSession: async () => ({ data: { session: null }, error: new Error('network') }) }

  it('opens the signed-in person, the last one when nobody answers, and nobody when signed out', async () => {
    const storage = box()
    vi.stubGlobal('localStorage', storage)
    const { cloud } = world()
    expect(await openCloud(cloud, down, () => {})).toBeNull()
    expect((await openCloud(cloud, session('ana'), () => {}))?.user).toBe('ana')
    expect((await openCloud(cloud, down, () => {}))?.user).toBe('ana')
    expect(await openCloud(cloud, session(null), () => {})).toBeNull()
    vi.unstubAllGlobals()
  })
})

describe('leaving without waiting for the answer', () => {
  it('ends the session the next time, once, and forgets the copy', async () => {
    const storage = box()
    storage.setItem('closer.cloud.user', 'ana')
    storage.setItem('closer.cloud.copy.ana', '{}')
    const end = vi.fn(async () => ({ error: null }))
    await finishLeaving(end, storage)
    expect(end).not.toHaveBeenCalled() // nobody left: the session is not touched

    startLeaving(storage)
    await Promise.all([finishLeaving(end, storage), finishLeaving(end, storage)])
    await finishLeaving(end, storage)
    expect(end).toHaveBeenCalledTimes(1)
    expect(storage.getItem('closer.cloud.copy.ana')).toBeNull()
    expect(storage.getItem('closer.cloud.user')).toBeNull()
  })

  it('stays to do while nobody answers', async () => {
    const storage = box()
    startLeaving(storage)
    await expect(finishLeaving(async () => ({ error: new Error('offline') }), storage)).rejects.toThrow('offline')
    const end = vi.fn(async () => undefined)
    await finishLeaving(end, storage)
    expect(end).toHaveBeenCalledTimes(1)
  })
})

describe('a connection that never answers', () => {
  it('counts as no connection: the change is kept and the screen goes on', async () => {
    vi.useFakeTimers()
    const hung = new SyncedStore({ addEntries: () => new Promise(() => {}) } as unknown as Store, 'ana', async () => 'ana', () => {}, box())
    const saving = hung.addEntries([lunch()])
    await vi.advanceTimersByTimeAsync(12_000)
    await saving
    expect(hung.state).toEqual({ pending: 1, waiting: 'offline', refused: 0 })
  })
})

describe('what the cloud answers', () => {
  const store = (answer: { status: number; error: { code: string } }) => {
    const chain = { delete: () => chain, eq: () => chain, then: (done: (r: unknown) => unknown) => Promise.resolve(answer).then(done) }
    return new CloudStore({ from: () => chain } as unknown as ConstructorParameters<typeof CloudStore>[0])
  }
  it.each([
    [0, '', true],
    [401, '42501', true],
    [429, '', true],
    [503, 'PGRST001', true],
    [400, '23514', false],
    [403, '42501', false],
  ])('status %i («%s») is worth another try: %s', async (status, code, retry) => {
    await expect(store({ status, error: { code } }).deleteDeal('x')).rejects.toMatchObject({ retry, message: code || 'delete_failed' })
  })
})
