// The way people really type: accents, slang, typos and prices per unit.
import { MockEmbeddingModelV4, MockLanguageModelV4 } from 'ai/test'
import { describe, expect, it } from 'vitest'

import { BedrockAi } from '@/lib/ai/bedrock'
import { LocalAi } from '@/lib/ai/local'
import { asWritten, eachTotal, parseAmounts } from '@/lib/money'
import { mentionsIncome, soundsLikeIncome, surelyReceived, words } from '@/lib/words'

/** Bedrock's adapter with a model that always answers these entries. */
function modelSays(...entries: { amount: number; note: string; kind?: string; category?: string }[]) {
  const text = JSON.stringify(entries.map((e) => ({ kind: 'expense', category: 'other', confidence: 0.9, ...e })))
  const model = new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: 'text', text }],
      finishReason: { unified: 'stop', raw: 'end_turn' },
      usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
      warnings: [],
    },
  })
  return new BedrockAi({ model, embedder: new MockEmbeddingModelV4({ doEmbed: async ({ values }) => ({ embeddings: values.map(() => [1, 0]), warnings: [] }) }) })
}

describe('words', () => {
  it('sees the end of a word after an accent, where \\b does not', () => {
    expect(/\bgan[eé]\b/i.test('gané 500')).toBe(false)
    const re = words(/\bgan[eé]\b/i)
    expect(re.test('gané 500')).toBe(true)
    expect(re.test('Gané')).toBe(true)
    expect(re.test('ganél')).toBe(false)
    expect(re.test('desgané')).toBe(false)
  })
})

describe('money that came in', () => {
  it.each(['gané 500 mil vendiendo la bici', 'recibí 200 mil de mi mamá', 'vendí el celular en 350 mil', 'me pagó juan los 80 mil', 'me regalaron 100 mil', 'mom sent me 100', 'got paid 900'])('«%s» surely came in', (text) => {
    expect(surelyReceived(text)).toBe(true)
  })
  it.each(['pagué 90 mil de luz', 'le regalé 50 mil a mi hermana', 'me cobraron 20 mil', 'recibí la factura de 90 mil', 'paid 84 for electricity', 'recibo de la luz 95 mil', 'lunch 14'])('«%s» did not', (text) => {
    expect(surelyReceived(text)).toBe(false)
    expect(soundsLikeIncome(text)).toBe(false)
  })
  it('a freelancer can be paid or be a cost, so the word alone only allows an income', () => {
    expect(mentionsIncome('freelance 300')).toBe(true)
    expect(surelyReceived('freelance 300')).toBe(false)
  })
})

describe('amounts as written', () => {
  it('puts back the zeros a model dropped, and only those', () => {
    expect(asWritten([1350], 'ps pagué el arriendo 1.350.000')).toEqual([1_350_000])
    expect(asWritten([85_000], 'tacos 85 pesos')).toEqual([85])
    expect(asWritten([1250, 380], 'uber 12.500 y unas papitas 3.800')).toEqual([12_500, 3800])
    expect(asWritten([12, 12_000], 'uber 12 y almuerzo 12.000')).toEqual([12, 12_000])
    expect(asWritten([60], 'three books at 20')).toEqual([60])
    expect(asWritten([11], 'split dinner w sam, my half was 22')).toEqual([22])
    expect(asWritten([20_000], 'la mitad de 40 mil del taxi')).toEqual([20_000])
    expect(asWritten([20], 'split 40 with sam')).toEqual([20])
  })
  it('multiplies a price per unit', () => {
    expect(eachTotal('2 empanadas a 2500 cada una')?.value).toBe(5000)
    expect(eachTotal('2 coffees at $4 each')?.value).toBe(8)
    expect(eachTotal('3 cervezas a 8 mil c/u')?.value).toBe(24_000)
    expect(eachTotal('uber 12 y empanadas a 2500 cada una')).toBeNull()
    expect(eachTotal('2 coffees 8')).toBeNull()
    expect(asWritten([5], '2 empanadas a 2500 cada una')).toEqual([5000])
  })
  it('reads the slang', () => {
    expect(parseAmounts('25 lks en polas, una luca y 2 palos').map((a) => a.value)).toEqual([25_000, 2_000_000])
  })
})

describe('both engines', () => {
  it('Bedrock: an income the model called an expense, and an expense it called an income', async () => {
    expect(await modelSays({ amount: 500_000, note: 'Venta de la bici' }).parse('gané 500 mil vendiendo la bici', 'es', [])).toMatchObject([{ kind: 'income', category: 'income', amount: 500_000 }])
    expect(await modelSays({ amount: 500_000, note: 'Venta', kind: 'income', category: 'income' }).parse('gané 500 mil vendiendo la bici', 'es', [])).toMatchObject([{ kind: 'income' }])
    expect(await modelSays({ amount: 25, note: 'Donation', kind: 'income', category: 'income' }).parse('donated 25', 'en', [])).toMatchObject([{ kind: 'expense', category: 'giving' }])
  })
  it('Bedrock: the rent keeps its zeros', async () => {
    expect(await modelSays({ amount: 1350, note: 'Arriendo', category: 'home' }).parse('ps pagué el arriendo 1.350.000', 'es', [])).toMatchObject([{ kind: 'expense', category: 'home', amount: 1_350_000 }])
  })
  it('Bedrock: a word the app knows answers when the model says «other»', async () => {
    expect(await modelSays({ amount: 15.99, note: 'Netflix' }).parse('netflix 15.99', 'en', [])).toMatchObject([{ category: 'fun' }])
    expect(await modelSays({ amount: 9, note: 'Something' }).parse('something 9', 'en', [])).toMatchObject([{ category: 'other' }])
  })
  it('the rules', async () => {
    const ai = new LocalAi()
    expect(await ai.parse('gané 500 mil', 'es', [])).toMatchObject([{ kind: 'income', amount: 500_000 }])
    expect(await ai.parse('paid 84 for electricity', 'en', [])).toMatchObject([{ kind: 'expense', category: 'bills', amount: 84 }])
    expect(await ai.parse('2 empanadas a 2500 cada una', 'es', [])).toMatchObject([{ kind: 'expense', category: 'food', amount: 5000 }])
  })
})
