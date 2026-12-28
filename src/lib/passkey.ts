'use client'
// Opening Closer with a fingerprint, a face or the device's PIN (a passkey). The device keeps the
// secret and never sends it; Amplify Gen 3 keeps only the public half, tied to this one address.
// Two rules of ours sit on top of the backend's, because a passkey outlives a password:
//   1. only an account whose email is proven may have one. Anybody can sign up with your email; the
//      backend drops their password when you prove it is yours, and this keeps a passkey of theirs
//      from staying behind (choosing a new password alone does not remove it: checked 2026-12-28).
//   2. choosing a new password closes every passkey too, as it closes every other session.
import type { backend } from './store'

export type Db = NonNullable<Awaited<ReturnType<typeof backend>>>
export type Key = { id: string; name: string; since: string | null }
export type KeyState = { kind: 'unsupported' } | { kind: 'unproven'; email: string } | { kind: 'ready'; keys: Key[] }
/** Why it did not work, in the app's own words (i18n `passkey.problems`). */
export type KeyProblem = 'cancelled' | 'gone' | 'already' | 'stale' | 'busy' | 'network' | 'failed'

/** This browser has opened Closer with a passkey, so the sign-in screen offers it first. */
const USED = 'closer.passkey'
/** A new password was just chosen here: the next sign-in closes every passkey. */
const RENEWED = 'closer.renewed'

export const canPasskey = () => typeof window !== 'undefined' && window.isSecureContext && 'PublicKeyCredential' in window
export const usedHere = () => canPasskey() && localStorage.getItem(USED) === '1'
export const passwordRenewed = () => localStorage.setItem(RENEWED, '1')

/** The name a person will recognise in the list. */
export function deviceName(agent: string, touch = 0): string {
  if (/iPhone/.test(agent)) return 'iPhone'
  if (/iPad/.test(agent) || (agent.includes('Macintosh') && touch > 1)) return 'iPad'
  if (/Android/.test(agent)) return 'Android'
  if (/CrOS/.test(agent)) return 'Chromebook'
  if (/Windows/.test(agent)) return 'Windows'
  if (/Macintosh/.test(agent)) return 'Mac'
  return /Linux/.test(agent) ? 'Linux' : 'Closer'
}

export function problemOf(error: { code?: string; status?: number }): KeyProblem {
  if (error.status === 0) return 'network'
  if (error.status === 429) return 'busy'
  switch (error.code) {
    case 'PASSKEY_NOT_FOUND':
      return 'gone'
    case 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED':
      return 'already'
    case 'SESSION_NOT_FRESH':
      return 'stale'
    // The person closed the browser's window, or let it time out: browsers do not tell which.
    case 'ERROR_CEREMONY_ABORTED':
    case 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY':
      return 'cancelled'
    default:
      return 'failed'
  }
}

async function list(db: Db): Promise<Key[]> {
  const { data, error } = await db.auth.passkey.listUserPasskeys()
  if (error) throw new Error(error.code ?? 'network')
  return data.passkeys.map((k) => ({ id: k.id, name: k.name || 'Closer', since: k.createdAt ?? null }))
}

async function closeAll(db: Db): Promise<void> {
  for (const key of await list(db)) {
    const { error } = await db.auth.passkey.deletePasskey({ id: key.id })
    if (error) throw new Error(error.code ?? 'network')
  }
}

/** After signing in with a password: applies the two rules above. */
export async function closeStrangers(db: Db, proven: boolean): Promise<void> {
  const renewed = localStorage.getItem(RENEWED) === '1'
  if (proven && !renewed) return
  await closeAll(db)
  localStorage.removeItem(RENEWED)
  localStorage.removeItem(USED)
}

export async function keyState(db: Db): Promise<KeyState> {
  const { data, error } = await db.auth.getSession()
  const user = data?.session?.user
  if (error || !user?.email) throw new Error('session')
  if (!user.emailVerified) return { kind: 'unproven', email: user.email }
  const keys = await list(db)
  return keys.length === 0 && !canPasskey() ? { kind: 'unsupported' } : { kind: 'ready', keys }
}

/** Call it from a click: browsers only open their window then. */
export async function addKey(db: Db): Promise<KeyProblem | null> {
  const { error } = await db.auth.passkey.addPasskey({ name: deviceName(navigator.userAgent, navigator.maxTouchPoints) })
  if (!error || problemOf(error) === 'already') localStorage.setItem(USED, '1')
  return error ? problemOf(error) : null
}

export async function removeKey(db: Db, id: string): Promise<KeyProblem | null> {
  const { error } = await db.auth.passkey.deletePasskey({ id })
  return error ? problemOf(error) : null
}

export async function signInWithKey(db: Db): Promise<KeyProblem | null> {
  const { error } = await db.auth.signIn.passkey()
  if (error) {
    const why = problemOf(error)
    if (why === 'gone') localStorage.removeItem(USED)
    return why
  }
  localStorage.setItem(USED, '1')
  return null
}
