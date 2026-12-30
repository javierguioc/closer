'use client'
// «Would Closer help you?», at the end of Today: one tap is an answer, and a line of text if they want.
// Anonymous, and the only thing the demo ever sends to be kept (UC-46).
import { MessageCircleHeart, X } from 'lucide-react'
import { useId, useState } from 'react'

import { HELPS, MOST_WORDS, type Helps } from '@/lib/opinion'

import { callAi, useCloser } from './closer-context'
import { Button, Card, focusRing } from './ui'

const DONE = 'closer.opinion'
const FACES: Record<Helps, string> = { yes: '😍', maybe: '🤔', no: '👎' }
/** Someone with an account has an opinion after using it for a bit. */
const ENOUGH = 5

export function OpinionCard() {
  const { t, lang, mode, entries } = useCloser()
  const o = t.opinion
  const field = useId()
  // Today only renders in the browser, so localStorage is safe here.
  const [open, setOpen] = useState(() => !localStorage.getItem(DONE))
  const [id, setId] = useState<string | null>(null)
  const [picked, setPicked] = useState<Helps | null>(null)
  const [words, setWords] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!open || mode === 'local' || (mode === 'cloud' && entries.length < ENOUGH)) return null

  const close = () => {
    localStorage.setItem(DONE, '1')
    setOpen(false)
  }
  const send = async (body: { helps?: Helps; words?: string }) => {
    setBusy(true)
    setFailed(false)
    try {
      const kept = await callAi<{ id: string }>('/api/opinion', mode, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, lang, ...(id && { id }) }),
      })
      setId(kept.id)
      if (body.helps) setPicked(body.helps)
      if (body.words) setSent(true)
      localStorage.setItem(DONE, '1')
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card label={o.title}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <MessageCircleHeart size={18} className="text-brand-2" aria-hidden /> {o.title}
        </h2>
        <button onClick={close} aria-label={o.close} className={`-mr-2 -mt-2 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted hover:text-ink ${focusRing}`}>
          <X size={16} aria-hidden />
        </button>
      </div>
      {!sent && (
        <>
          <p className="mt-1 text-sm text-muted">{o.lead}</p>
          <div role="group" aria-label={o.title} className="mt-3 grid grid-cols-3 gap-2">
            {HELPS.map((h) => (
              <button
                key={h}
                disabled={busy}
                aria-pressed={picked === h}
                onClick={() => picked !== h && void send({ helps: h })}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-sm font-semibold transition disabled:opacity-60 ${focusRing} ${picked === h ? 'border-brand bg-brand/15' : 'border-fill/10 bg-fill/[0.04] hover:bg-fill/10'}`}
              >
                <span aria-hidden className="text-xl leading-none">
                  {FACES[h]}
                </span>
                {o.answers[h]}
              </button>
            ))}
          </div>
        </>
      )}
      <p role="status" className="mt-3 text-sm font-semibold text-emerald-300 empty:hidden">
        {sent ? o.thanksWords : picked ? o.thanks : ''}
      </p>
      {picked && !sent && (
        <form
          className="mt-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (words.trim()) void send({ words })
          }}
        >
          <label htmlFor={field} className="text-sm">
            {o.ask[picked]}
          </label>
          <textarea
            id={field}
            rows={2}
            maxLength={MOST_WORDS}
            value={words}
            onChange={(e) => setWords(e.target.value)}
            className={`mt-2 w-full resize-none rounded-2xl border border-fill/15 bg-panel-2 px-3 py-2 text-base sm:text-sm ${focusRing}`}
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 flex-1 basis-40 text-xs text-muted">{o.privacy}</span>
            <Button type="submit" disabled={busy || !words.trim()} className="py-2.5">
              {t.send}
            </Button>
          </div>
        </form>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-sm text-rose-300">
          {o.failed}
        </p>
      )}
    </Card>
  )
}
