import { describe, expect, it } from 'vitest'

import { netWorth } from '@/lib/accounts'
import { demoData, demoFor } from '@/lib/demo'
import { forecast } from '@/lib/forecast'
import {
  addMonths,
  barPath,
  categoryBreakdown,
  daysInMonth,
  filterEntries,
  filterOptions,
  incomeVsSpending,
  monthEnd,
  netWorthSeries,
  niceScale,
  NO_FILTER,
  projection,
  recentDays,
  recentMonths,
  relativeChange,
  savedSeries,
  scaleCap,
  spendingByMonth,
  trackingStart,
  valueAt,
} from '@/lib/insights'
import { dailyAllowance, netSeries, progress } from '@/lib/progress'
import type { Account, Entry, Goal } from '@/lib/types'

const TODAY = '2026-12-14'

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

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g',
  kind: 'custom',
  title: 'Test',
  target: 10_000,
  currency: 'USD',
  startingAmount: 1_000,
  monthlyIncome: 3_000,
  savingsRate: 0.2,
  startDate: '2026-10-01',
  pledgeRate: 0,
  ...over,
})

describe('months', () => {
  it('counts days and steps across years', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
    expect(daysInMonth('2026-12')).toBe(31)
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
    expect(monthEnd('2026-11')).toBe('2026-11-30')
  })

  it('lists the last months oldest first, never before tracking began but always this one', () => {
    expect(recentMonths(TODAY, 6)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
    expect(recentMonths(TODAY, 6, '2026-10-02')).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(recentMonths(TODAY, 6, '2027-01-01')).toEqual(['2026-12'])
  })
})

describe('filters', () => {
  const entries = [
    e({ accountId: 'card', tags: ['work'] }),
    e({ accountId: 'bank' }),
    e({ kind: 'income', category: 'income', accountId: 'bank', tags: ['freelance'] }),
    e({ kind: 'transfer', category: 'transfer', accountId: 'bank', toAccountId: 'savings', tags: ['moving'] }),
  ]

  it('keeps everything with no filter, and narrows by account and by label together', () => {
    expect(filterEntries(entries, NO_FILTER)).toBe(entries)
    expect(filterEntries(entries, { accountId: 'bank', tag: null })).toHaveLength(3)
    expect(filterEntries(entries, { accountId: null, tag: 'work' })).toHaveLength(1)
    expect(filterEntries(entries, { accountId: 'bank', tag: 'work' })).toHaveLength(0)
  })

  it('offers only accounts and labels that spending or income uses', () => {
    const accounts: Account[] = ['bank', 'card', 'savings'].map((id) => ({ id, name: id, kind: 'checking', openingBalance: 0 }))
    const o = filterOptions(accounts, entries)
    expect(o.accounts.map((a) => a.id)).toEqual(['bank', 'card'])
    expect(o.tags.sort()).toEqual(['freelance', 'work']) // «moving» is only on a transfer
  })

  it('starts tracking at the first entry, or at the goal while there is none', () => {
    expect(trackingStart(goal(), [])).toBe('2026-10-01')
    // A goal set in October with a first entry in November: October is unknown, not $0.
    expect(trackingStart(goal(), [e({ date: '2026-11-20' }), e({ date: '2026-11-01' })])).toBe('2026-11-01')
    expect(trackingStart(goal(), [e({ date: '2026-09-15' })])).toBe('2026-09-15')
  })
})

describe('spending by month', () => {
  it('adds expenses only, marks this month partial and averages complete months by tracked days', () => {
    const entries = [
      e({ date: '2026-10-05', amount: 310 }),
      e({ date: '2026-11-05', amount: 300 }),
      e({ date: '2026-11-06', kind: 'income', category: 'income', amount: 999 }),
      e({ date: '2026-11-07', kind: 'transfer', category: 'transfer', amount: 500 }),
      e({ date: '2026-11-08', kind: 'adjustment', category: 'adjustment', amount: 77 }),
      e({ date: '2026-12-02', amount: 140 }),
      e({ date: '2026-12-20', amount: 1_000 }), // after today: not counted yet
    ]
    const s = spendingByMonth(entries, TODAY, { since: '2026-10-01' })
    expect(s.months).toEqual([
      { month: '2026-10', amount: 310, partial: false },
      { month: '2026-11', amount: 300, partial: false },
      { month: '2026-12', amount: 140, partial: true },
    ])
    expect(s.average).toBeCloseTo((610 / 61) * (365.25 / 12), 2)
    expect(s.byThisDay).toBeCloseTo((310 + 300) / 2, 2) // both rents fell before the 14th
  })

  it('has no average and no yardstick with too little history', () => {
    const s = spendingByMonth([e({ date: '2026-12-02', amount: 40 })], '2026-12-03', { since: '2026-11-25' })
    expect(s.average).toBeNull() // six tracked days in November
    expect(s.byThisDay).toBeNull() // November was tracked from the 25th, after its first 3 days
    expect(s.current.amount).toBe(40)
  })

  it('reads the demo: three tracked months, December so far, a believable average', () => {
    const d = demoData(TODAY)
    const s = spendingByMonth(d.entries, TODAY, { since: trackingStart(d.goal, d.entries) })
    expect(s.months.map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(s.current.partial).toBe(true)
    expect(s.average).toBeGreaterThan(1_500)
    expect(s.average).toBeLessThan(3_600)
    const all = d.entries.filter((x) => x.kind === 'expense').reduce((t, x) => t + x.amount, 0)
    expect(s.months.reduce((t, m) => t + m.amount, 0)).toBeCloseTo(all, 2)
  })
})

describe('the family demo', () => {
  it('compares this month with months that were tracked, not with empty ones', () => {
    const d = demoFor('family', TODAY)
    const s = spendingByMonth(d.entries, TODAY, { since: trackingStart(d.goal, d.entries) })
    expect(s.months.every((m) => m.amount > 0)).toBe(true)
    expect(s.current.amount / s.byThisDay!).toBeLessThan(1.6)
  })
})

describe('the last 30 days', () => {
  it('builds 30 days ending today and counts the days over the allowance', () => {
    const r = recentDays([e({ date: TODAY, amount: 150 }), e({ date: '2026-12-01', amount: 20 }), e({ date: '2026-11-01', amount: 999 })], TODAY, 100)
    expect(r.days).toHaveLength(30)
    expect(r.days[0].day).toBe('2026-11-15')
    expect(r.days.at(-1)).toEqual({ day: TODAY, amount: 150, over: true })
    expect(r.overDays).toBe(1)
    expect(r.total).toBe(170)
  })

  it('caps the axis when rent dwarfs every other day, and not otherwise', () => {
    const typical = Array.from({ length: 29 }, (_, i) => 40 + i)
    expect(scaleCap([...typical, 1_250], 120)).toBeLessThan(400)
    expect(scaleCap([...typical, 150], 120)).toBe(150)
    expect(scaleCap([], 120)).toBe(120)
  })

  it('reads the demo against its allowance', () => {
    const d = demoData(TODAY)
    const r = recentDays(d.entries, TODAY, dailyAllowance(d.goal))
    expect(dailyAllowance(d.goal)).toBe(120)
    expect(r.overDays).toBeGreaterThan(0) // rent day at least
    expect(r.overDays).toBeLessThan(30)
    expect(r.days.some((x) => x.amount > r.cap)).toBe(true) // rent is drawn clipped
  })
})

describe('where it goes', () => {
  it('splits this month by category, largest first, shares adding to one', () => {
    const b = categoryBreakdown(
      [
        e({ date: '2026-12-01', amount: 30, category: 'food' }),
        e({ date: '2026-12-02', amount: 70, category: 'home' }),
        e({ date: '2026-12-03', amount: 50, category: 'income' }), // mislabelled expense → other
        e({ date: '2026-12-03', kind: 'income', category: 'income', amount: 500 }),
        e({ date: '2026-11-30', amount: 999, category: 'food' }),
      ],
      '2026-12-01',
      TODAY,
    )
    expect(b.total).toBe(150)
    expect(b.rows.map((r) => r.category)).toEqual(['home', 'other', 'food'])
    expect(b.rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1)
  })

  it('is empty with no spending', () => {
    expect(categoryBreakdown([], '2026-12-01', TODAY)).toEqual({ rows: [], total: 0 })
  })
})

describe('income vs. spending', () => {
  it('earns the monthly income for the days covered, plus logged income', () => {
    const g = goal({ startDate: '2026-11-16', monthlyIncome: 3_000 })
    const flows = incomeVsSpending(g, [e({ date: '2026-12-05', kind: 'income', category: 'income', amount: 200 }), e({ date: '2026-12-06', amount: 100 })], TODAY, {
      since: g.startDate,
    })
    expect(flows.map((f) => f.month)).toEqual(['2026-11', '2026-12'])
    expect(flows[0].income).toBe(1_500) // 15 of 30 days
    expect(flows[1].income).toBeCloseTo((3_000 * 14) / 31 + 200, 2)
    expect(flows[1]).toMatchObject({ spending: 100, partial: true })
    expect(flows[1].net).toBeCloseTo(flows[1].income - 100, 2)
  })

  it('counts only logged income when the salary is left out (a filter is on)', () => {
    const flows = incomeVsSpending(goal(), [e({ date: '2026-12-05', kind: 'income', category: 'income', amount: 200 })], TODAY, { baseIncome: false })
    expect(flows.at(-1)?.income).toBe(200)
    expect(flows[0].income).toBe(0)
  })

  it('gives the demo a full salary for November', () => {
    const d = demoData(TODAY)
    const flows = incomeVsSpending(d.goal, d.entries, TODAY, { since: d.goal.startDate })
    expect(flows.find((f) => f.month === '2026-11')?.income).toBe(4_800 + 650) // freelance logo on day 40
  })
})

describe('the road to the goal', () => {
  it('ends the saved series on today’s saved amount', () => {
    const d = demoData(TODAY)
    const series = netSeries(d.goal, d.entries, TODAY)
    const saved = savedSeries(d.goal, series)
    expect(saved).toHaveLength(74)
    expect(saved.at(-1)?.value).toBeCloseTo(progress(d.goal, d.entries, TODAY).saved, 2)
  })

  it('interpolates a line by days and holds it flat outside', () => {
    const line = [
      { day: '2026-12-01', value: 0 },
      { day: '2026-12-11', value: 100 },
    ]
    expect(valueAt(line, '2026-12-06')).toBe(50)
    expect(valueAt(line, '2026-11-01')).toBe(0)
    expect(valueAt(line, '2027-01-01')).toBe(100)
    expect(valueAt([], TODAY)).toBe(0)
  })

  it('projects the demo to an arrival date inside its band', () => {
    const d = demoData(TODAY)
    const series = netSeries(d.goal, d.entries, TODAY)
    const p0 = progress(d.goal, d.entries, TODAY)
    const p = projection(d.goal, series, forecast(series, p0.remaining, TODAY), TODAY)
    expect(p.kind).toBe('eta')
    if (p.kind !== 'eta') return
    expect(p.early <= p.arrival && p.arrival <= p.late).toBe(true)
    expect(p.arrival <= p.end).toBe(true)
    expect(p.expected[0]).toEqual({ day: TODAY, value: p.saved })
    expect(p.expected[1]).toEqual({ day: p.arrival, value: 60_000 })
    expect(p.band[0]).toEqual(p.expected[0])
    expect(valueAt(p.fast, p.arrival)).toBeGreaterThanOrEqual(valueAt(p.expected, p.arrival) - 1e-9)
  })

  it('cuts the band at the horizon when the cautious date is far away', () => {
    // A noisy week: a positive mean, but the cautious edge of the band saves nothing.
    const g = goal({ startDate: '2026-12-01', startingAmount: 0, target: 10_000 })
    const series = [300, -100, 300, -100, 300].map((net, i) => ({ day: `2026-12-0${i + 1}`, net }))
    const p = projection(g, series, forecast(series, 10_000 - 700, '2026-12-05'), '2026-12-05')
    expect(p.kind).toBe('eta')
    if (p.kind !== 'eta') return
    expect(p.lateClipped).toBe(true)
    expect(p.slow[1].day).toBe(p.end)
    expect(p.slow[1].value).toBeLessThan(10_000)
    expect(p.band.at(-1)).toEqual(p.slow[1])
  })

  it('handles a goal already reached and a goal with no date to promise', () => {
    const rich = goal({ startingAmount: 9_990, startDate: '2026-12-12' })
    const s1 = netSeries(rich, [], TODAY)
    const reached = projection(rich, s1, forecast(s1, 0, TODAY), TODAY)
    expect(reached).toMatchObject({ kind: 'reached', reachedOn: '2026-12-12' })

    const broke = goal({ startDate: '2026-12-12' })
    const entries = [e({ date: '2026-12-12', amount: 500 }), e({ date: '2026-12-13', amount: 500 }), e({ date: TODAY, amount: 500 })]
    const s2 = netSeries(broke, entries, TODAY)
    const p = projection(broke, s2, forecast(s2, progress(broke, entries, TODAY).remaining, TODAY), TODAY)
    expect(p.kind).toBe('not-yet')
    expect(p.end).toBe(TODAY)
  })
})

describe('net worth over time', () => {
  it('is empty with no accounts', () => {
    expect(netWorthSeries([], [e({})], TODAY)).toEqual([])
  })

  it('takes six month-ends and today, from the balances as of each day', () => {
    const bank: Account = { id: 'bank', name: 'Bank', kind: 'checking', openingBalance: 1_000 }
    const entries = [e({ date: '2026-08-10', accountId: 'bank', amount: 100 }), e({ date: '2026-12-01', accountId: 'bank', amount: 50 })]
    const s = netWorthSeries([bank], entries, TODAY)
    expect(s.map((p) => p.day)).toEqual(['2026-06-30', '2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', TODAY])
    expect(s.map((p) => p.value)).toEqual([1_000, 1_000, 900, 900, 900, 900, 850])
  })

  it('reads the demo from the opening balances to today', () => {
    const d = demoData(TODAY)
    const s = netWorthSeries(d.accounts, d.entries, TODAY, { since: trackingStart(d.goal, d.entries) })
    expect(s.map((p) => p.day)).toEqual(['2026-09-30', '2026-10-31', '2026-11-30', TODAY])
    expect(s[0].value).toBe(netWorth(d.accounts, []).net)
    expect(s.at(-1)?.value).toBe(netWorth(d.accounts, d.entries).net)
  })
})

describe('scales and shapes', () => {
  it('rounds axes to clean steps', () => {
    expect(niceScale(0, 1_250)).toMatchObject({ min: 0, max: 1_500, ticks: [0, 500, 1_000, 1_500] })
    expect(niceScale(0, 180).ticks).toEqual([0, 50, 100, 150, 200])
    expect(niceScale(0, 0).max).toBeGreaterThan(0)
    const s = niceScale(14_120, 17_480)
    expect(s.min).toBeLessThanOrEqual(14_120)
    expect(s.max).toBeGreaterThanOrEqual(17_480)
    expect(s.ticks.length).toBeGreaterThanOrEqual(3)
    expect(niceScale(0.1, 0.7).ticks.every((t) => Number.isFinite(t) && String(t).length < 6)).toBe(true)
  })

  it('draws a column square at the base and rounded at the top', () => {
    expect(barPath(0, 10, 20, 50)).toBe('M0,60V14Q0,10 4,10H16Q20,10 20,14V60Z')
    expect(barPath(0, 10, 20, 0)).toBe('')
    expect(barPath(0, 58, 20, 2)).toContain('V60Z') // a tiny bar keeps its radius under its height
  })

  it('compares with a base, or says there is nothing to compare', () => {
    expect(relativeChange(88, 100)).toBeCloseTo(-0.12)
    expect(relativeChange(10, 0)).toBeNull()
    expect(relativeChange(10, null)).toBeNull()
  })
})
