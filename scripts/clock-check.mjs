// Calls the reminders' route once, as the clock would, and prints its answer (counts only).
//   node --env-file=.env.reminders.local scripts/clock-check.mjs https://closer.amplify.app
// Safe at any time: it reminds only who is due, and nobody twice.
const base = process.argv[2]?.replace(/\/$/, '')
const key = process.env.CLOSER_CLOCK_KEY
if (!base?.startsWith('https://') || !key) throw new Error('Give the address, and the file with CLOSER_CLOCK_KEY.')
const started = Date.now()
const res = await fetch(`${base}/api/reminders/run`, { method: 'POST', headers: { 'x-closer-clock': key } })
console.log(res.status, await res.text(), `${Date.now() - started} ms`)
process.exitCode = res.ok ? 0 : 1
