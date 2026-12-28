'use client'
// «Remind me»: one notification a day, at the hour the person picks, and only if they have not logged
// that day. A card in the Goal tab; and one question in Today, once, after the first thing logged.
import { Bell, BellRing, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { DEFAULT_HOUR, REMINDER_HOURS } from '@/lib/reminder'
import { changeHour, keepWords, reminderState, turnOff, turnOn, type ReminderState } from '@/lib/reminder-device'
import { backend } from '@/lib/store'

import { useCloser } from './closer-context'
import { Button, Card, focusRing } from './ui'

const ASKED = 'closer.reminder.asked'

function hourLabel(hour: number, lang: 'en' | 'es'): string {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-CO' : 'en-US', { hour: 'numeric', timeZone: 'UTC' }).format(Date.UTC(2026, 0, 1, hour))
}

function useReminder() {
  const { t, lang, mode } = useCloser()
  const r = t.reminder
  const [state, setState] = useState<ReminderState | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const words = useCallback((hour: number) => ({ note: { title: r.noteTitle, body: r.noteBody }, done: { title: r.doneTitle, body: r.doneBody.replace('{hour}', hourLabel(hour, lang)) } }), [r, lang])

  useEffect(() => {
    if (mode !== 'cloud') return
    let on = true
    const read = async () => {
      const db = await backend()
      const now = db ? await reminderState(db) : null
      if (!on || !now) return
      setState(now)
      // The reminder speaks the language the screen has now.
      if (now.kind === 'on') await keepWords({ title: r.noteTitle, body: r.noteBody })
    }
    // Without a connection there is nothing to show or change here.
    read().catch(() => {})
    return () => {
      on = false
    }
  }, [mode, r])

  const run = async (change: (db: NonNullable<Awaited<ReturnType<typeof backend>>>) => Promise<ReminderState>) => {
    setBusy(true)
    setFailed(false)
    try {
      const db = await backend()
      if (!db) throw new Error('off')
      setState(await change(db))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return {
    state,
    busy,
    failed,
    on: (hour: number) => run((db) => turnOn(db, hour, words(hour).note, words(hour).done)),
    off: () => run(turnOff),
    move: (hour: number) => run((db) => changeHour(db, hour)),
  }
}

export function ReminderCard() {
  const { t, lang, mode, join } = useCloser()
  const r = t.reminder
  const { state, busy, failed, on, off, move } = useReminder()
  const [picked, setPicked] = useState(DEFAULT_HOUR)
  const hour = state?.kind === 'on' ? state.hour : picked
  const active = state?.kind === 'on'
  if (mode === 'local') return null
  const why = mode === 'demo' ? r.demo : state?.kind === 'install' ? r.install : state?.kind === 'blocked' ? r.blocked : state?.kind === 'unsupported' ? r.unsupported : null
  return (
    <Card label={r.title}>
      <h2 className="flex items-center gap-2 font-semibold">
        {active ? <BellRing size={18} className="text-brand-2" aria-hidden /> : <Bell size={18} className="text-brand-2" aria-hidden />} {r.title}
      </h2>
      <p className="mt-1 text-sm text-muted">{r.lead}</p>
      {why ? (
        <div className="mt-3 rounded-2xl bg-fill/8 px-4 py-3 text-sm">
          <p>{why}</p>
          {mode === 'demo' && (
            <Button className="mt-3" onClick={join}>
              {t.signUp}
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            {r.at}
            <select
              value={hour}
              disabled={busy || !state}
              onChange={(e) => (active ? void move(Number(e.target.value)) : setPicked(Number(e.target.value)))}
              className={`rounded-xl border border-fill/15 bg-panel-2 px-3 py-2 text-sm ${focusRing}`}
            >
              {REMINDER_HOURS.map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h, lang)}
                </option>
              ))}
            </select>
          </label>
          <Button variant={active ? 'ghost' : 'primary'} disabled={busy || !state} onClick={() => void (active ? off() : on(hour))}>
            {active ? r.turnOff : r.turnOn}
          </Button>
        </div>
      )}
      <p role="status" className="mt-2 text-xs text-muted empty:hidden">
        {active && !busy ? r.isOn.replace('{hour}', hourLabel(hour, lang)) : ''}
      </p>
      {failed && (
        <p role="alert" className="mt-2 text-xs text-rose-300">
          {r.failed}
        </p>
      )}
    </Card>
  )
}

/** Asked once, when there is a reason to: the person just logged and may forget tomorrow. */
export function ReminderAsk() {
  const { t, lang } = useCloser()
  const r = t.reminder
  const { state, busy, failed, on } = useReminder()
  const [open, setOpen] = useState(() => !localStorage.getItem(ASKED))
  // They said yes here: answer here too, not only with a notification.
  const [said, setSaid] = useState(false)
  const close = () => {
    localStorage.setItem(ASKED, '1')
    setOpen(false)
  }
  if (!open || !state) return null
  if (said && state.kind === 'on')
    return (
      <p role="status" className="flex items-center gap-2 rounded-2xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm">
        <BellRing size={16} className="shrink-0 text-brand" aria-hidden /> {r.isOn.replace('{hour}', hourLabel(state.hour, lang))}
      </p>
    )
  if (state.kind !== 'off') return null
  return (
    <Card label={r.title} className="border-brand/30">
      <div className="flex items-start gap-3">
        <Bell size={18} className="mt-0.5 shrink-0 text-brand-2" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm">{r.ask.replace('{hour}', hourLabel(DEFAULT_HOUR, lang))}</p>
          <Button className="mt-3" disabled={busy} onClick={() => { setSaid(true); void on(DEFAULT_HOUR) }}>
            {r.yes}
          </Button>
          {failed && (
            <p role="alert" className="mt-2 text-xs text-rose-300">
              {r.failed}
            </p>
          )}
        </div>
        <button onClick={close} aria-label={r.notNow} className={`-mr-2 -mt-2 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted hover:text-ink ${focusRing}`}>
          <X size={16} aria-hidden />
        </button>
      </div>
    </Card>
  )
}
