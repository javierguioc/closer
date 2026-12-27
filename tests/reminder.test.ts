import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { dayIn, isPushAddress, LATE_MS, nextReminder, type Reminder } from '@/lib/reminder'
import { runClock, type ReminderBook } from '@/lib/server/clock'
import { Push, type PushResult } from '@/lib/server/push'

const at = (iso: string) => Date.parse(iso)
const iso = (ms: number) => new Date(ms).toISOString()

describe('when a reminder is due', () => {
  it('is the next time that hour comes where the person lives', () => {
    expect(iso(nextReminder(at('2026-12-26T18:00:00Z'), 20, 'America/Bogota'))).toBe('2026-12-27T01:00:00.000Z')
    expect(iso(nextReminder(at('2026-12-27T01:00:00Z'), 20, 'America/Bogota'))).toBe('2026-12-28T01:00:00.000Z') // exactly now: tomorrow
    expect(iso(nextReminder(at('2026-12-26T14:00:00Z'), 20, 'Asia/Kolkata'))).toBe('2026-12-26T14:30:00.000Z')
    expect(iso(nextReminder(at('2026-12-31T23:30:00Z'), 6, 'Pacific/Auckland'))).toBe('2027-01-01T17:00:00.000Z')
  })

  it('keeps the hour on the wall across a clock change', () => {
    // New York moves its clocks on 2027-03-14 and 2027-11-07.
    expect(iso(nextReminder(at('2027-03-14T02:00:00Z'), 20, 'America/New_York'))).toBe('2027-03-15T00:00:00.000Z')
    expect(iso(nextReminder(at('2027-11-07T03:00:00Z'), 20, 'America/New_York'))).toBe('2027-11-08T01:00:00.000Z')
    for (const zone of ['America/New_York', 'Europe/Madrid', 'Australia/Lord_Howe', 'America/Bogota'])
      for (let now = at('2027-01-01T00:20:00Z'); now < at('2027-12-31T00:00:00Z'); now += 86_400_000) {
        const next = nextReminder(now, 20, zone)
        expect(next - now).toBeGreaterThan(0)
        expect(next - now).toBeLessThanOrEqual(25 * 3_600_000)
        expect(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).format(next)).toBe('20:00')
      }
  })

  it('knows which day it is there', () => {
    expect(dayIn('America/Bogota', at('2026-12-27T01:00:00Z'))).toBe('2026-12-26')
    expect(dayIn('Asia/Tokyo', at('2026-12-26T18:00:00Z'))).toBe('2026-12-27')
  })
})

describe('the addresses the server may call', () => {
  it('are the push services of the browsers, and nothing else', () => {
    for (const ok of ['https://fcm.googleapis.com/fcm/send/abc:1', 'https://web.push.apple.com/Qx', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-by3p.notify.windows.com/w/?token=x'])
      expect(isPushAddress(ok), ok).toBe(true)
    for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evilnotify.windows.com/x', 'https://169.254.169.254/latest', 'https://localhost/x', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'nonsense'])
      expect(isPushAddress(bad), bad).toBe(false)
  })
})

describe('the push', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const push = new Push(privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64url'), 'https://closer.example')
  const address = 'https://fcm.googleapis.com/fcm/send/abc'
  const answers = (status: number) => vi.fn<typeof fetch>(async () => new Response(null, { status }))

  it('carries nothing and is signed for that push service, for an hour', async () => {
    const call = answers(201)
    expect(await push.wake(address, at('2026-12-27T01:00:00Z'), call)).toBe('sent')
    const [url, init] = call.mock.calls[0]
    expect(url).toBe(address)
    expect(init?.body).toBeUndefined()
    const [, token, key] = (init?.headers as Record<string, string>).Authorization.match(/^vapid t=([^,]+), k=(.+)$/)!
    expect(key).toBe(push.publicKey)
    expect(Buffer.from(key, 'base64url')).toHaveLength(65)
    const [head, claims, signature] = token.split('.')
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))).toBe(true)
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: at('2026-12-27T02:00:00Z') / 1000, sub: 'https://closer.example' })
  })

  it('tells a device that is gone from a service that is down', async () => {
    const seen: PushResult[] = []
    for (const status of [201, 404, 410, 429, 503, 403]) seen.push(await push.wake(address, Date.now(), answers(status)))
    expect(seen).toEqual(['sent', 'gone', 'gone', 'again', 'again', 'refused'])
    expect(await push.wake(address, Date.now(), async () => Promise.reject(new Error('timeout')))).toBe('again')
  })

  it('never calls an address that is not a push service', async () => {
    const call = answers(200)
    expect(await push.wake('https://169.254.169.254/latest/meta-data', Date.now(), call)).toBe('gone')
    expect(call).not.toHaveBeenCalled()
  })
})

describe('the hourly clock', () => {
  const now = at('2026-12-27T01:00:20Z') // 20:00:20 in Bogota
  const row = (over: Partial<Reminder> = {}): Reminder => ({ id: 'r1', owner_id: 'nora', endpoint: 'https://fcm.googleapis.com/a', hour: 20, zone: 'America/Bogota', next_at: '2026-12-27T01:00:00.000Z', ...over })
  /** A table in memory, with who logged which day. */
  function book(rows: Reminder[], logged: string[] = []) {
    const table = new Map(rows.map((r) => [r.id, { ...r }]))
    const b: ReminderBook = {
      due: async (t, limit) => [...table.values()].filter((r) => at(r.next_at) <= t).slice(0, limit).map((r) => ({ ...r })),
      move: async (r, next) => {
        const kept = table.get(r.id)
        if (!kept || kept.next_at !== r.next_at) return false
        kept.next_at = iso(next)
        return true
      },
      putBack: async (r) => void (table.get(r.id)!.next_at = r.next_at),
      logged: async (owner, day) => logged.includes(`${owner} ${day}`),
      remove: async (id) => void table.delete(id),
    }
    return { b, table }
  }
  const wake = (result: PushResult = 'sent') => vi.fn(async (endpoint: string) => (endpoint ? result : 'gone'))

  it('reminds who has not logged today, once, and comes back tomorrow', async () => {
    const { b, table } = book([row()])
    const w = wake()
    expect(await runClock(b, w, now)).toMatchObject({ due: 1, sent: 1 })
    expect(table.get('r1')!.next_at).toBe('2026-12-28T01:00:00.000Z')
    expect(await runClock(b, w, now + 5000)).toMatchObject({ due: 0, sent: 0 }) // EventBridge tried again
    expect(w).toHaveBeenCalledTimes(1)
  })

  it('two runs at the same time send one reminder', async () => {
    const { b } = book([row()])
    const w = wake()
    await Promise.all([runClock(b, w, now), runClock(b, w, now)])
    expect(w).toHaveBeenCalledTimes(1)
  })

  it('leaves alone who already logged, by their own calendar', async () => {
    const w = wake()
    expect(await runClock(book([row()], ['nora 2026-12-26']).b, w, now)).toMatchObject({ logged: 1, sent: 0 })
    expect(await runClock(book([row()], ['nora 2026-12-27']).b, w, now)).toMatchObject({ logged: 0, sent: 1 }) // the UTC day is not hers
  })

  it('does not wake anybody in the middle of the night after being down', async () => {
    const { b, table } = book([row()])
    const w = wake()
    expect(await runClock(b, w, at('2026-12-27T01:00:00Z') + LATE_MS + 1000)).toMatchObject({ late: 1, sent: 0 })
    expect(w).not.toHaveBeenCalled()
    expect(table.get('r1')!.next_at).toBe('2026-12-28T01:00:00.000Z')
  })

  it('forgets a device that is gone and tries again later when the service is down', async () => {
    const gone = book([row()])
    expect(await runClock(gone.b, wake('gone'), now)).toMatchObject({ gone: 1 })
    expect(gone.table.size).toBe(0)
    const down = book([row()])
    expect(await runClock(down.b, wake('again'), now)).toMatchObject({ failed: 1 })
    expect(await runClock(down.b, wake(), now + 3_600_000)).toMatchObject({ sent: 1 })
  })

  it('one bad row does not stop the others', async () => {
    const { b, table } = book([row({ id: 'bad', zone: 'Mars/Olympus' }), row(), row({ id: 'r2', owner_id: 'leo' })])
    const logged = b.logged
    b.logged = async (owner, day) => (owner === 'leo' ? Promise.reject(new Error('timeout')) : logged(owner, day))
    expect(await runClock(b, wake(), now)).toMatchObject({ due: 3, gone: 1, failed: 1, sent: 1 })
    expect(table.has('bad')).toBe(false)
    b.logged = logged
    expect(await runClock(b, wake(), now + 3_600_000)).toMatchObject({ due: 1, sent: 1 }) // Leo, an hour later
  })

  it('says when there are more than fit in one run', async () => {
    const { b } = book(Array.from({ length: 230 }, (_, i) => row({ id: `r${i}` })))
    expect(await runClock(b, wake(), now)).toMatchObject({ sent: 200, more: true })
    expect(await runClock(b, wake(), now)).toMatchObject({ sent: 30, more: false })
  })
})

describe('the clock’s route', () => {
  afterEach(() => vi.unstubAllEnvs())
  const ask = async (key?: string) => {
    const { POST } = await import('@/app/api/reminders/run/route')
    return (await POST(new Request('https://closer.example/api/reminders/run', { method: 'POST', headers: key ? { 'x-closer-clock': key } : {} }))).status
  }
  it('answers nobody without the clock’s key, and only then says it is off', async () => {
    expect(await ask('k'.repeat(40))).toBe(404) // no key set: nothing opens it
    vi.stubEnv('CLOSER_CLOCK_KEY', 'k'.repeat(40))
    expect(await ask()).toBe(404)
    expect(await ask('x'.repeat(40))).toBe(404)
    vi.stubEnv('AMPLIFY_BACKEND_URL', '')
    expect(await ask('k'.repeat(40))).toBe(503)
  })
})
