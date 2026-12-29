// Many new people at the same moment, on the local stack: each one creates an account, writes a month of
// purchases, some of them sent twice, and reads it back while the others do the same. It looks at whether anything is lost, counted twice or seen
// by somebody else, not at speed: a laptop's Docker says nothing about AWS.
//   npm run local            (in another terminal: Postgres and sign-in in Docker)
//   npm run load:accounts    [--people 50] [--out docs/proof/load-accounts.md]
// Local stack only: it creates accounts, and deletes every one at the end. Exit code 1 if a check fails.
import { execFile } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { promisify } from 'node:util'

import { createClient } from '@aws-amplifygen3/backend-client-js'

import { percentile } from './stats.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
if (!existsSync('amplify.local.json')) throw new Error('No local stack: run `npm run local` first.')
const state = JSON.parse(readFileSync('amplify.local.json', 'utf8'))
const url = state.local?.endpoint ?? state.endpoint
if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('This creates accounts: it only runs against the local stack.')
const people = Number(option('people', 50))
const out = option('out')
const PURCHASES = 30

const run = promisify(execFile)
const password = randomBytes(18).toString('base64url')
const stamp = Date.now()
const day = (i) => new Date(stamp - i * 86_400_000).toISOString().slice(0, 10)
const times = []
const wrong = []
const timed = async (promise) => {
  const start = performance.now()
  const r = await promise
  times.push(performance.now() - start)
  if (r.error) throw new Error(`${r.error.code ?? ""} ${r.error.message} ${r.error.cause?.code ?? r.error.details ?? ""}`)
  return r.data
}

/** Sends a change, and again if no answer came back, as the app does with its queue. */
let resent = 0
async function send(ask, tries = 3) {
  try {
    return await timed(ask())
  } catch (e) {
    if (tries < 2 || !/fetch failed|timeout/i.test(e.message)) throw e
    resent++
    return send(ask, tries - 1)
  }
}

/** Everything one new person does. What they spend is theirs alone, so a mixed-up row would show. */
async function person(i) {
  const email = `load-${stamp}-${i}@example.com`
  const db = createClient(url, 'hpk_v1.local')
  await timed(db.auth.signUp.email({ email, password, name: `Load ${i}` }))
  await timed(db.auth.signIn.email({ email, password }))
  await timed(db.from('goals').insert({ kind: 'home', title: `Goal of ${i}`, target: 1000 + i, currency: 'USD' }).select())
  const amount = (n) => i + 1 + n / 100
  // One after another, the way the app empties its queue (src/lib/sync.ts). The answer to every fifth one
  // «gets lost», so it is sent again with the same id: it must still count once.
  for (let n = 0; n < PURCHASES; n++) {
    const entry = { id: randomUUID(), day: day(n), kind: 'expense', amount: amount(n), category: 'food', note: `p${i}`, source: 'manual' }
    for (let sends = n % 5 ? 1 : 2; sends > 0; sends--) await send(() => db.from('entries').upsert(entry, { onConflict: 'id', ignoreDuplicates: true }))
  }
  // The same quiet day twice, at the same time, is one quiet day.
  await Promise.all([1, 2].map(() => timed(db.from('quiet_days').upsert({ day: day(0) }, { onConflict: 'owner_id,day' }).select())))
  return { i, db, sum: Array.from({ length: PURCHASES }, (_, n) => amount(n)).reduce((a, b) => a + b, 0) }
}

/** Read while everybody else reads too. */
async function check({ i, db, sum }) {
  const [entries, goals, quiet] = await Promise.all(['entries', 'goals', 'quiet_days'].map((t) => timed(db.from(t).select('*'))))
  const total = entries.reduce((n, e) => n + Number(e.amount), 0)
  if (entries.length !== PURCHASES || Math.abs(total - sum) > 0.001) wrong.push(`person ${i}: ${entries.length} purchases adding up to ${total.toFixed(2)}, not ${PURCHASES} and ${sum.toFixed(2)}`)
  if (entries.some((e) => e.note !== `p${i}`) || goals.some((g) => g.title !== `Goal of ${i}`)) wrong.push(`person ${i} sees something of somebody else`)
  if (goals.length !== 1 || quiet.length !== 1) wrong.push(`person ${i}: ${goals.length} goals and ${quiet.length} quiet days, not one of each`)
}

const began = performance.now()
let done = []
try {
  const all = await Promise.allSettled(Array.from({ length: people }, (_, i) => person(i)))
  done = all.filter((r) => r.status === 'fulfilled').map((r) => r.value)
  for (const [i, r] of all.entries()) if (r.status === 'rejected') wrong.push(`person ${i}: ${r.reason.message}`)
  for (const r of await Promise.allSettled(done.map(check))) if (r.status === 'rejected') wrong.push(`reading back: ${r.reason.message}`)
} finally {
  const took = performance.now() - began
  const left = []
  for (let i = 0; i < people; i++) await run('aws', ['amplifygen3', 'local', 'backend', 'user', 'delete', '--email', `load-${stamp}-${i}@example.com`, '--yes']).catch(() => left.push(i))
  if (left.length) wrong.push(`${left.length} test accounts were not deleted`)
  const report = [
    `${people} people created an account at the same time; ${done.length} finished`,
    `${times.length.toLocaleString('en-US')} calls to the backend in ${(took / 1000).toFixed(1)} s, p50 ${Math.round(percentile(times, 0.5) ?? 0)} ms, p95 ${Math.round(percentile(times, 0.95) ?? 0)} ms`,
    `${done.length * PURCHASES} purchases, one in five sent twice as if the answer had been lost${resent ? ` (and ${resent} more that really got none)` : ''}; every total compared to the cent`,
    `${wrong.length} things wrong`,
  ]
  console.log(report.join('\n'))
  for (const w of wrong.slice(0, 20)) console.log(`FAIL ${w}`)
  if (out) {
    writeFileSync(
      out,
      `# Many accounts at once, on the local stack (${new Date().toISOString().slice(0, 10)})

\`node load/accounts.mjs --people ${people} --out ${out}\`: simulated people, never real ones, against the same migrations and sign-in the
app deploys, in Docker. The times are a laptop's and say nothing about AWS; what this shows is that nothing is lost, repeated or mixed up.

**${wrong.length ? `${wrong.length} things wrong` : 'Nothing lost, repeated or seen by somebody else'}.**

${[...report.slice(0, -1), ...wrong].map((r) => `- ${r}`).join('\n')}
- a day marked quiet twice at the same time is one day, and each person sees only their own rows
`,
    )
    console.log(`wrote ${out}`)
  }
  process.exitCode = wrong.length ? 1 : 0
}
