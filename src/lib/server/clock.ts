// The hourly clock: who is due, who already logged today, and who gets a reminder. Amazon EventBridge
// calls it (src/app/api/reminders/run). The database and the push service come from outside, so the
// tests run it with neither.
import { dayIn, LATE_MS, nextReminder, type Reminder } from '../reminder'
import type { PushResult } from './push'

export type ReminderBook = {
  due(now: number, limit: number): Promise<Reminder[]>
  /** Moves a reminder to its next time, if nobody moved it first. False: another run has it. */
  move(r: Reminder, next: number): Promise<boolean>
  /** Puts it back, to be tried again next hour. */
  putBack(r: Reminder, moved: number): Promise<void>
  /** Whether the person logged something that day, or marked it quiet. */
  logged(owner: string, day: string): Promise<boolean>
  remove(id: string): Promise<void>
}

export type ClockRun = { due: number; sent: number; logged: number; late: number; gone: number; failed: number; more: boolean }

/** EventBridge waits five seconds for an answer: what does not fit goes in its next try. */
const AT_ONCE = 20
const MOST = 200

export async function runClock(book: ReminderBook, wake: (endpoint: string) => Promise<PushResult>, now: number): Promise<ClockRun> {
  const due = await book.due(now, MOST)
  const run: ClockRun = { due: due.length, sent: 0, logged: 0, late: 0, gone: 0, failed: 0, more: due.length === MOST }

  const one = async (r: Reminder) => {
    let next: number
    try {
      next = nextReminder(now, r.hour, r.zone)
    } catch {
      // Not a time zone this server knows: it could never be due at the right time.
      await book.remove(r.id)
      run.gone++
      return
    }
    // First take it, then send: a second run at the same time finds nothing to send.
    if (!(await book.move(r, next))) return
    if (now - Date.parse(r.next_at) > LATE_MS) {
      run.late++
      return
    }
    let result: PushResult
    try {
      if (await book.logged(r.owner_id, dayIn(r.zone, now))) {
        run.logged++
        return
      }
      result = await wake(r.endpoint)
    } catch {
      result = 'again'
    }
    if (result === 'sent') run.sent++
    else if (result === 'gone') {
      await book.remove(r.id)
      run.gone++
    } else {
      if (result === 'again') await book.putBack(r, next)
      run.failed++
    }
  }

  for (let i = 0; i < due.length; i += AT_ONCE) {
    const results = await Promise.allSettled(due.slice(i, i + AT_ONCE).map(one))
    run.failed += results.filter((x) => x.status === 'rejected').length
  }
  return run
}
