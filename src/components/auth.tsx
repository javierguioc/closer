'use client'
// Sign up and sign in with Amplify Gen 3: email and password, a link to the person's email instead of
// a password, Google, the fingerprint or face of the device, and a new password for whoever forgot theirs.
// Shown only when the build has a backend.
import { Fingerprint, Loader2, MailCheck } from 'lucide-react'
import { useEffect, useState } from 'react'

import { type Arrival, returnUrl } from '@/lib/arrival'
import { canPasskey, closeStrangers, passwordRenewed, signInWithKey, usedHere } from '@/lib/passkey'
import { backend, hasGoogle } from '@/lib/store'
import { leavingSettled } from '@/lib/sync'

import { useCloser } from './closer-context'
import { Button, Card } from './ui'

const TAKEN = { en: 'That email already has an account. Sign in.', es: 'Ese correo ya tiene cuenta. Entra.' }
const MESSAGES: Record<string, { en: string; es: string }> = {
  INVALID_EMAIL_OR_PASSWORD: { en: 'Wrong email or password.', es: 'Correo o contraseña incorrectos.' },
  USER_ALREADY_EXISTS: TAKEN,
  // What the sign-up answers today for a taken email; the short code is the one it sent before.
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: TAKEN,
  TOO_MANY: { en: 'Too many tries. Wait a minute and try again.', es: 'Demasiados intentos. Espera un minuto e intenta otra vez.' },
  PASSWORD_TOO_SHORT: { en: 'Use at least 8 characters.', es: 'Usa al menos 8 caracteres.' },
  INVALID_EMAIL: { en: 'That email does not look right.', es: 'Ese correo no parece válido.' },
  // The password link was used already, or its hour is over.
  INVALID_TOKEN: { en: 'That link does not work any more. Ask for a new one.', es: 'Ese enlace ya no sirve. Pide uno nuevo.' },
}

/** up · in: with a password. link: sign in by email. forgot: ask for a new password. renew: choose it. */
type Step = 'up' | 'in' | 'link' | 'forgot' | 'renew'
/** The backend sends one email a minute to the same address, and says nothing about the ones it skips. */
const WAIT_S = 60

/** Google's own mark, in its colours, as its rules for this button ask. */
const GoogleMark = () => (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden>
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)

export function Auth({ onBack, arrival = null }: { onBack: () => void; arrival?: Arrival | null }) {
  const { t, lang, startCloud, startDemo } = useCloser()
  const words = t.auth
  // Google knows the email, but nobody proved it on the account it already has: a link does, once.
  const taken = arrival?.kind === 'google' && arrival.problem === 'taken'
  const [step, setStep] = useState<Step>(arrival?.kind === 'reset' ? 'renew' : arrival?.kind === 'link' || taken ? 'link' : arrival || usedHere() ? 'in' : 'up')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(arrival?.kind === 'link' ? words.linkDead : arrival?.kind === 'google' ? words.googleProblems[arrival.problem] : null)
  const [done, setDone] = useState<string | null>(null)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait === 0) return
    const id = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  useEffect(() => {
    // «Back» from Google's page can bring this one as it was left, waiting.
    const back = (e: PageTransitionEvent) => e.persisted && setBusy(false)
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  const go = (next: Step) => {
    setStep(next)
    setError(null)
    setDone(null)
    setPassword('')
  }

  const submit = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const db = await backend()
      if (!db) return
      const { auth } = db
      await leavingSettled()
      const back = (kind: Arrival['kind']) => returnUrl(window.location.origin, kind, lang)
      const ask = {
        up: () => auth.signUp.email({ email, password, name: name || email.split('@')[0] }),
        in: () => auth.signIn.email({ email, password }),
        link: () => auth.signIn.magicLink({ email, callbackURL: back('link') }),
        forgot: () => auth.requestPasswordReset({ email, redirectTo: back('reset') }),
        renew: () => auth.resetPassword({ token: arrival?.kind === 'reset' ? arrival.token : '', newPassword: password }),
      }
      const res = await ask[step]()
      if (res.error) {
        const { code: sent, status } = res.error as { code?: string; status?: number }
        const code = status === 429 ? 'TOO_MANY' : String(sent ?? '')
        setError(status === 0 ? t.errors.network : (MESSAGES[code]?.[lang] ?? t.errorGeneric))
        // A dead password link: the way out is asking for another.
        if (code === 'INVALID_TOKEN') setStep('forgot')
        return
      }
      if (step === 'in') {
        // Someone else's way in must not outlive this sign-in; if it cannot be closed now, the
        // Goal tab lists it and the next sign-in tries again.
        const proven = Boolean((res.data as { user?: { emailVerified?: boolean } } | null)?.user?.emailVerified)
        await closeStrangers(db, proven).catch(() => {})
      }
      if (step === 'up' || step === 'in') await startCloud()
      else if (step === 'renew') {
        passwordRenewed()
        go('in')
        setDone(words.saved)
      } else {
        setDone(step === 'link' ? words.linkSent : words.resetSent)
        setWait(WAIT_S)
      }
    } catch {
      setError(navigator.onLine ? t.errorGeneric : t.errors.network)
    } finally {
      setBusy(false)
    }
  }

  const google = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const db = await backend()
      await leavingSettled()
      const res = await db?.auth.signIn.social({ provider: 'google', callbackURL: returnUrl(window.location.origin, 'google', lang) })
      if (res?.data?.url) return window.location.assign(res.data.url)
      const status = (res?.error as { status?: number } | null | undefined)?.status
      setError(status === 0 ? t.errors.network : status === 429 ? MESSAGES.TOO_MANY[lang] : t.errorGeneric)
    } catch {
      setError(navigator.onLine ? t.errorGeneric : t.errors.network)
    }
    setBusy(false)
  }

  const touch = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const db = await backend()
      if (!db) return
      await leavingSettled()
      const problem = await signInWithKey(db)
      if (problem) setError(t.passkey.problems[problem])
      else await startCloud()
    } catch {
      setError(navigator.onLine ? t.errorGeneric : t.errors.network)
    } finally {
      setBusy(false)
    }
  }

  const title = { up: t.signUp, in: t.signIn, link: words.linkTitle, forgot: words.forgotTitle, renew: words.newTitle }[step]
  const lead = { up: '', in: '', link: words.linkLead, forgot: words.forgotLead, renew: words.newLead }[step]
  const action = { up: t.signUp, in: t.signIn, link: words.sendLink, forgot: words.sendReset, renew: words.save }[step]
  const byEmail = step === 'link' || step === 'forgot'
  const withPassword = !byEmail
  const secret = step === 'renew' ? words.newPassword : t.password

  const field = 'w-full rounded-2xl border border-fill/10 bg-fill/5 px-4 py-3 outline-none focus:border-brand'
  const quiet = 'min-h-8 w-full text-sm text-muted hover:text-ink'
  return (
    <main className="mx-auto max-w-sm px-5 pt-16">
      <Card>
        {/* A real form: Enter sends it, and password managers recognise it. */}
        <form
          className="space-y-4"
          data-step={step}
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <h1 className="text-2xl font-black">{title}</h1>
          {lead && <p className="text-sm text-muted">{lead}</p>}
          {(step === 'up' || step === 'in') && hasGoogle() && (
            <>
              <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => void google()}>
                <GoogleMark /> {words.google}
              </Button>
              <p className="flex items-center gap-3 text-xs text-muted before:h-px before:flex-1 before:bg-fill/10 after:h-px after:flex-1 after:bg-fill/10">{words.or}</p>
            </>
          )}
          {step === 'up' && <input className={field} placeholder={t.name} aria-label={t.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
          {step !== 'renew' && <input className={field} placeholder={t.email} aria-label={t.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />}
          {withPassword && <input className={field} placeholder={secret} aria-label={secret} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={step === 'in' ? 'current-password' : 'new-password'} />}
          {step === 'link' && <p className="text-xs text-muted">{words.linkNote}</p>}
          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {error}
            </p>
          )}
          {done && (
            <p role="status" className="flex gap-2.5 rounded-2xl border border-brand/30 bg-brand/10 px-4 py-2.5 text-sm">
              <MailCheck size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden />
              <span>{done}</span>
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy || (step !== 'renew' && !email) || (withPassword && password.length < 8) || (byEmail && wait > 0)}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {byEmail && done ? (wait > 0 ? words.againIn.replace('{n}', String(wait)) : words.again) : action}
          </Button>
          {step === 'in' && canPasskey() && (
            <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => void touch()}>
              <Fingerprint size={18} className="text-brand-2" aria-hidden /> {t.passkey.signIn}
            </Button>
          )}
          {step === 'in' && (
            <button type="button" className={quiet} onClick={() => go('forgot')}>
              {words.forgot}
            </button>
          )}
          {(step === 'up' || step === 'in') && (
            <button type="button" className={quiet} onClick={() => go('link')}>
              {words.useLink}
            </button>
          )}
          <button type="button" className={quiet} onClick={() => go(step === 'up' || byEmail || step === 'renew' ? 'in' : 'up')}>
            {step === 'in' ? t.signUp : step === 'up' ? t.signIn : words.usePassword}
          </button>
          <div className="flex justify-between border-t border-fill/10 pt-3 text-sm">
            <button type="button" className="min-h-8 text-muted hover:text-ink" onClick={onBack}>
              ← {t.back}
            </button>
            <button type="button" className="min-h-8 text-brand-2 hover:underline" onClick={() => void startDemo()}>
              {t.orDemo}
            </button>
          </div>
        </form>
      </Card>
    </main>
  )
}
