'use client'
// Sign up and sign in with Amplify Gen 3 (email and password). Shown only when the build has a backend.
import { Loader2 } from 'lucide-react'
import { useState } from 'react'

import { backend } from '@/lib/store'

import { useCloser } from './closer-context'
import { Button, Card } from './ui'

const MESSAGES: Record<string, { en: string; es: string }> = {
  INVALID_EMAIL_OR_PASSWORD: { en: 'Wrong email or password.', es: 'Correo o contraseña incorrectos.' },
  USER_ALREADY_EXISTS: { en: 'That email already has an account. Sign in.', es: 'Ese correo ya tiene cuenta. Entra.' },
  // What the sign-up answers today for a taken email; the short code is the one it sent before.
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: { en: 'That email already has an account. Sign in.', es: 'Ese correo ya tiene cuenta. Entra.' },
  TOO_MANY: { en: 'Too many tries. Wait a minute and try again.', es: 'Demasiados intentos. Espera un minuto e intenta otra vez.' },
  PASSWORD_TOO_SHORT: { en: 'Use at least 8 characters.', es: 'Usa al menos 8 caracteres.' },
  INVALID_EMAIL: { en: 'That email does not look right.', es: 'Ese correo no parece válido.' },
}

export function Auth({ onBack }: { onBack: () => void }) {
  const { t, lang, startCloud, startDemo } = useCloser()
  const [signUp, setSignUp] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      const db = await backend()
      if (!db) return
      const res = signUp
        ? await db.auth.signUp.email({ email, password, name: name || email.split('@')[0] })
        : await db.auth.signIn.email({ email, password })
      if (res.error) {
        const { code: sent, status } = res.error as { code?: string; status?: number }
        const code = status === 429 ? 'TOO_MANY' : String(sent ?? '')
        setError(MESSAGES[code]?.[lang] ?? t.errorGeneric)
        return
      }
      await startCloud()
    } catch {
      setError(navigator.onLine ? t.errorGeneric : t.errors.network)
    } finally {
      setBusy(false)
    }
  }

  const field = 'w-full rounded-2xl border border-fill/10 bg-fill/5 px-4 py-3 outline-none focus:border-brand'
  return (
    <main className="mx-auto max-w-sm px-5 pt-16">
      <Card>
        {/* A real form: Enter sends it, and password managers recognise it. */}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <h1 className="text-2xl font-black">{signUp ? t.signUp : t.signIn}</h1>
          {signUp && <input className={field} placeholder={t.name} aria-label={t.name} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
          <input className={field} placeholder={t.email} aria-label={t.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <input className={field} placeholder={t.password} aria-label={t.password} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={signUp ? 'new-password' : 'current-password'} />
          {error && (
            <p role="alert" className="text-sm text-rose-300">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy || !email || password.length < 8}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {signUp ? t.signUp : t.signIn}
          </Button>
          <button type="button" className="w-full text-sm text-muted hover:text-ink" onClick={() => setSignUp(!signUp)}>
            {signUp ? t.signIn : t.signUp}
          </button>
          <div className="flex justify-between border-t border-fill/10 pt-3 text-sm">
            <button type="button" className="text-muted hover:text-ink" onClick={onBack}>
              ← {t.back}
            </button>
            <button type="button" className="text-brand-2 hover:underline" onClick={() => void startDemo()}>
              {t.orDemo}
            </button>
          </div>
        </form>
      </Card>
    </main>
  )
}
