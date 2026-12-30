// «Would Closer help you?»: the answer of someone who tried it, anonymous. The card at the end of Today
// sends it, /api/opinion checks it and Postgres keeps it (UC-46).

export const HELPS = ['yes', 'maybe', 'no'] as const
export type Helps = (typeof HELPS)[number]
export const MOST_WORDS = 400

export const isHelps = (x: unknown): x is Helps => (HELPS as readonly unknown[]).includes(x)

const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/g
// Nine digits or more, however they are spaced: a phone, a card, an ID. «25.000.000» is an amount and stays.
const NUMBER = /\+?(?:\d[ -]?){8,}\d/g

/** What someone wrote, ready to keep: one line, no control characters, and no email or long number left in it. */
export function cleanWords(text: unknown): string | null {
  if (typeof text !== 'string') return null
  const clean = text
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
    .replace(EMAIL, '[…]')
    .replace(NUMBER, '[…]')
    .trim()
  return [...clean].slice(0, MOST_WORDS).join('').trim() || null
}
