// /architecture is what a judge or a crawler reads first: nothing in it may drift from the repository.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { ARCH } from '@/app/architecture/content'
import { FEATURES, SCORE_OF, WHY } from '@/app/architecture/features'

const features = FEATURES.flatMap((g) => g.items)
const llms = readFileSync('public/llms.txt', 'utf8')
const figures = (text: string) => (text.match(/\d[\d.,]*/g) ?? []).map((n) => n.replace(/[.,]/g, '')).sort()

describe('/architecture', () => {
  it('lists every use case once, and no other', () => {
    const ids = [...readFileSync('docs/USE-CASES.md', 'utf8').matchAll(/^\| UC-(\d+) \| [A-Z]/gm)].map((m) => Number(m[1]))
    expect(ids.length).toBeGreaterThan(40)
    expect(features.flatMap((f) => f.uc).sort((a, b) => a - b)).toEqual(ids)
    for (const lang of ['en', 'es'] as const) expect(ARCH[lang].stats.map((s) => s.value)).toContain(String(ids.length))
  })

  it('points only at files that exist', () => {
    const files = [...features.map((f) => f.file), ...Object.values(WHY).flatMap((w) => [w.scoreProof, ...[...w.ai, ...w.amplify].map((r) => r.proof)])]
    expect(files.filter((f) => !existsSync(f))).toEqual([])
  })

  it('counts the tables of the migrations', () => {
    const { value } = ARCH.en.stats.find((s) => s.label.startsWith('tables'))!
    const sql = readdirSync('migrations').map((f) => readFileSync(`migrations/${f}`, 'utf8')).join('\n')
    expect(sql.match(/create table public\./g)).toHaveLength(Number(value))
    expect(sql.match(/enable row level security/g)).toHaveLength(Number(value))
  })

  it('says the scores its proof recorded', () => {
    const [, of, rules, live] = /\*\*All\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\*/.exec(readFileSync('docs/proof/why-ai.md', 'utf8'))!
    expect(SCORE_OF).toBe(Number(of))
    for (const w of Object.values(WHY)) {
      expect(w.score.map((s) => s.right)).toEqual([Number(rules), Number(live)])
      expect(w.scoreTitle).toContain(of)
    }
  })

  it('says the same in both languages', () => {
    const { en, es } = WHY
    expect(es.jump.map((j) => j.href)).toEqual(en.jump.map((j) => j.href))
    for (const part of ['ai', 'amplify'] as const) {
      expect(es[part].map((r) => r.proof)).toEqual(en[part].map((r) => r.proof))
      expect(es[part].map((r) => figures(r.body))).toEqual(en[part].map((r) => figures(r.body)))
    }
    expect([es.noAi.length, es.limits.length]).toEqual([en.noAi.length, en.limits.length])
    expect(ARCH.es.stats.map((s) => s.value)).toEqual(ARCH.en.stats.map((s) => s.value))
  })

  it('tells the AI agents that read llms.txt the same as the page', () => {
    const w = WHY.en
    const said = [...features.flatMap((f) => [f.en.name, f.en.body]), w.aiAnswer, w.amplifyAnswer, w.scoreNote, ...w.noAi, ...w.limits, ...[...w.ai, ...w.amplify].map((r) => r.body)]
    expect(said.filter((x) => !llms.includes(x))).toEqual([])
  })
})
