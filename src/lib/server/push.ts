// Web Push with nothing in it: the push service learns that this device should wake up and no more.
// The words are already on the device (public/sw.js), so no message needs to be encrypted and no
// library is needed: a signed header (VAPID, RFC 8292) says who is calling.
import { createPrivateKey, createPublicKey, sign, type KeyObject } from 'node:crypto'

import { isPushAddress } from '../reminder'

export type PushResult = 'sent' | 'gone' | 'again' | 'refused'

const b64 = (x: Buffer | string) => Buffer.from(x).toString('base64url')

export class Push {
  private readonly key: KeyObject
  /** What the browser needs to subscribe. Public by design. */
  readonly publicKey: string
  private readonly tokens = new Map<string, { token: string; until: number }>()

  /** `secret`: a P-256 private key, PKCS #8 DER in base64url. `contact`: who runs this, for the push service. */
  constructor(secret: string, private readonly contact: string) {
    this.key = createPrivateKey({ key: Buffer.from(secret, 'base64url'), format: 'der', type: 'pkcs8' })
    const { x, y } = createPublicKey(this.key).export({ format: 'jwk' })
    this.publicKey = b64(Buffer.concat([Buffer.from([4]), Buffer.from(x!, 'base64url'), Buffer.from(y!, 'base64url')]))
  }

  private token(audience: string, now: number): string {
    const kept = this.tokens.get(audience)
    if (kept && kept.until > now + 60_000) return kept.token
    const until = now + 3_600_000
    const head = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud: audience, exp: Math.floor(until / 1000), sub: this.contact }))}`
    const token = `${head}.${b64(sign('sha256', Buffer.from(head), { key: this.key, dsaEncoding: 'ieee-p1363' }))}`
    this.tokens.set(audience, { token, until })
    return token
  }

  async wake(endpoint: string, now = Date.now(), call: typeof fetch = fetch): Promise<PushResult> {
    if (!isPushAddress(endpoint)) return 'gone'
    try {
      const res = await call(endpoint, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
        // If the phone is off, the reminder waits for it three hours and then is dropped.
        headers: { TTL: '10800', Urgency: 'normal', Topic: 'closer-day', Authorization: `vapid t=${this.token(new URL(endpoint).origin, now)}, k=${this.publicKey}` },
      })
      if (res.ok) return 'sent'
      if (res.status === 404 || res.status === 410) return 'gone'
      return res.status === 429 || res.status >= 500 ? 'again' : 'refused'
    } catch {
      return 'again'
    }
  }
}

let made: Push | null | undefined
/** The app's sender, or null where no key is set: reminders are then not offered. */
export function push(): Push | null {
  if (made === undefined) {
    const secret = process.env.CLOSER_PUSH_KEY
    made = secret ? new Push(secret, process.env.SITE_URL?.startsWith('https://') ? process.env.SITE_URL : 'https://closer.amplify.app') : null
  }
  return made
}
