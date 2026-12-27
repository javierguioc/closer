// Makes the two keys of the daily reminder and writes them to a file git ignores; never prints them.
//   node scripts/reminder-keys.mjs .env.reminders.local
// CLOSER_PUSH_KEY signs the pushes: changing it turns off every reminder already asked for.
// CLOSER_CLOCK_KEY is what the hourly clock (Amazon EventBridge) shows to be let in.
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

const file = process.argv[2]
if (!file?.startsWith('.env')) throw new Error('Give a file name that starts with .env, so git ignores it.')
if (existsSync(file)) throw new Error(`${file} already exists: a new push key would turn off every reminder.`)
const push = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64url')
writeFileSync(file, `CLOSER_PUSH_KEY=${push}\nCLOSER_CLOCK_KEY=${randomBytes(32).toString('base64url')}\n`, { mode: 0o600 })
console.log(`Written to ${file}.`)
