import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

import { PEOPLE, someone } from '../load/people.mjs'
import { percentile, shortfalls, stampede, summary } from '../load/stats.mjs'

const call = (ms: number, ok = true, kind = 'page') => ({ kind, ms, ok })

describe('the sums of a load test', () => {
  it('percentiles by nearest rank', () => {
    const hundred = Array.from({ length: 100 }, (_, i) => 100 - i)
    expect([percentile(hundred, 0.5), percentile(hundred, 0.95), percentile([7], 0.95), percentile([], 0.5)]).toEqual([50, 95, 7, null])
  })
  it('counts each kind apart, failures included', () => {
    expect(summary([call(10), call(30, false), call(5, true, 'ai')])).toEqual({ page: { count: 2, failed: 1, p50: 10, p95: 30, max: 30 }, ai: { count: 1, failed: 0, p50: 5, p95: 5, max: 5 } })
  })
  it('says what was missed, and never passes an empty run', () => {
    const goals = { page: 100, file: 100, ai: 100, errors: 0.01 }
    expect(shortfalls([call(50)], goals)).toEqual([])
    expect(shortfalls([], goals)).toHaveLength(1)
    expect(shortfalls([call(500), call(500, false)], goals)).toHaveLength(2)
  })
  it('the cap holds only when exactly its number got in and the rest were refused', () => {
    const got = (a: number, r: number, o = 0) => [...Array(a).fill(200), ...Array(r).fill(429), ...Array(o).fill(500)]
    expect(stampede(got(30, 30), 30).ok).toBe(true)
    for (const bad of [got(31, 29), got(29, 31), got(30, 29, 1)]) expect(stampede(bad, 30).ok).toBe(false)
  })
})

describe('the simulated visitors', () => {
  it('come in shares that add up to everybody', () => {
    expect(PEOPLE.reduce((n, p) => n + p.share, 0)).toBeCloseTo(1)
    expect(someone(0)).toBe(PEOPLE[0])
    expect(someone(0.9999999)).toBe(PEOPLE.at(-1))
  })
  it('never go to the public app', () => {
    for (const url of ['https://closer.amplify.app', 'https://example.com', '']) expect(() => execFileSync(process.execPath, ['load/run.mjs', url], { stdio: 'pipe' }), url).toThrow(/Never the public app/)
  })
})
