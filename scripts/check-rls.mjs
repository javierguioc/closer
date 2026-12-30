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
  const account = await a.from('accounts').insert({ name: 'Only A', kind: 'checking', opening_balance: 100 }).select()
  const deal = await a.from('deals').insert({ start_day: today, category: 'food', usual: 100, week_limit: 80 }).select()
  const remind = (n) => ({ endpoint: `https://fcm.googleapis.com/check-${Date.now()}-${n}`, hour: 20, zone: 'America/Bogota', next_at: new Date(Date.now() + 86_400_000).toISOString() })
  const reminder = await a.from('reminders').insert(remind(0)).select()
  for (const [name, r] of [['goals', goal], ['entries', entry], ['quiet_days', quiet], ['accounts', account], ['deals', deal], ['reminders', reminder]]) {
    if (r.error) throw new Error(`insert ${name}: ${r.error.code} ${r.error.message}`)
  }

  for (const table of ['goals', 'entries', 'quiet_days', 'accounts', 'deals', 'reminders']) {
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

  const easy = await a.from('deals').insert({ start_day: '2020-01-01', category: 'food', usual: 100, week_limit: 100 }).select()
  const rent = await a.from('deals').insert({ start_day: '2020-01-01', category: 'home', usual: 100, week_limit: 80 }).select()
  ok &&= Boolean(easy.error) && Boolean(rent.error)
  console.log('deal with no cut, deal on rent', easy.error && rent.error ? 'refused OK' : 'FAIL')

  // The address of A's phone cannot be taken over, nor can anybody pile up devices.
  const taken = await b.from('reminders').insert({ ...remind(0), endpoint: reminder.data[0].endpoint }).select()
  const moved = await b.from('reminders').update({ hour: 3 }).eq('id', reminder.data[0].id).select()
  for (let i = 1; i < 10; i++) await a.from('reminders').insert(remind(i))
  const eleventh = await a.from('reminders').insert(remind(10)).select()
  const limits = Boolean(taken.error) && (moved.data?.length ?? 0) === 0 && Boolean(eleventh.error)
  ok &&= limits
  console.log('reminder: another’s phone, an 11th device', limits ? 'refused OK' : 'FAIL')
  await a.from('reminders').delete().neq('hour', -1)

  // Nobody but the server sees, raises or resets the day's AI calls.
  const count = []
  for (const who of [a, anon]) {
    count.push(await who.rpc('take_ai_call', { p_caller: 'me', p_cap: 1 }), await who.from('ai_calls').select('*'), await who.from('ai_calls').delete().neq('used', -1).select())
  }
  const closed = count.every((r) => r.error?.code === '42501')
  ok &&= closed
  console.log('the count of AI calls', closed ? 'closed OK' : `FAIL ${count.map((r) => r.error?.code ?? 'answered')}`)

  // What people say about Closer is anonymous: neither a person nor a visitor reads, writes or erases it.
  const said = []
  for (const who of [a, anon]) {
    said.push(await who.from('opinions').select('*'), await who.from('opinions').insert({ helps: 'yes', lang: 'en', place: 'demo' }), await who.from('opinions').delete().neq('lang', 'xx').select())
  }
  const secret = said.every((r) => r.error?.code === '42501')
  ok &&= secret
  console.log('the opinions', secret ? 'closed OK' : `FAIL ${said.map((r) => r.error?.code ?? 'answered')}`)

  // B cannot point its own entry at A's account, nor see A's account through a transfer.
  const own = await b.from('accounts').insert({ name: 'B', kind: 'cash', opening_balance: 0 }).select()
  const sneak = await b
    .from('entries')
    .insert({ day: today, kind: 'transfer', amount: 5, category: 'transfer', account_id: own.data?.[0]?.id, to_account_id: account.data[0].id })
    .select()
  ok &&= Boolean(sneak.error)
  console.log('foreign account', sneak.error ? 'refused OK' : 'FAIL')
  await b.from('accounts').delete().eq('id', own.data?.[0]?.id)

  // A transfer needs two different accounts; a value update may be negative, an expense may not.
  const loop = await a.from('entries').insert({ day: today, kind: 'transfer', amount: 5, category: 'transfer', account_id: account.data[0].id, to_account_id: account.data[0].id }).select()
  const drop = await a.from('entries').insert({ day: today, kind: 'adjustment', amount: -20, category: 'adjustment', account_id: account.data[0].id }).select()
  const rules = Boolean(loop.error) && !drop.error
  ok &&= rules
  console.log('transfer and value-update rules', rules ? 'OK' : 'FAIL')
  if (drop.data?.[0]) await a.from('entries').delete().eq('id', drop.data[0].id)

  await a.from('entries').delete().eq('id', entry.data[0].id)
  await a.from('accounts').delete().eq('id', account.data[0].id)
  await a.from('goals').delete().eq('id', goal.data[0].id)
  await a.from('quiet_days').delete().eq('day', today)
  await a.from('deals').delete().eq('id', deal.data[0].id)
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
