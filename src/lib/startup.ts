// A startup's vital signs from the same entries Closer already has: burn, revenue, runway, and —
// with the few numbers a founder adds (customers, new customers, churn) — CAC, ARPU, LTV and
// payback. Plus the cap table. Pure functions: the screens, the agent and the tests agree.
import { addDays } from './dates'
import type { CapTableRow, Entry, Goal, SpendCategory } from './types'

export type StartupMetrics = {
  /** Spending in the last 30 days (gross burn). */
  burn: number
  /** Revenue in the last 30 days: recurring (the goal's monthly income) plus revenue logged. */
  revenue: number
  /** Monthly recurring revenue: what the founder declared as recurring. */
  mrr: number
  /** Burn minus revenue; zero or less means the company makes money. */
  netBurn: number
  /** Cash the company has now. */
  cash: number
  /** Months of cash at the current net burn; null when it is profitable («default alive»). */
  runwayMonths: number | null
  /** The day the money runs out at this pace, or null. */
  zeroCashDate: string | null
  /** Marketing spend in the last 30 days, the numerator of CAC. */
  marketing: number
  cac: number | null
  arpu: number | null
  ltv: number | null
  ltvToCac: number | null
  /** Months of revenue a customer takes to pay back its CAC. */
  paybackMonths: number | null
  /** Where the burn goes, biggest first. */
  burnByCategory: { category: SpendCategory; amount: number; share: number }[]
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d

export function startupMetrics(goal: Goal, entries: Entry[], today: string, cash: number): StartupMetrics {
  const from = addDays(today, -29)
  const recent = entries.filter((e) => e.date >= from && e.date <= today)
  const burn = recent.filter((e) => e.kind === 'expense').reduce((s, e) => s + e.amount, 0)
  const logged = recent.filter((e) => e.kind === 'income').reduce((s, e) => s + e.amount, 0)
  const mrr = goal.monthlyIncome
  const revenue = mrr + logged
  const netBurn = burn - revenue
  const runwayMonths = netBurn > 0 ? Math.max(0, cash) / netBurn : null
  const zeroCashDate = runwayMonths === null ? null : addDays(today, Math.round(runwayMonths * 30.44))
  const marketing = recent.filter((e) => e.kind === 'expense' && e.category === 'marketing').reduce((s, e) => s + e.amount, 0)

  const p = goal.startup
  const cac = p && p.newCustomers > 0 ? marketing / p.newCustomers : null
  const arpu = p && p.customers > 0 ? mrr / p.customers : null
  const ltv = arpu !== null && p && p.churn > 0 ? arpu / p.churn : null
  const ltvToCac = ltv !== null && cac ? ltv / cac : null
  const paybackMonths = cac !== null && arpu ? cac / arpu : null

  const byCat = new Map<SpendCategory, number>()
  for (const e of recent) if (e.kind === 'expense') byCat.set(e.category as SpendCategory, (byCat.get(e.category as SpendCategory) ?? 0) + e.amount)
  const burnByCategory = [...byCat]
    .map(([category, amount]) => ({ category, amount: round(amount), share: burn > 0 ? amount / burn : 0 }))
    .sort((a, b) => b.amount - a.amount)

  return {
    burn: round(burn),
    revenue: round(revenue),
    mrr: round(mrr),
    netBurn: round(netBurn),
    cash: round(cash),
    runwayMonths: runwayMonths === null ? null : round(runwayMonths, 1),
    zeroCashDate,
    marketing: round(marketing),
    cac: cac === null ? null : round(cac),
    arpu: arpu === null ? null : round(arpu),
    ltv: ltv === null ? null : round(ltv),
    ltvToCac: ltvToCac === null ? null : round(ltvToCac, 1),
    paybackMonths: paybackMonths === null ? null : round(paybackMonths, 1),
    burnByCategory,
  }
}

export type CapTableSummary = {
  rows: (CapTableRow & { share: number })[]
  founders: number
  investors: number
  pool: number
  other: number
  /** 100 minus everything listed; negative when the table adds up to more than 100 %. */
  unallocated: number
  valid: boolean
}

export function capTable(rows: CapTableRow[]): CapTableSummary {
  const clean = rows.filter((r) => r.holder.trim() && Number.isFinite(r.pct) && r.pct > 0)
  const sum = (k: CapTableRow['kind']) => round(clean.filter((r) => r.kind === k).reduce((s, r) => s + r.pct, 0))
  const total = clean.reduce((s, r) => s + r.pct, 0)
  return {
    rows: [...clean].sort((a, b) => b.pct - a.pct).map((r) => ({ ...r, share: r.pct / 100 })),
    founders: sum('founder'),
    investors: sum('investor'),
    pool: sum('pool'),
    other: sum('other'),
    unallocated: round(100 - total),
    valid: total <= 100.0001,
  }
}

/** What a new round does to everyone: raising `amount` at a `preMoney` valuation. */
export function dilute(rows: CapTableRow[], amount: number, preMoney: number, investor = 'New investor'): CapTableRow[] {
  if (amount <= 0 || preMoney <= 0) return rows
  const newPct = (amount / (preMoney + amount)) * 100
  const keep = 1 - newPct / 100
  return [...rows.map((r) => ({ ...r, pct: round(r.pct * keep) })), { holder: investor, kind: 'investor' as const, pct: round(newPct) }]
}
