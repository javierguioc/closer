import { describe, expect, it } from 'vitest'

import { knownVectors } from '@/lib/ai/bedrock'
import { MEMORY_MAX, relevantMemory, samePlace, sameWords, wordsOf } from '@/lib/ai/memory'
import { CATEGORY_PROTOTYPES } from '@/lib/categories'
import { demoFor } from '@/lib/demo'

describe('which past notes are compared', () => {
  it('reads the words that say what or where, accents and apostrophes included', () => {
    expect([...wordsOf('Lunch at Rosa’s diner')]).toEqual(['lunch', 'rosa', 'diner'])
    expect([...wordsOf('almuerzo donde doña Rosa')]).toEqual(['almuerzo', 'doña', 'rosa'])
  })

  it('takes notes that share a word first, then what the user files their own way, each once', () => {
    const examples = [
      { note: 'Taxi home', category: 'transport' as const }, // filed as anyone would: teaches nothing
      { note: 'Uber', category: 'fun' as const },
      { note: 'Doña Rosa', category: 'fun' as const },
      { note: 'doña rosa', category: 'food' as const }, // an older use of the same note
    ]
    expect(relevantMemory(['corrientazo donde doña rosa'], examples)).toEqual([examples[2], examples[1]])
  })

  it('never sends more than a few notes, however long the history', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ note: `lunch place${i}`, category: 'fun' as const }))
    expect(relevantMemory(['lunch'], many)).toHaveLength(MEMORY_MAX)
  })

  it('the demo’s own history costs a handful of calls a sentence, not sixty', () => {
    for (const persona of ['alex', 'family', 'startup'] as const) {
      const past = demoFor(persona).entries.filter((e) => e.kind === 'expense' && e.note).reverse().slice(0, 60).map((e) => ({ note: e.note, category: e.category }))
      for (const words of ['lunch', 'coffee with Ana', 'cloud hosting']) expect(relevantMemory([words], past).length).toBeLessThanOrEqual(5)
    }
  })

  it('a correction holds for the same place, however the note is worded', () => {
    const rosa = { note: 'Lunch at Rosa’s', category: 'fun' as const }
    const usual = { note: 'Lunch at the corner place', category: 'food' as const }
    expect(samePlace('dinner at Rosa’s', [usual, rosa])).toBe(rosa)
    expect(samePlace('dinner at Rosa’s diner', [usual, rosa])).toBe(rosa)
    expect(samePlace('dinner at Mario’s', [usual, rosa])).toBeNull()
    expect(samePlace('uber to Rosa’s', [usual, rosa])).toBeNull()
    expect(samePlace('lunch', [usual, rosa])).toBeNull()
  })

  it('without embeddings, more than half of the words must match', () => {
    const rosa = { note: 'Lunch at Rosa’s diner', category: 'fun' as const }
    expect(sameWords('Dinner at Rosa’s diner', [rosa])).toBe(rosa)
    expect(sameWords('Lunch', [rosa])).toBeNull()
    expect(sameWords('', [rosa])).toBeNull()
  })
})

describe('the general categories’ vectors', () => {
  it('are shipped for the current categories: run scripts/embed-prototypes.mjs when this fails', () => {
    const known = knownVectors('amazon.titan-embed-text-v2:0')
    expect([...known.keys()].sort()).toEqual(Object.values(CATEGORY_PROTOTYPES).sort())
    for (const v of known.values()) expect(Math.hypot(...v)).toBeCloseTo(1, 2)
    expect(knownVectors('another-model').size).toBe(0)
  })
})
