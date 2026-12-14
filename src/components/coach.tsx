'use client'
// The coach: answers built from the user's own numbers (the snapshot), worded by Bedrock.
import { motion } from 'motion/react'
import { Loader2, Send, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { Snapshot } from '@/lib/ai/port'
import { errorMessage } from '@/lib/i18n'

import { callAi, useRumbo } from './rumbo-context'
import { Card, focusRing } from './ui'

type Msg = { role: 'me' | 'coach' | 'error'; text: string; retry?: string }

export function Coach() {
  const { t, lang, goal, derived, mode } = useRumbo()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Keep the newest message (and the «thinking» bubble) in view.
    if (msgs.length > 0) endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [msgs, busy])
  if (!goal || !derived) return null

  const snapshot: Snapshot = {
    lang,
    goalTitle: goal.title,
    currency: goal.currency,
    target: goal.target,
    saved: Math.round(derived.progress.saved),
    ratio: derived.progress.ratio,
    allowance: Math.round(derived.progress.allowance),
    spentToday: derived.progress.spentToday,
    streak: derived.streak.current,
    etaDate: derived.forecast.kind === 'eta' ? derived.forecast.date : null,
    topCategories: derived.last30.byCategory.slice(0, 5).map((c) => ({ ...c, amount: Math.round(c.amount) })),
    bigExpenses: derived.last30.big,
  }

  const ask = async (q: string) => {
    if (!q.trim() || busy) return
    setMsgs((m) => [...m, { role: 'me', text: q }])
    setText('')
    setBusy(true)
    try {
      const res = await callAi<{ answer: string }>('/api/ai/coach', mode, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: q, snapshot }),
      })
      setMsgs((m) => [...m, { role: 'coach', text: res.answer }])
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      setMsgs((m) => [...m, { role: 'error', text: errorMessage(t, code, 'coach'), retry: q }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex min-h-[70vh] flex-col">
      <h2 className="flex items-center gap-2 font-semibold">
        <Sparkles size={18} className="text-gold" aria-hidden /> {t.coach}
      </h2>
      <div className="mt-4 flex-1 space-y-3" aria-live="polite">
        {msgs.length === 0 && (
          <>
            <p className="text-sm text-muted">{t.coachIntro}</p>
            <div className="flex flex-wrap gap-2">
              {t.coachChips.map((c) => (
                <button key={c} onClick={() => void ask(c)} className={`rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-sm hover:bg-white/10 ${focusRing}`}>
                  {c}
                </button>
              ))}
            </div>
          </>
        )}
        {msgs.map((m, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${m.role === 'me' ? 'ml-auto btn-glow text-white' : m.role === 'error' ? 'border border-rose-400/30 bg-rose-400/10 text-rose-100' : 'bg-white/8'}`}
          >
            {m.text}
            {m.role === 'error' && m.retry && !busy && (
              <button onClick={() => void ask(m.retry!)} className={`ml-2 rounded-md font-semibold underline ${focusRing}`}>
                {t.retry}
              </button>
            )}
          </motion.div>
        ))}
        {busy && (
          <div className="inline-flex items-center gap-2 rounded-2xl bg-white/8 px-4 py-3 text-sm text-muted">
            <Loader2 size={14} className="animate-spin" aria-hidden /> {t.thinking}
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void ask(text)
        }}
        className="mt-4 flex gap-2"
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t.coachPlaceholder} aria-label={t.coachPlaceholder} maxLength={400} className="min-w-0 flex-1 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 outline-none placeholder:text-muted/80 focus:border-brand" />
        <button className={`btn-glow grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white disabled:opacity-50 ${focusRing}`} disabled={busy || !text.trim()} aria-label={t.send} title={t.send}>
          {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Send size={18} aria-hidden />}
        </button>
      </form>
    </Card>
  )
}
