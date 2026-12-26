// How well does Closer understand the way people say what they spent? A fixed, labelled set of
// sentences (English and Spanish, Colombian and Mexican money words, several items per sentence)
// is sent to a running Closer the way the demo sends it, and every entry it returns is compared
// with the label: amount (to the cent), kind (expense or income) and category.
//   node scripts/eval-parse.mjs [base-url] [--out docs/proof/eval-parse.md]
// With the owner's key (scripts/owner-key.mjs) it does not use the visitors' daily allowance.
import { writeFileSync } from 'node:fs'

import { ownerHeaders } from './owner-key.mjs'

const args = process.argv.slice(2)
const base = (args.find((a) => /^https?:/.test(a)) ?? 'http://localhost:3000').replace(/\/$/, '')
const outIdx = args.indexOf('--out')
const out = outIdx >= 0 ? args[outIdx + 1] : null

// [sentence, lang, [[amount, category, kind?], ...]] — kind defaults to expense.
const SET = [
  ['lunch 14 and uber 9.50 on my card', 'en', [[14, 'food'], [9.5, 'transport']]],
  ['groceries 62.30 and gas 40', 'en', [[62.3, 'food'], [40, 'transport']]],
  ['netflix 15.99, spotify 11.99 and the gym 35', 'en', [[15.99, 'fun'], [11.99, 'fun'], [35, 'health']]],
  ['rent 1450', 'en', [[1450, 'home']]],
  ['electricity bill 84 and internet 55', 'en', [[84, 'bills'], [55, 'bills']]],
  ['pharmacy 23.40 and a doctor visit 60', 'en', [[23.4, 'health'], [60, 'health']]],
  ['two movie tickets 28 and popcorn 9', 'en', [[28, 'fun'], [9, 'food']]],
  ['new sneakers 120', 'en', [[120, 'shopping']]],
  ['online course 49 and a book 18', 'en', [[49, 'education'], [18, 'education']]],
  ['donated 25 to the food bank', 'en', [[25, 'giving']]],
  ['got paid 3200 salary', 'en', [[3200, 'income', 'income']]],
  ['coffee 4.50, parking 6 and a sandwich 8.75', 'en', [[4.5, 'food'], [6, 'transport'], [8.75, 'food']]],
  ['almuerzo 25 mil y uber 12k', 'es', [[25000, 'food'], [12000, 'transport']]],
  ['mercado en el éxito 180 mil', 'es', [[180000, 'food']]],
  ['arriendo 1,2 millones y administración 250 mil', 'es', [[1200000, 'home'], [250000, 'home']]],
  ['tinto 3 mil y empanada 2.500', 'es', [[3000, 'food'], [2500, 'food']]],
  ['gasolina 90 mil y peaje 12 mil', 'es', [[90000, 'transport'], [12000, 'transport']]],
  ['recibo de la luz 95 mil y el internet 80 mil', 'es', [[95000, 'bills'], [80000, 'bills']]],
  ['droguería 35 mil', 'es', [[35000, 'health']]],
  ['cine 40 lucas', 'es', [[40000, 'fun']]],
  ['me pagaron el freelance 1,5 millones', 'es', [[1500000, 'income', 'income']]],
  ['unos tenis 220 mil y una camisa 60 mil', 'es', [[220000, 'shopping'], [60000, 'shopping']]],
  ['tacos 85 pesos y el metro 5', 'es', [[85, 'food'], [5, 'transport']]],
  ['curso de inglés 150 mil', 'es', [[150000, 'education']]],
  ['le di 20 mil a la fundación', 'es', [[20000, 'giving']]],
]

// A held-out set written after the prompt was tuned on SET, run with --heldout: words the fixes
// never saw, so its score says how well the fixes generalize.
const HELDOUT = [
  ['brunch with friends 32 and a cab home 14', 'en', [[32, 'food'], [14, 'transport']]],
  ['water bill 41.20', 'en', [[41.2, 'bills']]],
  ['dentist 90 and vitamins 17.50', 'en', [[90, 'health'], [17.5, 'health']]],
  ['concert tickets 75', 'en', [[75, 'fun']]],
  ['a jacket 89.99 and a birthday gift 30', 'en', [[89.99, 'shopping'], [30, 'shopping']]],
  ['tipped the delivery guy 5', 'en', [[5, 'giving']]],
  ['freelance invoice paid 850', 'en', [[850, 'income', 'income']]],
  ['domicilio de rappi 38 mil', 'es', [[38000, 'food']]],
  ['parqueadero 8 mil y taxi 15 mil', 'es', [[8000, 'transport'], [15000, 'transport']]],
  ['medicamentos 62 mil', 'es', [[62000, 'health']]],
  ['factura del celular 55 mil', 'es', [[55000, 'bills']]],
  ['me consignaron el sueldo 3,8 millones', 'es', [[3800000, 'income', 'income']]],
  ['matrícula de la universidad 2 millones', 'es', [[2000000, 'education']]],
  ['un corrientazo 15 mil y una gaseosa 4 mil', 'es', [[15000, 'food'], [4000, 'food']]],
  ['regalé 50 mil para la colecta', 'es', [[50000, 'giving']]],
]

// The way people really type on a phone, run with --messy: typos, no accents, slang, the amount
// first or split by words, a question or a plan that is not an expense ([] = nothing to add).
const MESSY = [
  ['almorse 18mil', 'es', [[18000, 'food']]],
  ['uber 12.500 y unas papitas 3.800', 'es', [[12500, 'transport'], [3800, 'food']]],
  ['me gaste como 40 mil en el d1', 'es', [[40000, 'food']]],
  ['gané 500 mil vendiendo la bici', 'es', [[500000, 'income', 'income']]],
  ['recibí 200 mil de mi mamá', 'es', [[200000, 'income', 'income']]],
  ['vendí el celular viejo en 350 mil', 'es', [[350000, 'income', 'income']]],
  ['me pagó juan los 80 mil que me debía', 'es', [[80000, 'income', 'income']]],
  ['cobré 1.200.000 del freelance y pagué 90 mil de luz', 'es', [[1200000, 'income', 'income'], [90000, 'bills']]],
  ['ps pagué el arriendo 1.350.000', 'es', [[1350000, 'home']]],
  ['25 lks en polas con los parceros', 'es', [[25000, 'fun']]],
  ['le puse 50 mil de gasolina a la moto', 'es', [[50000, 'transport']]],
  ['me regalaron 100 mil de cumpleaños', 'es', [[100000, 'income', 'income']]],
  ['2 empanadas a 2500 cada una', 'es', [[5000, 'food']]],
  ['medio millon en el mercado del mes', 'es', [[500000, 'food']]],
  ['cuanto me falta para la meta?', 'es', []],
  ['hoy no gasté nada', 'es', []],
  ['starbuks 6.75', 'en', [[6.75, 'food']]],
  ['$14.20 chipotle', 'en', [[14.2, 'food']]],
  ['ubr to the airport 34', 'en', [[34, 'transport']]],
  ['split dinner w sam, my half was 22', 'en', [[22, 'food']]],
  ['2 coffees at 4 each', 'en', [[8, 'food']]],
  ['spent like 60 bucks at target', 'en', [[60, 'shopping']]],
  ['1,250 rent', 'en', [[1250, 'home']]],
  ['mom sent me 100', 'en', [[100, 'income', 'income']]],
  ['sold my old bike for 150', 'en', [[150, 'income', 'income']]],
  ['refund from amazon 32.99', 'en', [[32.99, 'income', 'income']]],
  ['gas 45 n snacks 7', 'en', [[45, 'transport'], [7, 'food']]],
  ['how am I doing?', 'en', []],
]
// Written after the fixes that MESSY led to and never used to tune them, run with --messy --heldout.
const MESSY_HELDOUT = [
  ['desayune 9 mil', 'es', [[9000, 'food']]],
  ['me consigno la empresa 2.800.000', 'es', [[2800000, 'income', 'income']]],
  ['mi papá me mandó 150 mil', 'es', [[150000, 'income', 'income']]],
  ['pagué la u 3.450.000', 'es', [[3450000, 'education']]],
  ['3 cervezas a 7 mil cada una', 'es', [[21000, 'fun']]],
  ['taxii 14 lucas', 'es', [[14000, 'transport']]],
  ['me devolvieron 60 mil de la chaqueta', 'es', [[60000, 'income', 'income']]],
  ['le mandé 100 mil a mi hermano', 'es', [[100000, 'giving']]],
  ['pastillas pal dolor 12 mil', 'es', [[12000, 'health']]],
  ['agua y luz 160 mil', 'es', [[160000, 'bills']]],
  ['que me recomiendas para ahorrar?', 'es', []],
  ['grocries 54.10', 'en', [[54.1, 'food']]],
  ['my boss paid me 1,900', 'en', [[1900, 'income', 'income']]],
  ['4 bus tickets at 2.50 each', 'en', [[10, 'transport']]],
  ['bday present for dad 45', 'en', [[45, 'shopping']]],
  ['elec bill 71 n wifi 50', 'en', [[71, 'bills'], [50, 'bills']]],
  ['earned 80 babysitting', 'en', [[80, 'income', 'income']]],
  ['nothing today', 'en', []],
]
// A third set, written once every fix was in and before its first run: the honest score (--fresh).
const FRESH = [
  ['me comi una hamburguesa 28 mil', 'es', [[28000, 'food']]],
  ['llené el tanque 120.000', 'es', [[120000, 'transport']]],
  ['me entró la quincena 1.900.000', 'es', [[1900000, 'income', 'income']]],
  ['cobré el arriendo del apto 1.100.000', 'es', [[1100000, 'income', 'income']]],
  ['5 pasajes a 3.200 cada uno', 'es', [[16000, 'transport']]],
  ['corte de pelo 30 lucas', 'es', [[30000, 'other']]],
  ['la muela me salió en 250 mil', 'es', [[250000, 'health']]],
  ['audifonos nuevos 180mil', 'es', [[180000, 'shopping']]],
  ['recarga del cel 20 mil', 'es', [[20000, 'bills']]],
  ['envié 80 mil a mi abuela', 'es', [[80000, 'giving']]],
  ['arrendo 950 mil y mercdo 210 mil', 'es', [[950000, 'home'], [210000, 'food']]],
  ['ya casi llego?', 'es', []],
  ['grabbed tacos w the guys 18.40', 'en', [[18.4, 'food']]],
  ['train tix 27', 'en', [[27, 'transport']]],
  ['sold some old books 35', 'en', [[35, 'income', 'income']]],
  ['tax refund came in 640', 'en', [[640, 'income', 'income']]],
  ['hulu 9.99 n phone bill 45', 'en', [[9.99, 'fun'], [45, 'bills']]],
  ['3 t shirts at 15 each', 'en', [[45, 'shopping']]],
  ['antibiotics 22', 'en', [[22, 'health']]],
  ['no spending today!', 'en', []],
]
// Sentences with a name in them: the note must keep it, or a correction has nothing to hold on to.
const NAMES = [
  ['lunch at Rosa’s diner 14', 'en', 'rosa'],
  ['dinner at Rosa’s diner 18', 'en', 'rosa'],
  ['coffee with Ana at Blue Bottle 6', 'en', 'ana'],
  ['groceries at Trader Joe’s 52', 'en', 'joe'],
  ['haircut with Marco 25', 'en', 'marco'],
  ['almuerzo donde doña Rosa 14 mil', 'es', 'rosa'],
  ['cena en Andrés 90 mil', 'es', 'andr'],
  ['regalo para Lucía 60 mil', 'es', 'luc'],
  ['cervezas con Pipe 40 mil', 'es', 'pipe'],
  ['mercado en el Éxito 180 mil', 'es', 'xito'],
]
const heldout = args.includes('--heldout')
const messy = args.includes('--messy')
const fresh = args.includes('--fresh')
const RUN = fresh ? FRESH : messy ? (heldout ? MESSY_HELDOUT : MESSY) : heldout ? HELDOUT : SET

// --history sends what a real user's app sends: their own past notes and categories (the demo's
// Alex, plus a few Spanish ones). It checks that the memory, which overrules the model when it
// clearly matches, never pulls a right category wrong.
const HISTORY = [
  ['Groceries', 'food'], ['Metro', 'transport'], ['Tacos with the team', 'food'], ['Internet + phone', 'bills'],
  ['Bakery', 'food'], ['Lunch at the corner place', 'food'], ['Uber to work', 'transport'], ['Sushi lunch', 'food'],
  ['Bus card top-up', 'transport'], ['Coffee', 'food'], ['Salad bowl', 'food'], ['Concert tickets', 'fun'],
  ['Movie night', 'fun'], ['Rent', 'home'], ['Streaming plan', 'fun'], ['Birthday gift', 'shopping'],
  ['Pharmacy', 'health'], ['Headphones', 'shopping'], ['Weekend trip: cabin', 'fun'],
  ['Almuerzo', 'food'], ['Mercado en el Éxito', 'food'], ['Arriendo', 'home'], ['Droguería', 'health'],
  ['Tinto', 'food'], ['Gasolina', 'transport'], ['Netflix', 'fun'],
].map(([note, category]) => ({ note, category }))
const history = args.includes('--history')

const headers = { 'content-type': 'application/json', 'x-closer-demo': '1', ...ownerHeaders(base) }
const health = await (await fetch(`${base}/api/health`)).json().catch(() => ({}))
const rows = []
let items = 0
let amountOk = 0
let kindOk = 0
let categoryOk = 0
let exactSentences = 0
let fallbacks = 0
const started = Date.now()

for (const [text, lang, want] of RUN) {
  const res = await fetch(`${base}/api/ai/parse`, { method: 'POST', headers, body: JSON.stringify({ text, lang, examples: history ? HISTORY : [] }) })
  const body = await res.json().catch(() => ({}))
  if (res.status !== 200) throw new Error(`${res.status} on "${text}": ${JSON.stringify(body)}`)
  if (body.fallback) fallbacks += 1
  const got = [...(body.entries ?? [])]
  // «2 coffees at 4 each» as two entries of 4 is right too: the same money, in the same category.
  if (want.length === 1 && got.length > 1 && got.every((e) => e.category === got[0].category && e.kind === got[0].kind)) {
    const sum = got.reduce((n, e) => n + e.amount, 0)
    if (Math.abs(sum - want[0][0]) < 0.005) got.splice(0, got.length, { ...got[0], amount: sum })
  }
  let allOk = got.length === want.length
  const marks = []
  for (const [amount, category, kind = 'expense'] of want) {
    items += 1
    // Match each label with the returned entry of the same amount (order may differ).
    const i = got.findIndex((e) => Math.abs(e.amount - amount) < 0.005)
    const e = i >= 0 ? got.splice(i, 1)[0] : null
    const a = Boolean(e)
    const k = a && e.kind === kind
    const c = a && (kind === 'income' ? e.kind === 'income' : e.category === category)
    amountOk += a
    kindOk += k
    categoryOk += c
    if (!(a && k && c)) allOk = false
    marks.push(`${amount} ${category}: ${a ? '' : `amount ✗ (got ${got.map((x) => x.amount).join(', ') || 'nothing'}) `}${a && !k ? `kind ${e.kind} ✗ ` : ''}${a && k && !c ? `category ${e.category} ✗` : ''}${a && k && c ? '✓' : ''}`)
  }
  if (!want.length) marks.push(got.length ? `nothing to add, got ${got.map((e) => `${e.amount} ${e.note}`).join(', ')} ✗` : 'nothing to add ✓')
  if (allOk) exactSentences += 1
  rows.push({ text, lang, ok: allOk, marks, provider: body.provider })
  console.log(`${allOk ? 'OK  ' : 'MISS'} ${text} — ${marks.join(' · ')}`)
}

let namesKept = 0
for (const [text, lang, name] of args.includes('--names') ? NAMES : []) {
  const res = await fetch(`${base}/api/ai/parse`, { method: 'POST', headers, body: JSON.stringify({ text, lang, examples: [] }) })
  const note = (await res.json()).entries?.[0]?.note ?? ''
  const kept = note.toLowerCase().includes(name)
  namesKept += kept
  console.log(`${kept ? 'OK  ' : 'MISS'} ${text} — «${note}»`)
}

const pct = (n, d) => `${((100 * n) / d).toFixed(1)} %`
const summary = [
  `sentences fully right: ${exactSentences}/${RUN.length} (${pct(exactSentences, RUN.length)})`,
  `amounts right: ${amountOk}/${items} (${pct(amountOk, items)})`,
  `expense or income right: ${kindOk}/${items} (${pct(kindOk, items)})`,
  `category right: ${categoryOk}/${items} (${pct(categoryOk, items)})`,
  ...(args.includes('--names') ? [`names kept in the note: ${namesKept}/${NAMES.length}`] : []),
  `answered by: ${health.ai ?? '?'}${fallbacks ? `, ${fallbacks} fell back to the rules engine` : ''}; ${((Date.now() - started) / 1000).toFixed(1)} s in all`,
]
console.log(`\n${summary.join('\n')}`)

if (out) {
  const day = new Date().toISOString().slice(0, 10)
  const md = `# Evaluation: words → entries${messy || fresh ? ', the way people type' : ''}${heldout || fresh ? ', held-out set' : ''}${history ? ', with a user’s history' : ''} (${day})

\`node scripts/eval-parse.mjs ${base}${fresh ? ' --fresh' : ''}${messy ? ' --messy' : ''}${heldout ? ' --heldout' : ''}${history ? ' --history' : ''} --out ${out}\` sent ${RUN.length} labelled sentences (${items} expenses
and incomes, English and Spanish, with money words such as *25 mil*, *12k*, *40 lucas* and *1,5
millones*) to ${/localhost/.test(base) ? 'a local server running the same code with the same Bedrock model (the live app\'s demo allowance for the day was used up), at its' : 'the live app\'s'} \`/api/ai/parse\`, the way the demo does, with ${history ? 'a user’s past entries' : 'no past entries'} to learn
from. An entry counts as right when its amount matches to the cent, its kind (expense or income)
matches, and its category matches the label.

${summary.map((s) => `- ${s}`).join('\n')}

| | Sentence | Result |
| --- | --- | --- |
${rows.map((r) => `| ${r.ok ? '✓' : '✗'} | ${r.text} (${r.lang}) | ${r.marks.join(' · ')} |`).join('\n')}

Labels are one reasonable answer: a gym can be *health* or *fun*, and a miss here is often a
judgement call. The user fixes a category with one tap, and Closer learns that correction for next
time (Titan embeddings, nearest to the user's own past entries first).
`
  writeFileSync(out, md)
  console.log(`\nwrote ${out}`)
}
