// What the server writes down about each AI call, and the sums made from it.
import { MockEmbeddingModelV4, MockLanguageModelV4 } from 'ai/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BedrockAi } from '@/lib/ai/bedrock'
import { metered, spend, type Spend } from '@/lib/ai/meter'
import type { AiPort } from '@/lib/ai/port'
import { dollars } from '@/lib/ai/prices'
import type { AiCall } from '@/lib/server/watch'
import { HABIT, pace, percentile, perPerson, readCall, summary } from '../scripts/usage-math.mjs'

vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => [] }),
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.77' }),
}))

describe('the price of a call', () => {
  it('adds up tokens in, tokens out and embeddings, whatever the region prefix', () => {
    expect(dollars([{ model: 'us.amazon.nova-lite-v1:0', in: 2_500, out: 200 }])).toBeCloseTo(0.000198, 9)
    expect(dollars([{ model: 'amazon.nova-lite-v1:0', in: 1_000_000, out: 0 }, { model: 'amazon.titan-embed-text-v2:0', in: 1_000_000, out: 0 }])).toBeCloseTo(0.08, 9)
  })
  it('is nothing with no call, and unknown (never a guess) for a model without a price', () => {
    expect(dollars([])).toBe(0)
    expect(dollars([{ model: 'us.amazon.nova-lite-v1:0', in: 1, out: 1 }, { model: 'some.other-model', in: 1, out: 1 }])).toBeNull()
  })
})

describe('the meter', () => {
  it('keeps two requests at the same time apart, and outside a request does nothing', async () => {
    const [a, b]: Spend[][] = [[], []]
    const work = (tokens: number) => async () => {
      await new Promise((r) => setTimeout(r, 5))
      spend({ modelId: 'm' }, tokens)
    }
    await Promise.all([metered(a, work(1)), metered(b, work(2))])
    spend('m', 9)
    expect(a).toEqual([{ model: 'm', in: 1, out: 0 }])
    expect(b).toEqual([{ model: 'm', in: 2, out: 0 }])
  })

  it('the adapter says what the model and the embeddings used', async () => {
    const model = new MockLanguageModelV4({
      modelId: 'us.amazon.nova-lite-v1:0',
      doGenerate: {
        content: [{ type: 'text', text: '[{"amount":14,"note":"Rosa lunch","kind":"expense","category":"food","confidence":0.4}]' }],
        finishReason: { unified: 'stop', raw: undefined },
        usage: { inputTokens: { total: 900, noCache: 900, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 40, text: 40, reasoning: 0 } },
        warnings: [],
      },
    })
    const embedder = new MockEmbeddingModelV4({
      modelId: 'amazon.titan-embed-text-v2:0',
      doEmbed: async ({ values }) => ({ embeddings: values.map(() => [1, 0]), usage: { tokens: 7 }, warnings: [] }),
    })
    const bill: Spend[] = []
    await metered(bill, () => new BedrockAi({ model, embedder }).parse('lunch 14', 'en', []))
    expect(bill[0]).toEqual({ model: 'us.amazon.nova-lite-v1:0', in: 900, out: 40 })
    expect(bill[1].model).toBe('amazon.titan-embed-text-v2:0')
    expect(bill[1].in).toBeGreaterThan(0)
  })
})

describe('the line of each AI call', () => {
  const lines: { level: string; text: string }[] = []

  beforeEach(() => {
    vi.resetModules()
    lines.length = 0
    vi.stubEnv('AMPLIFY_BACKEND_URL', '')
    for (const level of ['log', 'error', 'warn'] as const) vi.spyOn(console, level).mockImplementation((text) => void lines.push({ level, text: String(text) }))
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.doUnmock('@/lib/ai')
    vi.restoreAllMocks()
  })

  const ask = async (parse: AiPort['parse'], text = 'dinner with Secret Person 4321') => {
    vi.doMock('@/lib/ai', async (original) => ({ ...(await original<typeof import('@/lib/ai')>()), getAi: () => ({ name: 'bedrock', parse }) }))
    const { POST } = await import('@/app/api/ai/parse/route')
    const res = await POST(new Request('http://localhost/api/ai/parse', { method: 'POST', headers: { 'x-closer-demo': '1' }, body: JSON.stringify({ text }) }))
    expect(lines).toHaveLength(1)
    return { res, level: lines[0].level, text: lines[0].text, call: JSON.parse(lines[0].text) as AiCall }
  }

  it('says who answered, how long it took and what it cost', async () => {
    const { call, level } = await ask(async () => {
      // The route's own copy of the meter: the modules were reset before this test.
      ;(await import('@/lib/ai/meter')).spend('us.amazon.nova-lite-v1:0', 1_000, 50)
      return [{ amount: 4321, note: 'Dinner', kind: 'expense', category: 'food', confidence: 1 }]
    })
    expect(level).toBe('log')
    expect(call).toMatchObject({ event: 'ai_call', route: 'parse', who: 'demo', status: 200, by: 'model', tokensIn: 1_000, tokensOut: 50, usd: 0.000072 })
    expect(call.ms).toBeGreaterThanOrEqual(0)
  })

  it('never carries what the person wrote, their amounts or their address, not even from an error', async () => {
    const { text, call, level } = await ask(async (said) => {
      throw new Error(`the model choked on ${said}`)
    })
    expect(level).toBe('error')
    expect(call).toMatchObject({ status: 200, by: 'rules', why: 'Error' })
    for (const secret of ['Secret', 'dinner', '4321', '203.0.113.77']) expect(text).not.toContain(secret)
    expect(Object.keys(call).sort()).toEqual(['by', 'event', 'ms', 'route', 'status', 'tokensIn', 'tokensOut', 'usd', 'who', 'why'])
  })

  it('tells a throttled model from a forbidden one, through the SDK’s retries', async () => {
    const { codeOf } = await import('@/lib/server/watch')
    const throttled = Object.assign(new Error('Too many requests for lunch 14'), { name: 'AI_APICallError', statusCode: 429 })
    expect(codeOf(throttled)).toBe('AI_APICallError_429')
    expect(codeOf(Object.assign(new Error('Failed after 3 attempts'), { name: 'AI_RetryError', lastError: throttled }))).toBe('AI_APICallError_429')
    expect(codeOf(new Error('empty_answer'))).toBe('empty_answer')
    expect(codeOf('lunch 14')).toBe('unknown')
  })

  it('a refused visitor is written down as refused, and is not an error', async () => {
    vi.stubEnv('AI_DEMO_DAILY', '0')
    const { res, call, level } = await ask(async () => [])
    expect(res.status).toBe(429)
    expect(level).toBe('log')
    expect(call).toMatchObject({ status: 429, by: 'none', why: 'too_many', usd: 0 })
  })
})

describe('the report', () => {
  const call = (over: Partial<AiCall> = {}): AiCall => ({ event: 'ai_call', route: 'agent', who: 'user', status: 200, by: 'model', ms: 1_000, tokensIn: 2_000, tokensOut: 100, usd: 0.000144, ...over })

  it('finds the call alone, inside the host’s message, as text or as an object, and ignores the rest', () => {
    const line = JSON.stringify(call())
    for (const raw of [line, JSON.stringify({ level: 'INFO', message: line }), JSON.stringify({ level: 'INFO', message: call() })]) expect(readCall(raw)).toEqual(call())
    for (const raw of ['[nextjs] Starting server', '{"message":"hi"}', '{"event":"reminders"}', 'null', '']) expect(readCall(raw)).toBeNull()
  })

  it('takes the percentile by nearest rank', () => {
    const ms = Array.from({ length: 20 }, (_, i) => i + 1)
    expect(percentile(ms, 0.5)).toBe(10)
    expect(percentile(ms, 0.95)).toBe(19)
    expect(percentile([7], 0.95)).toBe(7)
    expect(percentile([], 0.5)).toBeNull()
  })

  it('averages the cost over the calls that reached a model, and the wait over the ones let in', () => {
    const s = summary([call({ usd: 0.0002, ms: 100 }), call({ usd: 0.0004, ms: 300 }), call({ by: 'app', usd: 0, ms: 5 }), call({ by: 'none', status: 429, usd: 0, ms: 1, why: 'too_many' }), call({ usd: null })])
    expect(s.routes.agent).toMatchObject({ calls: 5, model: 3, app: 1, rules: 0, refused: 1, failed: 0, p50: 100 })
    expect(s.routes.agent.usd).toBeCloseTo(0.0003, 9)
    expect(s).toMatchObject({ calls: 5, unpriced: 1, why: { too_many: 1 } })
  })

  it('says where the month ends at this pace', () => {
    expect(pace(5, new Date('2026-12-16T12:00:00Z'))).toBeCloseTo(10, 6)
    expect(pace(0, new Date('2026-12-16T12:00:00Z'))).toBe(0)
  })
  it('prices a person only when every habit has been measured', () => {
    const { routes } = summary([call({ usd: 0.0002 }), call({ route: 'parse', usd: 0.0001 }), call({ route: 'receipt', usd: 0.0003 }), call({ route: 'idea', usd: 0.0004 })])
    expect(perPerson(routes)).toBeCloseTo(0.0002 * HABIT.agent + 0.0001 * HABIT.parse + 0.0003 * HABIT.receipt + 0.0004 * HABIT.idea, 9)
    expect(perPerson(summary([call()]).routes)).toBeNull()
  })
})
