// Money in words and in numbers. The amount reader is ported from Jarvis' Spanish parser
// (`parse_amounts`): «25 mil», «12k», «1,5 millones», «$ 8.105.000» and plain «45000».
import type { Currency } from './types'

const AMOUNT =
  /(?<![\w.,])\$?\s?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?)\s*(millones|millón|millon|mil|mill|m|k|lucas|luca|luks|lks|palos|palo)?(?![\p{L}\p{N}_])/giu

const MULTIPLIER: Record<string, number> = {
  millones: 1e6,
  millón: 1e6,
  millon: 1e6,
  mill: 1e6,
  m: 1e6,
  mil: 1e3,
  k: 1e3,
  lucas: 1e3,
  luca: 1e3,
  luks: 1e3,
  lks: 1e3,
  palos: 1e6,
  palo: 1e6,
}

// A comma splits «almuerzo 25 mil, uber 12k» but not «1,5 millones».
export const SPLIT = /\s*(?:,(?!\d)|;|\n|\by\b|\band\b|\bplus\b|\+)\s*/i

export type Amount = { value: number; start: number; end: number }

/** Money-looking amounts in a sentence, in order. A bare number needs no unit to count. */
export function parseAmounts(text: string): Amount[] {
  const found: Amount[] = []
  for (const m of text.matchAll(AMOUNT)) {
    const raw = m[1]
    const unit = m[2]?.toLowerCase()
    let value = readNumber(raw)
    if (unit) value *= MULTIPLIER[unit] ?? 1
    if (!Number.isFinite(value) || value <= 0) continue
    const start = m.index ?? 0
    found.push({ value: Math.round(value * 100) / 100, start, end: start + m[0].length })
  }
  return found
}

/** «2 empanadas a 2500 cada una», «2 coffees at 4 each»: how many, times the price of one. */
const EACH = /(?<![\p{L}\p{N}_.,])(\d{1,3})\s+(?:(?!(?:y|and|plus|mil|k|lucas|pesos|dollars|bucks)\s)\p{L}+\s+){1,4}$/iu
/** «La mitad de 40 mil» is 20: here the model is right to divide. */
const PART_OF = /mitad de|half of|entre (?:dos|tres|cuatro|\d)|split\s+\$?\d|\d\s*%/i
const EACH_ONE = /^\s*(?:cada\s+un[oa]|c\/u|each|apiece)(?![\p{L}])/iu
export function eachTotal(text: string): Amount | null {
  for (const price of parseAmounts(text)) {
    if (!EACH_ONE.test(text.slice(price.end))) continue
    const many = EACH.exec(text.slice(0, price.start))
    if (many) return { value: Math.round(Number(many[1]) * price.value * 100) / 100, start: price.start, end: price.end }
  }
  return null
}

/**
 * Amounts a model read, held against the ones in the sentence. A model may drop zeros: Nova read the
 * rent in «arriendo 1.350.000» as 1,350. An amount nobody wrote, that is one of the written ones by
 * a factor of a thousand or a million, becomes the written one. So does a smaller one when the
 * sentence has a single amount: in «my half was 22» the model halved again.
 */
export function asWritten(amounts: number[], text: string): number[] {
  const total = eachTotal(text)
  const said = [...parseAmounts(text).map((a) => a.value), ...(total ? [total.value] : [])]
  const halved = amounts.length === 1 && said.length === 1 && amounts[0] < said[0] && !PART_OF.test(text)
  if (halved) return said
  return amounts.map((n) => {
    if (said.includes(n)) return n
    return said.find((v) => [1e3, 1e6].some((f) => Math.abs(v - n * f) < 0.005 || Math.abs(v * f - n) < 0.005)) ?? n
  })
}

/**
 * A number the way people write it: «8.105.000», «8,105,000», «1,250.50», «1.250,50», «9.50» or «9,5».
 * With both signs, the last one is the decimal. With one, exactly three digits after it make it a
 * thousands separator («2,500» is two thousand five hundred), unless a zero comes first («0.125»).
 */
export function readNumber(raw: string): number {
  const last = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','))
  if (last < 0) return Number(raw)
  const sign = raw[last]
  const repeated = raw.indexOf(sign) !== last
  const both = raw.includes(sign === '.' ? ',' : '.')
  const thousands = repeated || (!both && /^[1-9]\d{0,2}[.,]\d{3}$/.test(raw))
  if (thousands) return Number(raw.replace(/[.,]/g, ''))
  return Number(`${raw.slice(0, last).replace(/[.,]/g, '')}.${raw.slice(last + 1)}`)
}

/** What a person typed in an amount box, in either style and with «25 mil» or «12k»: NaN when it is no amount. */
export function readAmount(text: string): number {
  const clean = text.replace(/[\s$€]|\b(?:usd|cop|mxn|eur)\b/giu, '').replace('−', '-')
  if (!clean) return 0
  const m = /^(-?)(\d[\d.,]*|[.,]\d+)(\p{L}*)$/u.exec(clean)
  if (!m) return NaN
  const unit = m[3] ? MULTIPLIER[m[3].toLowerCase()] : 1
  return unit ? (Math.round(readNumber(m[2]) * unit * 100) / 100) * (m[1] ? -1 : 1) : NaN
}

const LOCALES: Record<'en' | 'es', string> = { en: 'en-US', es: 'es-CO' }

/** «$8,105,000» in English, «$ 8.105.000» in Spanish; compact gives «8.1M», «25k». */
export function formatMoney(
  amount: number,
  currency: Currency,
  lang: 'en' | 'es' = 'en',
  compact = false,
): string {
  if (compact) {
    const abs = Math.abs(amount)
    const sign = amount < 0 ? '-' : ''
    // Spanish writes «$ 8,1M», like the full amounts beside it.
    const symbol = (currency === 'EUR' ? '€' : '$') + (lang === 'es' ? '\u00a0' : '')
    if (abs >= 1_000_000) return `${sign}${symbol}${trim(abs / 1_000_000, lang)}M`
    if (abs >= 10_000) return `${sign}${symbol}${Math.round(abs / 1_000)}k`
  }
  // Pesos are whole; dollars and euros keep their cents on small amounts ($9.50), not on big ones.
  const cents = currency !== 'COP' && !Number.isInteger(amount) && Math.abs(amount) < 1_000
  return new Intl.NumberFormat(LOCALES[lang], {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(amount)
}

function trim(n: number, lang: 'en' | 'es'): string {
  const text = n.toFixed(n >= 100 ? 0 : 1).replace(/\.0$/, '')
  return lang === 'es' ? text.replace('.', ',') : text
}

/** «14.8» in English, «14,8» in Spanish. */
export function oneDecimal(n: number, lang: 'en' | 'es'): string {
  return lang === 'es' ? n.toFixed(1).replace('.', ',') : n.toFixed(1)
}

/** A share of one as «31.0%» in English and «31,0 %» in Spanish. */
export function formatPercent(ratio: number, lang: 'en' | 'es'): string {
  return `${oneDecimal(ratio * 100, lang)}${lang === 'es' ? '\u00a0' : ''}%`
}
