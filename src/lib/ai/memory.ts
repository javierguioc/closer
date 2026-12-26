// Which of the user's past notes are worth comparing with a new one. Titan embeds one text per call
// and an account starts with 60 calls a minute, so sending the whole history (up to 60 notes, plus
// the categories) made one sentence on a cold server use up a minute's quota: the next person's
// corrections were then forgotten (measured on the live app, 2026-12-21, scripts/e2e-live.mjs).
import { guessCategory } from '../categories'
import type { Example } from './port'

/** At most this many past notes are embedded for one sentence. */
export const MEMORY_MAX = 8

const STOP = new Set(
  'the and for with from under over near this that una uno unos unas los las del con por para desde donde hasta sin mis esta este today yesterday hoy ayer'.split(' '),
)

/** The words that say what or where: «Lunch at Rosa’s diner» → lunch, rosa, diner. */
export function wordsOf(note: string): Set<string> {
  return new Set((note.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !STOP.has(w)))
}

const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length

/**
 * The past notes that can change an answer, the latest use of each one only: first those that share a
 * word with the new notes, then those the user files differently from the general categories (what
 * they taught). A note filed where anyone would file it teaches nothing.
 */
export function relevantMemory(notes: string[], examples: Example[], max = MEMORY_MAX): Example[] {
  const now = new Set(notes.flatMap((n) => [...wordsOf(n)]))
  const seen = new Set<string>()
  const near: Example[] = []
  const taught: Example[] = []
  for (const ex of examples) {
    const key = ex.note.trim().toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    if (shared(wordsOf(ex.note), now) > 0) near.push(ex)
    else {
      const general = guessCategory(ex.note)
      if (general.confidence >= 0.6 && general.category !== ex.category) taught.push(ex)
    }
  }
  return [...near, ...taught].slice(0, max)
}

/**
 * The latest correction about the same place or person: the user filed «Lunch at Rosa’s» as fun, so
 * «dinner at Rosa’s» is fun too. Both must be the same kind of thing («uber with Ana» learns nothing
 * from «lunch with Ana»), and share a word that is not the thing itself. The embeddings used to
 * decide this alone, and it hung on the note's exact words.
 */
export function samePlace(note: string, examples: Example[]): Example | null {
  const kind = guessCategory(note)
  if (kind.confidence < 0.6) return null
  const names = new Set([...wordsOf(note)].filter((w) => guessCategory(w).confidence < 0.6))
  return examples.find((ex) => {
    const general = guessCategory(ex.note)
    return general.category === kind.category && ex.category !== general.category && shared(wordsOf(ex.note), names) > 0
  }) ?? null
}

/** Without embeddings: the latest past note that shares more than half of its words with this one. */
export function sameWords(note: string, examples: Example[]): Example | null {
  const words = wordsOf(note)
  return examples.find((ex) => {
    const past = wordsOf(ex.note)
    return shared(past, words) / Math.max(past.size, words.size, 1) > 0.5
  }) ?? null
}
