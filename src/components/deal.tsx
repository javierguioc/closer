'use client'
// «The deal of the week» (src/lib/deal.ts): how the last one ended, the next one to accept with a
// tap, and, while a week is running, what is left of it.
import { CircleCheck, CircleHelp, Handshake, RotateCcw } from 'lucide-react'
import { useState } from 'react'

import { CATEGORY_META } from '@/lib/categories'
import type { DealOffer } from '@/lib/deal'
import { formatMoney } from '@/lib/money'

import { useCloser } from './closer-context'
import { Button, Card, focusRing, Pill } from './ui'

export function DealCard() {
  const { t, lang, goal, derived, startDeal, dropDeal } = useCloser()
  const c = t.deal
  const [turn, setTurn] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!goal || !derived?.deal) return null
  const { active, last, offers, kept, ended } = derived.deal
  if (!active && !last && offers.length === 0) return null

  const m = (n: number) => formatMoney(n, goal.currency, lang)
  const name = (category: DealOffer['category']) => CATEGORY_META[category][lang].toLowerCase()
  const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''))
  const act = async (change: () => Promise<void>) => {
    setBusy(true)
    setFailed(false)
    try {
      await change()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const offer = offers[turn % Math.max(1, offers.length)]

  return (
    <Card label={c.title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Handshake size={18} className="text-brand-2" aria-hidden /> {c.title}
        </h2>
        {active ? <Pill>{fill(c.day, { n: active.day })}</Pill> : ended > 0 && <Pill tone={kept > 0 ? 'good' : 'neutral'}>{fill(c.score, { n: kept, total: ended })}</Pill>}
      </div>

      <div aria-live="polite" data-deal={active?.state ?? last?.state ?? 'offer'}>
        {active && (
          <>
            <p className="mt-3 text-sm">
              <span className="text-2xl font-black tabular-nums">{m(active.spent)}</span>{' '}
              <span className="text-muted">
                {fill(c.of, { limit: m(active.deal.limit), category: name(active.deal.category) })} <span aria-hidden>{CATEGORY_META[active.deal.category].emoji}</span>
              </span>
            </p>
            <div
              className="mt-3 h-2 overflow-hidden rounded-full bg-fill/10"
              role="progressbar"
              aria-label={fill(c.of, { limit: m(active.deal.limit), category: name(active.deal.category) })}
              aria-valuemin={0}
              aria-valuemax={active.deal.limit}
              aria-valuenow={Math.min(active.spent, active.deal.limit)}
            >
              <div className={`h-full rounded-full transition-[width] duration-700 ${active.state === 'over' ? 'bg-rose-400' : 'bg-gradient-to-r from-brand to-brand-2'}`} style={{ width: `${Math.min(100, (active.spent / active.deal.limit) * 100)}%` }} />
            </div>
            <p className="mt-2 text-sm font-semibold">
              {active.state === 'over' ? fill(c.over, { over: m(-active.left) }) : active.daysLeft === 1 ? fill(c.lastDay, { left: m(active.left) }) : fill(c.left, { left: m(active.left), n: active.daysLeft })}
            </p>
            <button disabled={busy} onClick={() => void act(() => dropDeal(active.deal.id))} className={`mt-1 min-h-8 rounded-lg text-xs font-medium text-muted underline underline-offset-2 hover:text-ink ${focusRing}`}>
              {c.drop}
            </button>
          </>
        )}
        {last && (
          <div className={`mt-3 flex items-start gap-3 rounded-2xl border px-3 py-2.5 text-sm ${last.state === 'kept' ? 'border-emerald-300/25 bg-emerald-300/10' : 'border-fill/10 bg-fill/[0.04]'}`}>
            {last.state === 'kept' ? <CircleCheck size={18} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden /> : last.state === 'missed' ? <RotateCcw size={18} className="mt-0.5 shrink-0 text-gold" aria-hidden /> : <CircleHelp size={18} className="mt-0.5 shrink-0 text-gold" aria-hidden />}
            <p>
              <b>{last.state === 'kept' ? c.kept : last.state === 'missed' ? c.missed : c.unclear}</b>{' '}
              {last.state === 'unclear'
                ? fill(c.unclearBody, { n: last.logged })
                : fill(last.state === 'kept' ? c.keptBody : c.missedBody, { spent: m(last.spent), limit: m(last.deal.limit), category: name(last.deal.category), saved: m(last.saved), over: m(-last.left) })}
            </p>
          </div>
        )}
      </div>

      {offer && (
        <div className="mt-3">
          <p className="text-sm">
            <span aria-hidden>{CATEGORY_META[offer.category].emoji}</span> {fill(c.offer, { category: name(offer.category), usual: m(offer.usual) })} <b>{fill(c.keepTo, { limit: m(offer.limit) })}</b>
            {offer.sooner > 1 && <span className="text-muted"> {fill(c.sooner, { n: offer.sooner })}</span>}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button disabled={busy} onClick={() => void act(() => startDeal({ category: offer.category, usual: offer.usual, limit: offer.limit }))} className="py-2.5">
              <Handshake size={16} aria-hidden /> {c.accept}
            </Button>
            {offers.length > 1 && (
              <Button variant="soft" disabled={busy} onClick={() => setTurn(turn + 1)} className="py-2.5">
                {c.another}
              </Button>
            )}
          </div>
        </div>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-sm text-rose-300">
          {t.errorGeneric}
        </p>
      )}
    </Card>
  )
}
