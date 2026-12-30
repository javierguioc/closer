// UC-46: an opinion is anonymous, capped, and only the screen that gave it can change it.
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { cleanWords, MOST_WORDS } from '@/lib/opinion'

type Row = Record<string, unknown> & { id: string }
const state = vi.hoisted(() => ({ rows: [] as Row[], used: new Map<string, number>(), down: false, user: null as { id: string } | null, asked: [] as string[] }))

vi.mock('@aws-amplifygen3/backend-client-js', () => ({
  createClient: () => ({
    rpc: async (_: string, a: { p_caller: string; p_cap: number }) => {
      const used = (state.used.get(a.p_caller) ?? 0) + 1
      state.used.set(a.p_caller, used)
      return { data: used <= a.p_cap, error: null }
    },
    from: () => {
      const tests: ((r: Row) => boolean)[] = []
      let act: () => Row[] = () => []
      const chain = {
        insert: (row: object) => ((act = () => [(state.rows.push({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }), state.rows.at(-1)!)]), chain),
        update: (change: object) => ((act = () => state.rows.filter((r) => tests.every((t) => t(r))).map((r) => Object.assign(r, change))), chain),
        delete: () => ((act = () => ((state.rows = state.rows.filter((r) => !tests.every((t) => t(r)))), [])), chain),
        eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), chain),
        neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), chain),
        gte: (k: string, v: string) => (tests.push((r) => String(r[k]) >= v), chain),
        select: () => chain,
        then: (done: (r: unknown) => void) => done(state.down ? { data: null, error: { code: '57P01', message: 'private' } } : { data: act(), error: null }),
      }
      return chain
    },
  }),
}))
vi.mock('next/headers', () => ({ cookies: async () => ({}), headers: async () => new Headers({ 'cloudfront-viewer-address': '203.0.113.7:4000' }) }))
vi.mock('@aws-amplifygen3/auth-js/server', () => ({ createServerAuth: () => ({ getUser: async () => ({ data: state.user ? { user: state.user } : null, error: null }) }) }))

const send = async (body: unknown, headers: Record<string, string> = { 'x-closer-demo': '1' }) => {
  const { POST } = await import('@/app/api/opinion/route')
  const res = await POST(new Request('http://localhost/api/opinion', { method: 'POST', headers, body: JSON.stringify(body) }))
  return { status: res.status, body: (await res.json()) as { id: string; error?: string } }
}

beforeEach(() => {
  Object.assign(state, { rows: [], down: false, user: null })
  state.used.clear()
  vi.stubEnv('AMPLIFY_BACKEND_URL', 'https://backend.test')
  vi.stubEnv('AMPLIFY_BACKEND_PUBLISHABLE_KEY', 'pk')
  vi.stubEnv('CLOSER_OWNER_KEY', 'the-owner-key-of-the-tests-1234567890')
})

describe('an opinion', () => {
  it('keeps the answer and nothing about who gave it', async () => {
    const { status } = await send({ helps: 'yes', lang: 'es', name: 'Ana', words: 'ignored with the first tap' })
    expect(status).toBe(201)
    expect(Object.keys(state.rows[0]).sort()).toEqual(['created_at', 'helps', 'id', 'lang', 'place'])
    expect(state.rows[0]).toMatchObject({ helps: 'yes', lang: 'es', place: 'demo' })
    expect(JSON.stringify([...state.used.keys(), ...state.rows])).not.toContain('203.0.113.7')
  })

  it('lets the same screen change it and add words, for an hour', async () => {
    const { id } = (await send({ helps: 'no' })).body
    expect((await send({ id, helps: 'maybe', words: ' faster\nplease ' })).status).toBe(200)
    expect(state.rows[0]).toMatchObject({ helps: 'maybe', words: 'faster please' })
    state.rows[0].created_at = new Date(Date.now() - 2 * 3_600_000).toISOString()
    expect((await send({ id, helps: 'yes' })).status).toBe(404)
    expect((await send({ id: crypto.randomUUID(), helps: 'yes' })).status).toBe(404)
    expect(state.rows[0].helps).toBe('maybe')
  })

  it('refuses what is not an answer', async () => {
    for (const body of [{}, { helps: 'love' }, { words: 'hi' }, { id: 'all', helps: 'yes' }, { id: crypto.randomUUID() }, { id: null, helps: 'yes' }]) expect((await send(body)).status).toBe(400)
    expect(state.rows).toEqual([])
  })

  it('knows an account by its session, not by what the page says', async () => {
    expect((await send({ helps: 'yes', place: 'account' }, {})).status).toBe(401)
    state.user = { id: 'ana' }
    await send({ helps: 'yes' }, {})
    expect(state.rows.map((r) => r.place)).toEqual(['account'])
    expect(JSON.stringify(state.rows)).not.toContain('ana')
  })

  it('files our own live checks apart, and keeps only the last', async () => {
    await send({ helps: 'yes' })
    for (let i = 0; i < 2; i++) await send({ helps: 'maybe' }, { 'x-closer-demo': '1', 'x-closer-owner': 'the-owner-key-of-the-tests-1234567890' })
    expect(state.rows.map((r) => r.place)).toEqual(['demo', 'check'])
  })

  it('stops one visitor at twenty a day', async () => {
    const got = []
    for (let i = 0; i < 21; i++) got.push((await send({ helps: 'yes' })).status)
    expect(got.filter((s) => s === 201)).toHaveLength(20)
    expect(got.at(-1)).toBe(429)
  })

  it('says it was not saved when the database is down, and logs no words', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.down = true
    expect(await send({ helps: 'yes' })).toMatchObject({ status: 503, body: { error: 'not_saved' } })
    expect(log.mock.calls.flat().join()).toBe('{"event":"opinion","error":"opinions_57p01"}')
    log.mockRestore()
  })
})

describe('the words', () => {
  it('lose emails and long numbers, and keep amounts', () => {
    expect(cleanWords('write me: ana.p@mail.co or +57 300 123 4567')).toBe('write me: […] or […]')
    expect(cleanWords('I log 1200000 or 25.000.000 a month, card 4111 1111 1111 1111')).toBe('I log 1200000 or 25.000.000 a month, card […]')
  })
  it('are one short line with nothing hidden in it', () => {
    expect(cleanWords('a\u0000b\u001b[31m\u200b c\n\n d')).toBe('a b [31m c d')
    expect([...cleanWords('😀'.repeat(900))!]).toHaveLength(MOST_WORDS)
    for (const empty of ['  \n', '', null, 7]) expect(cleanWords(empty)).toBeNull()
  })
})
