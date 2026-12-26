import { describe, expect, it } from 'vitest'

import { readEntries } from '@/lib/ai/bedrock'
import { LocalAi } from '@/lib/ai/local'
import { guessCategory } from '@/lib/categories'
import { addDays, daysBetween } from '@/lib/dates'
import { demoData, demoHeadline, demoWhatIf } from '@/lib/demo'
import { forecast, shortcut } from '@/lib/forecast'
import { formatMoney, formatPercent, parseAmounts, readAmount } from '@/lib/money'
import { dailyAllowance, impact, progress, streak } from '@/lib/progress'
import type { Entry, Goal } from '@/lib/types'

const goal: Goal = {
  id: 'g',
  kind: 'home',
  title: 'Home',
  target: 10_000,
  currency: 'USD',
  startingAmount: 1_000,
  monthlyIncome: 3_000, // 100 a day
  savingsRate: 0.3, // allowance 70 a day
  startDate: '2026-12-01',
  pledgeRate: 0.02,
  cause: 'School meals',
}

const spend = (date: string, amount: number, note = 'lunch'): Entry => ({
  id: `${date}-${amount}`,
  date,
  kind: 'expense',
  amount,
  category: 'food',
  note,
  source: 'manual',
})

describe('amounts in words (ported from Jarvis)', () => {
  it.each([
    ['almuerzo 25 mil', 25_000],
    ['uber 12k', 12_000],
    ['arriendo 1,5 millones', 1_500_000],
    ['mercado $ 8.105.000', 8_105_000],
    ['café 4500', 4_500],
    ['lunch 12.50', 12.5],
    ['3 lucas el tinto', 3_000],
  ])('%s → %d', (text, value) => {
    expect(parseAmounts(text)[0]?.value).toBe(value)
  })

  it('finds every amount in a sentence', () => {
    expect(parseAmounts('almuerzo 25 mil y uber 12k').map((a) => a.value)).toEqual([25_000, 12_000])
  })

  it('keeps the cents of an amount written the American way', () => {
    expect(parseAmounts('rent 1,250.50 and gym 30').map((a) => a.value)).toEqual([1_250.5, 30])
  })

  it.each([
    ['2,500', 2_500],
    ['2.500', 2_500],
    ['1,250.50', 1_250.5],
    ['1.250,50', 1_250.5],
    ['90.000.000', 90_000_000],
    ['1,234,567.89', 1_234_567.89],
    ['1250.5', 1_250.5],
    ['9,5', 9.5],
    ['0.125', 0.13],
    ['$ 750.000', 750_000],
    ['25 mil', 25_000],
    ['12k', 12_000],
    ['1,5 millones', 1_500_000],
    ['1500 USD', 1_500],
    ['-40', -40],
    ['1,250.', 1_250], // halfway through typing «1,250.50»
    ['', 0],
  ])('an amount box reads «%s» as %d', (typed, value) => {
    expect(readAmount(typed)).toBe(value)
  })

  it('an amount box refuses what is not an amount', () => {
    for (const typed of ['abc', '12 apples', '1-2', '.']) expect(readAmount(typed)).toBeNaN()
  })

  it('formats in both languages', () => {
    expect(formatMoney(8_105_000, 'COP', 'es')).toMatch(/8\.105\.000/)
    expect(formatMoney(8_105_000, 'USD', 'en')).toBe('$8,105,000')
    expect(formatMoney(1_250_000, 'USD', 'en', true)).toBe('$1.3M')
    expect(formatMoney(9.5, 'USD', 'en')).toBe('$9.50')
    expect(formatMoney(1_234.56, 'USD', 'en')).toBe('$1,235')
    expect(formatMoney(9.5, 'COP', 'es')).not.toMatch(/,50/)
    // Decimals follow the language everywhere, compact amounts and percentages too.
    expect(formatMoney(8_105_000, 'USD', 'es', true)).toBe('$\u00a08,1M')
    expect(formatMoney(8_105_000, 'USD', 'en', true)).toBe('$8.1M')
    expect([formatPercent(0.31, 'en'), formatPercent(0.31, 'es')]).toEqual(['31.0%', '31,0\u00a0%'])
  })
})

describe('progress, streak and impact', () => {
  it('a day adds a 30th of the income minus what was spent', () => {
    const p = progress(goal, [spend('2026-12-03', 40)], '2026-12-03')
    expect(p.saved).toBe(1_000 + 300 - 40)
    expect(p.today).toBe(60)
    expect(p.leftToday).toBe(30)
    expect(dailyAllowance(goal)).toBe(70)
  })

  it('a streak counts logged days within the allowance; an empty today does not break it', () => {
    const entries = [spend('2026-12-01', 20), spend('2026-12-02', 30), spend('2026-12-03', 50)]
    expect(streak(goal, entries, [], '2026-12-04')).toMatchObject({ current: 3, todayCounts: false })
    expect(streak(goal, [...entries, spend('2026-12-04', 90)], [], '2026-12-04').current).toBe(3) // over today: not yet
    expect(streak(goal, entries, [{ date: '2026-12-04' }], '2026-12-04')).toMatchObject({ current: 4, todayCounts: true })
  })

  const day = (d: number) => `2026-12-${String(d).padStart(2, '0')}`
  const onDays = (...days: number[]) => days.map((d) => spend(day(d), 20))

  it('one missed day a week is forgiven: it does not add, and the streak goes on', () => {
    // Unlogged on the 4th; over the allowance on the 11th, a week later.
    const entries = [...onDays(1, 2, 3, 5, 6, 7, 8, 9, 10, 12), spend(day(11), 200)]
    expect(streak(goal, entries.slice(0, 4), [], day(5))).toEqual({ current: 4, best: 4, todayCounts: true, forgiven: day(4), spare: false })
    expect(streak(goal, entries, [], day(12))).toEqual({ current: 10, best: 10, todayCounts: true, forgiven: day(11), spare: false })
  })

  it('a second missed day within the week ends it, and the next one starts with a free day', () => {
    const entries = onDays(1, 2, 3, 5, 6, 8, 9)
    expect(streak(goal, entries, [], day(9))).toEqual({ current: 2, best: 5, todayCounts: true, forgiven: null, spare: true })
    expect(streak(goal, onDays(1, 2, 5), [], day(5))).toMatchObject({ current: 1, best: 2 }) // two days away in a row
  })

  it('the free day comes back seven days after it was used, and today never uses it up', () => {
    const entries = onDays(1, 2, 4, 5, 6, 7, 8, 9)
    expect(streak(goal, entries, [], day(9))).toMatchObject({ forgiven: day(3), spare: false })
    expect(streak(goal, entries, [], day(10))).toMatchObject({ current: 8, forgiven: day(3), spare: true, todayCounts: false })
    expect(streak(goal, [...entries, spend(day(10), 200)], [], day(10))).toMatchObject({ current: 8, spare: true })
  })

  it('nothing is forgiven before the first good day', () => {
    expect(streak(goal, onDays(4), [], day(4))).toEqual({ current: 1, best: 1, todayCounts: true, forgiven: null, spare: false })
    expect(streak(goal, [], [], day(4))).toEqual({ current: 0, best: 0, todayCounts: false, forgiven: null, spare: false })
  })

  it('the give-back grows with each 10% reached', () => {
    expect(impact(goal, 2_500)).toEqual({ promised: 2 * 1_000 * 0.02, reached: 2, next: 30 })
    expect(impact(goal, 900).reached).toBe(0)
  })
})

describe('forecast (the ML of the arrival date)', () => {
  const steady = Array.from({ length: 40 }, (_, i) => ({ day: addDays('2026-11-01', i), net: 50 + (i % 3) * 5 }))

  it('steady saving gives a date, a band around it and high confidence', () => {
    const f = forecast(steady, 5_000, '2026-12-10')
    expect(f.kind).toBe('eta')
    if (f.kind !== 'eta') return
    expect(f.days).toBeGreaterThan(85)
    expect(f.days).toBeLessThan(100)
    expect(f.early <= f.date && f.date <= f.late).toBe(true)
    expect(f.confidence).toBeGreaterThan(0.5)
  })

  it('one day of history gives a wide band and calls itself early', () => {
    const f = forecast([{ day: '2026-12-14', net: 100 }], 10_000, '2026-12-14')
    expect(f.kind).toBe('eta')
    if (f.kind !== 'eta') return
    expect(f.sample).toBe(1)
    expect(f.early < f.date && f.date < f.late).toBe(true)
    expect(f.confidence).toBeLessThan(0.2)
  })

  it('losing money gives no date', () => {
    expect(forecast([{ day: '2026-12-01', net: -10 }], 5_000, '2026-12-01').kind).toBe('not-yet')
  })

  it('recent days weigh more than old ones', () => {
    const turned = [...steady.map((d) => ({ ...d, net: -20 })), ...steady.slice(0, 20).map((d, i) => ({ day: addDays('2026-12-11', i), net: 100 }))]
    const f = forecast(turned, 5_000, '2026-12-31')
    expect(f.kind).toBe('eta')
  })

  it('a shortcut brings the date closer', () => {
    const s = shortcut(steady, 5_000, '2026-12-10', 10)
    expect(s.daysSaved).toBeGreaterThan(5)
  })

  it('counts days across months', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })
})

describe('the AI port, offline adapter', () => {
  const ai = new LocalAi()

  it('splits a sentence into entries with categories', async () => {
    const out = await ai.parse('almuerzo 25 mil y uber 12k', 'es', [])
    expect(out.map((e) => [e.amount, e.category, e.kind])).toEqual([
      [25_000, 'food', 'expense'],
      [12_000, 'transport', 'expense'],
    ])
  })

  it('knows income and keeps decimals', async () => {
    const [pay] = await ai.parse('me pagaron el freelance 1,5 millones', 'es', [])
    expect(pay).toMatchObject({ amount: 1_500_000, kind: 'income', category: 'income' })
    expect(pay.note).toBe('me pagaron el freelance')
    const [coffee] = await ai.parse('café en el centro 4500 pesos', 'es', [])
    expect(coffee.note).toBe('café el centro')
  })

  it('learns from the user’s own past choices', async () => {
    const [e] = await ai.parse('corrientazo donde doña rosa 14 mil', 'es', [{ note: 'doña rosa', category: 'fun' }])
    expect(e.category).toBe('fun')
    expect(e.learnedFrom).toBe('doña rosa')
    const [plain] = await ai.parse('uber 12 mil', 'es', [{ note: 'doña rosa', category: 'fun' }])
    expect(plain.learnedFrom).toBeUndefined()
    // Agreeing with the general rules taught nothing: no «learned from».
    const [same] = await ai.parse('uber al centro 12 mil', 'es', [{ note: 'uber casa', category: 'transport' }])
    expect(same).toMatchObject({ category: 'transport' })
    expect(same.learnedFrom).toBeUndefined()
  })

  it('never pretends to read a receipt', async () => {
    await expect(ai.readReceipt()).rejects.toThrow(/Bedrock/)
  })

  it('coaches only with the snapshot’s numbers', async () => {
    const { answer: text, actions } = await ai.agent('How do I get there faster?', {
      lang: 'en', goalTitle: 'Home', currency: 'USD', target: 10_000, saved: 2_500, ratio: 0.25,
      allowance: 70, spentToday: 10, streak: 4, etaDate: '2027-06-01',
      topCategories: [{ category: 'food', amount: 420 }], bigExpenses: [],
      today: '2026-12-14', monthlyIncome: 3_000, monthlySpend: 1_800, accounts: [],
      netWorth: { assets: 0, debts: 0, net: 0, liquid: 0, invested: 0, crypto: 0, cryptoShare: 0 }, tags: [],
    }, [])
    expect(actions).toEqual([])
    expect(text).toContain('$60 left to spend today')
    expect(text).toContain('25.0%')
    expect(text).toContain('June 1, 2027')
    expect(text).toContain('food: $420')
    expect(text).toContain('Streak: 4 days')
  })

  it('keyword guesses cover Spanish slang', () => {
    expect(guessCategory('domicilio de rappi').category).toBe('food')
    expect(guessCategory('transmilenio').category).toBe('transport')
  })
})

describe('reading Bedrock’s answer defensively', () => {
  it('takes the JSON array out of prose and validates each item', () => {
    const out = readEntries('Sure! [{"amount": 25000, "note": "almuerzo", "kind": "expense", "category": "food", "confidence": 0.9}, {"amount": "x"}, {"amount": 9, "category": "rocket"}]')
    expect(out).toEqual([
      { amount: 25_000, note: 'almuerzo', kind: 'expense', category: 'food', confidence: 0.9 },
      { amount: 9, note: 'Expense', kind: 'expense', category: 'other', confidence: 0.7 },
    ])
    // A note names what was bought: a filler word the model adds is dropped.
    expect(readEntries('[{"amount": 14, "note": "lunch cost", "kind": "expense", "category": "food"}]')[0].note).toBe('lunch')
  })

  it('returns nothing for nonsense', () => {
    expect(readEntries('no json here')).toEqual([])
  })
})

describe('the demo', () => {
  it('is the same every time and looks alive', () => {
    const a = demoData('2026-12-14')
    const b = demoData('2026-12-14')
    expect(a).toEqual(b)
    const p = progress(a.goal, a.entries, '2026-12-14')
    expect(p.ratio).toBeGreaterThan(0.25)
    expect(p.ratio).toBeLessThan(0.5)
    expect(streak(a.goal, a.entries, a.quiet, '2026-12-14').best).toBeGreaterThan(3)
    // The same figures on any day, so the landing, the live demo and the video agree.
    expect(demoHeadline('2026-12-14')).toEqual(demoHeadline('2027-01-15'))
  })

  it('answers the landing’s «what if» with the engine the app uses', () => {
    const whatIf = demoWhatIf('2026-12-14')
    expect(whatIf(0).daysEarlier).toBe(0)
    expect(whatIf(15).daysEarlier).toBe(92) // the figure the article and the README give
    expect(whatIf(40).daysEarlier).toBeGreaterThan(whatIf(15).daysEarlier)
    expect(whatIf(15).date! < whatIf(0).date!).toBe(true)
  })
})

describe('the forecast with a monthly bill', () => {
  it('a rent day once a month does not stretch the band by decades', () => {
    const today = '2026-12-14'
    const series = Array.from({ length: 90 }, (_, i) => ({ day: addDays(today, i - 89), net: i % 30 === 5 ? -1_100 : 100 + (i % 7) * 10 }))
    const f = forecast(series, 40_000, today)
    expect(f.kind).toBe('eta')
    if (f.kind !== 'eta') return
    expect(daysBetween(today, f.late)).toBeLessThan(f.days * 2)
    expect(daysBetween(today, f.early)).toBeGreaterThan(f.days / 2)
    expect(f.confidence).toBeGreaterThan(0.6)
  })
})

describe('the streak and planned bills', () => {
  it('rent and bills paid on their day do not break the streak; two splurges in a week do', () => {
    const goal = { ...demoData('2026-12-14').goal, startDate: '2026-12-01', monthlyIncome: 3_000, savingsRate: 0.2 } // allowance 80
    const day = (d: number) => `2026-12-${String(d).padStart(2, '0')}`
    const lunch = (d: number): Entry => ({ id: `l${d}`, date: day(d), kind: 'expense', amount: 20, category: 'food', note: 'lunch', source: 'manual' })
    const entries: Entry[] = [1, 2, 3, 4, 5].map(lunch)
    entries.push({ ...lunch(3), id: 'rent', amount: 1_200, category: 'home', note: 'rent' })
    entries.push({ ...lunch(4), id: 'net', amount: 90, category: 'bills', note: 'internet' })
    expect(streak(goal, entries, [], day(5)).current).toBe(5)
    entries.push({ ...lunch(4), id: 'tv', amount: 300, category: 'shopping', note: 'tv' })
    expect(streak(goal, entries, [], day(5))).toMatchObject({ current: 4, forgiven: day(4) })
    entries.push({ ...lunch(3), id: 'shoes', amount: 300, category: 'shopping', note: 'shoes' })
    expect(streak(goal, entries, [], day(5)).current).toBe(1)
  })
})
