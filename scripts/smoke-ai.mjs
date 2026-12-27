// Live smoke test of every AI path against a running Closer (local dev server or a deployment):
//   node scripts/smoke-ai.mjs [base-url]          default http://localhost:3000
// It calls the routes as the demo does (x-closer-demo: 1), so it needs no account, and it
// expects Bedrock (`/api/health` → ai: "bedrock"). Each check prints OK or FAIL; exit code 1
// if any fails. Uses tests/fixtures/receipt.jpg: an invented café receipt whose total is 17.50.
import { readFileSync } from 'node:fs'

import { ownerHeaders } from './owner-key.mjs'

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const owner = ownerHeaders(base)
const headers = { 'content-type': 'application/json', 'x-closer-demo': '1', ...owner }
let failed = 0

function check(name, ok, detail) {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failed += 1
}

async function post(path, body) {
  const res = await fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

const health = await (await fetch(`${base}/api/health`)).json()
check('health: Bedrock answers', health.ai === 'bedrock', JSON.stringify(health))

// 1. Words → entries (Nova Lite), Spanish money words included.
const parsed = await post('/api/ai/parse', { text: 'almuerzo 25 mil y uber 12k', lang: 'es', examples: [] })
const amounts = (parsed.body.entries ?? []).map((e) => e.amount).sort((a, b) => a - b)
check('parse: two entries, 12,000 and 25,000', parsed.status === 200 && !parsed.body.fallback && amounts.join() === '12000,25000', JSON.stringify(parsed.body.entries))
const cats = Object.fromEntries((parsed.body.entries ?? []).map((e) => [e.amount, e.category]))
check('parse: lunch is food, uber is transport', cats[25000] === 'food' && cats[12000] === 'transport', JSON.stringify(cats))

const income = await post('/api/ai/parse', { text: 'me pagaron el freelance 1,5 millones', lang: 'es', examples: [] })
const pay = income.body.entries?.[0]
check('parse: income stays income', pay?.kind === 'income' && pay?.amount === 1_500_000, JSON.stringify(pay))

// 2. Receipt photo → total (Nova Lite vision).
const form = new FormData()
form.set('image', new Blob([readFileSync(new URL('../tests/fixtures/receipt.jpg', import.meta.url))], { type: 'image/jpeg' }), 'receipt.jpg')
form.set('lang', 'en')
const receiptRes = await fetch(`${base}/api/ai/receipt`, { method: 'POST', headers: { 'x-closer-demo': '1', ...owner }, body: form })
const receipt = await receiptRes.json().catch(() => ({}))
check('receipt: reads the total 17.50', receiptRes.status === 200 && Math.abs((receipt.entry?.amount ?? 0) - 17.5) < 0.01, JSON.stringify(receipt.entry ?? receipt))
check('receipt: a café is food', receipt.entry?.category === 'food', receipt.entry?.category)

// 3. Categorizer (Titan embeddings) learns from the user's own history.
const learned = await post('/api/ai/categorize', {
  notes: ['corrientazo donde doña rosa', 'netflix plan'],
  examples: [{ note: 'almuerzo donde doña rosa', category: 'fun' }],
})
const [rosa, netflix] = learned.body.categories ?? []
check('categorize: learns «doña rosa» from history', learned.status === 200 && !learned.body.fallback && rosa?.category === 'fun', JSON.stringify(rosa))
check('categorize: netflix is fun', netflix?.category === 'fun', JSON.stringify(netflix))

// 4. Coach answers from the snapshot's numbers only.
const snapshot = {
  lang: 'en', goalTitle: 'Down payment', currency: 'USD', target: 60000, saved: 20237, ratio: 0.337,
  allowance: 120, spentToday: 23, streak: 18, etaDate: '2027-11-06',
  topCategories: [{ category: 'food', amount: 495 }], bigExpenses: [{ note: 'Rent', amount: 1250 }],
  today: new Date().toISOString().slice(0, 10), monthlyIncome: 4800, monthlySpend: 2900,
  accounts: [
    { id: 'a1', name: 'Everyday checking', kind: 'checking', balance: 6000 },
    { id: 'a2', name: 'House fund savings', kind: 'savings', balance: 16000 },
  ],
  netWorth: { assets: 22000, debts: 0, net: 22000, liquid: 22000, invested: 0, crypto: 0, cryptoShare: 0 }, tags: [],
}
const coach = await post('/api/ai/agent', { message: 'How do I get there faster?', snapshot })
const answer = coach.body.answer ?? ''
check('agent: answers with Bedrock', coach.status === 200 && !coach.body.fallback && answer.length > 40, answer.slice(0, 160))

const move = await post('/api/ai/agent', { message: 'Move 200 from checking to savings', snapshot })
const t = move.body.actions?.[0]
check('agent: proposes the transfer', move.status === 200 && !move.body.fallback && t?.type === 'transfer' && t.fromAccountId === 'a1' && t.toAccountId === 'a2' && t.amount === 200, JSON.stringify(move.body.actions))

const invest = await post('/api/ai/agent', { message: 'Where could I invest my savings?', snapshot })
const advice = invest.body.answer ?? ''
check('agent: investing is education, not advice', invest.status === 200 && !invest.body.fallback && /not (financial|investment) advice/i.test(advice), advice.slice(0, 160))

const week = await post('/api/ai/idea', { category: 'fun', places: [{ note: 'Concert tickets', times: 1 }, { note: 'Movie night', times: 1 }], lang: 'en' })
check('idea: one small idea about what was bought, with no figures', week.status === 200 && !week.body.fallback && /concert|movie/i.test(week.body.idea ?? '') && !/\d/.test(week.body.idea), week.body.idea)

const startup = {
  ...snapshot, goalTitle: '18 months of runway', mode: 'startup', target: 18, monthlyIncome: 18500,
  startup: {
    cash: 338900, burn: 41400, revenue: 18500, mrr: 18500, netBurn: 22900, runwayMonths: 14.8, runwayGoalMonths: 18,
    zeroCashDate: '2028-02-10', cac: 610, arpu: 154, ltv: 4400, ltvToCac: 7.2, paybackMonths: 4,
    topBurn: [{ category: 'payroll', amount: 26000 }], capTable: [{ holder: 'Maya', kind: 'founder', pct: 38 }],
  },
}
const cfo = await post('/api/ai/agent', { message: 'How long is our runway and what should we cut?', snapshot: startup })
const cfoAnswer = cfo.body.answer ?? ''
check('agent: answers as the startup CFO', cfo.status === 200 && !cfo.body.fallback && /14\.8|runway/i.test(cfoAnswer), cfoAnswer.slice(0, 160))

console.log(failed ? `\n${failed} check(s) failed` : '\nALL OK — every AI path answered live')
process.exitCode = failed ? 1 : 0
