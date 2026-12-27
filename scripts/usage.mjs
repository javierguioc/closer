// What Closer's AI did and cost, from the lines the server writes (src/lib/server/watch.ts):
//   node scripts/usage.mjs [--since 24h] [--env production] [--app closer] [--region us-east-2] [--profile closer]
// It only reads: the runtime log, the app's compute metrics and the backend hours of the month. Needs the AWS CLI, signed in.
import { execFileSync } from 'node:child_process'

import { HABIT, pace, perPerson, readCall, summary } from './usage-math.mjs'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : fallback
}
const app = arg('app', 'closer')
const env = arg('env', 'production')
const since = arg('since', '24h')
const [, amount, unit] = /^(\d+)([mhd])$/.exec(since) ?? []
if (!amount) throw new Error('--since is a number and m, h or d: 30m, 24h, 7d')
const from = Date.now() - Number(amount) * { m: 60_000, h: 3_600_000, d: 86_400_000 }[unit]

const account = ['--region', arg('region', 'us-east-2'), ...(arg('profile') ? ['--profile', arg('profile')] : [])]
const aws = (...args) => JSON.parse(execFileSync('aws', [...args, ...account, '--output', 'json'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, PYTHONUTF8: '1' } }) || 'null')

const group = `/aws/amplifygen3/${app}/${env}/runtime-logs.local`
const { events } = aws('logs', 'filter-log-events', '--log-group-name', group, '--start-time', String(from), '--filter-pattern', 'ai_call')
const calls = events.map((e) => readCall(e.message)).filter(Boolean)
const s = summary(calls)

const money = (n, digits = 6) => (n == null ? '—' : `$${n.toFixed(digits)}`)
const whole = (n) => (n == null ? '—' : Math.round(n).toLocaleString('en-US'))

console.log(`Closer's AI, ${env}, last ${since}: ${s.calls} calls, ${money(s.usd, 4)}${s.unpriced ? ` (${s.unpriced} without a known price)` : ''}\n`)
if (s.calls) report()
plan()

function report() {
  console.log('| Route | Calls | Model | App | Rules | Refused | Failed | p50 | p95 | Tokens in / out | A model call costs |')
  console.log('|---|---|---|---|---|---|---|---|---|---|---|')
  for (const [route, r] of Object.entries(s.routes)) {
    console.log(`| ${route} | ${r.calls} | ${r.model} | ${r.app} | ${r.rules} | ${r.refused} | ${r.failed} | ${whole(r.p50)} ms | ${whole(r.p95)} ms | ${whole(r.tokensIn)} / ${whole(r.tokensOut)} | ${money(r.usd)} |`)
  }
  if (Object.keys(s.why).length) console.log(`\nWhy the model did not answer: ${Object.entries(s.why).map(([k, n]) => `${k} ×${n}`).join(', ')}`)

  const person = perPerson(s.routes)
  console.log(`\nOne active person a month (${Object.entries(HABIT).map(([k, n]) => `${n} ${k}`).join(', ')}): ${person == null ? 'not enough data yet' : money(person, 5)}`)
  if (person != null) for (const n of [100, 1_000, 10_000, 100_000]) console.log(`  ${n.toLocaleString('en-US').padStart(7)} people: ${money(person * n, 2)} of Bedrock a month`)
}

/** What the plan has left: an allowance that runs out on Basic pauses the app until next month. */
function plan() {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const used = (metric) =>
    aws('cloudwatch', 'get-metric-statistics', '--namespace', 'AWS/AmplifyGen3', '--metric-name', metric, '--dimensions', `Name=AppName,Value=${app}`,
      '--statistics', 'Sum', '--period', '86400', '--start-time', start.toISOString(), '--end-time', now.toISOString()).Datapoints.reduce((n, d) => n + d.Sum, 0)
  const backend = aws('amplifygen3', 'app', 'get', '--app', app).Backend?.DatabaseUsage?.MonthlyBackendCapacityUnitHours
  console.log(`\nThis month so far, every environment (allowances: https://aws.amazon.com/amplify/pricing/):`)
  if (backend != null) console.log(`  backend: ${backend.toFixed(2)} BCU-hours, ${pace(backend, now).toFixed(1)} by the end of the month at this pace`)
  console.log(`  server code: ${(used('ComputeCpuTime') / 3_600_000).toFixed(3)} vCPU-hours in ${whole(used('ComputeInvocations'))} requests (builds not included)`)
}
