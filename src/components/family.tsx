'use client'
// Family mode: «who spends what» this month, from entries tagged with each member's #name.
import { Users } from 'lucide-react'

import { addDays } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import { useCloser } from './closer-context'
import { Card } from './ui'

/** This month's tagged spending per member, biggest first (pure, exported for tests). */
export function spendingByMember(
  members: string[],
  entries: { date: string; kind: string; amount: number; tags?: string[] }[],
  today: string,
): { name: string; amount: number; share: number }[] {
  const from = addDays(today, -29)
  const rows = members.map((name) => ({
    name,
    amount: entries
      .filter((e) => e.kind === 'expense' && e.date >= from && e.date <= today && e.tags?.includes(name.toLowerCase()))
      .reduce((s, e) => s + e.amount, 0),
  }))
  const total = rows.reduce((s, r) => s + r.amount, 0)
  return rows.map((r) => ({ ...r, share: total > 0 ? r.amount / total : 0 })).sort((a, b) => b.amount - a.amount)
}

export function FamilyCard() {
  const { t, lang, goal, entries, derived } = useCloser()
  if (!goal || !derived || derived.mode !== 'family') return null
  const members = goal.members ?? []
  const rows = spendingByMember(members, entries, derived.today)
  const any = rows.some((r) => r.amount > 0)
  const m = (n: number) => formatMoney(n, goal.currency, lang)
  return (
    <Card label={t.byPerson}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Users size={18} className="text-brand-2" aria-hidden /> {t.byPerson}
      </h2>
      <p className="mt-1 text-xs text-muted">{t.byPersonHint}</p>
      {!any ? (
        <p className="mt-3 text-sm text-muted">{t.byPersonEmpty}</p>
      ) : (
        <ul className="mt-3 space-y-2.5" role="img" aria-label={rows.map((r) => `${r.name} ${Math.round(r.share * 100)}%`).join(', ')}>
          {rows.map((r, i) => (
            <li key={r.name}>
              <div className="flex justify-between text-sm">
                <span className="font-medium">{r.name}</span>
                <span className="tabular-nums">
                  {m(r.amount)} <span className="text-muted">· {Math.round(r.share * 100)}%</span>
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-fill/8">
                <div className="h-full rounded-full" style={{ width: `${r.share * 100}%`, background: i === 0 ? 'var(--ring-b)' : i === 1 ? 'var(--gold)' : 'var(--ring-a)' }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
