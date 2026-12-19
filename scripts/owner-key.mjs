// The owner's key for the AI routes (src/lib/server/guard.ts): live checks, evaluations and the
// video's recording skip the visitors' daily caps with it. Read from CLOSER_OWNER_KEY, or from the
// git-ignored .env.owner.local at the repo root. Never printed; sent only to Closer's own origin.
import { existsSync, readFileSync } from 'node:fs'

const FILE = new URL('../.env.owner.local', import.meta.url)

export function ownerKey() {
  if (process.env.CLOSER_OWNER_KEY) return process.env.CLOSER_OWNER_KEY
  if (!existsSync(FILE)) return null
  const line = readFileSync(FILE, 'utf8').split(/\r?\n/).find((l) => l.startsWith('CLOSER_OWNER_KEY='))
  return line ? line.slice('CLOSER_OWNER_KEY='.length).trim() || null : null
}

/** The header to add to requests for `base`: only Closer's own deployments (or localhost) get the key. */
export function ownerHeaders(base) {
  const key = ownerKey()
  const host = new URL(base).hostname
  const ours = host === 'localhost' || host === 'closer.amplify.app' || host.endsWith('--closer.amplify.app')
  return key && ours ? { 'x-closer-owner': key } : {}
}
