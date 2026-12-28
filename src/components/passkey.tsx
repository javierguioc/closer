'use client'
// «Open with your fingerprint or face»: the card in the Goal tab that turns it on for this device and
// lists every device that can open the account, each with its own way out.
import { Fingerprint, Loader2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { addKey, keyState, removeKey, type Db, type KeyProblem, type KeyState } from '@/lib/passkey'
import { backend } from '@/lib/store'

import { useCloser } from './closer-context'
import { Button, Card, focusRing } from './ui'

export function PasskeyCard() {
  const { t, lang, mode } = useCloser()
  const p = t.passkey
  const [state, setState] = useState<KeyState | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<KeyProblem | null>(null)
  const [sent, setSent] = useState(false)

  const read = useCallback(async () => {
    const db = await backend()
    if (db) setState(await keyState(db))
  }, [])

  useEffect(() => {
    if (mode !== 'cloud') return
    // Without a connection there is nothing to show or change here.
    const look = () => void (document.visibilityState === 'visible' && read().catch(() => {}))
    look()
    // They may come back from their email, where they just confirmed the address.
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [mode, read])

  const run = async (change: (db: Db) => Promise<KeyProblem | null>) => {
    setBusy(true)
    setProblem(null)
    try {
      const db = await backend()
      if (!db) return
      setProblem(await change(db))
      await read()
    } catch {
      setProblem(navigator.onLine ? 'failed' : 'network')
    } finally {
      setBusy(false)
    }
  }

  const confirm = (email: string) =>
    run(async (db) => {
      const { error } = await db.auth.resendVerificationEmail({ email, callbackURL: `${window.location.origin}/?tab=goal&lang=${lang}` })
      if (error) return error.status === 0 ? 'network' : error.status === 429 ? 'busy' : 'failed'
      setSent(true)
      return null
    })

  if (mode === 'local' || state?.kind === 'unsupported') return null
  const day = (iso: string) => new Intl.DateTimeFormat(lang === 'es' ? 'es-CO' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))
  return (
    <Card label={p.title}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Fingerprint size={18} className="text-brand-2" aria-hidden /> {p.title}
      </h2>
      <p className="mt-1 text-sm text-muted">{p.lead}</p>
      {mode === 'demo' && <p className="mt-3 rounded-2xl bg-fill/8 px-4 py-3 text-sm">{p.demo}</p>}
      {mode === 'cloud' && state?.kind === 'unproven' && (
        <div className="mt-3 space-y-3 rounded-2xl bg-fill/8 px-4 py-3 text-sm">
          <p>{(sent ? p.sent : p.confirm).replace('{email}', state.email)}</p>
          {!sent && (
            <Button disabled={busy} onClick={() => void confirm(state.email)}>
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {p.confirmYes}
            </Button>
          )}
        </div>
      )}
      {mode === 'cloud' && state?.kind !== 'unproven' && (
        <>
          {state && state.keys.length > 0 && (
            <ul aria-label={p.list} className="mt-3 space-y-2">
              {state.keys.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-3 rounded-2xl bg-fill/8 py-1 pl-4 pr-1 text-sm">
                  <span className="min-w-0">
                    <span className="font-semibold">{k.name}</span>
                    {k.since && <span className="text-muted"> · {p.since.replace('{day}', day(k.since))}</span>}
                  </span>
                  <button
                    disabled={busy}
                    onClick={() => void run((db) => removeKey(db, k.id))}
                    aria-label={p.remove.replace('{name}', k.name)}
                    title={p.remove.replace('{name}', k.name)}
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-50 ${focusRing}`}
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button className="mt-3" variant={state?.keys.length ? 'ghost' : 'primary'} disabled={busy || !state} onClick={() => void run(addKey)}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {state?.keys.length ? p.another : p.turnOn}
          </Button>
        </>
      )}
      {problem && (
        <p role="alert" className="mt-2 text-xs text-rose-300">
          {p.problems[problem]}
        </p>
      )}
    </Card>
  )
}
