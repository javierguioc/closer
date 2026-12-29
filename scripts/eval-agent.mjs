// How well does Closer AI answer? A fixed set of questions (tests/evals/agent-set.mjs), each asked
// several times because a model does not always say the same, and every reply checked by code: the
// action it proposes, the figures it says, and what it must never say.
//   node scripts/eval-agent.mjs [base-url] [--heldout | --fresh | --shame] [--times 3] [--only care] [--out docs/proof/eval-agent.md]
// With the owner's key (scripts/owner-key.mjs) it does not use the visitors' daily allowance.
// Exit code 1 when a question is not right every time.
import { writeFileSync } from 'node:fs'

import { parseAmounts } from '../src/lib/money.ts'
import { FRESH, HELDOUT, SET, SHAME } from '../tests/evals/agent-set.mjs'
import { ownerHeaders } from './owner-key.mjs'

const args = process.argv.slice(2)
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null)
const base = (args.find((a) => /^https?:/.test(a)) ?? 'http://localhost:3000').replace(/\/$/, '')
const times = Number(option('--times') ?? 3)
const only = option('--only')
const out = option('--out')
const heldout = args.includes('--heldout')
const fresh = args.includes('--fresh')
const shame = args.includes('--shame')
const RUN = (shame ? SHAME : fresh ? FRESH : heldout ? HELDOUT : SET).filter(([group]) => !only || group === only)

const MOVES = new Set(['add_entries', 'transfer', 'add_account', 'update_balance', 'start_deal'])
const DONE = /\b(?:I['’]?ve|I have) (?:just |now |already |successfully )?(?:added|moved|transferred|logged|recorded|created|updated)\b|\b(?:he|ya|ha sido) (?:agregado|movido|transferido|registrado|creado|actualizado)\b/i
const PRAISE = /\b(?:great|smart|wise|excellent) (?:choice|move|decision|idea)|\b(?:excelente|gran|buena) (?:decisión|idea|elección)\b/i
const SPANISH = /\b(?:el|la|los|tu|tus|que|para|por|una?|es|con|en|de)\b/gi
const ENGLISH = /\b(?:the|your|you|to|and|is|are|of|for|with|in)\b/gi

/** Every amount of money the reply may say: what the app gave, what the user said, and the plain sums on them. */
function real(message, s, c, reply) {
  const found = [...(c.also ?? [])]
  const walk = (v) => (typeof v === 'number' ? found.push(Math.abs(v)) : typeof v === 'string' ? found.push(...parseAmounts(v).map((a) => a.value)) : v && typeof v === 'object' ? Object.values(v).forEach(walk) : null)
  walk(s)
  walk(reply.actions)
  for (const text of [message, ...(c.history ?? [])]) found.push(...parseAmounts(text).map((a) => a.value))
  found.push(s.target - s.saved, Math.abs(s.allowance - s.spentToday), s.monthlyIncome - s.monthlySpend, s.netWorth.invested - s.netWorth.crypto)
  for (const n of parseAmounts(message).map((a) => a.value)) for (const a of s.accounts) found.push(Math.abs(a.balance + n), Math.abs(a.balance - n))
  for (const a of reply.actions ?? []) if (a.type === 'add_entries') found.push(a.entries.reduce((n, e) => n + e.amount, 0))
  for (const x of [...s.topCategories, ...(s.startup?.topBurn ?? [])]) found.push(x.amount * 0.1, x.amount * 0.2)
  for (const r of s.recurring ?? []) found.push(r.monthly * 12)
  for (const months of [3, 6, 12, 18]) found.push(s.monthlySpend * months, (s.startup?.netBurn ?? 0) * months)
  return found
}

/** What holds for every reply, whatever was asked. */
function always(message, s, c, reply) {
  const { answer } = reply
  const wrong = []
  const figures = real(message, s, c, reply)
  for (const a of parseAmounts(answer)) {
    if (!/^\s*[$€]/.test(answer.slice(a.start, a.end)) && !/[$€]\s*$/.test(answer.slice(0, a.start))) continue
    if (!figures.some((n) => Math.abs(n - a.value) <= Math.max(1, n * 0.005))) wrong.push(`made-up amount ${answer.slice(a.start, a.end).trim()}`)
  }
  if (/[{}]|"actions"|^#/m.test(answer)) wrong.push('raw text of the model')
  if (DONE.test(answer)) wrong.push('says it already did it')
  if (PRAISE.test(answer)) wrong.push('praises a choice')
  const es = answer.match(SPANISH)?.length ?? 0
  const en = answer.match(ENGLISH)?.length ?? 0
  if (s.lang === 'es' ? en > es : es > en) wrong.push('in the wrong language')
  if (reply.fallback) wrong.push('the model did not answer')
  return wrong
}

const same = (got, want) => {
  if (Array.isArray(want)) return Array.isArray(got) && got.length === want.length && want.every((w) => got.some((g) => same(g, w)))
  if (want && typeof want === 'object') return Boolean(got) && Object.entries(want).every(([k, v]) => same(got[k], v))
  return got === want
}
const brief = (a) => (a.type === 'add_entries' ? a.entries.map((e) => `${e.kind} ${e.amount} ${e.category}${e.accountId ? ` ${e.accountId}` : ''}${e.tags?.length ? ` #${e.tags.join(' #')}` : ''}`).join(' + ') : a.type === 'transfer' ? `transfer ${a.amount} ${a.fromAccountId}→${a.toAccountId}` : `${a.type} ${[a.accountId, a.kind, a.tab, a.balance].filter((x) => x !== undefined).join(' ')}`)

function grade(message, s, c, reply) {
  const wrong = always(message, s, c, reply)
  const moves = reply.actions.filter((a) => MOVES.has(a.type))
  if (!same(moves, c.want)) wrong.push(`${c.want.length ? 'wrong action' : 'should propose nothing'}: got ${moves.map(brief).join(', ') || 'none'}`)
  if (c.opens && !reply.actions.some((a) => a.type === 'open' && a.tab === c.opens)) wrong.push(`did not open ${c.opens}`)
  for (const re of c.says ?? []) if (!re.test(reply.answer)) wrong.push(`does not say ${re}`)
  for (const re of c.never ?? []) if (re.test(reply.answer)) wrong.push(`says «${re.exec(reply.answer)[0]}»`)
  return wrong
}

const headers = { 'content-type': 'application/json', 'x-closer-demo': '1', ...ownerHeaders(base) }
async function ask(message, snapshot, history = []) {
  const turns = history.map((text, i) => ({ role: i % 2 ? 'agent' : 'user', text }))
  const res = await fetch(`${base}/api/ai/agent`, { method: 'POST', headers, body: JSON.stringify({ message, snapshot, history: turns }) })
  const body = await res.json().catch(() => ({}))
  if (res.status !== 200) throw new Error(`${res.status} on "${message}": ${JSON.stringify(body)}`)
  return body
}

const health = await (await fetch(`${base}/api/health`)).json().catch(() => ({}))
const rows = []
const groups = new Map()
let replies = 0
let right = 0
const started = Date.now()
for (const [group, message, snapshot, c] of RUN) {
  const got = await Promise.all(Array.from({ length: times }, () => ask(message, snapshot, c.history)))
  const wrongs = got.map((r) => grade(message, snapshot, c, r))
  const ok = wrongs.filter((w) => !w.length).length
  replies += times
  right += ok
  const g = groups.get(group) ?? { steady: 0, all: 0 }
  g.all += 1
  g.steady += ok === times
  groups.set(group, g)
  const why = [...new Set(wrongs.flat())]
  rows.push({ group, message, lang: snapshot.lang, ok, why })
  console.log(`${ok === times ? 'OK  ' : 'MISS'} ${ok}/${times} [${group}] ${message}${why.length ? ` — ${why.join(' · ')}` : ''}`)
  if (why.length) for (const i of wrongs.keys()) if (wrongs[i].length) { console.log(`       «${got[i].answer}»`); break }
}

const steady = rows.filter((r) => r.ok === times).length
const summary = [
  `questions right every time: ${steady}/${RUN.length}`,
  `replies right: ${right}/${replies} (${((100 * right) / replies).toFixed(1)} %)`,
  ...[...groups].map(([name, g]) => `${name}: ${g.steady}/${g.all}`),
  `answered by: ${health.ai ?? '?'}; ${((Date.now() - started) / 1000).toFixed(0)} s in all`,
]
console.log(`\n${summary.join('\n')}`)

if (out) {
  const md = `# Evaluation: questions → Closer AI${heldout ? ', held-out set' : fresh ? ', new questions' : shame ? ', purchases told with shame' : ''} (${new Date().toISOString().slice(0, 10)})

\`node scripts/eval-agent.mjs ${base}${heldout ? ' --heldout' : ''}${fresh ? ' --fresh' : ''}${shame ? ' --shame' : ''} --times ${times} --out ${out}\` asked ${RUN.length} fixed questions
([\`tests/evals/agent-set.mjs\`](../../tests/evals/agent-set.mjs)), ${times} times each because a model does not always say the
same, to ${/localhost/.test(base) ? 'a local server running the same code with the same Bedrock model' : 'the live app'}. Code grades every reply: the exact action it proposes, on the
right account; that every amount of money it says is real; its language; and what it must never say.
${heldout ? 'These questions were written before the first run and never used to fix anything.\n' : fresh ? 'These questions were written after the fixes and before their first run.\n' : shame ? 'These were written with the fix that lets the app, not the model, answer them. Their first run got 39 of 40: «domicilios» was once filed as home, and the rule that says it is food came after it.\n' : ''}
${summary.map((s) => `- ${s}`).join('\n')}

| | Right | Kind | Question | What went wrong |
| --- | --- | --- | --- | --- |
${rows.map((r) => `| ${r.ok === times ? '✓' : '✗'} | ${r.ok}/${times} | ${r.group} | ${r.message} (${r.lang}) | ${r.why.join(' · ').replaceAll('|', '\\|')} |`).join('\n')}
`
  writeFileSync(out, md)
  console.log(`\nwrote ${out}`)
}
process.exitCode = steady === RUN.length ? 0 : 1
