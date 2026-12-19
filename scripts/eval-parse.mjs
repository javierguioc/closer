// How well does Closer understand the way people say what they spent? A fixed, labelled set of
// sentences (English and Spanish, Colombian and Mexican money words, several items per sentence)
// is sent to a running Closer the way the demo sends it, and every entry it returns is compared
// with the label: amount (to the cent), kind (expense or income) and category.
//   node scripts/eval-parse.mjs [base-url] [--out docs/proof/eval-parse.md]
// It uses the demo's daily allowance (25 calls of its 30), so run it at most once a day per address.
import { writeFileSync } from 'node:fs'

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

const headers = { 'content-type': 'application/json', 'x-closer-demo': '1' }
const health = await (await fetch(`${base}/api/health`)).json().catch(() => ({}))
const rows = []
let items = 0
let amountOk = 0
let kindOk = 0
let categoryOk = 0
let exactSentences = 0
let fallbacks = 0
const started = Date.now()

for (const [text, lang, want] of SET) {
  const res = await fetch(`${base}/api/ai/parse`, { method: 'POST', headers, body: JSON.stringify({ text, lang, examples: [] }) })
  const body = await res.json().catch(() => ({}))
  if (res.status !== 200) throw new Error(`${res.status} on "${text}": ${JSON.stringify(body)}`)
  if (body.fallback) fallbacks += 1
  const got = [...(body.entries ?? [])]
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
    marks.push(`${amount} ${category}: ${a ? '' : 'amount ✗ '}${a && !k ? `kind ${e.kind} ✗ ` : ''}${a && k && !c ? `category ${e.category} ✗` : ''}${a && k && c ? '✓' : ''}`)
  }
  if (allOk) exactSentences += 1
  rows.push({ text, lang, ok: allOk, marks, provider: body.provider })
  console.log(`${allOk ? 'OK  ' : 'MISS'} ${text} — ${marks.join(' · ')}`)
}

const pct = (n, d) => `${((100 * n) / d).toFixed(1)} %`
const summary = [
  `sentences fully right: ${exactSentences}/${SET.length} (${pct(exactSentences, SET.length)})`,
  `amounts right: ${amountOk}/${items} (${pct(amountOk, items)})`,
  `expense or income right: ${kindOk}/${items} (${pct(kindOk, items)})`,
  `category right: ${categoryOk}/${items} (${pct(categoryOk, items)})`,
  `answered by: ${health.ai ?? '?'}${fallbacks ? `, ${fallbacks} fell back to the rules engine` : ''}; ${((Date.now() - started) / 1000).toFixed(1)} s in all`,
]
console.log(`\n${summary.join('\n')}`)

if (out) {
  const day = new Date().toISOString().slice(0, 10)
  const md = `# Evaluation: words → entries (${day})

\`node scripts/eval-parse.mjs ${base} --out ${out}\` sent ${SET.length} labelled sentences (${items} expenses
and incomes, English and Spanish, with money words such as *25 mil*, *12k*, *40 lucas* and *1,5
millones*) to the live app's \`/api/ai/parse\`, the way the demo does, with no past entries to learn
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
