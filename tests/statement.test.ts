// Reading a bank statement: the formats banks really export, and what must not be counted twice.
import { describe, expect, it } from 'vitest'

import { demoData } from '@/lib/demo'
import { cleanNote, decodeStatement, MAX_ROWS, parseAmount, parseCsv, parseDate, readStatement, sampleStatement, StatementError, type StatementContext } from '@/lib/statement'

const ctx = (over: Partial<StatementContext> = {}): StatementContext => ({ today: '2026-12-23', currency: 'USD', entries: [], examples: [], monthlyIncome: 0, ...over })
const short = (text: string, over: Partial<StatementContext> = {}) =>
  readStatement(text, ctx(over)).rows.map((r) => [r.date, r.kind, r.amount, r.category, r.note, ...(r.skip ? [r.skip] : [])])

describe('the formats banks export', () => {
  it('a US bank: month first, one signed amount, quotes and thousands', () => {
    const csv = 'Details,Posting Date,Description,Amount,Type,Balance\r\nDEBIT,12/18/2026,"TRADER JOE S #552, NY",-1038.27,DEBIT_CARD,"1,200.10"\r\nCREDIT,12/15/2026,"DESK ""SOLD""","1,085.00",ACH_CREDIT,900.00\r\n'
    expect(short(csv)).toEqual([
      ['2026-12-18', 'expense', 1038.27, 'food', 'Trader Joe S 552, Ny'],
      ['2026-12-15', 'income', 1085, 'income', 'Desk "Sold"'],
    ])
  })

  it('a Colombian bank: lines above the table, day first, debit and credit columns, «25.000,00»', () => {
    const csv = 'Banco Ejemplo\nCuenta;****1234\n\nFecha;Descripción;Débito;Crédito;Saldo\n18/12/2026;COMPRA EN EXITO CALLE 80;125.400,00;;900.000,00\n17/12/2026;VENTA BICICLETA;;350.000,00;1.025.400,00\n;TOTAL;125.400,00;350.000,00;\n'
    const s = readStatement(csv, ctx({ currency: 'COP' }))
    expect(s.rows.map((r) => [r.date, r.kind, r.amount, r.category, r.note])).toEqual([
      ['2026-12-18', 'expense', 125400, 'food', 'Exito Calle 80'],
      ['2026-12-17', 'income', 350000, 'income', 'Venta Bicicleta'],
    ])
    expect(s.unread).toBe(0) // the total is not a movement
  })

  it('whole pesos: «25.000» is twenty-five thousand', () => {
    expect(short('Fecha;Concepto;Valor\n20/12/2026;TAXI;-25.000\n19/12/2026;ARRIENDO;-1.800.000', { currency: 'COP' }).map((r) => r[2])).toEqual([25000, 1800000])
  })

  it('a card statement writes purchases as positive and payments as negative', () => {
    const csv = 'Date,Description,Amount\n12/18/2026,STARBUCKS,6.45\n12/17/2026,UBER *TRIP,11.80\n12/16/2026,AUTOPAY,-240.00'
    const s = readStatement(csv, ctx())
    expect(s.flipped).toBe(true)
    expect(s.rows.map((r) => [r.kind, r.skip])).toEqual([['expense', undefined], ['expense', undefined], ['income', 'move']])
    expect(readStatement(csv, ctx({ flip: false })).rows[0].kind).toBe('income')
  })

  it('a type column decides when the amounts carry no sign', () => {
    expect(short('Date,Name,Amount,Type\n2026-12-18,Corner shop,9.00,Debit\n2026-12-17,Refund shoes,40.00,Credit').map((r) => r[1])).toEqual(['expense', 'income'])
  })

  it('no header: the columns are read from what they hold', () => {
    expect(short('"12/18/2026","-9.50","*","","TAXI TO WORK"\n"12/17/2026","-14.00","*","","LUNCH"')).toEqual([
      ['2026-12-18', 'expense', 9.5, 'transport', 'Taxi To Work'],
      ['2026-12-17', 'expense', 14, 'food', 'Lunch'],
    ])
  })

  it('declined and reverted movements are left out', () => {
    expect(short('Type,Started Date,Description,Amount,State\nCARD,2026-12-18 10:22:01,Metro,-2.90,COMPLETED\nCARD,2026-12-18 10:20:00,Metro,-2.90,REVERTED')).toHaveLength(1)
  })
})

describe('dates and amounts', () => {
  it('reads the ways banks write a date', () => {
    for (const d of ['2026-12-05', '2026/12/5', '20261205', '05 Dec 2026', '5-dic-26', '5 de diciembre de 2026', 'Dec 5, 2026', '05/12/2026']) expect(parseDate(d, 'dmy'), d).toBe('2026-12-05')
    expect(parseDate('12/05/2026', 'mdy')).toBe('2026-12-05')
    for (const d of ['', 'Total', '31/02/2026', '12/2026']) expect(parseDate(d, 'dmy'), d).toBeNull()
  })

  it('day or month first: a day past 12 settles it, then the future, then the currency, and it asks', () => {
    const one = (date: string, over: Partial<StatementContext> = {}) => {
      const s = readStatement(`Date,Description,Amount\n${date},Taxi,-9`, ctx(over))
      return [s.rows[0].date, s.ambiguousDates]
    }
    expect(one('18/12/2026')).toEqual(['2026-12-18', false])
    expect(one('02/12/2026', { currency: 'COP' })).toEqual(['2026-12-02', true])
    expect(one('02/12/2026')).toEqual(['2026-02-12', true])
    expect(one('02/12/2026', { order: 'dmy', today: '2026-12-23' })[0]).toBe('2026-12-02')
    expect(one('11/12/2026', { today: '2026-11-30' })).toEqual(['2026-11-12', false]) // 11 December has not happened
  })

  it('reads signs, brackets and currency marks', () => {
    expect(['-$1,234.56', '(12.00)', '12.00-', 'USD 5', '+7', '\u22123.10'].map((x) => parseAmount(x, '.'))).toEqual([-1234.56, -12, -12, 5, 7, -3.1])
    expect(parseAmount('$ 1.234,56', ',')).toBe(1234.56)
    for (const x of ['', '-', 'N/A', '12/05/2026']) expect(parseAmount(x, '.'), x).toBeNull()
  })

  it('quotes keep separators and line breaks inside a cell', () => {
    expect(parseCsv('a,"b, ""c""\nd",e\n', ',')).toEqual([['a', 'b, "c"\nd', 'e']])
  })
})

describe('nothing is counted twice', () => {
  const csv = 'Date,Description,Amount\n12/18/2026,COFFEE,-4.50\n12/18/2026,COFFEE,-4.50\n12/17/2026,PAYMENT THANK YOU,-240\n12/15/2026,ACME PAYROLL,2400\n12/14/2026,DESK SOLD,85'

  it('one logged coffee hides one of two, even if the bank posted it two days later', () => {
    const skips = readStatement(csv, ctx({ entries: [{ date: '2026-12-16', kind: 'expense', amount: 4.5 }] })).rows.map((r) => r.skip)
    expect(skips.slice(0, 2)).toEqual(['duplicate', undefined])
  })

  it('a transfer with the same amount is not a duplicate of a purchase', () => {
    expect(readStatement(csv, ctx({ entries: [{ date: '2026-12-18', kind: 'transfer', amount: 4.5 }] })).rows[0].skip).toBeUndefined()
  })

  it('moves between own accounts, and pay the goal already counts, arrive unticked', () => {
    expect(readStatement(csv, ctx({ monthlyIncome: 4800 })).rows.map((r) => r.skip)).toEqual([undefined, undefined, 'move', 'salary', undefined])
    // With no monthly income in the goal, the pay is new money.
    expect(readStatement(csv, ctx()).rows[3].skip).toBeUndefined()
  })
})

describe('what a line says', () => {
  it('drops the bank’s noise and card numbers, and calms the capitals', () => {
    expect(cleanNote('POS PURCHASE 4821 STARBUCKS STORE #12345')).toBe('Starbucks Store')
    expect(cleanNote('Compra en ÉXITO 4111111111111111')).toBe('ÉXITO'.charAt(0) + 'xito')
    expect(cleanNote('Lunch at Rosa’s')).toBe('Lunch at Rosa’s')
    expect(cleanNote('x'.repeat(200))).toHaveLength(80)
  })

  it('the category the user chose for a place wins, and it says so', () => {
    const [r] = readStatement('Date,Description,Amount\n12/18/2026,LUNCH AT ROSAS,-14', ctx({ examples: [{ note: 'Lunch at Rosas', category: 'fun' }] })).rows
    expect(r).toMatchObject({ category: 'fun', learnedFrom: 'Lunch at Rosas' })
  })

  it('an unknown shop is «other», for the user to check', () => {
    expect(readStatement('Date,Description,Amount\n12/18/2026,SQ *BLUE DOOR,-14', ctx()).rows[0]).toMatchObject({ category: 'other', confidence: 0.3, note: 'Sq Blue Door' })
  })
})

describe('files that are not a statement', () => {
  const code = (fn: () => unknown) => {
    try {
      fn()
    } catch (e) {
      return e instanceof StatementError ? e.code : e
    }
  }
  const bytes = (s: string) => new TextEncoder().encode(s)

  it('says what is wrong', () => {
    expect(code(() => decodeStatement(bytes('PK\u0003\u0004xlsx')))).toBe('not_csv')
    expect(code(() => decodeStatement(bytes('%PDF-1.7')))).toBe('not_csv')
    expect(code(() => readStatement('hello\nworld', ctx()))).toBe('no_columns')
    expect(code(() => readStatement('', ctx()))).toBe('no_columns')
    expect(code(() => readStatement('Date,Description,Amount\n', ctx()))).toBe('no_rows')
  })

  it('reads the Windows encoding and Excel’s UTF-16', () => {
    expect(decodeStatement(new Uint8Array([0x44, 0xe9, 0x62, 0x69, 0x74, 0x6f]))).toBe('Débito')
    expect(decodeStatement(new Uint8Array([0xff, 0xfe, 0x41, 0x00])).replace(/^\uFEFF/, '')).toBe('A')
    expect(decodeStatement(bytes('Débito'))).toBe('Débito')
  })

  it('keeps the newest rows of a very long file and says how many it left out', () => {
    const lines = Array.from({ length: MAX_ROWS + 20 }, (_, i) => `2026-${String(1 + (i % 11)).padStart(2, '0')}-10,Taxi,-${i + 1}`)
    const s = readStatement(['Date,Description,Amount', ...lines].join('\n'), ctx())
    expect([s.rows.length, s.dropped]).toEqual([MAX_ROWS, 20])
    expect(s.rows[0].date).toBe('2026-11-10')
  })
})

it('the demo’s sample reads the same in both languages, and shows one of each case', () => {
  for (const lang of ['en', 'es'] as const) {
    const demo = demoData('2026-12-23', lang)
    const s = readStatement(sampleStatement('2026-12-23', lang, demo.entries, demo.goal.monthlyIncome), ctx({ entries: demo.entries, monthlyIncome: demo.goal.monthlyIncome }))
    expect(s.rows).toHaveLength(10)
    expect(s.unread).toBe(0)
    expect(s.rows.filter((r) => r.skip).map((r) => r.skip).sort(), lang).toEqual(['duplicate', 'move', 'salary'])
    expect(s.rows.filter((r) => !r.skip).map((r) => (r.kind === 'income' ? 1 : -1) * r.amount), lang).toEqual([-6.45, -15.49, -11.8, -38.27, -12.9, 85, -22])
    expect(s.rows.filter((r) => !r.skip).map((r) => r.category), lang).toEqual(['food', 'fun', 'transport', 'food', 'health', 'income', 'other'])
  }
})
