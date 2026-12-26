import { describe, expect, it } from 'vitest'

import { netWorth } from '@/lib/accounts'
import { demoFor } from '@/lib/demo'
import { netSeries, progress, streak } from '@/lib/progress'
import { capTable, dilute, startupMetrics } from '@/lib/startup'
import { dailyTips, type TipInput } from '@/lib/tips'
import type { Entry, Goal } from '@/lib/types'

const today = '2026-12-14'
const e = (over: Partial<Entry>): Entry => ({ id: Math.random().toString(), date: '2026-12-10', kind: 'expense', amount: 100, category: 'other', note: '', source: 'manual', ...over })
const goal: Goal = {
  id: 'g', mode: 'startup', kind: 'runway', title: '18 months', target: 18, currency: 'USD', startingAmount: 0, monthlyIncome: 10_000,
  savingsRate: 0, startDate: '2026-10-01', pledgeRate: 0, startup: { customers: 100, newCustomers: 10, churn: 0.05, capTable: [] },
}

describe('startup metrics', () => {
  it('burn, revenue, net burn, runway and the day cash runs out', () => {
    const entries = [e({ amount: 25_000, category: 'payroll' }), e({ amount: 5_000, category: 'marketing' }), e({ kind: 'income', category: 'income', amount: 2_000 }), e({ date: '2026-10-01', amount: 99_999 })]
    const s = startupMetrics(goal, entries, today, 230_000)
    expect(s).toMatchObject({ burn: 30_000, revenue: 12_000, mrr: 10_000, netBurn: 18_000, marketing: 5_000 })
    expect(s.runwayMonths).toBeCloseTo(12.8, 1)
    expect(s.zeroCashDate! > '2027-12-01').toBe(true)
    expect(s.burnByCategory[0]).toMatchObject({ category: 'payroll', amount: 25_000 })
  })

  it('unit economics: CAC, ARPU, LTV, LTV:CAC and payback', () => {
    const s = startupMetrics(goal, [e({ amount: 5_000, category: 'marketing' })], today, 100_000)
    expect(s).toMatchObject({ cac: 500, arpu: 100, ltv: 2_000, ltvToCac: 4, paybackMonths: 5 })
  })

  it('profitable means no runway limit («default alive»); missing numbers give nulls, not nonsense', () => {
    const s = startupMetrics({ ...goal, startup: undefined }, [e({ amount: 1_000 })], today, 50_000)
    expect(s.runwayMonths).toBeNull()
    expect(s.zeroCashDate).toBeNull()
    expect(s).toMatchObject({ cac: null, arpu: null, ltv: null, ltvToCac: null, paybackMonths: null })
  })
})

describe('the cap table', () => {
  it('adds up owners by kind and flags tables over 100 %', () => {
    const t = capTable([{ holder: 'A', kind: 'founder', pct: 60 }, { holder: 'B', kind: 'investor', pct: 25 }, { holder: 'Pool', kind: 'pool', pct: 10 }, { holder: ' ', kind: 'other', pct: 5 }])
    expect(t).toMatchObject({ founders: 60, investors: 25, pool: 10, other: 0, unallocated: 5, valid: true })
    expect(capTable([{ holder: 'A', kind: 'founder', pct: 70 }, { holder: 'B', kind: 'founder', pct: 40 }]).valid).toBe(false)
  })

  it('a new round dilutes everyone by the same factor', () => {
    const after = dilute([{ holder: 'A', kind: 'founder', pct: 80 }, { holder: 'Pool', kind: 'pool', pct: 20 }], 1_000_000, 4_000_000, 'Seed')
    expect(after).toEqual([
      { holder: 'A', kind: 'founder', pct: 64 },
      { holder: 'Pool', kind: 'pool', pct: 16 },
      { holder: 'Seed', kind: 'investor', pct: 20 },
    ])
    expect(dilute([{ holder: 'A', kind: 'founder', pct: 100 }], 0, 1)).toHaveLength(1)
  })
})

function tipInput(d: ReturnType<typeof demoFor>, lang: 'en' | 'es' = 'en'): TipInput {
  const p = progress(d.goal, d.entries, today)
  const w = netWorth(d.accounts, d.entries)
  const s = d.goal.mode === 'startup' ? startupMetrics(d.goal, d.entries, today, w.liquid) : null
  return {
    goal: d.goal, entries: d.entries, quiet: d.quiet, today, lang, series: netSeries(d.goal, d.entries, today), remaining: p.remaining,
    allowance: p.allowance, spentToday: p.spentToday, streak: streak(d.goal, d.entries, d.quiet, today).current, streakSpare: true, wealth: w, startup: s,
  }
}

describe('today’s tips and the three demos', () => {
  it('Nova Labs, the startup demo: real runway, healthy unit economics, a valid cap table', () => {
    const d = demoFor('startup', today)
    const w = netWorth(d.accounts, d.entries)
    const s = startupMetrics(d.goal, d.entries, today, w.liquid)
    expect(s.runwayMonths).toBeGreaterThan(8)
    expect(s.runwayMonths).toBeLessThan(18)
    expect(s.ltvToCac).toBeGreaterThan(3)
    expect(capTable(d.goal.startup!.capTable)).toMatchObject({ valid: true, unallocated: 0 })
    const tips = dailyTips(tipInput(d))
    expect(tips.length).toBeGreaterThan(0)
    expect(tips.map((t) => t.id)).toContain('runway')
    expect(JSON.stringify(tips)).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('the Riveras, the family demo: members tagged, a household tip', () => {
    const d = demoFor('family', today)
    expect(d.goal).toMatchObject({ mode: 'family', members: ['Ana', 'Leo'] })
    expect(d.entries.filter((x) => x.tags?.includes('ana')).length).toBeGreaterThan(10)
    const tips = dailyTips(tipInput(d))
    expect(tips.length).toBeGreaterThan(0)
    expect(JSON.stringify(tips)).not.toMatch(/NaN|undefined/)
  })

  it('Alex, the personal demo: at most three tips, in Spanish too', () => {
    const tips = dailyTips(tipInput(demoFor('alex', today, 'es'), 'es'))
    expect(tips.length).toBeGreaterThan(0)
    expect(tips.length).toBeLessThanOrEqual(3)
    expect(tips.every((t) => /[áéíóúñ]|hoy|tu|te/.test(t.text))).toBe(true)
  })

  it('a category that grew is called out with what trimming it would buy', () => {
    const d = demoFor('alex', today)
    const extra = Array.from({ length: 20 }, (_, i) => e({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, amount: 30, category: 'fun', note: 'games' }))
    const tips = dailyTips(tipInput({ ...d, entries: [...d.entries, ...extra] }))
    expect(tips.find((t) => t.id === 'category')?.text).toMatch(/more on fun.*days closer/)
  })
})
