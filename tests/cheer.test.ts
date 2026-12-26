import { describe, expect, it } from 'vitest'

import { dailyCheer, smallCut } from '@/lib/cheer'
import { addDays } from '@/lib/dates'
import { demoFor } from '@/lib/demo'
import { forecast, shortcut } from '@/lib/forecast'
import { formatMoney, formatPercent } from '@/lib/money'
import { netSeries, progress, streak } from '@/lib/progress'
import type { Entry, Goal } from '@/lib/types'

const today = '2026-12-14'
const e = (over: Partial<Entry>): Entry => ({ id: Math.random().toString(), date: today, kind: 'expense', amount: 20, category: 'food', note: '', source: 'manual', ...over })
const goal: Goal = {
  id: 'g', mode: 'personal', kind: 'home', title: 'My first home', target: 10_000, currency: 'USD', startingAmount: 1_000, monthlyIncome: 3_000,
  savingsRate: 0.3, startDate: '2026-12-01', pledgeRate: 0,
}

function cheer(g: Goal, entries: Entry[], day = today, lang: 'en' | 'es' = 'en') {
  const p = progress(g, entries, day)
  const series = netSeries(g, entries, day)
  return dailyCheer({ goal: g, entries, today: day, lang, progress: p, series, streak: streak(g, entries, [], day), forecast: forecast(series, p.remaining, day) })
}
/** The lines of a week and a half, by id. */
const week = (g: Goal, entries: Entry[], lang: 'en' | 'es' = 'en') =>
  new Map(Array.from({ length: 10 }, (_, i) => cheer(g, entries, addDays(today, i), lang)).map((c) => [c.id, c.text]))

describe('the line of the day', () => {
  it('says the same all day and changes from one day to the next', () => {
    const entries = [e({ date: '2026-12-02' })]
    expect(cheer(goal, entries)).toEqual(cheer(goal, entries))
    const ids = Array.from({ length: 6 }, (_, i) => cheer(goal, entries, addDays(today, i)).id)
    ids.slice(1).forEach((id, i) => expect(id).not.toBe(ids[i]))
  })

  it('a bad day says what is still yours, and never pretends the step was small', () => {
    const c = cheer(goal, [e({ amount: 900, category: 'shopping' })])
    expect(c.id).toBe('setback')
    expect(c.text).toContain(formatPercent(progress(goal, [e({ amount: 900 })], today).ratio, 'en'))
    expect(c.text).not.toMatch(/little|bit/i)
  })

  it('the day the rent goes out is not a bad day', () => {
    expect(cheer(goal, [e({ amount: 900, category: 'home' })]).id).toBe('bills')
    expect(cheer(goal, [e({ amount: 900, category: 'home' }), e({ amount: 200, category: 'fun' })]).id).toBe('setback')
  })

  it('knows the first day, an empty purse and the finish line', () => {
    expect(cheer(goal, []).id).toBe('first')
    expect(cheer({ ...goal, startingAmount: 0, startDate: today }, [e({ amount: 900, category: 'fun' })]).id).toBe('restart')
    expect(cheer({ ...goal, startingAmount: 10_000 }, [e({})]).id).toBe('reached')
  })

  it('every figure is the one the rest of the app computes', () => {
    const { goal: g, entries } = demoFor('alex', today)
    for (const lang of ['en', 'es'] as const) {
      for (let i = 0; i < 10; i++) {
        const day = addDays(today, i)
        const c = cheer(g!, entries, day, lang)
        const p = progress(g!, entries, day)
        const series = netSeries(g!, entries, day)
        const cut = smallCut(p.allowance)
        if (c.id === 'step') expect(c.text).toContain(formatMoney(p.today, g!.currency, lang))
        if (c.id === 'road') expect(c.text).toContain(formatPercent(p.ratio, lang))
        if (c.id === 'shortcut') {
          expect(c.text).toContain(formatMoney(cut, g!.currency, lang))
          expect(c.text).toContain(` ${shortcut(series, p.remaining, day, cut).daysSaved} `)
        }
      }
    }
  })

  it('has every kind of line for someone on track, in both languages', () => {
    const entries = Array.from({ length: 24 }, (_, i) => e({ date: addDays('2026-12-01', i) }))
    expect([...week(goal, entries).keys()].sort()).toEqual(['mark', 'road', 'shortcut', 'step', 'streak'])
    expect(week(goal, entries, 'es').get('step')).toMatch(/^Hoy, .* más cerca\. Así se compra una casa: un día a la vez\.$/)
  })

  it('the day after a slip says the streak is still alive, and stops saying «in a row» after it', () => {
    const entries = Array.from({ length: 12 }, (_, i) => e({ date: addDays('2026-12-01', i) })) // nothing on the 13th
    expect(cheer(goal, entries)).toEqual({ id: 'forgiven', text: 'Yesterday slipped, and your 12-day streak is still alive. Pick it up today.' })
    expect(cheer(goal, entries, today, 'es').text).toBe('Ayer se escapó, y tu racha de 12 días sigue viva. Retómala hoy.')
    const later = [...entries, ...Array.from({ length: 11 }, (_, i) => e({ date: addDays(today, i) }))]
    const line = week(goal, later).get('streak')
    expect(line).toContain('days on track')
    expect(line).not.toContain('in a row')
  })

  it('suggests a round amount, in any currency', () => {
    expect([70, 149, 4, 85_000].map(smallCut)).toEqual([5, 10, 1, 5_000])
  })
})
