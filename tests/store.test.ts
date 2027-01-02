// The three stores: demo/local in memory, and the cloud one's row mapping against a fake Data API.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { asWeAsk, backend, CloudStore, hasBackend, hasGoogle, localStore, MemoryStore, type Snapshot } from '@/lib/store'
import type { Entry, Goal } from '@/lib/types'

const goal: Goal = {
  id: '',
  kind: 'home',
  title: 'Home',
  target: 10_000,
  currency: 'USD',
  startingAmount: 1_000,
  monthlyIncome: 3_000,
  savingsRate: 0.3,
  startDate: '2026-12-01',
  pledgeRate: 0.02,
}

const entry = (over: Partial<Entry> = {}): Omit<Entry, 'id'> => ({
  date: '2026-12-03',
  kind: 'expense',
  amount: 40,
  category: 'food',
  note: 'lunch',
  source: 'manual',
  ...over,
})

const empty = (): Snapshot => ({ goal: null, entries: [], quiet: [], accounts: [], deals: [] })

// ---- memory ----------------------------------------------------------------------------------

describe('MemoryStore', () => {
  it('load returns a copy: changing it does not change the store', async () => {
    const store = new MemoryStore('demo', { goal: { ...goal, id: 'g' }, entries: [], quiet: [], accounts: [], deals: [] })
    const a = await store.load()
    a.goal!.title = 'changed'
    a.entries.push({ ...entry(), id: 'x' })
    const b = await store.load()
    expect(b.goal!.title).toBe('Home')
    expect(b.entries).toEqual([])
  })

  it('saveGoal gives a new goal an id and keeps an existing one', async () => {
    const store = new MemoryStore('demo', empty())
    const saved = await store.saveGoal(goal)
    expect(saved.id).toMatch(/.+/)
    expect(await store.saveGoal({ ...saved, title: 'Bigger home' })).toMatchObject({ id: saved.id, title: 'Bigger home' })
    expect((await store.load()).goal).toMatchObject({ id: saved.id, title: 'Bigger home' })
  })

  it('adds, updates and deletes entries with unique ids', async () => {
    const store = new MemoryStore('demo', empty())
    const added = await store.addEntries([entry(), entry({ amount: 12, category: 'transport', note: 'uber' })])
    expect(added.map((e) => e.amount)).toEqual([40, 12])
    expect(new Set(added.map((e) => e.id)).size).toBe(2)
    await store.updateEntry({ ...added[0], amount: 45, note: 'lunch + tip' })
    await store.deleteEntry(added[1].id)
    expect((await store.load()).entries).toEqual([{ ...added[0], amount: 45, note: 'lunch + tip' }])
  })

  it('a quiet day is marked once', async () => {
    const store = new MemoryStore('demo', empty())
    await store.addQuiet('2026-12-04')
    await store.addQuiet('2026-12-04')
    expect((await store.load()).quiet).toEqual([{ date: '2026-12-04' }])
  })

  it('persists after every change', async () => {
    const persist = vi.fn()
    const store = new MemoryStore('local', empty(), persist)
    const [e] = await store.addEntries([entry()])
    await store.updateEntry({ ...e, amount: 1 })
    await store.deleteEntry(e.id)
    await store.saveGoal(goal)
    await store.addQuiet('2026-12-04')
    expect(persist).toHaveBeenCalledTimes(5)
    expect(persist.mock.lastCall![0]).toMatchObject({ entries: [], quiet: [{ date: '2026-12-04' }] })
  })
})

// ---- local -----------------------------------------------------------------------------------

describe('localStore', () => {
  const KEY = 'closer.local.v1'
  let items: Map<string, string>

  beforeEach(() => {
    items = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, String(v)),
      removeItem: (k: string) => void items.delete(k),
      clear: () => items.clear(),
      key: (i: number) => [...items.keys()][i] ?? null,
      get length() {
        return items.size
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts empty, saves to this browser and reads it back', async () => {
    const store = localStore()
    expect(store.mode).toBe('local')
    expect(await store.load()).toEqual(empty())
    const saved = await store.saveGoal(goal)
    await store.addEntries([entry()])
    const again = localStore()
    const snap = await again.load()
    expect(snap.goal).toEqual(saved)
    expect(snap.entries).toHaveLength(1)
    expect(JSON.parse(items.get(KEY)!).goal.id).toBe(saved.id)
  })

  it('a broken copy starts clean instead of blocking the app', async () => {
    items.set(KEY, '{not json')
    expect(await localStore().load()).toEqual(empty())
  })
})

// ---- cloud -----------------------------------------------------------------------------------

type Result = { data?: unknown; error?: { code?: string } | null }
type Call = { table: string; ops: [string, ...unknown[]][] }

/** A stand-in for the Data API client: records each chain and answers by `table:first-op`. */
function fakeDb(answers: Record<string, Result>) {
  const calls: Call[] = []
  const db = {
    from(table: string) {
      const call: Call = { table, ops: [] }
      calls.push(call)
      const chain: Record<string, unknown> = {}
      for (const op of ['select', 'order', 'limit', 'insert', 'update', 'eq', 'delete', 'upsert', 'in']) {
        chain[op] = (...args: unknown[]) => {
          call.ops.push([op, ...args])
          return chain
        }
      }
      chain.then = (resolve: (r: Result) => unknown, reject: (e: unknown) => unknown) => {
        const key = `${table}:${call.ops[0]?.[0]}`
        const answer = answers[key] ?? { data: [], error: null }
        return Promise.resolve({ data: answer.data ?? null, error: answer.error ?? null }).then(resolve, reject)
      }
      return chain
    },
  }
  return { calls, store: new CloudStore(db as unknown as ConstructorParameters<typeof CloudStore>[0]) }
}

const goalRow = {
  id: 'g-1',
  kind: 'home',
  title: 'Home',
  target: '10000.00',
  currency: 'USD',
  starting_amount: '1000',
  monthly_income: '3000.5',
  savings_rate: '0.30',
  start_date: '2026-12-01',
  target_date: null,
  pledge_rate: '0.02',
  cause: null,
  owner_id: 'user-1',
  created_at: '2026-12-01T10:00:00Z',
}

const entryRow = { id: 'e-1', day: '2026-12-03', kind: 'expense', amount: '25000.50', category: 'food', note: 'almuerzo', source: 'text' }

describe('CloudStore', () => {
  it('load maps snake_case rows to camelCase and numeric strings to numbers', async () => {
    const { store, calls } = fakeDb({
      'goals:select': { data: [goalRow] },
      'entries:select': { data: [entryRow] },
      'quiet_days:select': { data: [{ day: '2026-12-04' }] },
    })
    expect(await store.load()).toEqual({
      goal: {
        id: 'g-1',
        kind: 'home',
        title: 'Home',
        target: 10_000,
        currency: 'USD',
        startingAmount: 1_000,
        monthlyIncome: 3_000.5,
        savingsRate: 0.3,
        startDate: '2026-12-01',
        targetDate: undefined,
        pledgeRate: 0.02,
        cause: undefined,
        mode: 'personal',
        members: undefined,
        startup: undefined,
      },
      entries: [{ id: 'e-1', date: '2026-12-03', kind: 'expense', amount: 25_000.5, category: 'food', note: 'almuerzo', source: 'text' }],
      quiet: [{ date: '2026-12-04' }],
      accounts: [],
      deals: [],
    })
    expect(calls.find((c) => c.table === 'goals')!.ops).toEqual([
      ['select', '*'],
      ['order', 'created_at', { ascending: false }],
      ['limit', 1],
    ])
  })

  it('load with no goal yet gives null', async () => {
    const { store } = fakeDb({ 'goals:select': { data: [] } })
    expect(await store.load()).toEqual({ goal: null, entries: [], quiet: [], accounts: [], deals: [] })
  })

  it('load keeps a target date and a cause', async () => {
    const { store } = fakeDb({ 'goals:select': { data: [{ ...goalRow, target_date: '2030-01-01', cause: 'School meals' }] } })
    expect((await store.load()).goal).toMatchObject({ targetDate: '2030-01-01', cause: 'School meals' })
  })

  it('load throws with the error code of any failing query', async () => {
    const { store } = fakeDb({ 'entries:select': { error: { code: '42501' } } })
    await expect(store.load()).rejects.toThrow('42501')
    const { store: noCode } = fakeDb({ 'quiet_days:select': { error: {} } })
    await expect(noCode.load()).rejects.toThrow('load_failed')
  })

  it('saveGoal inserts a goal without an id, as a snake_case row', async () => {
    const { store, calls } = fakeDb({ 'goals:insert': { data: [goalRow] } })
    const saved = await store.saveGoal({ ...goal, cause: 'School meals' })
    expect(saved).toMatchObject({ id: 'g-1', target: 10_000, startingAmount: 1_000 })
    expect(calls).toHaveLength(1)
    expect(calls[0].ops).toEqual([
      [
        'insert',
        {
          kind: 'home',
          title: 'Home',
          target: 10_000,
          currency: 'USD',
          starting_amount: 1_000,
          monthly_income: 3_000,
          savings_rate: 0.3,
          start_date: '2026-12-01',
          target_date: null,
          pledge_rate: 0.02,
          cause: 'School meals',
          mode: 'personal',
          members: [],
          startup: null,
        },
      ],
      ['select'],
    ])
  })

  it('saveGoal sends a goal with an id as an upsert, so sending it twice changes nothing', async () => {
    const { store, calls } = fakeDb({ 'goals:upsert': { data: [{ ...goalRow, title: 'Bigger' }] } })
    const saved = await store.saveGoal({ ...goal, id: 'g-1', title: 'Bigger', targetDate: '2030-01-01' })
    expect(saved.title).toBe('Bigger')
    const [op, row] = calls[0].ops[0] as [string, Record<string, unknown>]
    expect(op).toBe('upsert')
    expect(row.id).toBe('g-1')
    expect(row.target_date).toBe('2030-01-01')
    expect(calls[0].ops[0][2]).toEqual({ onConflict: 'id' })
    expect(calls[0].ops.slice(1)).toEqual([['select']])
  })

  it('saveGoal throws when nothing comes back or on an error', async () => {
    await expect(fakeDb({ 'goals:insert': { data: [] } }).store.saveGoal(goal)).rejects.toThrow('save_failed')
    await expect(fakeDb({ 'goals:upsert': { error: { code: 'PGRST301' } } }).store.saveGoal({ ...goal, id: 'g' })).rejects.toThrow('PGRST301')
  })

  it('addEntries sends day instead of date, with an id of its own, once however often it is sent', async () => {
    const { store, calls } = fakeDb({})
    const added = await store.addEntries([entry({ date: '2026-12-03', amount: 25_000.5, note: 'almuerzo', source: 'text' }), { ...entry(), id: 'e-2' }])
    expect(added[1].id).toBe('e-2')
    expect(added[0].id).toMatch(/^[0-9a-f-]{36}$/)
    expect(added.slice(0, 1)).toEqual([{ id: added[0].id, date: '2026-12-03', kind: 'expense', amount: 25_000.5, category: 'food', note: 'almuerzo', source: 'text' }])
    expect((calls[0].ops[0][1] as unknown[]).slice(0, 1)).toEqual([{ id: added[0].id, day: '2026-12-03', kind: 'expense', amount: 25_000.5, category: 'food', note: 'almuerzo', source: 'text', account_id: null, to_account_id: null, tags: [] }])
    expect([calls[0].ops[0][0], calls[0].ops[0][2]]).toEqual(['upsert', { onConflict: 'id', ignoreDuplicates: true }])
    await expect(fakeDb({ 'entries:upsert': { error: { code: '23514' } } }).store.addEntries([entry()])).rejects.toThrow('23514')
  })

  it('updateEntry and deleteEntry target the row by id', async () => {
    const { store, calls } = fakeDb({})
    await store.updateEntry({ ...entry(), id: 'e-9', amount: 50 })
    await store.deleteEntry('e-9')
    expect(calls[0]).toEqual({
      table: 'entries',
      ops: [
        ['update', { day: '2026-12-03', kind: 'expense', amount: 50, category: 'food', note: 'lunch', account_id: null, to_account_id: null, tags: [] }],
        ['eq', 'id', 'e-9'],
      ],
    })
    expect(calls[1]).toEqual({ table: 'entries', ops: [['delete'], ['eq', 'id', 'e-9']] })
    await expect(fakeDb({ 'entries:update': { error: {} } }).store.updateEntry({ ...entry(), id: 'x' })).rejects.toThrow('update_failed')
    await expect(fakeDb({ 'entries:delete': { error: { code: '42501' } } }).store.deleteEntry('x')).rejects.toThrow('42501')
  })

  it('deleteEntries undoes an import in parts of 100, and says when it fails', async () => {
    const { store, calls } = fakeDb({})
    const ids = Array.from({ length: 130 }, (_, i) => `e-${i}`)
    await store.deleteEntries(ids)
    expect(calls.map((c) => c.ops)).toEqual([
      [['delete'], ['in', 'id', ids.slice(0, 100)]],
      [['delete'], ['in', 'id', ids.slice(100)]],
    ])
    await expect(fakeDb({ 'entries:delete': { error: {} } }).store.deleteEntries(['x'])).rejects.toThrow('delete_failed')
    const memory = new MemoryStore('demo', { goal: null, entries: [], quiet: [], accounts: [], deals: [] })
    const [a, b, c] = await memory.addEntries([entry(), entry(), entry()])
    await memory.deleteEntries([a.id, c.id])
    expect((await memory.load()).entries.map((e) => e.id)).toEqual([b.id])
  })

  it('addQuiet upserts on owner_id,day', async () => {
    const { store, calls } = fakeDb({})
    await store.addQuiet('2026-12-04')
    expect(calls[0]).toEqual({ table: 'quiet_days', ops: [['upsert', { day: '2026-12-04' }, { onConflict: 'owner_id,day' }]] })
    await expect(fakeDb({ 'quiet_days:upsert': { error: { code: '23505' } } }).store.addQuiet('2026-12-04')).rejects.toThrow('23505')
  })
})

describe('deals of the week', () => {
  const deal = { start: '2026-12-20', category: 'food' as const, usual: 117, limit: 90 }

  it('the cloud keeps one deal per start day, in its own column names, and reads amounts as numbers', async () => {
    const { store, calls } = fakeDb({ 'deals:select': { data: [{ id: 'd-1', start_day: '2026-12-20', category: 'food', usual: '117.00', week_limit: '90.00' }] } })
    expect((await store.load()).deals).toEqual([{ id: 'd-1', ...deal }])
    calls.length = 0
    await store.saveDeal(deal)
    await store.deleteDeal('d-1')
    expect(calls).toEqual([
      { table: 'deals', ops: [['upsert', { start_day: '2026-12-20', category: 'food', usual: 117, week_limit: 90 }, { onConflict: 'owner_id,start_day' }]] },
      { table: 'deals', ops: [['delete'], ['eq', 'id', 'd-1']] },
    ])
    await expect(fakeDb({ 'deals:upsert': { error: { code: '23514' } } }).store.saveDeal(deal)).rejects.toThrow('23514')
    await expect(fakeDb({ 'deals:delete': { error: {} } }).store.deleteDeal('x')).rejects.toThrow('delete_failed')
  })

  it('in this browser, a second deal on the same day takes the place of the first', async () => {
    const store = new MemoryStore('local', empty())
    await store.saveDeal(deal)
    await store.saveDeal({ ...deal, category: 'fun' })
    await store.saveDeal({ ...deal, start: '2026-12-27' })
    const { deals } = await store.load()
    expect(deals.map((d) => [d.start, d.category])).toEqual([['2026-12-20', 'fun'], ['2026-12-27', 'food']])
    await store.deleteDeal(deals[0].id)
    expect((await store.load()).deals).toHaveLength(1)
  })
})

describe('CloudStore goal modes', () => {
  it('saves and loads a startup goal with its profile, and a family goal with members', async () => {
    const startup = { customers: 10, newCustomers: 2, churn: 0.03, capTable: [{ holder: 'Maya', kind: 'founder' as const, pct: 60 }] }
    const ins = fakeDb({ 'goals:insert': { data: [{ ...goalRow, kind: 'runway', mode: 'startup', members: [], startup }] } })
    const saved = await ins.store.saveGoal({ ...goal, kind: 'runway', mode: 'startup', startup })
    expect(saved).toMatchObject({ mode: 'startup', kind: 'runway', startup })
    expect(ins.calls[0].ops[0][1]).toMatchObject({ mode: 'startup', startup, members: [] })
    const fam = fakeDb({ 'goals:select': { data: [{ ...goalRow, mode: 'family', members: ['Ana', 'Leo'], startup: null }] } })
    expect((await fam.store.load()).goal).toMatchObject({ mode: 'family', members: ['Ana', 'Leo'], startup: undefined })
  })
})

describe('CloudStore accounts', () => {
  it('load maps accounts and the account fields of entries', async () => {
    const { store } = fakeDb({
      'entries:select': { data: [{ ...entryRow, kind: 'transfer', category: 'transfer', account_id: 'a-1', to_account_id: 'a-2', tags: ['trip'] }] },
      'accounts:select': { data: [{ id: 'a-1', name: 'Checking', kind: 'checking', opening_balance: '1200.50' }] },
    })
    const s = await store.load()
    expect(s.accounts).toEqual([{ id: 'a-1', name: 'Checking', kind: 'checking', openingBalance: 1200.5 }])
    expect(s.entries[0]).toMatchObject({ kind: 'transfer', accountId: 'a-1', toAccountId: 'a-2', tags: ['trip'] })
  })

  it('addEntries sends the destination only for transfers, and the labels', async () => {
    const { store, calls } = fakeDb({})
    await store.addEntries([
      entry({ kind: 'transfer', category: 'transfer', accountId: 'a-1', toAccountId: 'a-2' }),
      entry({ accountId: 'a-1', toAccountId: 'a-2', tags: ['work'] }),
    ])
    const rows = calls[0].ops[0][1] as Record<string, unknown>[]
    expect(rows[0]).toMatchObject({ kind: 'transfer', account_id: 'a-1', to_account_id: 'a-2' })
    expect(rows[1]).toMatchObject({ kind: 'expense', account_id: 'a-1', to_account_id: null, tags: ['work'] })
  })

  it('saveAccount inserts without an id and upserts with one; deleteAccount deletes by id', async () => {
    const row = { id: 'a-1', name: 'Card', kind: 'credit', opening_balance: -400 }
    const ins = fakeDb({ 'accounts:insert': { data: [row] } })
    expect(await ins.store.saveAccount({ id: '', name: 'Card', kind: 'credit', openingBalance: -400 })).toEqual({ id: 'a-1', name: 'Card', kind: 'credit', openingBalance: -400 })
    expect(ins.calls[0].ops[0]).toEqual(['insert', { name: 'Card', kind: 'credit', opening_balance: -400 }])
    const upd = fakeDb({ 'accounts:upsert': { data: [row] } })
    await upd.store.saveAccount({ id: 'a-1', name: 'Card', kind: 'credit', openingBalance: -400 })
    expect(upd.calls[0].ops[0]).toEqual(['upsert', { id: 'a-1', name: 'Card', kind: 'credit', opening_balance: -400 }, { onConflict: 'id' }])
    const del = fakeDb({})
    await del.store.deleteAccount('a-1')
    expect(del.calls[0]).toEqual({ table: 'accounts', ops: [['delete'], ['eq', 'id', 'a-1']] })
    await expect(fakeDb({ 'accounts:insert': { data: [] } }).store.saveAccount({ id: '', name: 'x', kind: 'cash', openingBalance: 0 })).rejects.toThrow('save_failed')
  })
})

describe('MemoryStore accounts', () => {
  it('saves, updates and deletes accounts; deleting unlinks its entries but keeps them', async () => {
    const store = new MemoryStore('local', empty())
    const a = await store.saveAccount({ id: '', name: 'Cash', kind: 'cash', openingBalance: 50 })
    const b = await store.saveAccount({ id: '', name: 'Bank', kind: 'checking', openingBalance: 500 })
    await store.saveAccount({ ...a, name: 'Wallet' })
    await store.addEntries([entry({ kind: 'transfer', category: 'transfer', accountId: b.id, toAccountId: a.id }), entry({ accountId: a.id })])
    await store.deleteAccount(a.id)
    const s = await store.load()
    expect(s.accounts.map((x) => x.name)).toEqual(['Bank'])
    expect(s.entries).toHaveLength(2)
    expect(s.entries[0]).toMatchObject({ accountId: b.id, toAccountId: undefined })
    expect(s.entries[1].accountId).toBeUndefined()
  })
})

describe('backend()', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('offers Google where the backend has it: deployed, not on the local stack (UC-47)', () => {
    vi.stubEnv('AMPLIFY_BACKEND_PUBLISHABLE_KEY', 'k')
    for (const [url, offered] of [['https://closer.backend.amplify.app', true], ['http://localhost:3001', false], ['', false]] as const) {
      vi.stubEnv('AMPLIFY_BACKEND_URL', url)
      expect(hasGoogle()).toBe(offered)
    }
  })

  it('tells the backend where to send whoever leaves Google’s page, and touches nothing else', async () => {
    const sent = vi.fn(async (_url: string, _init?: RequestInit) => new Response())
    vi.stubGlobal('fetch', sent)
    vi.stubGlobal('window', { location: { origin: 'https://closer.test' } })
    vi.stubGlobal('document', { documentElement: { lang: 'es' } })
    await asWeAsk('https://b.test/auth/sign-in/social', { method: 'POST', body: JSON.stringify({ provider: 'google', callbackURL: 'x' }) })
    expect(JSON.parse(String(sent.mock.calls[0][1]?.body))).toEqual({ provider: 'google', callbackURL: 'x', errorCallbackURL: 'https://closer.test/?signin=google&lang=es' })
    const other = { method: 'POST', body: '{"email":"a"}' }
    await asWeAsk('https://b.test/auth/sign-in/email', other)
    expect(sent.mock.calls[1][1]).toBe(other)
  })

  it('is null when the build has no backend', async () => {
    vi.stubEnv('AMPLIFY_BACKEND_URL', '')
    vi.stubEnv('AMPLIFY_BACKEND_PUBLISHABLE_KEY', '')
    expect(await backend()).toBeNull()
    expect(hasBackend()).toBe(false)
  })
})
