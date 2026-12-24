'use client'
// «What you pay every month»: the payments Closer found repeating in the user's entries
// (src/lib/recurring.ts). Tick the ones you would cancel and see what that buys: money a month and a
// year, and days off the arrival date (or months of runway, for a startup). It only simulates.
import { Repeat } from 'lucide-react'
import { useMemo, useState } from 'react'

import { CATEGORY_META } from '@/lib/categories'
import { shortcut } from '@/lib/forecast'
import { formatDay } from '@/lib/i18n'
import { formatMoney, oneDecimal } from '@/lib/money'
import { monthlyTotal } from '@/lib/recurring'

import { useCloser } from './closer-context'
import { Card, focusRing, Pill } from './ui'

const SHOWN = 6

export function RecurringCard() {
  const { t, lang, goal, derived } = useCloser()
  const c = t.recurring
  const [off, setOff] = useState<string[]>([])
  const [all, setAll] = useState(false)
  const cut = useMemo(() => monthlyTotal((derived?.recurring ?? []).filter((r) => off.includes(r.note))), [derived, off])
  const sim = useMemo(
    () => (derived && cut > 0 && derived.mode !== 'startup' ? shortcut(derived.series, derived.progress.remaining, derived.today, (cut * 12) / 365) : null),
    [derived, cut],
  )
  if (!goal || !derived || derived.recurring.length === 0) return null

  const m = (n: number) => formatMoney(n, goal.currency, lang)
  const total = monthlyTotal(derived.recurring)
  const rows = all ? derived.recurring : derived.recurring.slice(0, SHOWN)
  const s = derived.startup
  // The same cash over a smaller net burn.
  const runway = s && s.runwayMonths !== null && cut > 0 ? (s.netBurn > cut ? s.cash / (s.netBurn - cut) - s.cash / s.netBurn : Infinity) : null
  const buys =
    runway !== null
      ? runway === Infinity ? c.profitable : c.runway.replace('{n}', oneDecimal(runway, lang))
      : sim?.daysSaved
        ? `${t.shortcutSaves} ${sim.daysSaved} ${sim.daysSaved === 1 ? c.dayEarlier : t.daysEarlier}`
        : null

  return (
    <Card label={c.title}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Repeat size={18} className="text-brand-2" aria-hidden /> {c.title}
      </h2>
      <p className="mt-2">
        <span className="text-2xl font-black tabular-nums">{m(total)}</span>{' '}
        <span className="text-sm text-muted">{c.perYear.replace('{amount}', m(total * 12))}</span>
      </p>
      <p className="mt-1 text-sm text-muted">{derived.recurring.some((r) => r.optional) ? c.hint : c.found}</p>
      <ul className="mt-3 divide-y divide-fill/5">
        {rows.map((r) => {
          const ticked = off.includes(r.note)
          const meta = CATEGORY_META[r.category]
          const row = (
            <>
              {r.optional ? (
                <input
                  type="checkbox"
                  checked={ticked}
                  onChange={(e) => setOff((x) => (e.target.checked ? [...x, r.note] : x.filter((n) => n !== r.note)))}
                  aria-label={c.cancel.replace('{note}', r.note)}
                  className={`h-5 w-5 shrink-0 accent-[var(--brand)] ${focusRing}`}
                />
              ) : (
                <span className="w-5 shrink-0 text-center" aria-hidden>
                  {meta.emoji}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-medium ${ticked ? 'text-muted line-through' : ''}`}>{r.note}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                  {r.every === 'week' ? c.weekly.replace('{amount}', m(r.amount)) : c.monthly} · {c.next.replace('{date}', formatDay(r.next, lang, { day: 'numeric', month: 'short' }))}
                  {r.raised && <Pill tone="gold">{c.raised.replace('{amount}', m(r.raised))}</Pill>}
                </span>
              </span>
              <span className={`shrink-0 text-sm font-semibold tabular-nums ${ticked ? 'text-muted line-through' : ''}`}>{m(r.monthly)}</span>
            </>
          )
          return (
            <li key={r.note}>
              {r.optional ? <label className="flex cursor-pointer items-center gap-3 py-2.5">{row}</label> : <div className="flex items-center gap-3 py-2.5">{row}</div>}
            </li>
          )
        })}
      </ul>
      {derived.recurring.length > SHOWN && (
        <button onClick={() => setAll(!all)} aria-expanded={all} className={`mt-1 min-h-8 rounded-lg text-xs font-medium text-muted underline underline-offset-2 hover:text-ink ${focusRing}`}>
          {all ? c.less : c.more.replace('{n}', String(derived.recurring.length - SHOWN))}
        </button>
      )}
      <div aria-live="polite">
        {cut > 0 && (
          <p className="mt-3 rounded-2xl border border-brand/30 bg-brand/10 px-3 py-2.5 text-sm">
            <b>{c.frees.replace('{month}', m(cut)).replace('{year}', m(cut * 12))}</b>
            {buys && <span className="font-semibold text-emerald-300"> · {buys}</span>}
            <span className="mt-0.5 block text-xs text-muted">{c.only}</span>
          </p>
        )}
      </div>
    </Card>
  )
}
