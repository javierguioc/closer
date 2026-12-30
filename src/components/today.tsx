'use client'
// «Today»: the ring, how far today moved you, the log box, the streak, the arrival date, the
// shortcut simulator, the impact meter and the latest entries (tap one to edit it).
import dynamic from 'next/dynamic'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarCheck, HeartHandshake, Lightbulb, Sparkles, TrendingDown, TrendingUp, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import { dailyCheer } from '@/lib/cheer'
import { SETTLED_DAYS, shortcut } from '@/lib/forecast'
import { addDays } from '@/lib/dates'
import { formatDay } from '@/lib/i18n'
import { formatMoney, formatPercent } from '@/lib/money'
import { FREE_DAY_EVERY, nextStreakMilestone } from '@/lib/progress'

import { EntryList } from './activity'
import { DealCard } from './deal'
import { OpinionCard } from './opinion'
import { ReminderAsk } from './reminder'
import { ShareButton } from './share'
import { RecurringCard } from './recurring'
import { TipsCard } from './tips'
import { LogBox } from './log'
import { WeekCard } from './week'
import { useCloser } from './closer-context'
import { Counter } from './motion-ui'
import { Card, Flame, focusRing, Pill, Ring } from './ui'

const StartupToday = dynamic(() => import('./startup').then((m) => m.StartupToday), { ssr: false })

// One column on a phone. On a computer, today sits on the left and the road ahead on the right.
const COLUMNS = 'space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0'

const TIP_KEY = 'closer.tip.firstLog'

export function Today() {
  const { t, lang, mode, goal, derived, entries, markQuiet } = useCloser()
  const [cut, setCut] = useState(0)
  // Today only renders in the browser (a session needs one), so localStorage is safe here.
  const [tipOpen, setTipOpen] = useState(() => !localStorage.getItem(TIP_KEY))
  const [prefill, setPrefill] = useState<{ text: string; n: number }>({ text: '', n: 0 })
  const sim = useMemo(
    () => (derived ? shortcut(derived.series, derived.progress.remaining, derived.today, cut) : null),
    [derived, cut],
  )

  if (!goal || !derived || !sim) return null
  const { progress: p, streak: s, forecast: f, impact: imp } = derived
  const m = (n: number, compact = false) => formatMoney(n, goal.currency, lang, compact)
  const stepCut = Math.max(1, Math.round(p.allowance / 40))
  const recent = [...entries].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8)
  const nextStreak = nextStreakMilestone(s.current)
  const todayLogged = entries.some((e) => e.date === derived.today)
  const pct = formatPercent(p.ratio, lang)
  const cheer = dailyCheer({ goal, entries, today: derived.today, lang, progress: p, series: derived.series, streak: s, forecast: f })

  const closeTip = () => {
    setTipOpen(false)
    localStorage.setItem(TIP_KEY, '1')
  }

  const recentCard = (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{t.recent}</h2>
        {recent.length > 0 && <span className="text-xs text-muted">{t.recentHint}</span>}
      </div>
      <EntryList entries={recent} empty={t.nothingYet} />
    </Card>
  )

  // A startup's Today is its dashboard: runway, burn, revenue, unit economics, then the advice.
  if (derived.mode === 'startup') {
    return (
      <div className={COLUMNS}>
        <div className="space-y-4">
          <StartupToday />
        </div>
        <div className="space-y-4">
          <TipsCard />
          <LogBox compact />
          <RecurringCard />
          {recentCard}
          <OpinionCard />
        </div>
      </div>
    )
  }

  return (
    <div className={COLUMNS}>
      {/* On a computer the tips go last, so the log box is in sight without scrolling. */}
      <div className="space-y-4 lg:flex lg:flex-col lg:gap-4 lg:space-y-0">
        <Card className="relative overflow-hidden pt-6" label={t.progressLabel}>
          <div className="mb-1 flex items-center justify-between text-xs text-muted">
            <span>
              {t.journeyDay} {derived.journeyDay} {t.ofJourney}
            </span>
            <span className="truncate pl-3 font-semibold text-ink/80">{goal.title}</span>
          </div>
          <Ring ratio={p.ratio} size={268} label={`${pct} ${t.ofTheWay}: ${goal.title}. ${m(Math.abs(p.today))} ${p.today >= 0 ? t.closerToday : t.furtherToday}.`}>
            <Counter value={p.ratio * 100} format={(n) => formatPercent(n / 100, lang)} className="text-5xl font-black tracking-tight" />
            <div className="text-sm text-muted">{t.ofTheWay}</div>
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }} className="mt-2">
              <Pill tone={p.today >= 0 ? 'good' : 'bad'}>
                {p.today >= 0 ? <TrendingUp size={13} aria-hidden /> : <TrendingDown size={13} aria-hidden />}
                {m(Math.abs(p.today))} {p.today >= 0 ? t.closerToday : t.furtherToday}
              </Pill>
            </motion.div>
          </Ring>
          {/* The line of the day: it changes with the date and with what today did to the goal. */}
          <motion.p key={cheer.id} data-cheer={cheer.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mx-auto mt-1 mb-3 max-w-sm text-center text-[15px] leading-snug font-semibold text-balance text-ink/90">
            {cheer.text}
          </motion.p>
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
          <div className="mt-4 flex justify-center">
            <ShareButton />
          </div>
        </Card>

        <div className="lg:order-1">
          <TipsCard />
        </div>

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
                    className={`mt-2 rounded-xl bg-fill/10 px-3 py-1.5 text-xs font-semibold hover:bg-fill/15 ${focusRing}`}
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

        <DealCard />

        <div className="grid grid-cols-2 gap-4">
          <Card className="relative overflow-hidden" label={t.streak}>
            <div className="flex items-center gap-2">
              <Flame size={34} lit={s.current > 0} />
              <Counter value={s.current} format={(n) => String(Math.round(n))} className="text-4xl font-black" />
            </div>
            <div className="mt-1 text-sm text-muted">{s.current === 1 ? t.streakOne : t.streak}</div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-fill/10" role="progressbar" aria-label={t.nextMilestone} aria-valuemin={0} aria-valuemax={nextStreak} aria-valuenow={s.current}>
              <motion.div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-300" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (s.current / nextStreak) * 100)}%` }} transition={{ duration: 1.2 }} />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] text-muted">
              <span>
                {t.bestStreak} {s.best}
              </span>
              <span>→ {nextStreak}</span>
            </div>
            {s.current > 0 && (
              <p className="mt-2 text-[11px] leading-snug text-muted">
                {s.forgiven && !s.spare
                  ? t.streakForgiven
                      .replace('{day}', formatDay(s.forgiven, lang, { month: 'short', day: 'numeric' }))
                      .replace('{next}', formatDay(addDays(s.forgiven, FREE_DAY_EVERY), lang, { month: 'short', day: 'numeric' }))
                  : t.streakSpare}
              </p>
            )}
          </Card>
          <Card>
            <div className={`text-2xl font-black ${p.leftToday >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{m(Math.abs(p.leftToday))}</div>
            <div className="mt-1 text-sm text-muted">{p.leftToday >= 0 ? t.leftToday : t.overToday}</div>
          </Card>
        </div>

        {todayLogged && mode === 'cloud' && <ReminderAsk />}

        {!todayLogged &&
          (derived.quietToday ? (
            <p role="status" className="flex items-center gap-2 rounded-2xl border border-emerald-300/25 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
              <CalendarCheck size={16} className="shrink-0 text-emerald-300" aria-hidden />
              <span>
                <b>{t.quietDone}.</b> {t.quietDoneHelp}
              </span>
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-fill/10 bg-fill/[0.04] px-4 py-3">
              <p className="min-w-0 flex-1 basis-48 text-sm text-muted">{t.quietHelp}</p>
              <button onClick={() => void markQuiet()} className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-fill/10 px-3 py-2 text-xs font-semibold hover:bg-fill/15 ${focusRing}`}>
                <CalendarCheck size={14} aria-hidden /> {t.quietDay}
              </button>
            </div>
          ))}
      </div>

      <div className="space-y-4">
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
                        {t.arrivalBand} {formatDay(f.early, lang, { month: 'short', year: 'numeric' })} –{' '}
                        {formatDay(f.late, lang, { month: 'short', year: 'numeric' })}
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="mt-5 border-t border-fill/10 pt-4">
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

        <WeekCard />

        <RecurringCard />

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
              <div key={ms.pct} title={`${ms.pct}%`} className={`h-2 flex-1 rounded-full ${ms.reached ? 'bg-gradient-to-r from-amber-300 to-yellow-200' : 'bg-fill/10'}`} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>10%</span>
            <span>{t.milestones}</span>
            <span>100%</span>
          </div>
        </Card>

        {recentCard}
        <OpinionCard />
      </div>
    </div>
  )
}
