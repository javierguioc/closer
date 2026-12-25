import { describe, expect, it } from 'vitest'

import { allTags, balance, effectOn, movesGoal, netWorth, signedOpening, splitTags, tagsByEntry } from '@/lib/accounts'
import { demoData } from '@/lib/demo'
import { progress } from '@/lib/progress'
import type { Account, Entry } from '@/lib/types'

const acc = (id: string, kind: Account['kind'], openingBalance: number): Account => ({ id, name: id, kind, openingBalance })
const e = (over: Partial<Entry>): Entry => ({
  id: Math.random().toString(),
  date: '2026-12-10',
  kind: 'expense',
  amount: 10,
  category: 'food',
  note: '',
  source: 'manual',
  ...over,
})

describe('accounts and net worth', () => {
  const bank = acc('bank', 'checking', 1_000)
  const card = acc('card', 'credit', -200)
  const coins = acc('coins', 'crypto', 500)
  const entries = [
    e({ accountId: 'bank', amount: 50 }), // expense
    e({ accountId: 'card', amount: 30 }), // expense on the card: more owed
    e({ kind: 'income', category: 'income', accountId: 'bank', amount: 300 }),
    e({ kind: 'transfer', category: 'transfer', accountId: 'bank', toAccountId: 'card', amount: 100 }), // pay the card
    e({ kind: 'adjustment', category: 'adjustment', accountId: 'coins', amount: -80, date: '2026-12-11' }), // a fall in value
  ]

  it('applies each kind of entry to the right account, with the right sign', () => {
    expect(balance(bank, entries)).toBe(1_000 - 50 + 300 - 100)
    expect(balance(card, entries)).toBe(-200 - 30 + 100)
    expect(balance(coins, entries)).toBe(420)
    expect(balance(coins, entries, '2026-12-10')).toBe(500)
    expect(effectOn('elsewhere', entries[3])).toBe(0)
  })

  it('adds assets, debts and the net, and the share in crypto', () => {
    const w = netWorth([bank, card, coins], entries)
    expect(w).toMatchObject({ assets: 1_150 + 420, debts: 130, net: 1_570 - 130, liquid: 1_150, invested: 420, crypto: 420 })
    expect(w.cryptoShare).toBeCloseTo(420 / 1_570)
    expect(w.byKind.map((x) => x.kind)).toEqual(['checking', 'crypto', 'credit'])
  })

  it('a transfer moves money between accounts without changing the net worth or the goal', () => {
    const t = e({ kind: 'transfer', category: 'transfer', accountId: 'bank', toAccountId: 'coins', amount: 250 })
    expect(netWorth([bank, card, coins], [t]).net).toBe(netWorth([bank, card, coins], []).net)
    expect(movesGoal(t)).toBe(false)
    expect(movesGoal(e({ kind: 'adjustment', category: 'adjustment', amount: 5 }))).toBe(false)
    expect(movesGoal(e({}))).toBe(true)
  })

  it('stores what you owe as a negative balance', () => {
    expect(signedOpening('loan', 9_000)).toBe(-9_000)
    expect(signedOpening('credit', -50)).toBe(-50)
    expect(signedOpening('savings', 9_000)).toBe(9_000)
  })

  it('reads #labels out of what you type', () => {
    expect(splitTags('#Work lunch 12 #team')).toEqual({ text: 'lunch 12', tags: ['work', 'team'] })
    expect(splitTags('almuerzo #viaje y taxi #viaje')).toEqual({ text: 'almuerzo y taxi', tags: ['viaje'] })
    expect(splitTags('no labels here')).toEqual({ text: 'no labels here', tags: [] })
    expect(allTags([e({ tags: ['trip'] }), e({ tags: ['work', 'trip'] })])).toEqual(['trip', 'work'])
  })

  it.each([
    ['mercado 85 mil #ana y taxi 18 mil #leo', [85_000, 18_000], [['ana'], ['leo']]],
    ['groceries 85 #ana taxi 18 #leo', [85, 18], [['ana'], ['leo']]],
    ['#ana groceries 85, #leo taxi 18', [85, 18], [['ana'], ['leo']]],
    ['taxi 18 #leo and groceries 85 #ana', [85, 18], [['ana'], ['leo']]], // the AI may answer in another order
    ['groceries 85 #ana and taxi 18', [85, 18], [['ana'], []]],
    ['lunch 14 and uber 9 on my card #work', [14, 9], [['work'], ['work']]],
    ['#trip lunch 14 and uber 9', [14, 9], [['trip'], ['trip']]],
    ['lunch 14 #ana #work', [14], [['ana', 'work']]],
    ['lunch 14 and uber 9', [14, 9], [[], []]],
  ])('gives each entry its own labels: «%s»', (text, amounts, tags) => {
    expect(tagsByEntry(text, amounts)).toEqual(tags)
  })
})

describe('the demo accounts', () => {
  const today = '2026-12-14'
  const d = demoData(today)

  it('has the seven kinds of account and believable balances', () => {
    const w = netWorth(d.accounts, d.entries)
    expect(d.accounts.map((a) => a.kind)).toEqual(['checking', 'savings', 'cash', 'investment', 'crypto', 'credit', 'loan'])
    for (const r of w.accounts) {
      if (r.account.kind === 'credit' || r.account.kind === 'loan') expect(r.balance).toBeLessThan(0)
      else expect(r.balance).toBeGreaterThan(0)
    }
    expect(w.net).toBeGreaterThan(15_000)
    expect(w.cryptoShare).toBeGreaterThan(0.03)
  })

  it('every transfer points at two different demo accounts, and labels are in use', () => {
    const ids = new Set(d.accounts.map((a) => a.id))
    for (const t of d.entries.filter((x) => x.kind === 'transfer')) {
      expect(ids.has(t.accountId!) && ids.has(t.toAccountId!) && t.accountId !== t.toAccountId).toBe(true)
    }
    expect(allTags(d.entries)).toEqual(expect.arrayContaining(['work', 'trip', 'date-night', 'freelance']))
  })

  it('transfers and value updates leave the goal where it was', () => {
    const onlyFlows = d.entries.filter(movesGoal)
    expect(progress(d.goal, d.entries, today).saved).toBe(progress(d.goal, onlyFlows, today).saved)
  })
})

describe('the demo in Spanish', () => {
  it('Alex writes notes and labels in Spanish, with the same numbers', () => {
    const en = demoData('2026-12-14', 'en')
    const es = demoData('2026-12-14', 'es')
    expect(es.entries.map((e) => e.amount)).toEqual(en.entries.map((e) => e.amount))
    expect(es.entries.some((e) => e.note === 'Arriendo')).toBe(true)
    expect(es.entries.some((e) => /^[A-Z][a-z]+ (at|to|with|lunch|night)\b/.test(e.note))).toBe(false)
    expect(allTags(es.entries)).toEqual(expect.arrayContaining(['trabajo', 'viaje', 'cita']))
  })
})
