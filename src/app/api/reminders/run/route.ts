// POST, every hour, from Amazon EventBridge with the clock's key: reminds whoever asked for this hour
// and has not logged today. Answers with counts only.
import { runClock } from '@/lib/server/clock'
import { push } from '@/lib/server/push'
import { reminderBook } from '@/lib/server/reminder-book'
import { sameSecret } from '@/lib/server/secret'

export async function POST(request: Request) {
  if (!sameSecret(process.env.CLOSER_CLOCK_KEY, request.headers.get('x-closer-clock'))) return Response.json({ error: 'not_found' }, { status: 404 })
  const url = process.env.AMPLIFY_BACKEND_URL
  const sender = push()
  if (!url || !sender) return Response.json({ error: 'off' }, { status: 503 })
  try {
    const run = await runClock(reminderBook(url), (endpoint) => sender.wake(endpoint), Date.now())
    console.log(JSON.stringify({ event: 'reminders', ...run }))
    // What did not fit, or a push service that is down, goes in the next try.
    return Response.json(run, { status: run.more ? 503 : 200 })
  } catch (error) {
    console.error(JSON.stringify({ event: 'reminders', error: error instanceof Error ? error.message : 'unknown' }))
    return Response.json({ error: 'failed' }, { status: 500 })
  }
}
