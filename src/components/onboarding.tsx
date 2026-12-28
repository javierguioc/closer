'use client'
// Picking the North Star: who the money is for (me, my family, my startup) and the goal, how much,
// and the give-back pledge. Three short steps; a startup's goal is months of runway.
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

import { isoToday } from '@/lib/demo'
import { formatMoney, formatPercent, readAmount } from '@/lib/money'
import { GOAL_MODES, goalMode, KINDS_BY_MODE, type Currency, type Goal, type GoalKind, type GoalMode } from '@/lib/types'

import { useCloser } from './closer-context'
import { Button, Card, focusRing } from './ui'
import { Who } from './who'

const TEMPLATES: { kind: GoalKind; emoji: string; target: Record<Currency, number> }[] = [
  { kind: 'million', emoji: '💎', target: { USD: 1_000_000, COP: 1_000_000_000, MXN: 10_000_000, EUR: 1_000_000 } },
  { kind: 'home', emoji: '🏡', target: { USD: 60_000, COP: 80_000_000, MXN: 600_000, EUR: 50_000 } },
  { kind: 'safety', emoji: '☂️', target: { USD: 10_000, COP: 20_000_000, MXN: 100_000, EUR: 8_000 } },
  { kind: 'trip', emoji: '✈️', target: { USD: 5_000, COP: 12_000_000, MXN: 60_000, EUR: 4_000 } },
  { kind: 'custom', emoji: '🌟', target: { USD: 20_000, COP: 30_000_000, MXN: 200_000, EUR: 15_000 } },
  { kind: 'car', emoji: '🚗', target: { USD: 25_000, COP: 90_000_000, MXN: 400_000, EUR: 22_000 } },
  { kind: 'debt', emoji: '⛓️‍💥', target: { USD: 8_000, COP: 20_000_000, MXN: 120_000, EUR: 7_000 } },
  { kind: 'education', emoji: '🎓', target: { USD: 40_000, COP: 60_000_000, MXN: 400_000, EUR: 30_000 } },
  // A startup's goal is months of runway, not an amount.
  { kind: 'runway', emoji: '🚀', target: { USD: 18, COP: 18, MXN: 18, EUR: 18 } },
]

const MODE_EMOJI: Record<GoalMode, string> = { personal: '🙋', family: '👨‍👩‍👧', startup: '🚀' }

const INCOME: Record<Currency, number> = { USD: 3_500, COP: 4_500_000, MXN: 25_000, EUR: 2_800 }

export function Onboarding({ initial, onDone }: { initial?: Goal | null; onDone?: () => void }) {
  const { t, lang, saveGoal, mode: place, like, signOut } = useCloser()
  const [step, setStep] = useState(initial ? 1 : 0)
  const [mode, setMode] = useState<GoalMode>(initial ? goalMode(initial) : like)
  const [members, setMembers] = useState((initial?.members ?? []).join(', '))
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? (lang === 'es' ? 'COP' : 'USD'))
  const [kind, setKind] = useState<GoalKind>(initial?.kind ?? 'million')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [target, setTarget] = useState(initial?.target ?? TEMPLATES[0].target[currency])
  const [starting, setStarting] = useState(initial?.startingAmount ?? 0)
  const [income, setIncome] = useState(initial?.monthlyIncome ?? INCOME[currency])
  const [rate, setRate] = useState(initial?.savingsRate ?? 0.2)
  const [pledge, setPledge] = useState(initial?.pledgeRate ?? 0.01)
  const [cause, setCause] = useState(initial?.cause ?? '')
  const [busy, setBusy] = useState(false)

  const choose = (k: GoalKind) => {
    setKind(k)
    setTarget(mode === 'startup' ? 18 : TEMPLATES.find((x) => x.kind === k)!.target[currency])
    if (mode === 'startup') setIncome(0)
    setTitle(k === 'custom' ? '' : t.goals[k])
    setStep(1)
  }
  const switchCurrency = (c: Currency) => {
    setCurrency(c)
    if (mode === 'startup') return
    setTarget(TEMPLATES.find((x) => x.kind === kind)!.target[c])
    setIncome(INCOME[c])
  }

  const finish = async () => {
    setBusy(true)
    try {
      await saveGoal({
        id: initial?.id ?? '',
        kind,
        title: title.trim() || t.goals[kind],
        target,
        currency,
        startingAmount: starting,
        monthlyIncome: income,
        // A startup has no personal savings rate: its daily room is its revenue.
        savingsRate: mode === 'startup' ? 0 : rate,
        startDate: initial?.startDate ?? isoToday(),
        targetDate: initial?.targetDate,
        pledgeRate: pledge,
        cause: cause.trim() || undefined,
        mode,
        members:
          mode === 'family'
            ? [...new Set(members.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 8)
            : undefined,
        startup: mode === 'startup' ? (initial?.startup ?? { customers: 0, newCustomers: 0, churn: 0, capTable: [] }) : undefined,
      })
      onDone?.()
    } finally {
      setBusy(false)
    }
  }

  const m = (n: number) => formatMoney(n, currency, lang)
  const field = 'w-full rounded-2xl border border-fill/10 bg-fill/5 px-4 py-3 text-base outline-none focus:border-brand'
  // Standalone (first run) it is the page's <main>; inside the «Goal» tab it is a section of it.
  const Root = initial ? 'div' : 'main'

  return (
    <Root className={initial ? '' : 'mx-auto max-w-lg px-5 pb-24 pt-10'}>
      {!initial && step > 0 && <h1 className="sr-only">{t.pickGoal}</h1>}
      {!initial && place === 'cloud' && (
        <div className="mb-6 flex items-center justify-between gap-3">
          <Who />
          <button onClick={() => void signOut().catch(() => {})} className={`min-h-9 shrink-0 rounded-xl px-2 text-sm text-muted underline hover:text-ink ${focusRing}`}>
            {t.signOut}
          </button>
        </div>
      )}
      <div className="mb-6 flex gap-1.5" role="progressbar" aria-label={t.pickGoal} aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'btn-glow' : 'bg-fill/10'}`} />
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.25 }}>
          {step === 0 && (
            <>
              <h1 className="text-3xl font-black tracking-tight">{t.pickMode}</h1>
              <div className="mt-5 grid grid-cols-3 gap-2" role="radiogroup" aria-label={t.pickMode}>
                {GOAL_MODES.map((md) => (
                  <button
                    key={md}
                    role="radio"
                    aria-checked={mode === md}
                    onClick={() => setMode(md)}
                    className={`rounded-2xl border p-3 text-center text-sm font-semibold transition ${focusRing} ${mode === md ? 'border-brand/60 bg-brand/15 text-ink' : 'border-fill/10 bg-fill/5 text-muted hover:text-ink'}`}
                  >
                    <span className="block text-2xl" aria-hidden>
                      {MODE_EMOJI[md]}
                    </span>
                    {t.modes[md]}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-sm text-muted">{t.modeHelp[mode]}</p>
              <h2 className="mt-6 text-lg font-bold">{t.pickGoal}</h2>
              <div className="mt-3 grid gap-3">
                {TEMPLATES.filter((g) => KINDS_BY_MODE[mode].includes(g.kind)).map((g) => (
                  <button
                    key={g.kind}
                    onClick={() => choose(g.kind)}
                    className={`glass flex items-center gap-4 rounded-3xl p-4 text-left transition hover:border-brand/60 hover:bg-fill/10 ${focusRing}`}
                  >
                    <span className="text-3xl" aria-hidden>
                      {g.emoji}
                    </span>
                    <span className="flex-1">
                      <span className="block font-semibold">{t.goals[g.kind]}</span>
                      <span className="text-sm text-muted">
                        {g.kind === 'runway' || (mode === 'startup' && g.kind === 'custom') ? `18 ${t.monthsUnit}` : formatMoney(g.target[currency], currency, lang)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 1 && (
            <Card className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm text-muted">{t.goalName}</span>
                <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t.goals[kind]} maxLength={60} />
              </label>
              <div className="flex gap-2" role="group" aria-label={t.currency}>
                {(['USD', 'COP', 'MXN', 'EUR'] as Currency[]).map((c) => (
                  <button key={c} onClick={() => switchCurrency(c)} aria-pressed={c === currency} className={`flex-1 rounded-xl py-2 text-sm font-semibold ${focusRing} ${c === currency ? 'btn-glow text-white' : 'bg-fill/5 text-muted hover:text-ink'}`}>
                    {c}
                  </button>
                ))}
              </div>
              {mode === 'startup' ? (
                <>
                  <Money label={t.startupTarget} value={target} onChange={setTarget} hint={`${target} ${t.monthsUnit}`} className={field} />
                  <Money label={t.startupCash} value={starting} onChange={setStarting} hint={m(starting)} className={field} />
                  <Money label={t.startupMrr} value={income} onChange={setIncome} hint={m(income)} className={field} />
                </>
              ) : (
                <>
                  <Money label={t.target} value={target} onChange={setTarget} hint={m(target)} className={field} />
                  <Money label={t.alreadySaved} value={starting} onChange={setStarting} hint={m(starting)} className={field} />
                  <Money label={t.monthlyIncome} value={income} onChange={setIncome} hint={m(income)} className={field} />
                </>
              )}
              {mode === 'family' && (
                <label className="block space-y-1.5">
                  <span className="text-sm text-muted">{t.members}</span>
                  <input className={field} value={members} onChange={(e) => setMembers(e.target.value)} placeholder="Ana, Leo" maxLength={120} />
                  <span className="block text-xs text-muted">{t.membersHint}</span>
                </label>
              )}
              {mode !== 'startup' && (
              <label className="block space-y-1.5">
                <span className="flex justify-between text-sm text-muted">
                  {t.savingsRate} <b className="text-ink">{Math.round(rate * 100)}% · {m(income * rate)}</b>
                </span>
                <input type="range" min={0.05} max={0.6} step={0.01} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full" aria-label={t.savingsRate} aria-valuetext={`${Math.round(rate * 100)}%`} />
              </label>
              )}
              <div className="flex gap-3 pt-2">
                {!initial && <Button variant="ghost" onClick={() => setStep(0)}>{t.back}</Button>}
                <Button className="flex-1" onClick={() => setStep(2)} disabled={target <= 0}>{t.next}</Button>
              </div>
            </Card>
          )}

          {step === 2 && (
            <Card className="space-y-4">
              <div className="text-4xl" aria-hidden>
                💛
              </div>
              <h2 className="text-2xl font-bold">{t.pledge}</h2>
              <p className="text-sm text-muted">{t.pledgeHelp}</p>
              <label className="block space-y-1.5">
                <span className="flex justify-between text-sm text-muted">
                  {t.pledgeShare} <b className="text-ink">{formatPercent(pledge, lang)}{mode === 'startup' ? '' : ` · ${m(target * 0.1 * pledge)} / 10%`}</b>
                </span>
                <input type="range" min={0} max={0.1} step={0.005} value={pledge} onChange={(e) => setPledge(Number(e.target.value))} className="w-full" aria-label={t.pledge} aria-valuetext={`${formatPercent(pledge, lang)}`} />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm text-muted">{t.cause}</span>
                <input className={field} value={cause} onChange={(e) => setCause(e.target.value)} placeholder={t.causePlaceholder} maxLength={80} />
              </label>
              <div className="flex gap-3 pt-2">
                <Button variant="ghost" onClick={() => setStep(1)}>{t.back}</Button>
                <Button className="flex-1" onClick={() => void finish()} disabled={busy}>
                  {t.letsGo} <span aria-hidden>🚀</span>
                </Button>
              </div>
            </Card>
          )}
        </motion.div>
      </AnimatePresence>
    </Root>
  )
}

function Money({ label, value, onChange, hint, className }: { label: string; value: number; onChange: (n: number) => void; hint: string; className: string }) {
  // While the person types, the box keeps their own words («1,250.50»); the hint shows what was read.
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="block space-y-1.5">
      <span className="flex justify-between text-sm text-muted">
        {label} <span className="text-ink/80">{hint}</span>
      </span>
      <input
        aria-label={label}
        className={className}
        inputMode="decimal"
        value={draft ?? (value ? String(value) : '')}
        onChange={(e) => {
          setDraft(e.target.value)
          onChange(Math.abs(readAmount(e.target.value)) || 0)
        }}
        onBlur={() => setDraft(null)}
        placeholder="0"
      />
    </label>
  )
}
