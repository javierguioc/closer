import { beforeEach, describe, expect, it, vi } from 'vitest'

import { closeStrangers, deviceName, keyState, passwordRenewed, problemOf, type Db } from '@/lib/passkey'

/** The backend's half: whose session this is, and the passkeys it keeps. */
function fake({ verified = true, keys = ['a', 'b'], broken = false } = {}) {
  let left = keys.map((id) => ({ id, name: 'iPhone', createdAt: '2026-12-28T12:00:00.000Z' }))
  const passkey = {
    listUserPasskeys: vi.fn(async () => ({ data: { passkeys: left }, error: null })),
    deletePasskey: vi.fn(async ({ id }: { id: string }) => {
      if (broken) return { data: null, error: { code: 'x', status: 500 } }
      left = left.filter((k) => k.id !== id)
      return { data: { status: true }, error: null }
    }),
  }
  const db = { auth: { passkey, getSession: async () => ({ data: { session: { user: { email: 'ana@example.com', emailVerified: verified } } }, error: null }) } }
  return { db: db as unknown as Db, passkey, left: () => left.length }
}

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) })
})

describe('who may keep a passkey (UC-45)', () => {
  it('leaves an owner with a proven email alone, without even asking', async () => {
    const f = fake()
    await closeStrangers(f.db, true)
    expect(f.left()).toBe(2)
    expect(f.passkey.listUserPasskeys).not.toHaveBeenCalled()
  })

  it('closes every passkey of an account whose email nobody proved', async () => {
    const f = fake({ verified: false })
    await closeStrangers(f.db, false)
    expect(f.left()).toBe(0)
  })

  it('closes them once after a new password, and then stops', async () => {
    passwordRenewed()
    const first = fake()
    await closeStrangers(first.db, true)
    expect(first.left()).toBe(0)
    const later = fake()
    await closeStrangers(later.db, true)
    expect(later.left()).toBe(2)
  })

  it('tries again at the next sign-in if they could not be closed', async () => {
    passwordRenewed()
    await expect(closeStrangers(fake({ broken: true }).db, true)).rejects.toThrow()
    const next = fake()
    await closeStrangers(next.db, true)
    expect(next.left()).toBe(0)
  })

  it('asks for the email first: the list only shows for a proven one', async () => {
    expect(await keyState(fake({ verified: false }).db)).toEqual({ kind: 'unproven', email: 'ana@example.com' })
    expect(await keyState(fake().db)).toMatchObject({ kind: 'ready', keys: [{ id: 'a', name: 'iPhone' }, { id: 'b' }] })
    expect(await keyState(fake({ keys: [] }).db)).toEqual({ kind: 'unsupported' }) // Node has no passkeys
  })
})

describe('what the person reads', () => {
  it('tells a closed window from a real failure', () => {
    expect(problemOf({ code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', status: 400 })).toBe('cancelled')
    expect(problemOf({ code: 'PASSKEY_NOT_FOUND', status: 401 })).toBe('gone')
    expect(problemOf({ code: 'SESSION_NOT_FRESH', status: 403 })).toBe('stale')
    expect(problemOf({ status: 429 })).toBe('busy')
    expect(problemOf({ status: 0 })).toBe('network')
    expect(problemOf({ code: 'SOMETHING_NEW', status: 500 })).toBe('failed')
  })

  it('names the device as its owner would', () => {
    const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)'
    expect(deviceName(phone)).toBe('iPhone')
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('iPad')
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('Mac')
    expect(deviceName('Mozilla/5.0 (Linux; Android 16; Pixel 10)')).toBe('Android')
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows')
  })
})
