'use client'
// Logging like you talk: «almuerzo 25 mil y uber 12k #work» → chips to confirm, on the account
// picked below (remembered for next time), with the #labels read out of the text; or a receipt photo;
// or said out loud (the browser's speech recognition writes it into the box, src/lib/speech.ts).
import { AnimatePresence, motion } from 'motion/react'
import { Brain, Camera, Check, Loader2, Mic, Send, Square, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import { splitTags, tagsByEntry } from '@/lib/accounts'
import { CATEGORY_META } from '@/lib/categories'
import { isoToday } from '@/lib/demo'
import { errorMessage } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { joinTranscript, speechLang, speechProblem } from '@/lib/speech'
import { CATEGORIES, type Category, type EntrySource, type ParsedEntry } from '@/lib/types'

import { callAi, useCloser } from './closer-context'
import { Button, Card, focusRing } from './ui'

type Pending = ParsedEntry & { source: EntrySource; tags?: string[]; corrected?: boolean }
type Note = { text: string; tone: 'info' | 'error' }

const LAST_ACCOUNT = 'closer.lastAccount'

export function LogBox({ compact = false, initialText = '', onAdded }: { compact?: boolean; initialText?: string; onAdded?: () => void }) {
  const { t, lang, goal, mode, examples, accounts, addEntries, derived } = useCloser()
  const [text, setText] = useState(initialText)
  // The account used last time, else the one people pay with most often.
  const [accountId, setAccountId] = useState(() => {
    const last = typeof localStorage === 'undefined' ? null : localStorage.getItem(LAST_ACCOUNT)
    if (last && accounts.some((a) => a.id === last)) return last
    return (accounts.find((a) => a.kind === 'credit') ?? accounts.find((a) => a.kind === 'checking') ?? accounts.find((a) => a.kind === 'cash'))?.id ?? ''
  })
  const [pending, setPending] = useState<Pending[]>([])
  const [busy, setBusy] = useState<'text' | 'photo' | 'save' | null>(null)
  const [note, setNote] = useState<Note | null>(null)
  // The photo being read, shown small beside the status, so you see which receipt it is.
  const [shot, setShot] = useState<string | null>(null)
  // What the last «Add» did to today's progress, shown where you logged: the ring is out of sight.
  const [moved, setMoved] = useState<number | null>(null)
  // The corrections just added: the categorizer reads them back as the user's history next time.
  const [remembered, setRemembered] = useState<{ note: string; category: Category }[]>([])
  useEffect(() => () => void (shot && URL.revokeObjectURL(shot)), [shot])
  const fileRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  // Voice: only where the browser has speech recognition (checked after hydration).
  type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
  const [canListen, setCanListen] = useState(false)
  const [listening, setListening] = useState(false)
  const recognition = useRef<Recognition | null>(null)
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a browser capability, known only after hydration
    setCanListen(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition))
    return () => recognition.current?.stop()
  }, [])
  if (!goal) return null
  const m = (n: number) => formatMoney(n, goal.currency, lang)

  const parse = async () => {
    if (!text.trim() || busy) return
    setBusy('text')
    setNote(null)
    setMoved(null)
    setRemembered([])
    try {
      const { text: words } = splitTags(text)
      const res = await callAi<{ entries: ParsedEntry[]; fallback?: boolean; here?: boolean }>('/api/ai/parse', mode, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: words, lang, examples }),
      }).catch(async (e: unknown) => {
        // No connection: the same rules the server falls back to, run in the browser.
        if (codeOf(e) !== 'network') throw e
        const { LocalAi } = await import('@/lib/ai/local')
        return { entries: await new LocalAi().parse(words, lang, examples), here: true, fallback: true }
      })
      const tags = tagsByEntry(text, res.entries.map((e) => e.amount))
      setPending(res.entries.map((e, i) => ({ ...e, source: 'text', ...(tags[i].length ? { tags: tags[i] } : {}) })))
      if (res.entries.length === 0) setNote({ text: t.errors.nothing_found, tone: 'error' })
      else if (res.fallback) setNote({ text: res.here ? t.offline.reader : t.aiOffline, tone: 'info' })
    } catch (e) {
      setNote({ text: errorMessage(t, codeOf(e), 'text'), tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const photo = async (file: File) => {
    setShot(URL.createObjectURL(file))
    setBusy('photo')
    setNote(null)
    setMoved(null)
    setRemembered([])
    try {
      const form = new FormData()
      form.set('image', await shrink(file))
      form.set('lang', lang)
      const res = await callAi<{ entry: ParsedEntry }>('/api/ai/receipt', mode, { method: 'POST', body: form })
      setPending((p) => [...p, { ...res.entry, source: 'photo' }])
    } catch (e) {
      setNote({ text: errorMessage(t, codeOf(e), 'photo'), tone: 'error' })
      setShot(null)
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const confirm = async () => {
    const today = isoToday()
    setBusy('save')
    const before = derived?.mode === 'startup' ? null : derived?.progress.today ?? null
    try {
      const account = accounts.some((a) => a.id === accountId) ? accountId : undefined
      await addEntries(
        pending.map((p) => ({ date: today, kind: p.kind, amount: p.amount, category: p.category, note: p.note, source: p.source, accountId: account, ...(p.tags ? { tags: p.tags } : {}) })),
      )
      if (account) localStorage.setItem(LAST_ACCOUNT, account)
      setPending([])
      setShot(null)
      setText('')
      setNote(null)
      setMoved(before)
      setRemembered(pending.filter((p) => p.corrected && p.kind === 'expense' && p.note).map((p) => ({ note: p.note, category: p.category })))
      onAdded?.()
    } catch {
      setNote({ text: t.errorGeneric, tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  function listen() {
    if (listening) {
      recognition.current?.stop()
      return
    }
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Ctor) return
    const r = new Ctor()
    r.lang = speechLang(lang)
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => setText(joinTranscript(e.results))
    r.onerror = (e) => {
      const problem = speechProblem(e.error)
      if (problem !== 'unheard') setNote({ text: problem === 'blocked' ? t.micBlocked : t.errorGeneric, tone: 'error' })
    }
    r.onend = () => setListening(false)
    recognition.current = r
    setNote(null)
    setMoved(null)
    setRemembered([])
    setListening(true)
    r.start()
  }
  const voice = canListen && !text.trim() && busy === null

  const status = listening ? t.listening : busy === 'photo' ? t.reading : busy === 'text' ? t.thinking : note?.text ?? (canListen ? t.logHintVoice : t.logHint)

  return (
    <Card className={compact ? '' : 'min-h-[50vh]'} label={t.logLabel}>
      <div className="flex items-end gap-1.5 sm:gap-2">
        <textarea
          value={text}
          // Money talk mixes languages and shorthand («25 mil», «uber 12k»): no spell-check squiggles.
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void parse()
            }
          }}
          rows={compact ? 1 : 3}
          placeholder={goal?.currency === 'COP' ? t.logPlaceholderK : t.logPlaceholder}
          aria-label={t.logLabel}
          aria-describedby={hintId}
          autoFocus={Boolean(initialText)}
          className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl border border-fill/10 bg-fill/5 px-3 py-3 text-base outline-none placeholder:truncate placeholder:text-muted/80 focus:border-brand sm:px-4"
          maxLength={500}
        />
        <button
          onClick={() => fileRef.current?.click()}
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-fill/8 hover:bg-fill/12 disabled:opacity-50 ${focusRing}`}
          aria-label={t.photoLabel}
          title={t.photo}
          disabled={busy !== null}
        >
          {busy === 'photo' ? <Loader2 className="animate-spin" size={20} aria-hidden /> : <Camera size={20} aria-hidden />}
        </button>
        {voice || listening ? (
          // With nothing typed yet, the send button is a microphone (as in a chat app).
          <button
            onClick={listen}
            className={`btn-glow grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white ${listening ? 'animate-pulse' : ''} ${focusRing}`}
            aria-label={listening ? t.stopListening : t.sayIt}
            aria-pressed={listening}
            title={listening ? t.stopListening : t.sayIt}
          >
            {listening ? <Square size={16} aria-hidden /> : <Mic size={20} aria-hidden />}
          </button>
        ) : (
          <button
            onClick={() => void parse()}
            className={`btn-glow grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white disabled:opacity-50 ${focusRing}`}
            aria-label={t.add}
            title={t.add}
            disabled={busy !== null || !text.trim()}
          >
            {busy === 'text' ? <Loader2 className="animate-spin" size={20} aria-hidden /> : <Send size={18} aria-hidden />}
          </button>
        )}
        <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && void photo(e.target.files[0])} />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p id={hintId} aria-live="polite" className={`flex items-center gap-2 text-xs ${note?.tone === 'error' && !busy ? 'text-rose-300' : 'text-muted'}`}>
          {shot && (busy === 'photo' || pending.some((p) => p.source === 'photo')) && (
            // eslint-disable-next-line @next/next/no-img-element -- a local object URL, not a remote image
            <img src={shot} alt={t.photoPreview} className="h-14 w-11 rounded-lg border border-fill/15 object-cover object-top" />
          )}
          {status}
        </p>
        {goal.mode === 'family' && (goal.members?.length ?? 0) > 0 && (
          <div className="flex gap-1.5" role="group" aria-label={t.members}>
            {goal.members!.map((name) => {
              const tag = `#${name.toLowerCase()}`
              const on = text.toLowerCase().includes(tag)
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setText((x) => (on ? x.replace(new RegExp(`\\s*${tag}\\b`, 'i'), '') : `${x.trim()} ${tag}`.trim()))}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${focusRing} ${on ? 'border-brand/60 bg-brand/15 text-ink' : 'border-fill/12 text-muted hover:text-ink'}`}
                >
                  {tag}
                </button>
              )
            })}
          </div>
        )}
        {accounts.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-muted">
            {t.paidWith}
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className={`max-w-40 rounded-lg border border-fill/10 bg-fill/5 px-2 py-1 text-xs text-ink outline-none ${focusRing}`}
            >
              <option value="" className="bg-bg text-ink">
                {t.noAccount}
              </option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id} className="bg-bg text-ink">
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <AnimatePresence>
        {remembered.length > 0 && pending.length === 0 && (
          <motion.p key="remembered" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status" className="mt-3 flex items-center gap-2 rounded-2xl border border-emerald-300/25 bg-emerald-300/5 px-3 py-2 text-sm">
            <Brain size={16} className="shrink-0 text-emerald-300" aria-hidden />
            <span>
              {remembered
                .map((r) => t.willRemember.replace('{note}', r.note).replace('{category}', lang === 'es' ? CATEGORY_META[r.category].es : CATEGORY_META[r.category].en))
                .join(' ')}
            </span>
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {moved !== null && derived && pending.length === 0 && (
          <motion.p
            key="moved"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="status"
            className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-brand/30 bg-brand/10 px-3 py-2 text-sm"
          >
            <Check size={16} className="text-brand" aria-hidden />
            <span>{t.addedNow}</span>
            <b className={derived.progress.today >= 0 ? 'text-brand' : 'text-rose-300'}>
              {m(Math.abs(derived.progress.today))} {derived.progress.today >= 0 ? t.closerToday : t.furtherToday}
            </b>
            <span className="text-muted">
              ({t.wasBefore} {m(Math.abs(moved))} {moved >= 0 ? t.closerToday : t.furtherToday})
            </span>
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pending.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-4 space-y-2">
            {pending.map((p, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className={`flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-2 ${p.confidence < 0.6 ? 'border-amber-300/40 bg-amber-300/5' : 'border-fill/10 bg-fill/5'}`}
              >
                <select
                  value={p.category}
                  onChange={(e) => setPending((all) => all.map((x, j) => (j === i ? { ...x, category: e.target.value as Category, confidence: 1, corrected: true, learnedFrom: undefined } : x)))}
                  className={`max-w-28 rounded-lg bg-transparent text-sm outline-none ${focusRing}`}
                  aria-label={`${t.category}: ${p.note}`}
                  title={p.confidence < 0.6 ? t.confirmCheck : undefined}
                >
                  {(p.kind === 'income' ? (['income'] as Category[]) : CATEGORIES).map((c) => (
                    <option key={c} value={c} className="bg-bg text-sm text-ink">
                      {CATEGORY_META[c].emoji} {lang === 'es' ? CATEGORY_META[c].es : CATEGORY_META[c].en}
                    </option>
                  ))}
                </select>
                <input
                  value={p.note}
                  onChange={(e) => setPending((all) => all.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))}
                  className="min-w-0 flex-1 rounded-md bg-transparent text-sm outline-none focus:bg-fill/5"
                  aria-label={t.note}
                />
                {p.tags?.map((x) => (
                  <span key={x} className="rounded-full bg-fill/8 px-2 py-0.5 text-[11px] text-muted">
                    #{x}
                  </span>
                ))}
                <span className={`text-sm font-bold tabular-nums ${p.kind === 'income' ? 'text-emerald-300' : ''}`}>
                  {p.kind === 'income' ? '+' : '−'}
                  {m(p.amount)}
                </span>
                <button onClick={() => setPending((all) => all.filter((_, j) => j !== i))} className={`rounded-md text-muted hover:text-rose-300 ${focusRing}`} aria-label={`${t.remove}: ${p.note}`}>
                  <X size={16} aria-hidden />
                </button>
                {(p.learnedFrom || p.corrected) && (
                  <span className="flex basis-full items-center gap-1.5 text-[11px] text-emerald-300/90">
                    <Brain size={12} aria-hidden />
                    {p.corrected ? t.categoryChanged : t.learnedFrom.replace('{note}', p.learnedFrom ?? '')}
                  </span>
                )}
              </motion.div>
            ))}
            <Button onClick={() => void confirm()} className="w-full" disabled={busy === 'save'}>
              {busy === 'save' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />} {pending.length > 1 ? t.addAll : t.add}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

/** The error code an AI route answered with (`too_many`, `not_a_receipt`…), or `network`. */
function codeOf(e: unknown): string {
  return e instanceof Error ? e.message : ''
}

/** Phone photos are big: scale to 1600 px and JPEG, under the upload cap. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/jpeg', 0.82))
  } catch {
    return file
  }
}
