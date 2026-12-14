'use client'
// «Today»: the ring, how far today moved you, the log box, the streak, the arrival date, the
// shortcut simulator, the impact meter and the latest entries (tap one to edit it).
import { AnimatePresence, motion } from 'motion/react'
import { CalendarCheck, Check, HeartHandshake, Lightbulb, Sparkles, Trash2, TrendingDown, TrendingUp, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { CATEGORY_META } from '@/lib/categories'
import { SETTLED_DAYS, shortcut } from '@/lib/forecast'
import { formatDay } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { nextStreakMilestone } from '@/lib/progress'
import { CATEGORIES, type Category, type Entry } from '@/lib/types'

import { LogBox } from './log'
import { useRumbo } from './rumbo-context'
import { Button, Card, Counter, Flame, focusRing, Pill, Ring } from './ui'

const TIP_KEY = 'rumbo.tip.firstLog'

export function Today() {
  const { t, lang, goal, derived, entries, deleteEntry, addEntries, markQuiet } = useRumbo()
  const [cut, setCut] = useState(0)
  // Today only renders in the browser (a session needs one), so localStorage is safe here.
  const [tipOpen, setTipOpen] = useState(() => !localStorage.getItem(TIP_KEY))
  const [prefill, setPrefill] = useState<{ text: string; n: number }>({ text: '', n: 0 })
  const [editing, setEditing] = useState<string | null>(null)
  const [undo, setUndo] = useState<Entry | null>(null)
  const sim = useMemo(
    () => (derived ? shortcut(derived.series, derived.progress.remaining, derived.today, cut) : null),
    [derived, cut],
  )

  useEffect(() => {
    if (!undo) return
    const id = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(id)
  }, [undo])

  if (!goal || !derived || !sim) return null
  const { progress: p, streak: s, forecast: f, impact: imp } = derived
  const m = (n: number, compact = false) => formatMoney(n, goal.currency, lang, compact)
  const stepCut = Math.max(1, Math.round(p.allowance / 40))
  const recent = [...entries].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8)
  const nextStreak = nextStreakMilestone(s.current)
  const todayLogged = entries.some((e) => e.date === derived.today)
  const pct = `${(p.ratio * 100).toFixed(1)}%`

  const closeTip = () => {
    setTipOpen(false)
    localStorage.setItem(TIP_KEY, '1')
  }
  const remove = async (e: Entry) => {
    setEditing(null)
    await deleteEntry(e.id)
    setUndo(e)
  }
  const restore = async () => {
    if (!undo) return
    const { date, kind, amount, category, note, source } = undo
    setUndo(null)
    await addEntries([{ date, kind, amount, category, note, source }])
  }

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden pt-6" label={t.progressLabel}>
        <div className="mb-1 flex items-center justify-between text-xs text-muted">
          <span>
            {t.journeyDay} {derived.journeyDay} {t.ofJourney}
          </span>
          <span className="truncate pl-3 font-semibold text-ink/80">{goal.title}</span>
        </div>
        <Ring ratio={p.ratio} size={268} label={`${pct} ${t.ofTheWay}: ${goal.title}. ${m(Math.abs(p.today))} ${p.today >= 0 ? t.closerToday : t.furtherToday}.`}>
          <Counter value={p.ratio * 100} format={(n) => `${n.toFixed(1)}%`} className="text-5xl font-black tracking-tight" />
          <div className="text-sm text-muted">{t.ofTheWay}</div>
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }} className="mt-2">
            <Pill tone={p.today >= 0 ? 'good' : 'bad'}>
              {p.today >= 0 ? <TrendingUp size={13} aria-hidden /> : <TrendingDown size={13} aria-hidden />}
              {m(Math.abs(p.today))} {p.today >= 0 ? t.closerToday : t.furtherToday}
            </Pill>
          </motion.div>
        </Ring>
        <div className="mt-2 grid grid-cols-2 gap-3 text-center">
          <div>
            <Counter value={p.saved} format={(n) => m(n, true)} className="text-xl font-bold" />
            <div className="text-xs text-muted">{t.saved}</div>
          </div>
          <div>
            <div className="text-xl font-bold">{m(p.remaining, true)}</div>
            <div className="text-xs text-muted">{t.toGo}</div>
          </div>
        </div>
      </Card>

      <AnimatePresence initial={false}>
        {tipOpen && (
          <motion.aside
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            aria-labelledby="tip-title"
            className="overflow-hidden"
          >
            <div className="flex items-start gap-3 rounded-3xl border border-brand/40 bg-brand/10 p-4">
              <Lightbulb className="mt-0.5 shrink-0 text-gold" size={20} aria-hidden />
              <div className="min-w-0 flex-1 text-sm">
                <h2 id="tip-title" className="font-semibold">
                  {t.tipTitle}
                </h2>
                <p className="mt-0.5 text-ink/85">
                  {entries.length === 0 ? t.tipBody : t.tipBodyDemo} <q className="font-semibold text-ink">{t.tipExample}</q>
                </p>
                <button
                  onClick={() => setPrefill((x) => ({ text: t.tipExample, n: x.n + 1 }))}
                  className={`mt-2 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/15 ${focusRing}`}
                >
                  {t.tipTry}
                </button>
              </div>
              <button onClick={closeTip} aria-label={t.tipDismiss} className={`-m-1 rounded-lg p-1 text-muted hover:text-ink ${focusRing}`}>
                <X size={18} aria-hidden />
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <LogBox key={prefill.n} compact initialText={prefill.text} onAdded={() => tipOpen && closeTip()} />

      <div className="grid grid-cols-2 gap-4">
        <Card className="relative overflow-hidden" label={t.streak}>
          <div className="flex items-center gap-2">
            <Flame size={34} lit={s.current > 0} />
            <Counter value={s.current} format={(n) => String(Math.round(n))} className="text-4xl font-black" />
          </div>
          <div className="mt-1 text-sm text-muted">{t.streak}</div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={t.nextMilestone} aria-valuemin={0} aria-valuemax={nextStreak} aria-valuenow={s.current}>
            <motion.div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-300" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (s.current / nextStreak) * 100)}%` }} transition={{ duration: 1.2 }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-muted">
            <span>
              {t.bestStreak} {s.best}
            </span>
            <span>→ {nextStreak}</span>
          </div>
        </Card>
        <Card>
          <div className={`text-2xl font-black ${p.leftToday >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{m(Math.abs(p.leftToday))}</div>
          <div className="mt-1 text-sm text-muted">{p.leftToday >= 0 ? t.leftToday : t.overToday}</div>
        </Card>
      </div>

      {!todayLogged &&
        (derived.quietToday ? (
          <p role="status" className="flex items-center gap-2 rounded-2xl border border-emerald-300/25 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
            <CalendarCheck size={16} className="shrink-0 text-emerald-300" aria-hidden />
            <span>
              <b>{t.quietDone}.</b> {t.quietDoneHelp}
            </span>
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
            <p className="min-w-0 flex-1 basis-48 text-sm text-muted">{t.quietHelp}</p>
            <button onClick={() => void markQuiet()} className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold hover:bg-white/15 ${focusRing}`}>
              <CalendarCheck size={14} aria-hidden /> {t.quietDay}
            </button>
          </div>
        ))}

      <Card>
        <div className="flex items-start gap-3">
          <Sparkles className="mt-1 shrink-0 text-gold" size={20} aria-hidden />
          <div className="flex-1">
            {f.kind === 'reached' && <div className="text-2xl font-black">{t.reached}</div>}
            {f.kind === 'not-yet' && <div className="text-sm text-muted">{t.notYet}</div>}
            {f.kind === 'eta' && (
              <>
                <div className="text-sm text-muted">{t.arrival}</div>
                <div className="text-3xl font-black tracking-tight text-gradient">{formatDay(f.date, lang)}</div>
                <div className="mt-1 text-xs text-muted">
                  {f.sample < SETTLED_DAYS ? (
                    t.earlyEstimate.replace('{n}', String(SETTLED_DAYS - f.sample))
                  ) : (
                    <>
                      {t.arrivalBand} {formatDay(f.early, lang, { month: 'short', year: 'numeric' })} {t.and}{' '}
                      {formatDay(f.late, lang, { month: 'short', year: 'numeric' })} · {Math.round(f.confidence * 100)}% {t.confidence}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
        <div className="mt-5 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            <span className="font-semibold">
              <span aria-hidden>⚡</span> {t.shortcuts}
            </span>
            <span className="text-muted">
              {t.shortcutLabel}: <b className="text-ink">{m(cut)}</b>
            </span>
          </div>
          <input type="range" min={0} max={stepCut * 40} step={stepCut} value={cut} onChange={(e) => setCut(Number(e.target.value))} className="mt-3 w-full" aria-label={t.shortcutLabel} aria-valuetext={m(cut)} />
          <div className="mt-2 min-h-5 text-sm" aria-live="polite">
            {cut === 0 || sim.daysSaved === null ? (
              <span className="text-muted">{t.shortcutNone}</span>
            ) : (
              <motion.span key={sim.daysSaved} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-semibold text-emerald-300">
                {t.shortcutSaves} {sim.daysSaved} {t.daysEarlier}
                {sim.after.kind === 'eta' && <span className="text-muted"> · {formatDay(sim.after.date, lang)}</span>}
              </motion.span>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 font-semibold">
          <HeartHandshake size={18} className="text-gold" aria-hidden /> {t.impact}
        </h2>
        {imp.reached > 0 ? (
          <p className="mt-2 text-sm">
            <span className="text-2xl font-black text-gold">{m(imp.promised)}</span>{' '}
            <span className="text-muted">
              {t.impactBody} {goal.cause ?? '—'}
            </span>
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted">{t.impactNone}</p>
        )}
        <div className="mt-4 flex gap-1" role="img" aria-label={`${t.milestones}: ${derived.milestones.filter((x) => x.reached).length} / ${derived.milestones.length}`}>
          {derived.milestones.map((ms) => (
            <div key={ms.pct} title={`${ms.pct}%`} className={`h-2 flex-1 rounded-full ${ms.reached ? 'bg-gradient-to-r from-amber-300 to-yellow-200' : 'bg-white/10'}`} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted">
          <span>10%</span>
          <span>{t.milestones}</span>
          <span>100%</span>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">{t.recent}</h2>
          {recent.length > 0 && <span className="text-xs text-muted">{t.recentHint}</span>}
        </div>
        {recent.length === 0 && <p className="text-sm text-muted">{t.nothingYet}</p>}
        <ul className="divide-y divide-white/5">
          {recent.map((e) =>
            editing === e.id ? (
              <li key={e.id} className="py-2">
                <EntryEditor entry={e} onClose={() => setEditing(null)} onDelete={() => void remove(e)} />
              </li>
            ) : (
              <li key={e.id}>
                <button onClick={() => setEditing(e.id)} className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-left transition hover:bg-white/[0.04] ${focusRing}`} aria-label={`${t.edit}: ${e.note}, ${e.kind === 'income' ? '+' : '−'}${m(e.amount)}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-lg" style={{ background: `${CATEGORY_META[e.category].color}22` }} aria-hidden>
                    {CATEGORY_META[e.category].emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.note}</span>
                    <span className="text-xs text-muted">
                      {formatDay(e.date, lang, { day: 'numeric', month: 'short' })} · {lang === 'es' ? CATEGORY_META[e.category].es : CATEGORY_META[e.category].en}
                    </span>
                  </span>
                  <span className={`pr-1 text-sm font-semibold tabular-nums ${e.kind === 'income' ? 'text-emerald-300' : ''}`}>
                    {e.kind === 'income' ? '+' : '−'}
                    {m(e.amount)}
                  </span>
                </button>
              </li>
            ),
          )}
        </ul>
      </Card>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
        <AnimatePresence>
          {undo && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              role="status"
              className="pointer-events-auto flex items-center gap-4 rounded-2xl border border-white/15 bg-[#16112c]/95 px-4 py-2.5 text-sm shadow-2xl shadow-black/60 backdrop-blur-xl"
            >
              <span>{t.deleted}</span>
              <button onClick={() => void restore()} className={`inline-flex items-center gap-1 rounded-lg font-semibold text-brand-2 hover:underline ${focusRing}`}>
                <Undo2 size={15} aria-hidden /> {t.undo}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

/** Inline editor for one entry: amount, note and category; delete lives here too (with undo). */
function EntryEditor({ entry, onClose, onDelete }: { entry: Entry; onClose: () => void; onDelete: () => void }) {
  const { t, lang, goal, updateEntry } = useRumbo()
  const [amount, setAmount] = useState(String(entry.amount))
  const [note, setNote] = useState(entry.note)
  const [category, setCategory] = useState<Category>(entry.category)
  const [busy, setBusy] = useState(false)
  const value = Number(amount.replace(/[^\d.,]/g, '').replace(',', '.'))
  const valid = Number.isFinite(value) && value > 0
  const field = `w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm outline-none focus:border-brand ${focusRing}`
  const options = entry.kind === 'income' ? (['income'] as Category[]) : CATEGORIES

  const save = async () => {
    if (!valid) return
    setBusy(true)
    try {
      await updateEntry({ ...entry, amount: value, note: note.trim() || entry.note, category })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault()
        void save()
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') onClose()
      }}
      className="space-y-2 rounded-2xl border border-brand/40 bg-white/[0.04] p-3"
      aria-label={`${t.edit}: ${entry.note}`}
    >
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <label className="block space-y-1">
          <span className="text-xs text-muted">{t.note}</span>
          <input className={field} value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={120} autoFocus />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted">
            {t.amount} ({goal?.currency})
          </span>
          <input className={`${field} tabular-nums`} value={amount} onChange={(ev) => setAmount(ev.target.value)} inputMode="decimal" aria-invalid={!valid} />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-muted">{t.category}</span>
        <select className={field} value={category} onChange={(ev) => setCategory(ev.target.value as Category)}>
          {options.map((c) => (
            <option key={c} value={c} className="bg-neutral-900">
              {CATEGORY_META[c].emoji} {lang === 'es' ? CATEGORY_META[c].es : CATEGORY_META[c].en}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" className="px-4 py-2" disabled={busy || !valid}>
          <Check size={15} aria-hidden /> {t.save}
        </Button>
        <Button type="button" variant="ghost" className="px-4 py-2" onClick={onClose}>
          {t.cancel}
        </Button>
        <button type="button" onClick={onDelete} className={`ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-400/10 ${focusRing}`}>
          <Trash2 size={15} aria-hidden /> {t.delete}
        </button>
      </div>
    </form>
  )
}
