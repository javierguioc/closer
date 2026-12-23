'use client'
// Import a bank statement: pick the CSV, check each line, add the ticked ones, undo if it was a
// mistake. The file is read here in the browser (src/lib/statement.ts) and never leaves it.
import { AnimatePresence, motion } from 'motion/react'
import { Brain, Check, FileSpreadsheet, FlaskConical, Loader2, Undo2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { CATEGORY_META } from '@/lib/categories'
import { isoToday } from '@/lib/demo'
import { formatDay } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { decodeStatement, MAX_BYTES, readStatement, sampleStatement, StatementError, type DateOrder, type Statement, type StatementProblem } from '@/lib/statement'
import { CATEGORIES, type Category } from '@/lib/types'

import { useCloser } from './closer-context'
import { Button, Card, focusRing } from './ui'

type Choices = { order?: DateOrder; flip?: boolean }
type Done = { ids: string[]; before: number | null }

export function StatementImport({ onClose }: { onClose: () => void }) {
  const { t, lang, goal, mode, entries, accounts, examples, derived, addEntries, deleteEntries } = useCloser()
  const s = t.statement
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [choices, setChoices] = useState<Choices>({})
  const [read, setRead] = useState<Statement | null>(null)
  const [ticked, setTicked] = useState<boolean[]>([])
  const [accountId, setAccountId] = useState('')
  const [problem, setProblem] = useState<StatementProblem | 'too_big' | 'failed' | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const [undone, setUndone] = useState(false)
  // The review is long and closes when it is added: bring the result back into view, on a phone above all.
  const resultRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (done) resultRef.current?.scrollIntoView({ block: 'center' })
  }, [done])
  if (!goal || !derived) return null

  const m = (n: number) => formatMoney(n, goal.currency, lang)
  const fill = (text: string, n: number) => text.replace('{n}', String(n))
  const count = ticked.filter(Boolean).length
  const early = read ? read.rows.filter((r, i) => ticked[i] && r.date < goal.startDate).length : 0
  const saved = derived.mode === 'startup' ? null : derived.progress.saved
  const moved = done && done.before !== null && saved !== null ? Math.round((saved - done.before) * 100) / 100 : 0

  const open = (csv: string, next: Choices = {}) => {
    setProblem(null)
    setDone(null)
    setUndone(false)
    setText(csv)
    setChoices(next)
    try {
      const statement = readStatement(csv, { today: isoToday(), currency: goal.currency, entries, examples, monthlyIncome: goal.monthlyIncome, ...next })
      setRead(statement)
      setTicked(statement.rows.map((r) => !r.skip))
    } catch (e) {
      setRead(null)
      setProblem(e instanceof StatementError ? e.code : 'failed')
    }
  }

  const pick = async (file: File) => {
    try {
      if (file.size > MAX_BYTES) throw new Error('too_big')
      open(decodeStatement(new Uint8Array(await file.arrayBuffer())))
    } catch (e) {
      setRead(null)
      setProblem(e instanceof StatementError ? e.code : e instanceof Error && e.message === 'too_big' ? 'too_big' : 'failed')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const add = async () => {
    if (!read || !count) return
    setBusy(true)
    setProblem(null)
    try {
      const added = await addEntries(
        read.rows
          .filter((_, i) => ticked[i])
          .map((r) => ({ date: r.date, kind: r.kind, amount: r.amount, category: r.category, note: r.note, source: 'manual' as const, accountId: accountId || undefined })),
      )
      setDone({ ids: added.map((e) => e.id), before: saved })
      setRead(null)
    } catch {
      setProblem('failed')
    } finally {
      setBusy(false)
    }
  }

  const undo = async () => {
    if (!done) return
    setBusy(true)
    try {
      await deleteEntries(done.ids)
      setDone(null)
      setUndone(true)
    } catch {
      setProblem('failed')
    } finally {
      setBusy(false)
    }
  }

  const setCategory = (i: number, category: Category) =>
    setRead((old) => old && { ...old, rows: old.rows.map((r, j) => (j === i ? { ...r, category, confidence: 1, learnedFrom: undefined } : r)) })

  const small = `rounded-lg border border-fill/10 bg-fill/5 px-2 py-1.5 text-xs text-ink outline-none ${focusRing}`

  return (
    <Card label={s.title}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold">{s.title}</h2>
        <button onClick={onClose} aria-label={s.close} className={`-m-2 rounded-lg p-2 text-muted hover:text-ink ${focusRing}`}>
          <X size={18} aria-hidden />
        </button>
      </div>
      <p className="mt-1 text-sm text-muted">{s.intro}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant={read ? 'soft' : 'primary'} className="px-4 py-2.5" onClick={() => fileRef.current?.click()} disabled={busy}>
          <FileSpreadsheet size={16} aria-hidden /> {s.choose}
        </Button>
        {mode === 'demo' && (
          <Button variant="ghost" className="px-4 py-2.5" onClick={() => open(sampleStatement(isoToday(), lang, entries, goal.monthlyIncome))} disabled={busy}>
            <FlaskConical size={16} aria-hidden /> {s.sample}
          </Button>
        )}
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" hidden onChange={(e) => e.target.files?.[0] && void pick(e.target.files[0])} />
      </div>

      <div ref={resultRef} aria-live="polite">
        {problem && <p className="mt-3 text-sm text-rose-300">{problem === 'failed' ? t.errorGeneric : s.errors[problem]}</p>}
        {undone && <p className="mt-3 text-sm text-muted">{s.undone}</p>}
        <AnimatePresence>
          {done && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-brand/30 bg-brand/10 px-3 py-2 text-sm">
              <Check size={16} className="text-brand" aria-hidden />
              <span>
                {fill(s.added, done.ids.length)}{' '}
                {moved !== 0 && (moved > 0 ? s.closer : s.further).replace('{amount}', m(Math.abs(moved)))}
              </span>
              <button onClick={() => void undo()} disabled={busy} className={`ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg px-1 font-semibold text-brand-2 hover:underline ${focusRing}`}>
                <Undo2 size={15} aria-hidden /> {t.undo}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {read && (
        <div className="mt-4 space-y-3">
          <p className="text-sm">
            <b>{fill(s.found, read.rows.length)}</b> <span className="text-muted">{s.review}</span>
          </p>
          <ul className="max-h-[26rem] divide-y divide-fill/5 overflow-y-auto rounded-2xl border border-fill/10 px-3">
            {read.rows.map((r, i) => (
              <li key={i} className={`flex items-center gap-3 py-2 ${ticked[i] ? '' : 'opacity-70'}`}>
                <input
                  type="checkbox"
                  checked={ticked[i]}
                  onChange={(e) => setTicked((all) => all.map((x, j) => (j === i ? e.target.checked : x)))}
                  aria-label={s.include.replace('{note}', r.note)}
                  className={`h-5 w-5 shrink-0 accent-[var(--brand)] ${focusRing}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium" title={r.note}>
                    {r.note}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                    {formatDay(r.date, lang, { day: 'numeric', month: 'short' })}
                    {r.kind === 'expense' && ticked[i] && (
                      <select
                        value={r.category}
                        onChange={(e) => setCategory(i, e.target.value as Category)}
                        aria-label={`${t.category}: ${r.note}`}
                        title={r.confidence < 0.6 ? t.confirmCheck : undefined}
                        className={`max-w-32 rounded-md py-0.5 outline-none ${r.confidence < 0.6 ? 'bg-amber-300/15 text-ink' : 'bg-transparent'} ${focusRing}`}
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c} className="bg-bg text-ink">
                            {CATEGORY_META[c].emoji} {CATEGORY_META[c][lang]}
                          </option>
                        ))}
                      </select>
                    )}
                    {r.learnedFrom && ticked[i] && (
                      <span className="inline-flex items-center gap-1 text-emerald-300/90">
                        <Brain size={12} aria-hidden /> {t.learnedFrom.replace('{note}', r.learnedFrom)}
                      </span>
                    )}
                    {r.skip && <span className="rounded-full bg-amber-300/15 px-2 py-0.5 font-medium text-amber-200">{s.skip[r.skip]}</span>}
                  </span>
                </span>
                <span className={`shrink-0 text-sm font-semibold tabular-nums ${r.kind === 'income' ? 'text-emerald-300' : ''}`}>
                  {r.kind === 'income' ? '+' : '−'}
                  {m(r.amount)}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
            {read.ambiguousDates && (
              <label className="flex items-center gap-1.5">
                {s.dates}
                <select value={read.order} onChange={(e) => open(text, { ...choices, order: e.target.value as DateOrder })} className={small}>
                  <option value="dmy" className="bg-bg text-ink">{s.dmy}</option>
                  <option value="mdy" className="bg-bg text-ink">{s.mdy}</option>
                </select>
              </label>
            )}
            {accounts.length > 0 && (
              <label className="flex items-center gap-1.5" title={s.accountHint}>
                {s.account}
                <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={`max-w-40 ${small}`}>
                  <option value="" className="bg-bg text-ink">{t.noAccount}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id} className="bg-bg text-ink">
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button onClick={() => open(text, { ...choices, flip: !(choices.flip ?? read.flipped) })} className={`min-h-8 rounded-lg font-medium underline underline-offset-2 hover:text-ink ${focusRing}`}>
              {s.flip}
            </button>
          </div>
          {(accountId || early > 0 || read.unread > 0 || read.dropped > 0) && (
            <p className="text-xs text-muted">
              {[accountId && s.accountHint, early > 0 && fill(s.before, early), read.unread > 0 && fill(s.unread, read.unread), read.dropped > 0 && fill(s.dropped, read.dropped)].filter(Boolean).join(' ')}
            </p>
          )}

          <Button className="w-full" onClick={() => void add()} disabled={busy || count === 0}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />} {count ? fill(s.add, count) : s.none}
          </Button>
        </div>
      )}
    </Card>
  )
}
