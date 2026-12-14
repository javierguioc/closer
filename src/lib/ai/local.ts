// The offline adapter: rules instead of models. It runs the tests, local development without an
// AWS account, and is the safety net when Bedrock is down. It never pretends to read a photo.
import { CATEGORY_META, guessCategory } from '../categories'
import { formatMoney, parseAmounts } from '../money'
import type { ParsedEntry } from '../types'
import { AiUnavailable, type AiPort, type Example, type Snapshot } from './port'

const INCOME_WORDS = /\b(me pagaron|pago de|salario|sueldo|n[oó]mina|ingreso|gan[eé]|freelance|paid|salary|income|earned|bonus|prima)\b/i
// A comma splits «almuerzo 25 mil, uber 12k» but not «1,5 millones».
const SPLIT = /\s*(?:,(?!\d)|;|\n|\by\b|\band\b|\bplus\b|\+)\s*/i

export class LocalAi implements AiPort {
  readonly name = 'local'

  async parse(text: string, _lang: 'en' | 'es', examples: Example[]): Promise<ParsedEntry[]> {
    const out: ParsedEntry[] = []
    for (const piece of text.split(SPLIT).filter(Boolean)) {
      const amounts = parseAmounts(piece)
      if (amounts.length === 0) continue
      const amount = amounts[0].value
      const note = cleanNote(piece.slice(0, amounts[0].start) + ' ' + piece.slice(amounts[0].end))
      const income = INCOME_WORDS.test(piece)
      const learned = fromExamples(note, examples)
      const guess = learned ?? guessCategory(note || piece)
      out.push({
        amount,
        note: note || (income ? 'Income' : 'Expense'),
        kind: income ? 'income' : 'expense',
        category: income ? 'income' : guess.category,
        confidence: Math.min(0.85, guess.confidence),
      })
    }
    return out
  }

  async readReceipt(): Promise<ParsedEntry> {
    throw new AiUnavailable('Reading a receipt needs the AI on AWS (Bedrock).')
  }

  async categorize(notes: string[], examples: Example[]) {
    return notes.map((n) => fromExamples(n, examples) ?? guessCategory(n))
  }

  async coach(_question: string, s: Snapshot): Promise<string> {
    const m = (n: number) => formatMoney(n, s.currency, s.lang)
    const topRaw = s.topCategories[0]
    const top = topRaw ? { ...topRaw, category: CATEGORY_META[topRaw.category][s.lang].toLowerCase() } : undefined
    const eta = s.etaDate ? readableDay(s.etaDate, s.lang) : null
    if (s.lang === 'es') {
      return [
        `Vas en el ${(s.ratio * 100).toFixed(1)} % de «${s.goalTitle}»: ${m(s.saved)} de ${m(s.target)}.`,
        eta ? `A este ritmo llegas el ${eta}.` : 'Todavía no hay fecha: hoy gastas más de lo que entra.',
        top ? `Tu mayor gasto del mes es ${top.category}: ${m(top.amount)}. Bajarlo un 20 % te acerca.` : '',
        s.streak > 0 ? `Llevas ${s.streak} días de racha 🔥: no la sueltes.` : 'Registra hoy y empieza tu racha.',
      ].filter(Boolean).join(' ')
    }
    return [
      `You're ${(s.ratio * 100).toFixed(1)}% of the way to «${s.goalTitle}»: ${m(s.saved)} of ${m(s.target)}.`,
      eta ? `At this pace you arrive on ${eta}.` : "No date yet: today you're spending more than comes in.",
      top ? `Your biggest spend this month is ${top.category}: ${m(top.amount)}. Cutting it by 20% gets you there sooner.` : '',
      s.streak > 0 ? `Streak: ${s.streak} days 🔥 — keep it alive.` : 'Log today and start your streak.',
    ].filter(Boolean).join(' ')
  }
}

function readableDay(iso: string, lang: 'en' | 'es'): string {
  const [y, mo, d] = iso.split('-').map(Number)
  return new Date(y, mo - 1, d).toLocaleDateString(lang === 'es' ? 'es-CO' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' })
}

function cleanNote(s: string): string {
  return s
    // Whole words only: «pagaron» keeps its «on», «comprendo» its «en».
    .replace(/\$|(?<![\p{L}])(?:cop|usd|pesos?|d[oó]lares?|dollars?|en|on|for|de|por)(?![\p{L}])/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

/** The user's own past choice for a note that shares a word with this one. */
function fromExamples(note: string, examples: Example[]) {
  const words = new Set(note.toLowerCase().split(/\W+/u).filter((w) => w.length > 2))
  for (const ex of examples) {
    if (ex.note.toLowerCase().split(/\W+/u).some((w) => words.has(w))) {
      return { category: ex.category, confidence: 0.8 }
    }
  }
  return null
}
