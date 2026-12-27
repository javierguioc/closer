import { createHash, timingSafeEqual } from 'node:crypto'

/** Whether what was sent is the secret, compared in constant time. With no secret set, nothing is. */
export function sameSecret(secret: string | undefined, sent: string | null): boolean {
  if (!secret || secret.length < 32 || !sent) return false
  const digest = (s: string) => createHash('sha256').update(s).digest()
  return timingSafeEqual(digest(sent), digest(secret))
}
