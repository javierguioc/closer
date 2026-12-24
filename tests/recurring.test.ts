import { describe, expect, it } from 'vitest'

import { recurringFacts } from '@/lib/ai/agent'
import { LocalAi } from '@/lib/ai/local'
import type { Snapshot } from '@/lib/ai/port'
import { addDays } from '@/lib/dates'
import { demoData, demoFor } from '@/lib/demo'
import { shortcut } from '@/lib/forecast'
import { netSeries, progress } from '@/lib/progress'
import { monthlyTotal, recurring } from '@/lib/recurring'
import type { Entry } from '@/lib/types'

const TODAY = '2026-12-24'
let id = 0
const pay = (date: string, note: string, amount: number, category: Entry['category'] = 'fun', kind: Entry['kind'] = 'expense'): Entry => ({ id: String(++id), date, note, amount, category, kind, source: 'manual' })
const find = (entries: Entry[], today = TODAY) => recurring(entries, today)

describe('payments that repeat', () => {
  it('finds a subscription after two equal months, whatever the bank adds to its name', () => {
    const [r, ...rest] = find([pay('2026-11-10', 'NETFLIX.COM 4821', 15.49), pay('2026-12-10', 'Netflix', 15.49)])
    expect(rest).toEqual([])
    expect(r).toMatchObject({ note: 'Netflix', every: 'month', amount: 15.49, monthly: 15.49, next: '2027-01-10', optional: true })
    expect(r.raised).toBeUndefined()
  })
  it('reads «rent November» and «rent December» as one, and the home is not optional', () => {
    const [r] = find([pay('2026-11-01', 'Rent November', 900, 'home'), pay('2026-12-01', 'Rent December', 900, 'home')])
    expect(r).toMatchObject({ monthly: 900, optional: false })
  })
  it('does not take a coincidence for a commitment', () => {
    expect(find([pay('2026-12-10', 'Netflix', 15)])).toEqual([])
    expect(find([pay('2026-11-10', 'Pharmacy', 21, 'health'), pay('2026-12-10', 'Pharmacy', 34, 'health')])).toEqual([])
    // Groceries every Sunday, each time a different amount: a habit, not a bill.
    expect(find([0, 7, 14, 21, 28].map((d, i) => pay(addDays(TODAY, -d), 'Groceries', 40 + i * 6, 'food')))).toEqual([])
    expect(find([pay('2026-11-10', 'Refund', 15, 'income', 'income'), pay('2026-12-10', 'Refund', 15, 'income', 'income')])).toEqual([])
  })
  it('averages a bill that varies, once it has three months', () => {
    const bill = [pay('2026-10-05', 'Power', 60, 'bills'), pay('2026-11-05', 'Power', 72, 'bills'), pay('2026-12-05', 'Power', 66, 'bills')]
    expect(find(bill)[0]).toMatchObject({ amount: 66, monthly: 66 })
    expect(find(bill.slice(1))).toEqual([])
  })
  it('says when a steady price went up, and by how much', () => {
    const [r] = find([pay('2026-10-03', 'Music', 10), pay('2026-11-03', 'Music', 10), pay('2026-12-03', 'Music', 11.99)])
    expect(r).toMatchObject({ amount: 11.99, monthly: 11.99, raised: 1.99 })
  })
  it('counts a weekly payment 52 times a year', () => {
    const [r] = find([22, 15, 8, 1].map((d) => pay(addDays(TODAY, -d), 'Yoga class', 15)))
    expect(r).toMatchObject({ every: 'week', amount: 15, monthly: 65, next: addDays(TODAY, 6) })
  })
  it('forgets one that stopped, and keeps one that is a few days late', () => {
    const old = [pay('2026-09-10', 'Gym', 35), pay('2026-10-10', 'Gym', 35)]
    expect(find(old)).toEqual([])
    const late = find([pay('2026-10-20', 'Gym', 35), pay('2026-11-20', 'Gym', 35)])
    expect(late[0].next).toBe(TODAY)
  })
  it('a payment of the 31st falls on the last day of a short month', () => {
    const list = [pay('2026-12-31', 'Plan', 20), pay('2027-01-31', 'Plan', 20)]
    expect(find(list, '2027-02-02')[0].next).toBe('2027-02-28')
  })
  it('ignores days that have not come yet', () => {
    expect(find([pay('2026-12-10', 'Netflix', 15), pay('2027-01-10', 'Netflix', 15)])).toEqual([])
  })
})

describe('in the demos', () => {
  it('Alex pays four things a month, the same in both languages and on any day', () => {
    const list = recurring(demoData(TODAY).entries, TODAY)
    expect(list.map((r) => [r.note, r.monthly])).toEqual([['Rent', 1250], ['Internet + phone', 39], ['TV streaming', 17], ['Music plan', 12]])
    expect(recurring(demoData(TODAY, 'es').entries, TODAY).map((r) => r.monthly)).toEqual([1250, 39, 17, 12])
    expect(recurring(demoData('2027-01-15').entries, '2027-01-15')).toHaveLength(4)
    expect(monthlyTotal(list)).toBe(1318)
  })
  it('cancelling two of them brings the goal closer', () => {
    const d = demoData(TODAY)
    const { daysSaved } = shortcut(netSeries(d.goal, d.entries, TODAY), progress(d.goal, d.entries, TODAY).remaining, TODAY, (29 * 12) / 365)
    expect(daysSaved).toBeGreaterThan(0)
  })
  it('the startup sees its tools and its weekly ads, and payroll is not optional', () => {
    const list = recurring(demoFor('startup', TODAY).entries, TODAY)
    expect(list.find((r) => r.note.startsWith('Team payroll'))).toMatchObject({ optional: false, monthly: 41_000 })
    expect(list.find((r) => r.note === 'Google Ads')?.every).toBe('week')
    expect(list.some((r) => r.note === 'AI tools' && r.optional)).toBe(true)
    expect(list.some((r) => r.note === 'Customer dinner')).toBe(false)
  })
})

describe('asking Closer AI about them', () => {
  const s = {
    lang: 'en', currency: 'USD', accounts: [], topCategories: [], bigExpenses: [], tags: [], mode: 'personal',
    recurring: [{ note: 'Rent', monthly: 1250, optional: false }, { note: 'TV streaming', monthly: 17, optional: true }],
  } as unknown as Snapshot
  it('answers with the app’s own sums, in both languages', async () => {
    const en = await new LocalAi().agent('What subscriptions do I have?', s)
    expect(en.actions).toEqual([])
    expect(en.answer).toContain('$1,267 a month ($15,204 a year)')
    expect(en.answer).toContain('TV streaming alone is $204 a year')
    for (const q of ['¿Qué suscripciones tengo?', '¿Cuánto pago cada mes?', '¿Cuáles son mis gastos fijos?']) expect(recurringFacts(q, { ...s, lang: 'es' })).toContain('al mes')
    expect(recurringFacts('What am I paying every month?', s)).not.toBeNull()
  })
  it('leaves everything else alone', () => {
    for (const q of ['Netflix subscription 15.49', 'How do I get there faster?', 'How is our recurring revenue?', 'Move 200 to savings', 'How much did I spend this month?']) expect(recurringFacts(q, s)).toBeNull()
    expect(recurringFacts('What subscriptions do I have?', { ...s, recurring: undefined })).toBeNull()
    expect(recurringFacts('What subscriptions do I have?', { ...s, recurring: [] })).toContain('at least two months')
  })
})
