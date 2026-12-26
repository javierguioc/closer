import { describe, expect, it } from 'vitest'

import { dealReply } from '@/lib/ai/agent'
import { LocalAi } from '@/lib/ai/local'
import type { Snapshot } from '@/lib/ai/port'
import { addDays } from '@/lib/dates'
import { dealBoard, dealEnd, dealOffers, dealStatus, type DealStatus } from '@/lib/deal'
import { demoFor } from '@/lib/demo'
import { netSeries, progress } from '@/lib/progress'
import type { Deal, Entry } from '@/lib/types'

const TODAY = '2026-12-26'
const day = (n: number) => addDays(TODAY, n)
let n = 0
const spend = (date: string, amount: number, category: Entry['category'] = 'food', kind: Entry['kind'] = 'expense'): Entry => ({ id: `e${++n}`, date, kind, amount, category, note: 'x', source: 'manual' })
/** `perDay` on food every day of the last `days` days, today not included. */
const habit = (days: number, perDay = 20) => Array.from({ length: days }, (_, i) => spend(day(-i - 1), perDay))
const deal = (start: string, over: Partial<Deal> = {}): Deal => ({ id: 'd', start, category: 'food', usual: 140, limit: 110, ...over })

describe('dealOffers', () => {
  it('waits for two whole weeks of history', () => {
    expect(dealOffers([], TODAY)).toEqual([])
    expect(dealOffers(habit(13), TODAY)).toEqual([])
    expect(dealOffers(habit(14), TODAY)).toEqual([{ category: 'food', usual: 140, limit: 110 }])
  })

  it('takes the median week, so a weekend away is not a habit', () => {
    const trip = [...habit(28), spend(day(-3), 900, 'fun')]
    expect(dealOffers(trip, TODAY).map((o) => o.category)).toEqual(['food'])
    expect(dealOffers([...habit(28), spend(day(-3), 500)], TODAY)[0].usual).toBe(140)
  })

  it('asks for about a fifth less, in round numbers, in dollars and in pesos', () => {
    for (const perDay of [3, 7, 20, 55, 26_000, 140_000]) {
      const [o] = dealOffers(habit(28, perDay), TODAY)
      const cut = 1 - o.limit / o.usual
      expect(cut, `${perDay} a day: ${o.usual} → ${o.limit}`).toBeGreaterThanOrEqual(0.2)
      expect(cut, `${perDay} a day: ${o.usual} → ${o.limit}`).toBeLessThan(0.3)
    }
    expect(dealOffers(habit(28, 26_000), TODAY)[0]).toMatchObject({ usual: 182_000, limit: 140_000 })
  })

  it('never asks to cut the rent, the bills, the health, the studies or what one gives', () => {
    const entries = (['home', 'bills', 'health', 'education', 'giving', 'other'] as const).flatMap((c) => habit(28, 50).map((e) => ({ ...e, category: c })))
    expect(dealOffers(entries, TODAY)).toEqual([])
    expect(dealOffers(habit(28).map((e) => ({ ...e, kind: 'income' as const, category: 'income' as const })), TODAY)).toEqual([])
  })

  it('asks for less after a miss in that category, and only after a miss', () => {
    const entries = habit(28)
    const after = (state: DealStatus['state']) => dealOffers(entries, TODAY, [{ ...dealStatus(deal(day(-8)), entries, [], TODAY), state }])[0].limit
    expect(after('missed')).toBeGreaterThan(after('kept'))
    expect(after('missed')).toBeLessThan(140)
    expect(after('unclear')).toBe(after('kept'))
  })
})

describe('dealStatus', () => {
  it('follows the week: day, days left and what is left of the limit', () => {
    const entries = [spend(day(-3), 99), spend(day(-2), 30), spend(TODAY, 12.35), spend(TODAY, 40, 'fun')]
    expect(dealStatus(deal(day(-2)), entries, [], TODAY)).toMatchObject({ state: 'going', day: 3, daysLeft: 5, spent: 42.35, left: 67.65 })
    expect(dealStatus(deal(TODAY), entries, [], TODAY)).toMatchObject({ day: 1, daysLeft: 7 })
    expect(dealStatus(deal(day(-6)), entries, [], TODAY)).toMatchObject({ day: 7, daysLeft: 1, state: 'over', left: -31.35 })
  })

  it('counts exactly seven days and nothing after them', () => {
    const d = deal(day(-7))
    expect(dealEnd(d)).toBe(day(-1))
    const week = Array.from({ length: 7 }, (_, i) => spend(day(-7 + i), 10))
    expect(dealStatus(d, [spend(day(-8), 500), ...week, spend(TODAY, 500)], [], TODAY)).toMatchObject({ state: 'kept', spent: 70, saved: 70, daysLeft: 0, logged: 7 })
  })

  it('the exact limit is kept, a cent more is not', () => {
    const week = (last: number) => [spend(day(-7), 50), spend(day(-6), 30), spend(day(-5), 20), spend(day(-4), last)]
    expect(dealStatus(deal(day(-7)), week(10), [], TODAY).state).toBe('kept')
    expect(dealStatus(deal(day(-7)), week(10.01), [], TODAY).state).toBe('missed')
  })

  it('does not cheer for a week it could not see', () => {
    const two = [spend(day(-7), 10), spend(day(-6), 10)]
    expect(dealStatus(deal(day(-7)), two, [], TODAY)).toMatchObject({ state: 'unclear', logged: 2 })
    // Quiet days and entries in other categories count as days seen; the same day counts once.
    expect(dealStatus(deal(day(-7)), [...two, spend(day(-6), 5, 'fun')], [{ date: day(-6) }], TODAY).state).toBe('unclear')
    expect(dealStatus(deal(day(-7)), two, [{ date: day(-5) }, { date: day(-4) }], TODAY).state).toBe('kept')
    // Over the limit is over, however few days were logged.
    expect(dealStatus(deal(day(-7)), [spend(day(-7), 111)], [], TODAY).state).toBe('missed')
  })
})

describe('dealBoard', () => {
  const board = (deals: Deal[], entries = habit(28)) => dealBoard({ deals, entries, quiet: [], today: TODAY, series: Array.from({ length: 28 }, (_, i) => ({ day: day(-27 + i), net: 40 })), remaining: 10_000 })

  it('offers nothing while a deal is running, and tells how many were kept', () => {
    const b = board([deal(day(-20), { id: 'a', limit: 139 }), deal(day(-12), { id: 'b', usual: 200, limit: 150 }), deal(TODAY, { id: 'c' })])
    expect(b.active?.deal.id).toBe('c')
    expect(b).toMatchObject({ last: null, offers: [], kept: 1, ended: 2 })
  })

  it('brings back how the last one ended with the next offer, until it is old news', () => {
    const b = board([deal(day(-7), { usual: 200, limit: 150 })])
    expect(b.last?.state).toBe('kept')
    expect(b.offers[0]).toMatchObject({ category: 'food', usual: 140, limit: 110 })
    expect(b.offers[0].sooner).toBeGreaterThan(1)
    expect(board([deal(day(-21))]).last).toBeNull()
  })
})

describe('the demos', () => {
  it('Alex kept the last deal and is offered the next, on any day and in both languages', () => {
    for (const today of [TODAY, '2027-01-20', '2027-03-01']) {
      for (const lang of ['en', 'es'] as const) {
        const d = demoFor('alex', today, lang)
        const b = dealBoard({ ...d, today, series: netSeries(d.goal, d.entries, today), remaining: progress(d.goal, d.entries, today).remaining })
        expect(b.last).toMatchObject({ state: 'kept', spent: 25.16, deal: { category: 'transport', usual: 36, limit: 28 } })
        expect(b.offers[0]).toMatchObject({ category: 'food', usual: 117, limit: 90 })
        expect(b.offers[0].sooner).toBeGreaterThan(7)
      }
    }
    expect(demoFor('startup', TODAY).deals).toEqual([])
  })
})

describe('the agent and the deal', () => {
  const offers = [
    { category: 'food' as const, usual: 117, limit: 90, sooner: 25 },
    { category: 'fun' as const, usual: 44, limit: 34, sooner: 9 },
  ]
  const s = { lang: 'en', currency: 'USD', mode: 'personal', deal: { offers } } as unknown as Snapshot

  it('proposes one with its button, in the category the user names', () => {
    for (const q of ['Give me a deal for this week', 'Help me spend less', 'Challenge me']) {
      const r = dealReply(q, s)
      expect(r?.actions, q).toEqual([{ type: 'start_deal', category: 'food', usual: 117, limit: 90 }])
      expect(r?.answer).toContain('$117')
    }
    expect(dealReply('I want to spend less on going out', s)?.actions).toMatchObject([{ category: 'fun', limit: 34 }])
    for (const q of ['Proponme un trato para esta semana', '¿Cómo puedo gastar menos en comida?']) expect(dealReply(q, { ...s, lang: 'es' })?.actions, q).toMatchObject([{ category: 'food' }])
  })

  it('tells how the running one goes, and proposes no second one', () => {
    const running = { ...s, deal: { offers: [], active: { category: 'food' as const, limit: 90, spent: 42.5, left: 47.5, daysLeft: 1 } } }
    expect(dealReply('How is my deal going?', running)).toEqual({ answer: 'You’re at $42.50 of $90 in food. You have $47.50 and 1 day left, today included.', actions: [], by: 'app' })
    expect(dealReply('¿Cómo va mi trato?', { ...running, lang: 'es', deal: { offers: [], active: { ...running.deal.active, spent: 100, left: -10 } } })?.answer).toContain('Te pasaste por')
  })

  it('says how the last one ended, and why it cannot offer one yet', () => {
    expect(dealReply('Did I keep my deal?', { ...s, deal: { offers, last: { category: 'transport', limit: 28, spent: 25.16, state: 'kept' } } })?.answer).toContain('You kept the last one: $25.16 of $28 in transport.')
    expect(dealReply('Give me a deal', { ...s, deal: { offers: [] } })).toMatchObject({ actions: [], answer: expect.stringContaining('two weeks') })
  })

  it('leaves alone what is not about a deal', () => {
    for (const q of ['How do I get there faster?', 'I got a great deal on shoes for 40', 'Where could I invest?', 'Move 200 to savings']) expect(dealReply(q, s), q).toBeNull()
    expect(dealReply('Give me a deal', { ...s, mode: 'startup' })).toBeNull()
    expect(dealReply('Give me a deal', { ...s, deal: undefined })).toBeNull()
  })

  it('answers the same without a model', async () => {
    expect((await new LocalAi().agent('Give me a deal for this week', { ...s, accounts: [], topCategories: [] } as unknown as Snapshot)).actions).toHaveLength(1)
  })
})
