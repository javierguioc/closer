// A bank statement (CSV) → entries to review. Every bank writes its own CSV: other column names,
// day or month first, «1.234,56» or «1,234.56», one signed amount or two columns. This file reads
// them with rules, in the browser: the statement is never sent anywhere, not even to the AI.
// What would be counted twice arrives unticked, with the reason: an entry already in Closer, money
// moved between the user's own accounts, and the pay the goal already counts as monthly income.
import type { Example } from './ai/port'
import { sameWords } from './ai/memory'
import { guessCategory } from './categories'
import { addDays, daysBetween, isoDay } from './dates'
import type { Category, Currency, Entry } from './types'

export type SkipReason = 'duplicate' | 'move' | 'salary'

export type StatementRow = {
  date: string
  kind: 'expense' | 'income'
  amount: number
  note: string
  category: Category
  confidence: number
  /** The user's own past note the category was learned from. */
  learnedFrom?: string
  /** Why the row arrives unticked. */
  skip?: SkipReason
}

export type DateOrder = 'dmy' | 'mdy'

export type Statement = {
  /** Newest first. */
  rows: StatementRow[]
  /** Lines that looked like movements but had no date or amount we could read. */
  unread: number
  /** Movements left out because the file has more than `MAX_ROWS`: the oldest ones. */
  dropped: number
  order: DateOrder
  /** Every date could be read both ways (03/04): the user is asked. */
  ambiguousDates: boolean
  /** Money out is written as a positive number, as many card statements do. */
  flipped: boolean
}

export type StatementContext = {
  today: string
  currency: Currency
  entries: Pick<Entry, 'date' | 'kind' | 'amount'>[]
  examples: Example[]
  /** The goal already counts it every day, so its payments must not be added again. */
  monthlyIncome: number
  order?: DateOrder
  flip?: boolean
}

export type StatementProblem = 'not_csv' | 'no_columns' | 'no_rows'

export class StatementError extends Error {
  constructor(readonly code: StatementProblem) {
    super(code)
    this.name = 'StatementError'
  }
}

export const MAX_ROWS = 500
export const MAX_BYTES = 2_000_000

/** The text of the file: UTF-8, UTF-16 (Excel's «Unicode text») or the Windows encoding many Latin
 * American banks still use. A spreadsheet or a PDF is not a CSV, whatever its name says. */
export function decodeStatement(bytes: Uint8Array): string {
  const magic = String.fromCharCode(...bytes.slice(0, 4))
  if (magic.startsWith('PK') || magic === '%PDF' || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) throw new StatementError('not_csv')
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function readStatement(text: string, ctx: StatementContext): Statement {
  const table = findTable(text.replace(/^\uFEFF/, ''))
  if (!table) throw new StatementError('no_columns')
  const { cols, body } = table
  const cell = (r: string[], i: number | undefined) => (i === undefined ? '' : (r[i] ?? '').trim())

  const dates = dateOrder(body.map((r) => cell(r, cols.date)), ctx)
  const order = ctx.order ?? dates.order
  const amounts = [cols.amount, cols.debit, cols.credit].filter((i) => i !== undefined)
  const decimal = decimalMark(body.flatMap((r) => amounts.map((i) => cell(r, i))))

  type Raw = { date: string; note: string; raw: string; value: number; side: 'expense' | 'income' | null }
  const found: Raw[] = []
  let unread = 0
  for (const r of body) {
    if (r.every((c) => !c.trim())) continue
    const raw = cell(r, cols.note)
    if (NOT_DONE.test(cell(r, cols.status)) || BALANCE_LINE.test(raw)) continue
    const date = parseDate(cell(r, cols.date), order)
    const debit = Math.abs(parseAmount(cell(r, cols.debit), decimal) ?? 0)
    const credit = Math.abs(parseAmount(cell(r, cols.credit), decimal) ?? 0)
    const single = parseAmount(cell(r, cols.amount), decimal)
    let value: number | null = single
    let side: Raw['side'] = null
    if (debit || credit) {
      value = debit || credit
      side = debit ? 'expense' : 'income'
    }
    if (!date || value === null || date > ctx.today) {
      // A total or a footer has no date and no amount: only half-read movements count as unread.
      if (date || (value !== null && raw)) unread++
      continue
    }
    if (value === 0) continue
    if (!side && cols.type !== undefined) {
      const type = plain(cell(r, cols.type))
      side = TYPE_IN.test(type) ? 'income' : TYPE_OUT.test(type) ? 'expense' : null
    }
    found.push({ date, note: cleanNote(raw), raw, value, side })
  }
  if (found.length === 0) throw new StatementError('no_rows')

  const signed = found.some((f) => f.value < 0)
  const flipped = ctx.flip ?? cardSigns(found, signed)
  const kindOf = (f: Raw): 'expense' | 'income' => {
    let kind: 'expense' | 'income'
    if (signed) kind = f.value < 0 === !flipped ? 'expense' : 'income'
    else {
      kind = f.side ?? (PAY.test(plain(f.raw)) ? 'income' : 'expense')
      if (ctx.flip) kind = kind === 'expense' ? 'income' : 'expense'
    }
    return kind
  }

  found.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const kept = found.slice(0, MAX_ROWS)
  const left = ctx.entries.filter((e) => e.kind === 'expense' || e.kind === 'income')
  const rows = kept.map((f): StatementRow => {
    const kind = kindOf(f)
    const amount = Math.round(Math.abs(f.value) * 100) / 100
    const text = plain(f.raw)
    const base = { date: f.date, kind, amount, note: f.note, ...categoryOf(f.note, text, kind, ctx.examples) }
    // Banks post a purchase up to two days after it was made. Each entry explains one row only, so
    // two equal coffees in the file are not both hidden by the one that was logged.
    const twin = left.findIndex((e) => e.kind === kind && Math.abs(e.amount - amount) < 0.005 && gap(e.date, f.date) <= 2)
    if (twin >= 0) {
      left.splice(twin, 1)
      return { ...base, skip: 'duplicate' }
    }
    if (MOVE.test(text)) return { ...base, skip: 'move' }
    if (kind === 'income' && isPay(text, amount, ctx.monthlyIncome)) return { ...base, skip: 'salary' }
    return base
  })
  return { rows, unread, dropped: found.length - kept.length, order, ambiguousDates: dates.ambiguous, flipped }
}

// ---- the table: separator, header, columns ---------------------------------------------------

type Columns = { date: number; note?: number; amount?: number; debit?: number; credit?: number; type?: number; status?: number }

const NAMES: Record<keyof Columns, RegExp[]> = {
  // The first pattern that matches a header wins, so «Transaction date» beats «Posting date».
  date: [/^(transaction|trans\.?|started|purchase) date/, /^fecha( de)?( la)? (transaccion|operacion|compra|movimiento)/, /^(date|fecha|dia)$/, /\b(date|fecha)\b/],
  note: [/^(description|descripcion)/, /^(merchant|payee|comercio|establecimiento|concepto|detalle)/, /\b(description|descripcion|concepto|detalles?|name|memo|narrative|details|movimiento|reference|referencia)\b/],
  amount: [/^(amount|monto|valor|importe|cantidad)\b/, /\b(amount|monto|valor|importe)\b/],
  debit: [/^(debits?|debitos?|cargos?|retiros?|withdrawals?|egresos?|salidas?|paid out|money out)\b/, /\b(debit|debito|cargo) (amount|valor)\b/, /^(valor|monto) (debito|cargo)/],
  credit: [/^(credits?|creditos?|abonos?|deposits?|depositos?|ingresos?|entradas?|paid in|money in)\b/, /^(valor|monto) (credito|abono)/],
  type: [/^(type|tipo|transaction type|dr\/cr|cr\/dr|naturaleza)/],
  status: [/^(status|state|estado)$/],
}

function columnsOf(header: string[]): Columns | null {
  const names = header.map(plain)
  const taken = new Set<number>()
  const pick = (key: keyof Columns): number | undefined => {
    for (const re of NAMES[key]) {
      const i = names.findIndex((n, j) => !taken.has(j) && re.test(n) && !/\b(balance|saldo)\b/.test(n))
      if (i >= 0) {
        taken.add(i)
        return i
      }
    }
    return undefined
  }
  const date = pick('date')
  if (date === undefined) return null
  const debit = pick('debit')
  const credit = pick('credit')
  const amount = pick('amount')
  if (amount === undefined && debit === undefined && credit === undefined) return null
  return { date, debit, credit, amount, note: pick('note'), type: pick('type'), status: pick('status') }
}

function findTable(text: string): { cols: Columns; body: string[][] } | null {
  const tables = [',', ';', '\t', '|'].map((d) => parseCsv(text, d))
  // Banks print a name, an account and a period above the table: the header is the first line that
  // names a date and an amount.
  for (const rows of tables) {
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const cols = rows[i].length >= 2 ? columnsOf(rows[i]) : null
      if (cols) return { cols, body: rows.slice(i + 1) }
    }
  }
  // No header (some banks export only the rows): read the columns from what they hold.
  for (const rows of tables) {
    const cols = guessColumns(rows)
    if (cols) return { cols, body: rows }
  }
  return null
}

function guessColumns(rows: string[][]): Columns | null {
  const sample = rows.filter((r) => r.some((c) => c.trim())).slice(0, 30)
  const width = Math.max(0, ...sample.map((r) => r.length))
  if (sample.length === 0 || width < 2) return null
  const share = (i: number, test: (c: string) => boolean) => sample.filter((r) => test((r[i] ?? '').trim())).length / sample.length
  const all = Array.from({ length: width }, (_, i) => i)
  const isDate = (c: string) => parseDate(c, 'dmy') !== null || parseDate(c, 'mdy') !== null
  const date = all.find((i) => share(i, isDate) > 0.9)
  if (date === undefined) return null
  const amount = all.find((i) => i !== date && share(i, (c) => parseAmount(c, '.') !== null) > 0.9)
  if (amount === undefined) return null
  const length = (i: number) => sample.reduce((s, r) => s + (/\p{L}/u.test(r[i] ?? '') ? r[i].length : 0), 0)
  const note = all.filter((i) => i !== date && i !== amount).sort((a, b) => length(b) - length(a))[0]
  return { date, amount, note }
}

/** Rows of cells, with quotes («"Rosa, lunch"», «""») as RFC 4180 writes them. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') cell += text[++i]
      else quoted = false
    } else if (c === '"' && !cell.trim()) {
      quoted = true
      cell = ''
    } else if (c === delimiter) {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      rows.push([...row, cell])
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) rows.push([...row, cell])
  return rows
}

// ---- dates and amounts -----------------------------------------------------------------------

const MONTHS = ['jan|ene', 'feb', 'mar', 'apr|abr', 'may', 'jun', 'jul', 'aug|ago', 'sep|set', 'oct', 'nov', 'dec|dic']
const monthOf = (word: string) => MONTHS.findIndex((m) => new RegExp(`^(${m})`).test(plain(word))) + 1

export function parseDate(text: string, order: DateOrder): string | null {
  const t = text.trim()
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(t) ?? /^(\d{4})(\d{2})(\d{2})(?!\d)/.exec(t)
  if (m) return day(+m[1], +m[2], +m[3])
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(t)
  if (m) return order === 'dmy' ? day(year(m[3]), +m[2], +m[1]) : day(year(m[3]), +m[1], +m[2])
  m = /^(\d{1,2})[\s\-/.]+(?:de )?([\p{L}]{3,})\.?[\s\-/.,]+(?:de )?(\d{4}|\d{2})(?!\d)/iu.exec(t)
  if (m) return day(year(m[3]), monthOf(m[2]), +m[1])
  m = /^([\p{L}]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})(?!\d)/iu.exec(t)
  if (m) return day(+m[3], monthOf(m[1]), +m[2])
  return null
}

const year = (y: string) => (y.length === 2 ? 2000 + +y : +y)

function day(y: number, m: number, d: number): string | null {
  const date = new Date(y, m - 1, d)
  return y >= 1990 && y < 2100 && date.getMonth() === m - 1 && date.getDate() === d ? isoDay(date) : null
}

/** Day or month first: a 13th or later settles it, then a date in the future, then the currency. */
function dateOrder(dates: string[], ctx: StatementContext): { order: DateOrder; ambiguous: boolean } {
  const pairs = dates.map((d) => /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(d)).filter((m) => m !== null)
  if (pairs.some((m) => +m[1] > 12)) return { order: 'dmy', ambiguous: false }
  if (pairs.some((m) => +m[2] > 12)) return { order: 'mdy', ambiguous: false }
  const future = (o: DateOrder) => dates.some((d) => (parseDate(d, o) ?? '') > ctx.today)
  if (future('mdy') !== future('dmy')) return { order: future('mdy') ? 'dmy' : 'mdy', ambiguous: false }
  return { order: ctx.currency === 'USD' ? 'mdy' : 'dmy', ambiguous: pairs.some((m) => m[1] !== m[2]) }
}

/** Which mark separates the cents in this file: «1.234,56» or «1,234.56». «25.000» alone is a thousand. */
function decimalMark(cells: string[]): '.' | ',' {
  let comma = 0
  for (const c of cells) {
    const n = c.replace(/[^\d.,]/g, '')
    const last = Math.max(n.lastIndexOf('.'), n.lastIndexOf(','))
    if (last < 0) continue
    const mark = n[last]
    const both = n.includes('.') && n.includes(',')
    const cents = both || (n.length - last - 1 !== 3 && n.indexOf(mark) === last)
    comma += (cents === (mark === ',') ? 1 : -1) * (cents ? 100 : 1)
  }
  return comma > 0 ? ',' : '.'
}

/** «-$1,234.56», «(12.00)», «12.00-», «COP 25.000» → a signed number; null when it is not an amount. */
export function parseAmount(text: string, decimal: '.' | ','): number | null {
  const t = text.replace(/\u2212/g, '-').replace(/\b(US|USD|COP|MXN|EUR|CR|DR)\b|[$€\s\u00a0]/gi, '')
  if (!/^[(+-]?[+-]?[\d.,]*\d[\d.,]*[)-]?$/.test(t)) return null
  const digits = t.replace(/[^\d.,]/g, '')
  const n = Number(decimal === ',' ? digits.replace(/\./g, '').replace(',', '.') : digits.replace(/,/g, ''))
  if (!Number.isFinite(n)) return null
  return /[-(]/.test(t) ? -n : n
}

// ---- what a line says ------------------------------------------------------------------------

const NOT_DONE = /revert|declin|rechaz|fail|cancel|anulad/i
const BALANCE_LINE = /^\s*(opening|closing|beginning|ending|previous) balance|^\s*saldo (inicial|final|anterior)|^\s*total\b/i
const TYPE_IN = /\b(credit|credito|cr|abono|deposit|deposito|refund|ingreso|entrada|topup)\b|_credit/
const TYPE_OUT = /\b(debit|debito|dr|cargo|purchase|compra|retiro|sale|fee|egreso|salida|payment|pago|withdrawal)\b|_debit/
const PAY = /\b(payroll|salary|direct dep(osit)?|nomina|sueldo|salario|pago de nomina)\b/
// Between the user's own accounts, or cash they will log when they spend it.
const MOVE =
  /\b(payment (- )?thank you|autopay|(credit )?card (payment|pmt)|(online|internal) transfer|transfer (to|from) (my )?(savings|checking|card|account)|to savings|atm (cash )?(withdrawal|wdl)|cash withdrawal|pago (de )?(la )?(tarjeta|tc)\b|abono (a )?tarjeta|entre (mis )?cuentas|cuentas? propias?|traslado|(retiro|avance)( en)?( de)? (cajero|efectivo)|gracias por su pago|su pago)\b/

/** Card statements often write purchases as positive and payments as negative. Known shops decide. */
function cardSigns(found: { value: number; raw: string }[], signed: boolean): boolean {
  if (!signed) return false
  let votes = 0
  for (const f of found) if (merchant(plain(f.raw)) || guessCategory(f.raw).confidence >= 0.6) votes += f.value > 0 ? 1 : -1
  return votes > 0
}

/** The pay the goal already counts: it says so, or it is the month's income, whole or in halves. */
function isPay(text: string, amount: number, monthlyIncome: number): boolean {
  if (monthlyIncome <= 0) return false
  return PAY.test(text) || [monthlyIncome, monthlyIncome / 2].some((x) => Math.abs(amount - x) <= x * 0.02)
}

// How shops sign on a statement; everyday words are in categories.ts.
const MERCHANTS: [Category, RegExp][] = [
  ['food', /\b(uber ?\*? ?eats|doordash|dd ?\*|grubhub|instacart|whole ?foods|trader joe|safeway|kroger|aldi|walmart|costco|chipotle|dunkin|mcdonald|subway|burger king|domino|kfc|olimpica|jumbo|juan valdez|crepes|soriana|chedraui|la comer|ifood)/],
  ['transport', /\b(lyft|shell|chevron|exxon|exxonmobil|bp|terpel|primax|texaco|biomax|pemex|avianca|latam|wingo|delta air|united air|amtrak|mta|caltrain)\b/],
  ['bills', /\b(verizon|at&t|t-mobile|comcast|xfinity|con ?ed(ison)?|pg&e|epm|enel|codensa|vanti|etb|telmex|cfe|geico|sura|state farm)\b/],
  ['fun', /\b(hulu|prime video|max\.com|steam|playstation|xbox|cinemark|cine colombia|cinepolis|amc|ticketmaster|tuboleta|airbnb|booking)\b/],
  ['health', /\b(cvs|walgreens|rite aid|cruz verde|farmatodo|cafam|colsubsidio|bodytech|smart ?fit|planet fit)/],
  ['shopping', /\b(amzn|target|best ?buy|ikea|homecenter|home depot|zara|h&m|nike|adidas|alkosto|ktronix|liverpool|ebay|etsy|apple store)\b/],
]
const merchant = (text: string) => MERCHANTS.find(([, re]) => re.test(text))?.[0]

function categoryOf(note: string, text: string, kind: 'expense' | 'income', examples: Example[]): Pick<StatementRow, 'category' | 'confidence' | 'learnedFrom'> {
  if (kind === 'income') return { category: 'income', confidence: 0.9 }
  const shop = merchant(text)
  const general = shop ? { category: shop, confidence: 0.9 } : guessCategory(note)
  // What the user chose for this place before wins, as it does everywhere else in Closer.
  const past = sameWords(note, examples)
  if (past && past.category !== general.category) return { category: past.category, confidence: 0.95, learnedFrom: past.note }
  return past ? { category: past.category, confidence: 0.95 } : general
}

/** «POS PURCHASE 4821 STARBUCKS STORE #1234» → «Starbucks Store». Long numbers (cards, references) go. */
export function cleanNote(raw: string): string {
  const text = raw
    .replace(/^\s*((pos|debit card|card|checkcard|recurring) (purchase|payment|debit)|purchase authorized on( \d+\/\d+)?|compra (en|con tarjeta( en)?)|pago pse( a)?|compra)\b[\s:*-]*/i, '')
    .replace(/[#*]*[\dx*]{4,}/gi, ' ')
    .replace(/[*#_|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-.,:]+|[\s\-.,:]+$/g, '')
  const calm = text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s/&"(-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : text
  return calm.slice(0, 80).trim() || raw.trim().slice(0, 80) || '—'
}

function plain(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

const gap = (a: string, b: string) => Math.abs(daysBetween(a, b))

// ---- the sample the demo offers --------------------------------------------------------------

/** A made-up statement for the demo, as a bank in that language writes it. Its first line repeats a
 * purchase that is already in Closer, so the review has something to catch. */
export function sampleStatement(today: string, lang: 'en' | 'es', entries: Entry[], monthlyIncome: number): string {
  const known = [...entries].reverse().find((e) => e.kind === 'expense' && e.date < today)
  const es = lang === 'es'
  const lines: [number, string, string, number][] = [
    [2, 'STARBUCKS STORE 04821', 'JUAN VALDEZ CAFE 04821', -6.45],
    [2, 'NETFLIX.COM', 'NETFLIX.COM', -15.49],
    [3, 'LYFT *RIDE SUN 8PM', 'UBER *VIAJE', -11.8],
    [4, 'PAYMENT THANK YOU', 'PAGO TARJETA DE CREDITO', -240],
    [5, 'TRADER JOE S #552', 'EXITO CALLE 80', -38.27],
    [6, 'CVS/PHARMACY #08113', 'DROGUERIA CRUZ VERDE', -12.9],
    [7, 'ACME CORP PAYROLL', 'NOMINA ACME SAS', monthlyIncome / 2],
    [8, 'VENMO CASHOUT DESK SOLD', 'VENTA ESCRITORIO USADO', 85],
    [9, 'SQ *BLUE DOOR STUDIO', 'ESTUDIO PUERTA AZUL', -22],
  ]
  if (known) lines.unshift([daysBetween(known.date, today), known.note.toUpperCase(), known.note.toUpperCase(), -known.amount])
  const date = (ago: number) => {
    const [y, m, d] = addDays(today, -ago).split('-')
    return es ? `${d}/${m}/${y}` : `${m}/${d}/${y}`
  }
  const money = (n: number) => (es ? Math.abs(n).toFixed(2).replace('.', ',') : n.toFixed(2))
  if (es) return ['Fecha;Descripción;Débito;Crédito', ...lines.map(([ago, , note, n]) => `${date(ago)};${note};${n < 0 ? money(n) : ''};${n > 0 ? money(n) : ''}`)].join('\n')
  return ['Transaction Date,Description,Amount', ...lines.map(([ago, note, , n]) => `${date(ago)},"${note.replace(/"/g, '')}",${money(n)}`)].join('\n')
}
