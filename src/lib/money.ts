// Money in words and in numbers. The amount reader is ported from Jarvis' Spanish parser
// (`parse_amounts`): «25 mil», «12k», «1,5 millones», «$ 8.105.000» and plain «45000».
import type { Currency } from './types'

const AMOUNT =
  /(?<![\w.,])\$?\s?(\d{1,3}(?:[.,]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d+)?)\s*(millones|millón|millon|mil|mill|m|k|lucas|luks)?(?![\w])/giu

const MULTIPLIER: Record<string, number> = {
  millones: 1e6,
  millón: 1e6,
  millon: 1e6,
  mill: 1e6,
  m: 1e6,
  mil: 1e3,
  k: 1e3,
  lucas: 1e3,
  luks: 1e3,
}

export type Amount = { value: number; start: number; end: number }

/** Money-looking amounts in a sentence, in order. A bare number needs no unit to count. */
export function parseAmounts(text: string): Amount[] {
  const found: Amount[] = []
  for (const m of text.matchAll(AMOUNT)) {
    const raw = m[1]
    const unit = m[2]?.toLowerCase()
    let value: number
    if (/^\d{1,3}(?:[.,]\d{3})+$/.test(raw)) {
      value = Number(raw.replace(/[.,]/g, '')) // thousands separators: 8.105.000 or 8,105,000
    } else if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(raw)) {
      value = Number(raw.replace(/\./g, '').replace(',', '.')) // 1.250,50
    } else {
      value = Number(raw.replace(',', '.'))
    }
    if (unit) value *= MULTIPLIER[unit] ?? 1
    if (!Number.isFinite(value) || value <= 0) continue
    const start = m.index ?? 0
    found.push({ value: Math.round(value * 100) / 100, start, end: start + m[0].length })
  }
  return found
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
