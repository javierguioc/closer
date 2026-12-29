// The Bedrock adapter against mock models (ai/test): no network, no AWS credentials.
import type { LanguageModelV4CallOptions, LanguageModelV4GenerateResult } from '@ai-sdk/provider'
import { MockEmbeddingModelV4, MockLanguageModelV4 } from 'ai/test'
import { describe, expect, it, vi } from 'vitest'

import { BedrockAi } from '@/lib/ai/bedrock'
import type { Snapshot } from '@/lib/ai/port'
import { CATEGORY_PROTOTYPES } from '@/lib/categories'
import type { SpendCategory } from '@/lib/types'

;(globalThis as { AI_SDK_LOG_WARNINGS?: boolean }).AI_SDK_LOG_WARNINGS = false

// ---- mock models -----------------------------------------------------------------------------

function answer(text: string): LanguageModelV4GenerateResult {
  return {
    content: [{ type: 'text', text }],
    finishReason: { unified: 'stop', raw: 'end_turn' },
    usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
      outputTokens: { total: 10, text: 10, reasoning: 0 },
    },
    warnings: [],
  }
}

const llm = (text: string) => new MockLanguageModelV4({ doGenerate: answer(text) })

// A tiny vector space: one axis per category (the prototypes are its unit vectors) plus two free axes.
const PROTO_KEYS = Object.keys(CATEGORY_PROTOTYPES) as SpendCategory[]
const DIM = PROTO_KEYS.length + 2
const FREE_A = PROTO_KEYS.length
const FREE_B = PROTO_KEYS.length + 1

function axis(i: number, weight = 1): number[] {
  const v = new Array<number>(DIM).fill(0)
  v[i] = weight
  return v
}
const add = (a: number[], b: number[]) => a.map((x, i) => x + b[i])
const cat = (c: SpendCategory, weight = 1) => axis(PROTO_KEYS.indexOf(c), weight)

/** An embedder that knows the prototypes and the vectors a test gives it; anything else sits on FREE_B. */
function embedder(known: Record<string, number[]> = {}) {
  const table = new Map<string, number[]>(PROTO_KEYS.map((k) => [CATEGORY_PROTOTYPES[k], cat(k)]))
  for (const [k, v] of Object.entries(known)) table.set(k, v)
  return new MockEmbeddingModelV4({
    maxEmbeddingsPerCall: 512,
    doEmbed: async ({ values }) => ({ embeddings: values.map((v) => table.get(v) ?? axis(FREE_B)), warnings: [] }),
  })
}

function failingEmbedder() {
  return new MockEmbeddingModelV4({
    maxEmbeddingsPerCall: 512,
    doEmbed: async () => {
      throw new Error('embeddings down')
    },
  })
}

/** The text of every system message and every user text part the adapter sent. */
function sent(call: LanguageModelV4CallOptions) {
  const system = call.prompt.filter((m) => m.role === 'system').map((m) => m.content as string).join('\n')
  const user = call.prompt
    .filter((m) => m.role === 'user')
    .flatMap((m) => m.content as { type: string; text?: string }[])
    .filter((p) => p.type === 'text')
    .map((p) => p.text ?? '')
    .join('\n')
  return { system, user }
}

it('builds its Bedrock models from the environment by default, without calling AWS', () => {
  expect(new BedrockAi().name).toBe('bedrock')
})

// ---- parse -----------------------------------------------------------------------------------

describe('BedrockAi.parse', () => {
  it('returns validated entries from an answer with prose around the JSON', async () => {
    const model = llm(
      'Claro, aquí están:\n[{"amount": 25000, "note": "almuerzo", "kind": "expense", "category": "food", "confidence": 0.95},' +
        ' {"amount": -3, "note": "nope"}, {"amount": 12000, "note": "uber", "kind": "expense", "category": "spaceship", "confidence": 0.99}]\n¡Listo!',
    )
    const ai = new BedrockAi({ model, embedder: embedder() })
    const out = await ai.parse('almuerzo 25 mil y uber 12k', 'es', [])
    expect(out).toEqual([
      { amount: 25_000, note: 'almuerzo', kind: 'expense', category: 'food', confidence: 0.95 },
      { amount: 12_000, note: 'uber', kind: 'expense', category: 'transport', confidence: 0.99 },
    ])
  })

  it('keeps an income as income and does not embed it', async () => {
    const emb = embedder()
    const model = llm('[{"amount": 1500000, "note": "freelance", "kind": "income", "category": "food", "confidence": 0.6}]')
    const ai = new BedrockAi({ model, embedder: emb })
    const [pay] = await ai.parse('me pagaron el freelance 1,5 millones', 'es', [])
    expect(pay).toMatchObject({ amount: 1_500_000, kind: 'income', category: 'income' })
    expect(emb.doEmbedCalls).toHaveLength(0)
  })

  it('a low-confidence category is overridden by the user’s own history', async () => {
    const note = 'corrientazo donde rosa'
    const rosa = add(axis(FREE_A), cat('food', 0.1))
    const model = llm(`[{"amount": 14000, "note": "${note}", "kind": "expense", "category": "food", "confidence": 0.4}]`)
    const ai = new BedrockAi({ model, embedder: embedder({ [note]: rosa, 'doña rosa': rosa }) })
    const [e] = await ai.parse(`${note} 14 mil`, 'es', [{ note: 'doña rosa', category: 'fun' }])
    expect(e.category).toBe('fun')
    expect(e.confidence).toBeCloseTo(0.95)
    // The app says where it came from: «Learned from your “doña rosa”».
    expect(e.learnedFrom).toBe('doña rosa')
  })

  it('the user’s correction wins over a sure model (live: «doña rosa» stayed food after the user chose fun)', async () => {
    // Titan v2's real shape: cos(note, memory) ≈ 0.55, cos(note, food) ≈ 0.15.
    const note = 'corrientazo donde doña rosa'
    const model = llm(`[{"amount": 12000, "note": "${note}", "kind": "expense", "category": "food", "confidence": 0.95}]`)
    const ai = new BedrockAi({
      model,
      embedder: embedder({ [note]: add(axis(FREE_A), cat('food', 0.15)), 'almuerzo donde doña rosa': axis(FREE_A) }),
    })
    const [e] = await ai.parse(`${note} 12 mil`, 'es', [{ note: 'almuerzo donde doña rosa', category: 'fun' }])
    expect(e).toMatchObject({ category: 'fun', learnedFrom: 'almuerzo donde doña rosa' })
  })

  it('a confident LLM category is not overridden by a weaker embedding guess', async () => {
    const model = llm('[{"amount": 9000, "note": "tinto", "kind": "expense", "category": "food", "confidence": 0.95}]')
    const ai = new BedrockAi({ model, embedder: embedder({ tinto: cat('transport') }) })
    const [e] = await ai.parse('tinto 9 mil', 'es', [])
    expect(e).toMatchObject({ category: 'food', confidence: 0.95 })
    expect(e.learnedFrom).toBeUndefined()
  })

  it('a confident LLM category is not replaced by a general category (eval: droguería is health)', async () => {
    const model = llm('[{"amount": 35000, "note": "droguería", "kind": "expense", "category": "health", "confidence": 0.8}]')
    const ai = new BedrockAi({ model, embedder: embedder({ droguería: cat('shopping', 0.95) }) })
    const [e] = await ai.parse('droguería 35 mil', 'es', [])
    expect(e).toMatchObject({ category: 'health', confidence: 0.8 })
  })

  it('an unsure LLM category is replaced by a clearer general category', async () => {
    const model = llm('[{"amount": 35000, "note": "cosa", "kind": "expense", "category": "other", "confidence": 0.4}]')
    const ai = new BedrockAi({ model, embedder: embedder({ cosa: cat('shopping', 0.95) }) })
    const [e] = await ai.parse('cosa 35 mil', 'es', [])
    expect(e.category).toBe('shopping')
  })

  it('money given away is never income, whatever the model says (eval: «donated 25»)', async () => {
    const model = llm('[{"amount": 25, "note": "Food bank", "kind": "income", "category": "income", "confidence": 0.7}]')
    const ai = new BedrockAi({ model, embedder: failingEmbedder() })
    const [e] = await ai.parse('donated 25 to the food bank', 'en', [])
    expect(e.kind).toBe('expense')
    const [pay] = await new BedrockAi({ model: llm('[{"amount": 3200, "note": "Salary", "kind": "income", "category": "income", "confidence": 0.9}]'), embedder: failingEmbedder() }).parse('got paid 3200 salary', 'en', [])
    expect(pay.kind).toBe('income')
  })

  it('tells the model that only money words multiply («85 pesos» is 85)', async () => {
    const model = llm('[]')
    await new BedrockAi({ model, embedder: embedder() }).parse('tacos 85 pesos', 'es', [])
    const { system } = sent(model.doGenerateCalls[0])
    expect(system).toContain('"tacos 85 pesos" is 85')
    expect(system).toContain('"mercado" is groceries (food')
    expect(system).toContain('"droguería" is a pharmacy (health)')
  })

  it('without embeddings, the user’s own words still decide; otherwise the LLM’s category stands', async () => {
    const model = llm('[{"amount": 14000, "note": "corrientazo donde doña rosa", "kind": "expense", "category": "food", "confidence": 0.95}]')
    const ai = new BedrockAi({ model, embedder: failingEmbedder() })
    const [kept] = await ai.parse('corrientazo donde doña rosa 14 mil', 'es', [{ note: 'cine', category: 'fun' }, { note: 'uber donde ana', category: 'fun' }])
    expect(kept).toMatchObject({ category: 'food', confidence: 0.95 })
    expect(kept.learnedFrom).toBeUndefined()
    const [learned] = await ai.parse('corrientazo donde doña rosa 14 mil', 'es', [{ note: 'almuerzo donde doña rosa', category: 'fun' }])
    expect(learned).toMatchObject({ category: 'fun', learnedFrom: 'almuerzo donde doña rosa' })
  })

  it('a sure answer with nothing learned to compare spends no embedding calls', async () => {
    const emb = embedder()
    const ai = new BedrockAi({ model: llm('[{"amount": 14, "note": "Lunch", "kind": "expense", "category": "food", "confidence": 0.95}]'), embedder: emb })
    await ai.parse('lunch 14', 'en', [{ note: 'Taxi home', category: 'transport' }])
    expect(emb.doEmbedCalls).toHaveLength(0)
  })

  it('tells the model about «mil» and «millones» and never sends more than 500 chars of user text', async () => {
    const model = llm('[]')
    const ai = new BedrockAi({ model, embedder: embedder() })
    const long = 'a'.repeat(499) + 'b' + 'SECRET-TAIL'.repeat(100)
    expect(await ai.parse(long, 'es', [])).toEqual([])
    expect(model.doGenerateCalls).toHaveLength(1)
    const { system, user } = sent(model.doGenerateCalls[0])
    expect(system).toContain('"mil"')
    expect(system).toMatch(/millón\/millones/)
    expect(system).toContain('"25 mil" = 25000')
    expect(system).toContain('Return ONLY a JSON array')
    expect(user).toContain('Language: es.')
    const input = user.slice(user.indexOf('"""') + 3, user.lastIndexOf('"""'))
    expect(input.length).toBe(500)
    expect(input.endsWith('b')).toBe(true)
    expect(user).not.toContain('SECRET-TAIL')
    expect(model.doGenerateCalls[0].temperature).toBe(0)
  })
})

// ---- categorize ------------------------------------------------------------------------------

describe('BedrockAi.categorize', () => {
  it('returns nothing for no notes without calling the embedder', async () => {
    const emb = embedder()
    const ai = new BedrockAi({ model: llm('[]'), embedder: emb })
    expect(await ai.categorize([], [])).toEqual([])
    expect(emb.doEmbedCalls).toHaveLength(0)
  })

  it('uses the user’s memory when a past note is above 0.82 similarity', async () => {
    const v = add(axis(FREE_A), cat('food', 0.2))
    const ai = new BedrockAi({ model: llm('[]'), embedder: embedder({ 'pizza night': v, 'pizza with friends': v }) })
    const [c] = await ai.categorize(['pizza night'], [{ note: 'pizza with friends', category: 'fun' }])
    expect(c.category).toBe('fun')
    expect(c.confidence).toBeCloseTo(0.97)
  })

  it('falls back to the prototypes when the memory is not close enough', async () => {
    // cos(note, memory) ≈ 0.6 < 0.82; cos(note, transport) ≈ 0.8.
    const note = add(cat('transport', 0.8), axis(FREE_A, 0.6))
    const memory = axis(FREE_A)
    const ai = new BedrockAi({ model: llm('[]'), embedder: embedder({ 'cabify al aeropuerto': note, 'regalo mamá': memory }) })
    const [c] = await ai.categorize(['cabify al aeropuerto'], [{ note: 'regalo mamá', category: 'shopping' }])
    expect(c.category).toBe('transport')
    expect(c.confidence).toBeCloseTo(0.9) // min(0.9, 0.8 + 0.3)
  })

  it('uses the memory below 0.82 when it is clearly closer than every category', async () => {
    // Titan v2's real shape: cos(note, memory) ≈ 0.55, cos(note, food) ≈ 0.15, the rest is noise.
    const note = add(add(cat('food', 0.15), axis(FREE_A, 0.55)), axis(FREE_B, 0.82))
    const memory = axis(FREE_A)
    const ai = new BedrockAi({ model: llm('[]'), embedder: embedder({ 'sancocho donde doña rosa': note, 'bandeja donde doña rosa': memory }) })
    const [c] = await ai.categorize(['sancocho donde doña rosa'], [{ note: 'bandeja donde doña rosa', category: 'fun' }])
    expect(c.category).toBe('fun')
    expect(c.confidence).toBeCloseTo(0.6) // max(0.6, 0.55)
  })

  it('a weak prototype match gets a floor of 0.35 confidence', async () => {
    const note = add(cat('bills', 0.03), axis(FREE_A, 1))
    const ai = new BedrockAi({ model: llm('[]'), embedder: embedder({ 'cosa rara': note }) })
    const [c] = await ai.categorize(['cosa rara'], [])
    expect(c.category).toBe('bills')
    expect(c.confidence).toBeCloseTo(0.35)
  })

  it('the keyword guess breaks a weak prototype tie', async () => {
    // «almuerzo» is a food keyword (0.9); the vector leans weakly (≈0.3) to transport.
    const note = add(cat('transport', 0.3), axis(FREE_A, 0.95))
    const ai = new BedrockAi({ model: llm('[]'), embedder: embedder({ almuerzo: note }) })
    expect(await ai.categorize(['almuerzo'], [])).toEqual([{ category: 'food', confidence: 0.9 }])
  })

  it('a strong prototype beats the keyword', async () => {
    const note = add(cat('transport', 0.9), axis(FREE_A, 0.3))
    const ai = new BedrockAi({ model: llm('[]'), embedder: embedder({ almuerzo: note }) })
    const [c] = await ai.categorize(['almuerzo'], [])
    expect(c.category).toBe('transport')
  })

  it('caches embeddings: a second call only embeds what is new', async () => {
    const emb = embedder()
    const ai = new BedrockAi({ model: llm('[]'), embedder: emb })
    await ai.categorize(['uber'], [])
    const first = emb.doEmbedCalls.flatMap((c) => c.values)
    expect(first).toHaveLength(1 + PROTO_KEYS.length)
    await ai.categorize(['uber', 'taxi'], [])
    expect(emb.doEmbedCalls.slice(1).flatMap((c) => c.values)).toEqual(['taxi'])
  })
})

// ---- readReceipt -----------------------------------------------------------------------------

describe('BedrockAi.readReceipt', () => {
  it('returns the one total entry and sends the image', async () => {
    const model = llm('Total found: [{"amount": 48200, "note": "Éxito", "kind": "expense", "category": "food", "confidence": 0.88}]')
    const ai = new BedrockAi({ model, embedder: failingEmbedder() })
    const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    const entry = await ai.readReceipt(image, 'image/png', 'es')
    expect(entry).toEqual({ amount: 48_200, note: 'Éxito', kind: 'expense', category: 'food', confidence: 0.88 })
    const call = model.doGenerateCalls[0]
    const parts = call.prompt.filter((m) => m.role === 'user').flatMap((m) => m.content as { type: string; mediaType?: string }[])
    expect(parts.some((p) => p.type === 'file' && p.mediaType === 'image/png')).toBe(true)
    const { system, user } = sent(call)
    expect(system).toContain('TOTAL paid')
    expect(user).toContain('Language for the note: es.')
  })

  it('throws not_a_receipt on an empty array', async () => {
    const ai = new BedrockAi({ model: llm('[]'), embedder: failingEmbedder() })
    await expect(ai.readReceipt(new Uint8Array([1, 2, 3]), 'image/jpeg', 'en')).rejects.toThrow('not_a_receipt')
  })
})

// ---- agent -----------------------------------------------------------------------------------

describe('BedrockAi.agent', () => {
  const snapshot: Snapshot = {
    lang: 'es',
    goalTitle: 'Mi casa',
    currency: 'COP',
    target: 200_000_000,
    saved: 46_800_000,
    ratio: 0.234,
    allowance: 60_000,
    spentToday: 18_000,
    streak: 6,
    etaDate: '2029-03-01',
    topCategories: [{ category: 'food', amount: 820_000 }],
    bigExpenses: [{ note: 'arriendo', amount: 1_500_000 }],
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

  it('passes the snapshot and history, reads the JSON reply and keeps only valid actions', async () => {
    const model = llm(
      'Claro: {"answer": "Muevo 200 mil a tu ahorro.", "actions": [{"type":"transfer","fromAccountId":"a1","toAccountId":"a2","amount":200000,"note":"Ahorro"}, {"type":"transfer","fromAccountId":"a1","toAccountId":"stranger","amount":5,"note":"x"}, {"type":"delete_everything"}]}',
    )
    const ai = new BedrockAi({ model, embedder: failingEmbedder() })
    const reply = await ai.agent('mueve 200 mil a ahorros ' + 'x'.repeat(1000), snapshot, [{ role: 'user', text: 'hola' }])
    expect(reply).toEqual({
      answer: 'Muevo 200 mil a tu ahorro.',
      actions: [{ type: 'transfer', fromAccountId: 'a1', toAccountId: 'a2', amount: 200_000, note: 'Ahorro' }],
    })
    const { system, user } = sent(model.doGenerateCalls[0])
    // The app's figures, and the sums people ask for most already worked out.
    expect(user).toContain(JSON.stringify(snapshot).slice(0, -1))
    expect(user).toContain('"leftToSpendToday":42000,"stillToSave":153200000,"arrival":"1 de marzo de 2029"')
    expect(user).toContain('"text":"hola"')
    expect(system).toContain('in Spanish')
    expect(system).toMatch(/never invent amounts/)
    expect(system).toMatch(/not financial advice/)
    const message = user.slice(user.indexOf('User: """') + 9, user.lastIndexOf('"""'))
    expect(message.length).toBe(400)
  })

  it('keeps plain prose as the answer, in English for an English snapshot', async () => {
    const model = llm('Keep going.')
    const ai = new BedrockAi({ model, embedder: failingEmbedder() })
    expect(await ai.agent('?', { ...snapshot, lang: 'en' }, [])).toEqual({ answer: 'Keep going.', actions: [] })
    expect(sent(model.doGenerateCalls[0]).system).toContain('in English')
  })

  it('an answer that asks to confirm always comes with its proposal: the rules’ own when the model’s went missing', async () => {
    const en = { ...snapshot, lang: 'en' as const }
    const model = llm('{"answer":"Let\'s do that now. Once confirmed, $200 will be transferred.","actions":[]}')
    const ai = new BedrockAi({ model, embedder: failingEmbedder() })
    const move = await ai.agent('Move 200 from checking to savings', en, [])
    expect(move.actions).toMatchObject([{ type: 'transfer', fromAccountId: 'a1', toAccountId: 'a2', amount: 200 }])
    expect(move.answer).toContain('Checking')
    // Nothing the rules can propose either: the request to confirm goes, the rest stays.
    const vague = new BedrockAi({ model: llm('{"answer":"Your savings are growing. Would you like to confirm?","actions":[]}'), embedder: failingEmbedder() })
    expect(await vague.agent('hello there', en, [])).toEqual({ answer: 'Your savings are growing.', actions: [] })
  })

  it('stops waiting for a model that never answers, so the rules can', async () => {
    const limits: number[] = []
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      limits.push(ms)
      return AbortSignal.abort(new DOMException('too slow', 'TimeoutError'))
    })
    const silent = new MockLanguageModelV4({
      doGenerate: ({ abortSignal }) => new Promise((_, reject) => (abortSignal?.aborted ? reject(abortSignal.reason) : abortSignal?.addEventListener('abort', () => reject(abortSignal.reason)))),
    })
    const ai = new BedrockAi({ model: silent, embedder: failingEmbedder() })
    await expect(ai.agent('hi', snapshot, [])).rejects.toThrow('too slow')
    await expect(ai.parse('lunch 14', 'en', [])).rejects.toThrow('too slow')
    timeout.mockRestore()
    expect(limits).toEqual([12_000, 12_000])
  })

  it('no made-up amount sits beside a proposal (seen live: «you’ve earned $240.92 from your Bitcoin»)', async () => {
    const answer = "You've earned $240.92 from your savings. This sets Savings to $5,240. Your checking has $1,200."
    const model = llm(JSON.stringify({ answer, actions: [{ type: 'update_balance', accountId: 'a2', balance: 5240 }] }))
    const ai = new BedrockAi({ model, embedder: failingEmbedder() })
    const reply = await ai.agent('My savings are worth 5,240 now', { ...snapshot, lang: 'en' }, [])
    expect(reply.answer).toBe('This sets Savings to $5,240. Your checking has $1,200.')
    expect(reply.actions).toHaveLength(1)
  })

  it('throws on an empty answer, so the route falls back to the rules', async () => {
    const ai = new BedrockAi({ model: llm('   '), embedder: failingEmbedder() })
    await expect(ai.agent('?', snapshot, [])).rejects.toThrow('empty_answer')
  })
})
