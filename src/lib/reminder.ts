// The daily reminder's rules, shared by the screen and the server: when it is due in the person's
// own time zone, and which addresses the server may call. Pure functions.

/** A clock that missed its hour may still remind; later than this, tomorrow is better. */
export const LATE_MS = 3 * 3_600_000

/** The hours a person can pick. */
export const REMINDER_HOURS = Array.from({ length: 18 }, (_, i) => i + 6)
export const DEFAULT_HOUR = 20

/** A row of the `reminders` table. */
export type Reminder = { id: string; owner_id: string; endpoint: string; hour: number; zone: string; next_at: string }

type Local = { y: number; m: number; d: number; h: number; min: number }

function local(at: number, zone: string): Local {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at)
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  return { y: n('year'), m: n('month'), d: n('day'), h: n('hour'), min: n('minute') }
}

/** The calendar day (yyyy-mm-dd) it is in that time zone. */
export function dayIn(zone: string, at: number): string {
  const { y, m, d } = local(at, zone)
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** The next instant after `now` when it is `hour` o'clock in that time zone, daylight saving included. */
export function nextReminder(now: number, hour: number, zone: string): number {
  const today = local(now, zone)
  for (let ahead = 0; ; ahead++) {
    const wanted = Date.UTC(today.y, today.m - 1, today.d + ahead, hour)
    let at = wanted
    // Twice: the first guess may fall on the other side of a clock change.
    for (let i = 0; i < 2; i++) {
      const seen = local(at, zone)
      at += wanted - Date.UTC(seen.y, seen.m - 1, seen.d, seen.h, seen.min)
    }
    if (at > now) return at
  }
}

const PUSH_HOSTS = ['fcm.googleapis.com', 'jmt17.google.com', 'web.push.apple.com']
const PUSH_DOMAINS = ['.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com']

/** Whether an address belongs to a browser's push service. The address comes from the browser, so
 * the server checks it before calling: it must never be talked into calling anything else. */
export function isPushAddress(endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false
  return PUSH_HOSTS.includes(url.hostname) || PUSH_DOMAINS.some((d) => url.hostname.endsWith(d))
}
