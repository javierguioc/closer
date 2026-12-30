// The API routes, called as plain functions with Web Requests. `next/headers` and the Amplify
// auth client are mocked; the guard's per-day counters are reset by re-importing the modules.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AiPort, Snapshot } from '@/lib/ai/port'

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  headers: new Headers(),
  authOptions: [] as Record<string, unknown>[],
  // Postgres's count, as `take_ai_call` keeps it: it outlives a server, which is the point.
  book: new Map<string, number>(),
  bookDown: false,
  taken: [] as { fn: string; args: Record<string, unknown> }[],
}))

vi.mock('@aws-amplifygen3/backend-client-js', () => ({
  createClient: () => ({
    rpc: async (fn: string, args: { p_caller: string; p_cap: number; p_shared?: string; p_shared_cap?: number }) => {
      state.taken.push({ fn, args })
      if (state.bookDown) return { data: null, error: { code: 'PGRST000', message: 'no database for 203.0.113.7' } }
      const take = (who: string, cap: number) => (state.book.get(who) ?? 0) < cap && !!state.book.set(who, (state.book.get(who) ?? 0) + 1)
      return { data: take(args.p_caller, args.p_cap) && (args.p_shared === undefined || take(args.p_shared, args.p_shared_cap!)), error: null }
    },
  }),
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, getAll: () => [], has: () => false, set: () => {}, delete: () => {} }),
  headers: async () => state.headers,
}))

vi.mock('@aws-amplifygen3/auth-js/server', () => ({
  createServerAuth: (options: Record<string, unknown>) => {
    state.authOptions.push(options)
    return { getUser: async () => ({ data: state.user ? { user: state.user } : null, error: null }) }
  },
}))

const routes = async () => ({
  parse: (await import('@/app/api/ai/parse/route')).POST,
  agent: (await import('@/app/api/ai/agent/route')).POST,
  receipt: (await import('@/app/api/ai/receipt/route')).POST,
  categorize: (await import('@/app/api/ai/categorize/route')).POST,
  health: (await import('@/app/api/health/route')).GET,
})

/** Replaces the configured AI (not the local fallback) for the next import of the routes. */
function useAi(ai: Partial<AiPort> & { name: string }) {
  vi.doMock('@/lib/ai', async (importOriginal) => {
    const real = await importOriginal<typeof import('@/lib/ai')>()
    return { ...real, getAi: () => ai as AiPort }
  })
}

const json = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

const demo = (body: unknown) => json(body, { 'x-closer-demo': '1' })

function multipart(fields: Record<string, string | File>, headers: Record<string, string> = {}) {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.append(k, v)
  return new Request('http://localhost/api/ai/receipt', { method: 'POST', body: form, headers })
}

const png = (bytes: number) => new File([new Uint8Array(bytes)], 'receipt.png', { type: 'image/png' })

const snapshot: Snapshot = {
  lang: 'en',
  goalTitle: 'Home',
  currency: 'USD',
  target: 10_000,
  saved: 2_500,
  ratio: 0.25,
  allowance: 70,
  spentToday: 10,
  streak: 4,
  etaDate: '2027-06-01',
  topCategories: [{ category: 'food', amount: 420 }],
  bigExpenses: [{ note: 'rent', amount: 900 }],
  today: '2026-12-14',
  monthlyIncome: 3_000,
  monthlySpend: 1_800,
  accounts: [
    { id: 'a1', name: 'Checking', kind: 'checking', balance: 1_200 },
    { id: 'a2', name: 'Savings', kind: 'savings', balance: 5_000 },
  ],
  netWorth: { assets: 6_200, debts: 0, net: 6_200, liquid: 6_200, invested: 0, crypto: 0, cryptoShare: 0 },
  tags: ['work'],
}

function withBackend() {
  vi.stubEnv('AMPLIFY_BACKEND_URL', 'https://backend.example.test')
  vi.stubEnv('AMPLIFY_BACKEND_PUBLISHABLE_KEY', 'pk_test_placeholder')
}

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('AI_PROVIDER', 'local')
  vi.stubEnv('AMPLIFY_BACKEND_URL', '')
  vi.stubEnv('AMPLIFY_BACKEND_PUBLISHABLE_KEY', '')
  state.user = null
  state.headers = new Headers()
  state.authOptions = []
  state.book.clear()
  state.bookDown = false
  state.taken = []
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.doUnmock('@/lib/ai')
  vi.restoreAllMocks()
})

// ---- who may call ----------------------------------------------------------------------------

describe('the guard', () => {
  it('lets the dev caller in when no backend is configured outside production', async () => {
    const { parse } = await routes()
    const res = await parse(json({ text: 'almuerzo 25 mil', lang: 'es' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ provider: 'local', entries: [{ amount: 25_000, category: 'food' }] })
    expect(state.authOptions).toHaveLength(0)
  })

  it('refuses everyone in production when no backend is configured', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const { parse } = await routes()
    const res = await parse(json({ text: 'almuerzo 25 mil' }))
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'sign_in' })
  })

  it('with a backend and no session: 401 sign_in on every AI route', async () => {
    withBackend()
    const r = await routes()
    for (const res of [
      await r.parse(json({ text: 'uber 12k' })),
      await r.agent(json({ message: '?', snapshot })),
      await r.categorize(json({ notes: ['uber'] })),
      await r.receipt(multipart({ image: png(10) })),
    ]) {
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: 'sign_in' })
    }
    expect(state.authOptions[0]).toMatchObject({
      baseUrl: 'https://backend.example.test/auth',
      publishableKey: 'pk_test_placeholder',
      secureCookies: true,
    })
  })

  it('with a backend and a signed-in user: 200', async () => {
    withBackend()
    state.user = { id: 'user-1' }
    const { parse } = await routes()
    const res = await parse(json({ text: 'uber 12k' }))
    expect(res.status).toBe(200)
    expect((await res.json()).entries[0]).toMatchObject({ amount: 12_000, category: 'transport' })
  })

  it('a signed-in user has a daily cap too', async () => {
    withBackend()
    vi.stubEnv('AI_USER_DAILY', '2')
    state.user = { id: 'user-1' }
    const { categorize } = await routes()
    expect((await categorize(json({ notes: ['uber'] }))).status).toBe(200)
    expect((await categorize(json({ notes: ['uber'] }))).status).toBe(200)
    const third = await categorize(json({ notes: ['uber'] }))
    expect(third.status).toBe(429)
    expect(await third.json()).toEqual({ error: 'too_many' })
  })

  it('the demo header is allowed even with a backend and no session', async () => {
    withBackend()
    state.headers = new Headers({ 'x-forwarded-for': '203.0.113.7' })
    const { parse } = await routes()
    const res = await parse(demo({ text: 'tinto 3 lucas', lang: 'es' }))
    expect(res.status).toBe(200)
    expect(state.authOptions).toHaveLength(0)
  })

  it('caps the demo per address: 429 after AI_DEMO_DAILY calls, other addresses still pass', async () => {
    vi.stubEnv('AI_DEMO_DAILY', '3')
    state.headers = new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' })
    const { parse } = await routes()
    for (let i = 0; i < 3; i++) expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    const over = await parse(demo({ text: 'uber 12k' }))
    expect(over.status).toBe(429)
    expect(await over.json()).toEqual({ error: 'too_many' })

    state.headers = new Headers({ 'x-forwarded-for': '198.51.100.2' })
    expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(200)
  })

  it('caps the demo globally across addresses', async () => {
    vi.stubEnv('AI_DEMO_GLOBAL_DAILY', '2')
    const { parse } = await routes()
    for (const ip of ['203.0.113.1', '203.0.113.2']) {
      state.headers = new Headers({ 'x-forwarded-for': ip })
      expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    }
    state.headers = new Headers({ 'x-forwarded-for': '203.0.113.3' })
    expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(429)
  })

  it('the owner key skips the visitors’ caps but has its own', async () => {
    const key = 'k'.repeat(40)
    vi.stubEnv('CLOSER_OWNER_KEY', key)
    vi.stubEnv('AI_DEMO_DAILY', '1')
    vi.stubEnv('AI_DEMO_GLOBAL_DAILY', '1')
    vi.stubEnv('AI_OWNER_DAILY', '3')
    state.headers = new Headers({ 'x-forwarded-for': '203.0.113.5' })
    const { parse } = await routes()
    const owner = () => json({ text: 'uber 12k' }, { 'x-closer-demo': '1', 'x-closer-owner': key })
    for (let i = 0; i < 3; i++) expect((await parse(owner())).status).toBe(200)
    expect((await parse(owner())).status).toBe(429)
    // The owner's calls did not use the demo's allowance, from the same address.
    expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(429)
  })

  it('a wrong, short or unconfigured owner key is just a visitor', async () => {
    vi.stubEnv('AI_DEMO_DAILY', '1')
    state.headers = new Headers({ 'x-forwarded-for': '203.0.113.6' })
    vi.stubEnv('CLOSER_OWNER_KEY', 'k'.repeat(40))
    let { parse } = await routes()
    const tryKey = (k: string) => parse(json({ text: 'uber 12k' }, { 'x-closer-demo': '1', 'x-closer-owner': k }))
    expect((await tryKey('x'.repeat(40))).status).toBe(200)
    expect((await tryKey('x'.repeat(40))).status).toBe(429)
    vi.resetModules()
    vi.stubEnv('CLOSER_OWNER_KEY', 'short')
    ;({ parse } = await routes())
    expect((await tryKey('short')).status).toBe(200)
    expect((await tryKey('short')).status).toBe(429)
  })

  it('a fresh module starts with fresh counters', async () => {
    vi.stubEnv('AI_DEMO_DAILY', '1')
    state.headers = new Headers({ 'x-real-ip': '203.0.113.9' })
    const first = await routes()
    expect((await first.parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    expect((await first.parse(demo({ text: 'uber 12k' }))).status).toBe(429)
    vi.resetModules()
    const second = await routes()
    expect((await second.parse(demo({ text: 'uber 12k' }))).status).toBe(200)
  })
})

describe('one count for every server', () => {
  const visitor = { 'x-forwarded-for': '203.0.113.7' }

  it('a second server knows what the first one counted', async () => {
    withBackend()
    vi.stubEnv('AI_DEMO_DAILY', '2')
    state.headers = new Headers(visitor)
    expect((await (await routes()).parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    vi.resetModules()
    expect((await (await routes()).parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    vi.resetModules()
    const third = await (await routes()).parse(demo({ text: 'uber 12k' }))
    expect(third.status).toBe(429)
    expect(await third.json()).toEqual({ error: 'too_many' })
  })

  it('the whole demo shares a cap across servers; a signed-in person is outside it', async () => {
    withBackend()
    vi.stubEnv('AI_DEMO_GLOBAL_DAILY', '1')
    state.headers = new Headers(visitor)
    expect((await (await routes()).parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    vi.resetModules()
    state.headers = new Headers({ 'x-forwarded-for': '198.51.100.2' })
    state.user = { id: 'user-1' }
    const { parse } = await routes()
    expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(429)
    expect((await parse(json({ text: 'uber 12k' }))).status).toBe(200)
    expect(state.taken.at(-1)!.args).not.toHaveProperty('p_shared')
  })

  it('the table never learns an address or a user id', async () => {
    withBackend()
    vi.stubEnv('CLOSER_OWNER_KEY', 'k'.repeat(40))
    state.headers = new Headers(visitor)
    state.user = { id: 'user-1' }
    const { parse } = await routes()
    await parse(demo({ text: 'uber 12k' }))
    await parse(json({ text: 'uber 12k' }))
    expect(state.taken).toHaveLength(2)
    expect(JSON.stringify(state.taken)).not.toMatch(/203\.0\.113|user-1/)
    const { alias } = await import('@/lib/server/ai-book')
    expect(alias('demo:203.0.113.7', '2026-12-28', 'a')).not.toBe(alias('demo:203.0.113.7', '2026-12-29', 'a'))
    expect(alias('demo:203.0.113.7', '2026-12-28', 'a')).not.toBe(alias('demo:203.0.113.7', '2026-12-28', 'b'))
  })

  it('with the database down the app still answers, under this server’s own count, and the log says why', async () => {
    withBackend()
    state.bookDown = true
    vi.stubEnv('AI_DEMO_DAILY', '1')
    state.headers = new Headers(visitor)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { parse } = await routes()
    expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(200)
    expect((await parse(demo({ text: 'uber 12k' }))).status).toBe(429)
    expect(log).toHaveBeenCalledWith('{"event":"ai_count","error":"count_pgrst000"}')
    expect(JSON.stringify(log.mock.calls)).not.toContain('203.0.113.7')
  })

  it('blind, a server gives a tenth of the day: many of them together cannot give it several times over', async () => {
    withBackend()
    state.bookDown = true
    vi.stubEnv('AI_DEMO_DAILY', '30')
    state.headers = new Headers(visitor)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { parse } = await routes()
    const got = await Promise.all(Array.from({ length: 10 }, () => parse(demo({ text: 'uber 12k' }))))
    expect(got.filter((r) => r.status === 200)).toHaveLength(3)
  })

  it('who already heard «no more today» is refused without asking the database again', async () => {
    withBackend()
    vi.stubEnv('AI_DEMO_DAILY', '1')
    state.headers = new Headers(visitor)
    const { parse } = await routes()
    const statuses = []
    for (let i = 0; i < 4; i++) statuses.push((await parse(demo({ text: 'uber 12k' }))).status)
    expect(statuses).toEqual([200, 429, 429, 429])
    expect(state.taken).toHaveLength(2)
  })
})

// ---- parse -----------------------------------------------------------------------------------

describe('POST /api/ai/parse', () => {
  it.each([
    ['not JSON', '{nope'],
    ['an array', '[1,2]'],
    ['no text', {}],
    ['blank text', { text: '   ' }],
    ['a number', { text: 42 }],
  ])('400 for %s', async (_label, body) => {
    const { parse } = await routes()
    const res = await parse(json(body))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'empty' })
  })

  it('falls back to the local reader when the provider throws, and says so', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const parseSpy = vi.fn().mockRejectedValue(new Error('bedrock down'))
    useAi({ name: 'bedrock', parse: parseSpy })
    const { parse } = await routes()
    const res = await parse(json({ text: 'almuerzo 25 mil y uber 12k', lang: 'es', examples: [{ note: 'uber', category: 'fun' }] }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toMatchObject({ provider: 'local', fallback: true })
    expect(body.entries.map((e: { amount: number }) => e.amount)).toEqual([25_000, 12_000])
    expect(parseSpy).toHaveBeenCalledWith('almuerzo 25 mil y uber 12k', 'es', [{ note: 'uber', category: 'fun' }])
  })

  it('falls back when the provider returns nothing', async () => {
    useAi({ name: 'bedrock', parse: async () => [] })
    const { parse } = await routes()
    const body = await (await parse(json({ text: 'uber 12k' }))).json()
    expect(body).toMatchObject({ provider: 'local', fallback: true, entries: [{ amount: 12_000 }] })
  })

  it('the local provider answering is not a fallback', async () => {
    const { parse } = await routes()
    const body = await (await parse(json({ text: 'nothing with numbers' }))).json()
    expect(body).toEqual({ entries: [], provider: 'local', fallback: false })
  })

  it('sends at most 500 chars, a known language and only valid examples to the AI', async () => {
    const parseSpy = vi.fn().mockResolvedValue([{ amount: 1, note: 'x', kind: 'expense', category: 'other', confidence: 1 }])
    useAi({ name: 'bedrock', parse: parseSpy })
    const { parse } = await routes()
    const examples = [{ note: 'ok', category: 'food' }, { note: 'bad', category: 'rocket' }, { note: 5, category: 'food' }, null, 'x']
    await parse(json({ text: '  ' + 'a'.repeat(900) + '  ', lang: 'fr', examples }))
    const [text, lang, ex] = parseSpy.mock.calls[0]
    expect(text).toHaveLength(500)
    expect(lang).toBe('en')
    expect(ex).toEqual([{ note: 'ok', category: 'food' }])
  })
})

// ---- agent -----------------------------------------------------------------------------------

describe('POST /api/ai/agent', () => {
  it('answers from the snapshot with the local agent', async () => {
    const { agent } = await routes()
    const res = await agent(json({ message: 'How do I get there faster?', snapshot }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.provider).toBe('local')
    expect(body.answer).toContain('25.0%')
    expect(body.actions).toEqual([])
  })

  it('proposes a transfer between the user’s accounts', async () => {
    const { agent } = await routes()
    const body = await (await agent(json({ message: 'move 200 from checking to savings', snapshot }))).json()
    expect(body.actions).toEqual([{ type: 'transfer', fromAccountId: 'a1', toAccountId: 'a2', amount: 200, note: 'Transfer' }])
  })

  it.each([
    ['no message', { snapshot }],
    ['a blank message', { message: '  ', snapshot }],
    ['no snapshot', { message: '?' }],
    ['a string snapshot', { message: '?', snapshot: 'hi' }],
    ['an unknown currency', { message: '?', snapshot: { ...snapshot, currency: 'BTC' } }],
    ['no currency', { message: '?', snapshot: { ...snapshot, currency: undefined } }],
  ])('400 for %s', async (_label, body) => {
    const { agent } = await routes()
    const res = await agent(json(body))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'bad_request' })
  })

  it('drops non-numeric and unknown snapshot fields before the model sees them', async () => {
    const agentSpy = vi.fn().mockResolvedValue({ answer: 'Keep going.', actions: [] })
    useAi({ name: 'bedrock', agent: agentSpy })
    const { agent } = await routes()
    const res = await agent(
      json({
        message: 'q'.repeat(1000),
        history: [{ role: 'user', text: 'hi' }, { role: 'system', text: 'x'.repeat(900) }, { role: 'agent', text: 7 }, null],
        snapshot: {
          ...snapshot,
          lang: 'fr',
          goalTitle: 'G'.repeat(200),
          target: '10000',
          saved: Number.NaN,
          streak: null,
          etaDate: '2027-06-01T00:00:00Z and more',
          email: 'someone@example.com',
          secret: { token: 'x' },
          topCategories: [
            { category: 'food', amount: 420, extra: true },
            { category: 'rocket', amount: 1 },
            { category: 'fun', amount: 'lots' },
            null,
          ],
          bigExpenses: [{ note: 'N'.repeat(100), amount: 900 }, { note: 7, amount: 1 }, null, { note: 'b', amount: 2 }, { note: 'c', amount: 3 }],
          accounts: [
            { id: 'a1', name: 'C'.repeat(60), kind: 'checking', balance: 1_200, iban: 'XX00' },
            { id: 'a2', name: 'Moon', kind: 'rocket', balance: 1 },
            { id: 9, name: 'Bad id', kind: 'cash', balance: 1 },
          ],
          netWorth: { assets: '6200', net: 6_200, cryptoShare: 7 },
          tags: ['work', 3, 'T'.repeat(40)],
          deal: {
            active: { category: 'rent', limit: 1 },
            last: { category: 'food', limit: 90, spent: 80, state: 'kept', note: 'dropped' },
            offers: [{ category: 'fun', usual: 44, limit: 34, sooner: 'x', url: 'dropped' }, { category: 'food', usual: 10, limit: 20 }, { category: 'home', usual: 9, limit: 1 }, null],
          },
          recurring: [{ note: 'R'.repeat(90), monthly: 12, optional: 'yes', iban: 'XX00' }, { note: 5, monthly: 1 }, null, { note: 'TV', monthly: 'x', optional: true }],
        },
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ answer: 'Keep going.', actions: [], provider: 'bedrock' })
    const [message, s, history] = agentSpy.mock.calls[0] as [string, Snapshot, unknown]
    expect(message).toHaveLength(400)
    expect(history).toEqual([
      { role: 'user', text: 'hi' },
      { role: 'user', text: 'x'.repeat(400) },
    ])
    expect(s).toEqual({
      lang: 'en',
      goalTitle: 'G'.repeat(80),
      currency: 'USD',
      target: 0,
      saved: 0,
      ratio: 0.25,
      allowance: 70,
      spentToday: 10,
      streak: 0,
      etaDate: '2027-06-01',
      topCategories: [
        { category: 'food', amount: 420 },
        { category: 'fun', amount: 0 },
      ],
      bigExpenses: [
        { note: 'N'.repeat(60), amount: 900 },
        { note: 'b', amount: 2 },
        { note: 'c', amount: 3 },
      ],
      today: '2026-12-14',
      monthlyIncome: 3_000,
      monthlySpend: 1_800,
      accounts: [{ id: 'a1', name: 'C'.repeat(40), kind: 'checking', balance: 1_200 }],
      netWorth: { assets: 0, debts: 0, net: 6_200, liquid: 0, invested: 0, crypto: 0, cryptoShare: 1 },
      tags: ['work', 'T'.repeat(24)],
      deal: { last: { category: 'food', limit: 90, spent: 80, state: 'kept' }, offers: [{ category: 'fun', usual: 44, limit: 34, sooner: 0 }] },
      recurring: [
        { note: 'R'.repeat(60), monthly: 12, optional: false },
        { note: 'TV', monthly: 0, optional: true },
      ],
      mode: 'personal',
    })
  })

  it('keeps a startup’s metrics and a family’s members, numbers and short labels only', async () => {
    const agentSpy = vi.fn().mockResolvedValue({ answer: 'ok', actions: [] })
    useAi({ name: 'bedrock', agent: agentSpy })
    const { agent } = await routes()
    await agent(
      json({
        message: 'runway?',
        snapshot: {
          ...snapshot,
          mode: 'startup',
          members: ['should be dropped'],
          startup: {
            cash: 1000, burn: 500, revenue: 'lots', mrr: 100, netBurn: 400, runwayMonths: 2.5, runwayGoalMonths: 18,
            zeroCashDate: '2027-03-01T00:00Z', cac: null, arpu: 'x', ltv: Number.NaN, ltvToCac: null, paybackMonths: 3,
            topBurn: [{ category: 'payroll', amount: 300 }, { category: 'rocket', amount: 1 }],
            capTable: [{ holder: 'M'.repeat(60), kind: 'founder', pct: 70 }, { holder: 'X', kind: 'emperor', pct: 30 }, { pct: 5 }],
            secret: 'nope',
          },
        },
      }),
    )
    const s = agentSpy.mock.calls[0][1] as Snapshot
    expect(s.mode).toBe('startup')
    expect(s.members).toBeUndefined()
    expect(s.startup).toEqual({
      cash: 1000, burn: 500, revenue: 0, mrr: 100, netBurn: 400, runwayMonths: 2.5, runwayGoalMonths: 18, zeroCashDate: '2027-03-01',
      cac: null, arpu: null, ltv: null, ltvToCac: null, paybackMonths: 3,
      topBurn: [{ category: 'payroll', amount: 300, cut10: 30, cut20: 60 }], // cut savings computed on the server
      capTable: [{ holder: 'M'.repeat(40), kind: 'founder', pct: 70 }, { holder: 'X', kind: 'other', pct: 30 }],
    })
    await agent(json({ message: 'hi', snapshot: { ...snapshot, mode: 'family', members: ['Ana', 7, 'Leo'] } }))
    expect((agentSpy.mock.calls[1][1] as Snapshot).members).toEqual(['Ana', 'Leo'])
    await agent(json({ message: 'hi', snapshot: { ...snapshot, mode: 'galaxy' } }))
    expect((agentSpy.mock.calls[2][1] as Snapshot).mode).toBe('personal')
  })

  it('says when Closer worked the answer out and no model was asked', async () => {
    useAi({ name: 'bedrock', agent: vi.fn().mockResolvedValue({ answer: 'You kept it.', actions: [], by: 'app' }) })
    const { agent } = await routes()
    expect(await (await agent(json({ message: 'my deal?', snapshot }))).json()).toEqual({ answer: 'You kept it.', actions: [], provider: 'app' })
  })

  it('falls back to the local agent when the provider throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useAi({ name: 'bedrock', agent: vi.fn().mockRejectedValue(new Error('throttled')) })
    const { agent } = await routes()
    const body = await (await agent(json({ message: '?', snapshot }))).json()
    expect(body).toMatchObject({ provider: 'local', fallback: true })
    expect(body.answer).toContain('Streak: 4 days')
  })
})

// ---- receipt ---------------------------------------------------------------------------------

describe('POST /api/ai/receipt', () => {
  it('400 without an image', async () => {
    const { receipt } = await routes()
    const res = await receipt(multipart({ lang: 'es' }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'no_image' })
  })

  it('400 when the image is a text field or the body is not multipart', async () => {
    const { receipt } = await routes()
    expect((await receipt(multipart({ image: 'not a file' }))).status).toBe(400)
    expect((await receipt(json({ image: 'data:image/png;base64,AAAA' }))).status).toBe(400)
  })

  it('415 for a type that is not jpeg, png or webp', async () => {
    const { receipt } = await routes()
    const res = await receipt(multipart({ image: new File(['%PDF'], 'r.pdf', { type: 'application/pdf' }) }))
    expect(res.status).toBe(415)
    expect(await res.json()).toEqual({ error: 'bad_type' })
  })

  it('413 above 4 MB', async () => {
    const { receipt } = await routes()
    const res = await receipt(multipart({ image: png(4 * 1024 * 1024 + 1) }))
    expect(res.status).toBe(413)
    expect(await res.json()).toEqual({ error: 'too_large' })
  })

  it('503 ai_offline with the local AI', async () => {
    const { receipt } = await routes()
    const res = await receipt(multipart({ image: png(100) }))
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'ai_offline' })
  })

  it('200 with the entry the provider read, passing bytes, type and language', async () => {
    const entry = { amount: 48_200, note: 'Éxito', kind: 'expense', category: 'food', confidence: 0.9 }
    const read = vi.fn().mockResolvedValue(entry)
    useAi({ name: 'bedrock', readReceipt: read })
    const { receipt } = await routes()
    const res = await receipt(multipart({ image: png(16), lang: 'es' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ entry, provider: 'bedrock' })
    const [bytes, type, lang] = read.mock.calls[0]
    expect(bytes).toBeInstanceOf(Uint8Array)
    expect(bytes).toHaveLength(16)
    expect(type).toBe('image/png')
    expect(lang).toBe('es')
  })

  it('422 when the photo is not a receipt, 502 on any other failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useAi({ name: 'bedrock', readReceipt: vi.fn().mockRejectedValue(new Error('not_a_receipt')) })
    let r = await routes()
    let res = await r.receipt(multipart({ image: png(16) }))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ error: 'not_a_receipt' })

    vi.resetModules()
    vi.doUnmock('@/lib/ai')
    useAi({ name: 'bedrock', readReceipt: vi.fn().mockRejectedValue(new Error('boom')) })
    r = await routes()
    res = await r.receipt(multipart({ image: png(16) }))
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'failed' })
  })
})

// ---- categorize ------------------------------------------------------------------------------

describe('POST /api/ai/categorize', () => {
  it('categorizes notes with the local AI, learning from examples', async () => {
    const { categorize } = await routes()
    const res = await categorize(json({ notes: ['uber al centro', 'donde doña rosa', 42, '  '], examples: [{ note: 'doña rosa', category: 'fun' }] }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      categories: [
        { category: 'transport', confidence: 0.9 },
        { category: 'fun', confidence: 0.8 },
      ],
      provider: 'local',
    })
  })

  it('no valid notes → an empty list, without calling the AI', async () => {
    const spy = vi.fn()
    useAi({ name: 'bedrock', categorize: spy })
    const { categorize } = await routes()
    for (const body of ['{bad', {}, { notes: 'uber' }, { notes: [1, null, ' '] }]) {
      const res = await categorize(json(body))
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ categories: [] })
    }
    expect(spy).not.toHaveBeenCalled()
  })

  it('caps notes at 20 of 80 chars', async () => {
    const spy = vi.fn().mockResolvedValue([])
    useAi({ name: 'bedrock', categorize: spy })
    const { categorize } = await routes()
    await categorize(json({ notes: Array.from({ length: 30 }, () => 'n'.repeat(200)) }))
    const [notes] = spy.mock.calls[0] as [string[]]
    expect(notes).toHaveLength(20)
    expect(notes.every((n) => n.length === 80)).toBe(true)
  })

  it('falls back to the local categorizer when the provider throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useAi({ name: 'bedrock', categorize: vi.fn().mockRejectedValue(new Error('down')) })
    const { categorize } = await routes()
    expect(await (await categorize(json({ notes: ['uber'] }))).json()).toEqual({
      categories: [{ category: 'transport', confidence: 0.9 }],
      provider: 'local',
      fallback: true,
    })
  })
})

// ---- health ----------------------------------------------------------------------------------

describe('GET /api/health', () => {
  it('says which AI answers and whether a backend is wired, nothing more', async () => {
    const { health } = await routes()
    expect(await (await health()).json()).toEqual({ ok: true, ai: 'local', backend: false })
  })

  it('reports the backend when it is configured', async () => {
    withBackend()
    const { health } = await routes()
    expect(await (await health()).json()).toEqual({ ok: true, ai: 'local', backend: true })
  })
})
