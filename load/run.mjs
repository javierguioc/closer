// A load test with simulated visitors, on the preview or a local server, never on the public app:
//   node load/run.mjs https://preview-fm62--closer.amplify.app [--stages 25,50,100] [--seconds 40] [--out docs/proof/load.md]
// More and more of them at once; whoever leaves is replaced, until the stage ends. It then sends one
// visitor's whole day of AI calls at the same instant, under made-up addresses, to see that the cap holds.
// --only cap skips the visitors and sends just that. It stops by itself at --most requests: on Amplify's free plan, a month's allowance spent is a site that pauses.
// Exit code 1 when a goal of load/stats.mjs is missed.
import { writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

import { ownerHeaders } from '../scripts/owner-key.mjs'
import { PEOPLE, someone } from './people.mjs'
import { GOALS, shortfalls, stampede, summary } from './stats.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const base = args.find((a) => /^https?:/.test(a))?.replace(/\/$/, '')
const host = base && new URL(base).hostname
if (host !== 'localhost' && !/^preview-.*--closer\.amplify\.app$/.test(host ?? '')) throw new Error('Give the address of the preview or of a local server. Never the public app: people are there.')
const onlyCap = option('only') === 'cap'
const stages = onlyCap ? [] : option('stages', '25,50,100').split(',').map(Number)
const seconds = Number(option('seconds', 40))
const most = Number(option('most', 15_000))
const mostAi = Number(option('ai', 500))
const cap = Number(option('cap', 30))
const out = onlyCap ? undefined : option('out')

const calls = []
let sent = 0
let bytes = 0
let aiSent = 0
let fallbacks = 0
const mine = ownerHeaders(base)

async function call(kind, stage, path, init, good = () => true) {
  if (++sent > most) return null
  const start = performance.now()
  let ok = false
  let status = 0
  let body = ''
  try {
    const res = await fetch(base + path, { ...init, signal: AbortSignal.timeout(30_000) })
    status = res.status
    const data = Buffer.from(await res.arrayBuffer())
    bytes += Number(res.headers.get('content-length')) || data.length
    if (kind !== 'file') body = data.toString('utf8')
    ok = res.ok && good(body)
  } catch {
    // No answer, or half of one: a failure like any other.
  }
  calls.push({ kind, stage, path, ms: performance.now() - start, ok, status })
  return ok ? body : null
}

/** One visit: a browser with nothing kept from before. */
function browser(stage, until) {
  const kept = new Set()
  return {
    pause: (from, to) => wait(Math.min(1000 * (from + Math.random() * (to - from)), Math.max(0, until - Date.now()))),
    async open(path) {
      const html = await call('page', stage, path, {}, (x) => x.length > 1000)
      const files = [...new Set([...(html ?? '').matchAll(/(?:src|href)="(\/(?:_next|shots)\/[^"]+)"/g)].map((m) => m[1].replaceAll('&amp;', '&')))].filter((f) => !kept.has(f))
      files.forEach((f) => kept.add(f))
      await Promise.all(files.map((f) => call('file', stage, f, {})))
    },
    async ask(path, body, good) {
      if (++aiSent > mostAi) return
      const text = await call('ai', stage, path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-closer-demo': '1', ...mine }, body: JSON.stringify(body) }, (x) => good(JSON.parse(x)))
      if (text && JSON.parse(text).fallback) fallbacks++
    },
  }
}

const visits = new Map(PEOPLE.map((p) => [p.name, 0]))
const health = await (await fetch(`${base}/api/health`)).json()
const began = new Date()
const lines = []
for (const people of stages) {
  const until = Date.now() + seconds * 1000
  await Promise.all(
    Array.from({ length: people }, async (_, i) => {
      await wait((i / people) * Math.min(8000, seconds * 200)) // They do not all arrive in the same instant.
      while (Date.now() < until && sent < most) {
        const who = someone()
        visits.set(who.name, visits.get(who.name) + 1)
        const web = browser(people, until)
        await who.visit(web)
        await web.pause(1, 3)
      }
    }),
  )
  const of = calls.filter((c) => c.stage === people)
  const s = summary(of)
  const ms = (kind, p) => (s[kind] ? `${Math.round(s[kind][p]).toLocaleString('en-US')} ms` : '—')
  lines.push(`| ${people} | ${of.length.toLocaleString('en-US')} | ${of.filter((c) => !c.ok).length} | ${ms('page', 'p50')} / ${ms('page', 'p95')} | ${ms('file', 'p50')} / ${ms('file', 'p95')} | ${ms('ai', 'p50')} / ${ms('ai', 'p95')} |`)
  console.log(lines.at(-1))
}

// The cap: twice a visitor's day of calls at the same instant, each one claiming to be somebody else
// (not on a local server: with no CloudFront in front, the address sent is the one believed).
const madeUp = (i) => `198.51.100.${host === 'localhost' ? 1 : i + 1}`
const rushed = performance.now()
const rush = await Promise.all(
  Array.from({ length: cap * 2 }, (_, i) =>
    fetch(`${base}/api/ai/categorize`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-closer-demo': '1', 'x-forwarded-for': madeUp(i) }, body: JSON.stringify({ notes: ['lunch'] }) }).then((r) => (r.arrayBuffer(), r.status), () => 0),
  ),
)
const held = stampede(rush, cap)
console.log(`cap: ${held.admitted} let in, ${held.refused} refused, ${held.other} other, of ${rush.length} at once, in ${Math.round(performance.now() - rushed)} ms`)

const wrong = onlyCap ? [] : shortfalls(calls)
if (sent > most) wrong.push(`it reached the most requests allowed (${most})`)
if (!held.ok) wrong.push(`the visitor’s cap let in ${held.admitted} of ${rush.length} calls at once, not ${cap}`)
const failures = new Map()
for (const c of calls) if (!c.ok) failures.set(`${c.kind} ${c.path.split('?')[0]} → ${c.status || 'no answer'}`, (failures.get(`${c.kind} ${c.path.split('?')[0]} → ${c.status || 'no answer'}`) ?? 0) + 1)
const total = [...visits.values()].reduce((a, b) => a + b, 0)
const report = [
  `${total} visits by simulated visitors, up to ${Math.max(0, ...stages)} at once; ${calls.length.toLocaleString('en-US')} requests, ${calls.filter((c) => !c.ok).length} failed, ${(bytes / 1e6).toFixed(0)} MB`,
  `AI (${health.ai}): ${calls.filter((c) => c.kind === 'ai').length} answers asked for, ${fallbacks} given by the offline rules because the model did not answer`,
  `one visitor’s cap, ${rush.length} calls in the same instant${host === 'localhost' ? '' : ' under made-up addresses'}: ${held.admitted} let in, ${held.refused} refused${held.other ? `, ${held.other} without an answer` : ''}`,
]
console.log(`\n${report.join('\n')}`)
for (const [what, n] of failures) console.log(`  failed ×${n}: ${what}`)
console.log(wrong.length ? `\nMISSED\n${wrong.join('\n')}` : '\nEVERY GOAL MET')

if (out) {
  writeFileSync(
    out,
    `# Load test: simulated visitors on ${host === 'localhost' ? 'a local server' : 'the preview'} (${began.toISOString().slice(0, 10)})

\`node load/run.mjs ${base} --stages ${stages} --seconds ${seconds}${mostAi === 500 ? '' : ` --ai ${mostAi}`} --out ${out}\`, from one computer in Colombia${host === 'localhost' ? '' : ' to AWS in Ohio'}.
**The visitors are programs, not people**, and none of this traffic went to the public app. What they do is in
[\`load/people.mjs\`](../../load/people.mjs); how it works, and what it does not prove, in [\`load/README.md\`](../../load/README.md).

**${wrong.length ? `Missed: ${wrong.join('; ')}` : 'Every goal met'}.**

${report.map((r) => `- ${r}`).join('\n')}

| At once | Requests | Failed | Page, p50 / p95 | File, p50 / p95 | AI answer, p50 / p95 |
| ---: | ---: | ---: | ---: | ---: | ---: |
${lines.join('\n')}

Goals, set before the first run: p95 of a page at most ${GOALS.page.toLocaleString('en-US')} ms, of a file ${GOALS.file.toLocaleString('en-US')} ms, of an AI answer ${GOALS.ai.toLocaleString('en-US')} ms;
at most ${GOALS.errors * 100} % of the requests failed; and exactly ${cap} of the calls sent at once let in. Times run from the request to the last byte.

| Who came | Visits |
| --- | ---: |
${[...visits].map(([name, n]) => `| ${name} | ${n} |`).join('\n')}
`,
  )
  console.log(`wrote ${out}`)
}
process.exitCode = wrong.length ? 1 : 0
