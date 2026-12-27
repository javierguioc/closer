import { describe, expect, it, vi } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'

import { toIdeaRequest } from '@/app/api/ai/idea/route'
import { BedrockAi } from '@/lib/ai/bedrock'
import { LocalAi } from '@/lib/ai/local'
import { addDays } from '@/lib/dates'
import { DEAL_CATEGORIES } from '@/lib/deal'
import { demoFor } from '@/lib/demo'
import { checkedIdea, ownIdea, weekLines, weekReview } from '@/lib/week'
import type { Entry, Goal } from '@/lib/types'

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }), headers: async () => new Headers() }))

const START = '2026-11-02'
const goal: Goal = { id: 'g', kind: 'home', title: 'Home', target: 60_000, currency: 'USD', startingAmount: 0, monthlyIncome: 3_000, savingsRate: 0.4, startDate: START, pledgeRate: 0 }
let n = 0
const spend = (at: number, amount: number, category: Entry['category'] = 'food', note = 'Lunch'): Entry => ({ id: `e${++n}`, date: addDays(START, at), kind: 'expense', amount, category, note, source: 'manual' })
/** 10 on food every day of `weeks` weeks. The plan allows 60 a day, and each day brings 100. */
const habit = (weeks: number) => Array.from({ length: weeks * 7 }, (_, i) => spend(i, 10))
const on = (at: number) => addDays(START, at)

describe('the last whole week', () => {
  it('waits for seven whole days, and stays the same until the next seven', () => {
    expect(weekReview(goal, habit(1), [], on(6))).toBeNull()
    expect(weekReview(goal, habit(1), [], on(7))).toMatchObject({ from: on(0), to: on(6), facts: { week: 1, net: 630, logged: 7, onTrack: 7 } })
    expect(weekReview(goal, habit(3), [], on(20))!.facts.week).toBe(2)
    expect(weekReview(goal, habit(3), [], on(21))!.facts.week).toBe(3)
  })

  it('does not judge a week it could not see', () => {
    expect(weekReview(goal, habit(1).slice(0, 3), [], on(7))).toBeNull()
    expect(weekReview(goal, habit(1).slice(0, 3), [{ date: on(5) }], on(7))!.facts).toMatchObject({ logged: 4, onTrack: 4 })
  })

  it('says what fell and what rose against a usual week, and where that money went', () => {
    const r = weekReview(goal, [...habit(3), spend(1, 20, 'fun'), spend(8, 20, 'fun'), spend(15, 50, 'fun', 'Concert'), spend(16, 15, 'fun', 'cinema'), spend(17, 15, 'fun', 'Cinema')], [], on(21))!
    expect(r.facts).toMatchObject({ up: { category: 'fun', spent: 80, usual: 20, diff: 60 }, down: null, next: { kind: 'back', category: 'fun', amount: 20 } })
    expect(r.idea).toEqual({ category: 'fun', places: [{ note: 'Concert', times: 1 }, { note: 'cinema', times: 2 }] })
    expect(weekLines(r.facts, 'en').back).toBe('$80 went to fun, $60 more than a usual week.')
  })

  it('rent is planned: it is never what pushed the goal back', () => {
    const f = weekReview(goal, [...habit(3), spend(15, 900, 'home', 'Rent')], [], on(21))!.facts
    expect(f).toMatchObject({ net: -270, bills: 900, up: null, onTrack: 7 })
    expect(weekLines(f, 'en').closer).toContain('You paid $900 in bills, as planned, and the rest of the week brought you $630 closer')
    expect(weekLines(f, 'en').back).not.toContain('Rent')
  })

  it('health is never told as something to cut', () => {
    const f = weekReview(goal, [...habit(3), spend(15, 300, 'health', 'Doctor')], [], on(21))!
    expect(f.facts.up).toBeNull()
    expect(JSON.stringify(f)).not.toContain('Doctor')
  })

  it('Alex’s week is the same whatever day the demo is opened, and has something to say', () => {
    for (const today of ['2026-12-27', '2027-01-20', '2027-02-12']) {
      const d = demoFor('alex', today, 'en')
      const r = weekReview(d.goal, d.entries, d.quiet, today)!
      expect(weekLines(r.facts, 'en')).toEqual({
        closer: 'You paid $1,250 in bills, as planned, and the rest of the week brought you $821.66 closer. Nothing went to shopping; a usual week is $67.',
        back: '$115.55 went to fun, $95.55 more than a usual week.',
        next: 'Bring fun back to your usual $20.',
      })
      expect(r.idea!.places.map((p) => p.note)).toEqual(['Streaming plan', 'Concert tickets', 'Movie night'])
    }
  })
})

describe('the idea', () => {
  const good = 'Keep the concert, and have a movie night at home with friends.'

  it('passes when it can be shown as it is', () => {
    expect(checkedIdea(` "${good}" `, 'en')).toBe(good)
    expect(checkedIdea('Queda con el concierto y haz la noche de cine en casa.', 'es')).toBe('Quédate con el concierto y haz la noche de cine en casa.')
  })

  it.each([
    ['a figure', 'Keep the concert and save $20 on the cinema.', 'en'],
    ['a figure in words', 'Go to the cinema twenty or ten times less this year.', 'en'],
    ['scolding', 'You should have stayed home instead of the concert.', 'en'],
    ['scolding in Spanish', 'Nunca vayas al cine, es un desperdicio total.', 'es'],
    ['investing', 'Buy Bitcoin instead of going to the concert.', 'en'],
    ['skipping meals', 'Skip lunch some days and keep the coffee.', 'en'],
    ['Spanish from Spain', 'Quedaos en casa y disfrutasteis del cine.', 'es'],
    ['markup', 'Keep the concert <b>only</b> and stay home.', 'en'],
    ['half a sentence', 'Keep the concert and have a movie', 'en'],
    ['too long', `${'Keep the concert and stay home '.repeat(8)}.`, 'en'],
  ] as const)('does not pass with %s', (_, text, lang) => {
    expect(checkedIdea(text, lang)).toBeNull()
  })

  it('the app’s own ideas pass their own check, in both languages', () => {
    for (const category of DEAL_CATEGORIES) for (const lang of ['en', 'es'] as const) expect(checkedIdea(ownIdea({ category, places: [] }, lang), lang), `${category} ${lang}`).not.toBeNull()
  })

  const says = (...texts: string[]) => {
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({ content: [{ type: 'text', text: texts.shift() ?? '' }], finishReason: { unified: 'stop', raw: 'end_turn' }, usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } }, warnings: [] }),
    })
    return { model, ai: new BedrockAi({ model, embedder: null as never }) }
  }
  const request = { category: 'fun' as const, places: [{ note: 'Concert', times: 1 }] }

  it('asks the model again once, then gives up', async () => {
    const second = says('Save $20.', good)
    expect(await second.ai.idea(request, 'en')).toBe(good)
    expect(second.model.doGenerateCalls).toHaveLength(2)
    await expect(says('Save $20.', 'Save $30.', good).ai.idea(request, 'en')).rejects.toThrow('idea_not_usable')
    expect(await new LocalAi().idea(request, 'es')).toBe(ownIdea(request, 'es'))
  })

  it('no amount ever reaches the model, and notes are cut short', async () => {
    const { ai, model } = says(good)
    const sent = toIdeaRequest({ category: 'fun', places: [{ note: `Concert ${'x'.repeat(200)}`, times: 9, total: 4321 }, { note: 7 }], net: 4321 })!
    expect(sent.places).toHaveLength(1)
    expect(sent.places[0].note).toHaveLength(60)
    await ai.idea(sent, 'en')
    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).not.toContain('4321')
  })

  it('the demo asks the model once for the same purchases; a signed-in person’s are never kept', async () => {
    vi.resetModules()
    vi.stubEnv('AMPLIFY_BACKEND_URL', '')
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const idea = vi.fn(async () => good)
    vi.doMock('@/lib/ai', async (original) => ({ ...(await original<typeof import('@/lib/ai')>()), getAi: () => ({ name: 'bedrock', idea }) }))
    const { POST } = await import('@/app/api/ai/idea/route')
    const ask = async (note: string, headers: Record<string, string> = { 'x-closer-demo': '1' }) =>
      (await POST(new Request('http://localhost/api/ai/idea', { method: 'POST', headers, body: JSON.stringify({ category: 'fun', places: [{ note }], lang: 'en' }) }))).json()
    expect(await ask('Concert')).toEqual({ idea: good, provider: 'bedrock' })
    // More times than a visitor may ask in a day: none of them reaches the guard.
    for (let i = 0; i < 40; i++) expect(await ask('Concert')).toMatchObject({ idea: good, kept: true })
    expect(idea).toHaveBeenCalledTimes(1)
    await ask('Cinema')
    expect(idea).toHaveBeenCalledTimes(2)
    expect(await ask('Concert', {})).not.toHaveProperty('kept')
    vi.doUnmock('@/lib/ai')
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('refuses a category that is not everyday spending, or nothing bought', () => {
    expect(toIdeaRequest({ category: 'health', places: [{ note: 'Doctor' }] })).toBeNull()
    expect(toIdeaRequest({ category: 'fun', places: [] })).toBeNull()
  })
})
