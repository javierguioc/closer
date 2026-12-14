// Checks sign-up, sign-in and the owner-only policies of every table with two new test users:
// each sees only its own rows, and an anonymous client sees none. From the aws-amplify skill's
// recipe. Run it against the local stack (default: reads amplify.local.json) or a `preview`
// deployment (set AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY), never production.
// The two test users are printed; on the local stack they are deleted at the end.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

import { createClient } from '@aws-amplifygen3/backend-client-js'

let url = process.env.AMPLIFY_BACKEND_URL
let key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY
const local = !url && existsSync('amplify.local.json')
if (local) {
  const state = JSON.parse(readFileSync('amplify.local.json', 'utf8'))
  url = state.local?.endpoint ?? state.endpoint
  key = 'hpk_v1.local'
}
if (!url || !key) throw new Error('No backend: run `npm run local`, or set AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY.')

const password = process.env.CHECK_LOGIN_PASSWORD ?? randomBytes(18).toString('base64url')
const emails = []

async function user(tag) {
  const backend = createClient(url, key)
  const email = `check-${tag}-${Date.now()}@example.com`
  emails.push(email)
  console.log('test user:', email)
  for (const r of [await backend.auth.signUp.email({ email, password, name: tag }), await backend.auth.signIn.email({ email, password })])
    if (r.error) throw new Error(`${r.error.code ?? ''} ${r.error.message}`)
  return backend
}

const today = new Date().toISOString().slice(0, 10)
let ok = true
try {
  const a = await user('a')
  const b = await user('b')
  const anon = createClient(url, key)

  const goal = await a.from('goals').insert({ kind: 'home', title: 'Only A sees this', target: 1000, currency: 'USD' }).select()
  const entry = await a.from('entries').insert({ day: today, kind: 'expense', amount: 12.5, category: 'food', note: 'lunch', source: 'manual' }).select()
  const quiet = await a.from('quiet_days').upsert({ day: today }, { onConflict: 'owner_id,day' }).select()
  for (const [name, r] of [['goals', goal], ['entries', entry], ['quiet_days', quiet]]) {
    if (r.error) throw new Error(`insert ${name}: ${r.error.code} ${r.error.message}`)
  }

  for (const table of ['goals', 'entries', 'quiet_days']) {
    const own = (await a.from(table).select('*')).data?.length ?? 0
    const other = (await b.from(table).select('*')).data?.length ?? 0
    const nobody = (await anon.from(table).select('*')).data?.length ?? 0
    const pass = own === 1 && other === 0 && nobody === 0
    ok &&= pass
    console.log(table.padEnd(10), { own, other, anon: nobody }, pass ? 'OK' : 'FAIL')
  }

  // B cannot change or delete A's rows.
  const hijack = await b.from('entries').update({ amount: 1 }).eq('id', entry.data[0].id).select()
  const steal = await b.from('entries').delete().eq('id', entry.data[0].id).select()
  const untouched = (await a.from('entries').select('amount')).data?.[0]?.amount
  const guarded = (hijack.data?.length ?? 0) === 0 && (steal.data?.length ?? 0) === 0 && Number(untouched) === 12.5
  ok &&= guarded
  console.log('cross-user write', guarded ? 'blocked OK' : 'FAIL')

  // Bad data is refused by the schema's checks.
  const bad = await a.from('entries').insert({ day: today, kind: 'expense', amount: -5, category: 'food' }).select()
  ok &&= Boolean(bad.error)
  console.log('negative amount', bad.error ? 'refused OK' : 'FAIL')

  await a.from('entries').delete().eq('id', entry.data[0].id)
  await a.from('goals').delete().eq('id', goal.data[0].id)
  await a.from('quiet_days').delete().eq('day', today)
} finally {
  if (local) {
    for (const email of emails) {
      try {
        execFileSync('aws', ['amplifygen3', 'local', 'backend', 'user', 'delete', '--email', email, '--yes'], { stdio: 'ignore' })
      } catch {
        console.log('delete it by hand:', email)
      }
    }
  }
}
console.log(ok ? 'ALL OK' : 'SOMETHING FAILED')
process.exitCode = ok ? 0 : 1
