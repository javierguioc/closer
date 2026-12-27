'use client'
// The daily reminder on this device: asks the browser for permission, keeps the words to show
// (public/sw.js reads them) and tells the cloud when to wake it up. What it shows never carries an
// amount or a goal: a locked phone may be on a table.
import { nextReminder } from './reminder'
import type { backend } from './store'

type Db = NonNullable<Awaited<ReturnType<typeof backend>>>
export type ReminderState = { kind: 'unsupported' | 'install' | 'blocked' | 'off' } | { kind: 'on'; hour: number }
export type ReminderWords = { title: string; body: string }

/** The same names in public/sw.js. */
const NOTE = 'closer-note-v1'
const NOTE_KEY = '/reminder-note'

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const row = (hour: number) => ({ hour, zone: zone(), next_at: new Date(nextReminder(Date.now(), hour, zone())).toISOString() })

/** What this browser can do, before asking anybody anything. */
export function canRemind(): 'yes' | 'install' | 'unsupported' {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'yes'
  // An iPhone only offers notifications to pages opened from its home screen.
  return apple && !matchMedia('(display-mode: standalone)').matches ? 'install' : 'unsupported'
}

async function subscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ?? null
}

export async function reminderState(db: Db): Promise<ReminderState> {
  const can = canRemind()
  if (can !== 'yes') return { kind: can }
  if (Notification.permission === 'denied') return { kind: 'blocked' }
  const sub = await subscription()
  if (!sub) return { kind: 'off' }
  const { data, error } = await db.from('reminders').select('hour,zone').eq('endpoint', sub.endpoint).limit(1)
  if (error) throw new Error(error.code ?? 'network')
  const mine = data?.[0] as { hour: number; zone: string } | undefined
  if (!mine) return { kind: 'off' }
  // Travelling: 8 p.m. is 8 p.m. where the person is now.
  if (mine.zone !== zone()) await db.from('reminders').update(row(mine.hour)).eq('endpoint', sub.endpoint)
  return { kind: 'on', hour: mine.hour }
}

/** Keeps the words of the reminder on the device, in the language of the screen. */
export async function keepWords(words: ReminderWords): Promise<void> {
  await (await caches.open(NOTE)).put(NOTE_KEY, Response.json(words))
}

async function save(db: Db, endpoint: string, hour: number): Promise<boolean> {
  const changed = await db.from('reminders').update(row(hour)).eq('endpoint', endpoint).select('id')
  if (!changed.error && (changed.data?.length ?? 0) > 0) return true
  return !(await db.from('reminders').insert({ endpoint, ...row(hour) })).error
}

/** Call it from a click: browsers only ask for permission then. */
export async function turnOn(db: Db, hour: number, words: ReminderWords, done: ReminderWords): Promise<ReminderState> {
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return { kind: 'blocked' }
  if (permission !== 'granted') return { kind: 'off' }
  const { key } = (await (await fetch('/api/reminders/key')).json()) as { key: string | null }
  if (!key) throw new Error('off')
  const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(() => navigator.serviceWorker.ready)
  const subscribe = () =>
    registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) })
  const old = await registration.pushManager.getSubscription()
  let sub: PushSubscription
  try {
    sub = await subscribe()
  } catch (error) {
    // Subscribed with an older key: start over.
    if (!old) throw error
    await old.unsubscribe()
    sub = await subscribe()
  }
  await keepWords(words)
  if (!(await save(db, sub.endpoint, hour))) {
    // The address belongs to whoever used this browser before: ask for a new one.
    await sub.unsubscribe()
    sub = await subscribe()
    if (!(await save(db, sub.endpoint, hour))) {
      await sub.unsubscribe()
      throw new Error('save')
    }
  }
  await registration.showNotification(done.title, { body: done.body, tag: 'closer-day', icon: '/icon/192' })
  return { kind: 'on', hour }
}

export async function changeHour(db: Db, hour: number): Promise<ReminderState> {
  const sub = await subscription()
  if (!sub) return { kind: 'off' }
  if (!(await save(db, sub.endpoint, hour))) throw new Error('save')
  return { kind: 'on', hour }
}

/** Turns it off here. The address dies with the subscription, so even with the row left behind
 * nothing would arrive; the clock deletes it the next time. */
export async function turnOff(db: Db): Promise<ReminderState> {
  const sub = await subscription()
  if (sub) {
    await sub.unsubscribe()
    await db.from('reminders').delete().eq('endpoint', sub.endpoint)
  }
  return { kind: 'off' }
}
