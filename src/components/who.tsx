'use client'
// Whose Closer this is: the email of the account, or that it lives only in this browser. The demo
// looks exactly like the real thing, so the real thing says it is yours.
import { CircleUserRound } from 'lucide-react'
import { useEffect, useState } from 'react'

import { backend } from '@/lib/store'

import { useCloser } from './closer-context'

export function Who() {
  const { t, mode } = useCloser()
  const [email, setEmail] = useState<string | null>(null)
  useEffect(() => {
    if (mode !== 'cloud') return
    let on = true
    const ask = async () => {
      const db = await backend()
      const { data } = (await db?.auth.getSession()) ?? {}
      if (on) setEmail(data?.session?.user.email ?? null)
    }
    // Without a connection nobody can say; the card goes on without the line.
    ask().catch(() => {})
    return () => {
      on = false
    }
  }, [mode])
  const text = mode === 'local' ? t.onDevice : email && `${t.yourAccount} ${email}`
  if (!text) return null
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm text-muted">
      <CircleUserRound size={16} className="shrink-0 text-brand" aria-hidden />
      <span className="min-w-0 break-words">{text}</span>
    </p>
  )
}
