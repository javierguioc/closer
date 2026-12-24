'use client'
// «Insights»: the road to the goal, then where the money goes (by month, the last 30 days, by
// category, income against spending, all scoped by one filter row) and net worth over time.
// Hand-drawn SVG on the theme's tokens, so light and dark both work; every chart names its key
// number for screen readers, says its takeaway in words and opens as a table.
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'

import { CATEGORY_META } from '@/lib/categories'
import { addDays, daysBetween } from '@/lib/dates'
import { SETTLED_DAYS } from '@/lib/forecast'
import { formatDay, type Lang } from '@/lib/i18n'
import {
  barPath,
  categoryBreakdown,
  filterEntries,
  filterOptions,
  incomeVsSpending,
  isFiltered,
  monthKey,
  monthStart,
  netWorthSeries,
  niceScale,
  NO_FILTER,
  projection,
  recentDays,
  relativeChange,
  spendingByMonth,
  trackingStart,
  valueAt,
  type CategoryShare,
  type EntryFilter,
  type MonthFlow,
  type Point,
  type Projection,
  type RecentDays,
  type Scale,
  type SpendingByMonth,
} from '@/lib/insights'
import { formatMoney } from '@/lib/money'
import { dailyAllowance } from '@/lib/progress'
import type { Currency } from '@/lib/types'

import { useCloser } from './closer-context'
import { Card, focusRing } from './ui'

const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`

const EN = {
  hint: 'Chart. Use the arrow keys to read each value.',
  showTable: 'Show as table',
  today: 'Today',
  soFar: 'so far',
  // The filter row.
  spending: 'Spending',
  account: 'Account',
  label: 'Label',
  all: 'All',
  filtered: 'Only entries that match the filter feed these four charts.',
  // 1. Spending by month.
  byMonth: 'Spending by month',
  byMonthSub: 'The dashed line is your monthly average',
  avg: 'Avg',
  month: 'Month',
  spent: 'Spent',
  byMonthAria: (now: string, avg: string | null) => `Spending by month. This month so far: ${now}.${avg ? ` Monthly average: ${avg}.` : ''}`,
  monthLess: (now: string, p: string, usual: string) => `You've spent ${now} this month, ${p} less than you usually have by this day (${usual}).`,
  monthMore: (now: string, p: string, usual: string) => `You've spent ${now} this month, ${p} more than you usually have by this day (${usual}).`,
  monthSame: (now: string) => `You've spent ${now} this month, about what you usually have by this day.`,
  monthVsAvg: (now: string, avg: string) => `${now} so far this month, against a monthly average of ${avg}.`,
  monthFirst: (now: string) => `${now} so far this month. Your monthly average appears after a few weeks of logging.`,
  // 2. Last 30 days.
  last30: 'Last 30 days',
  last30Sub: 'Daily spending against your daily allowance',
  allowance: 'Daily allowance',
  within: 'Within allowance',
  over: 'Over allowance',
  day: 'Day',
  last30Aria: (total: string, allowance: string, n: number) =>
    `Daily spending, last 30 days: ${total} in total; over the ${allowance} daily allowance on ${n} ${n === 1 ? 'day' : 'days'}.`,
  overNone: 'You stayed within your daily allowance on every one of the last 30 days.',
  overSome: (n: number) => `You went over your daily allowance on ${n} of the last 30 days.`,
  // 3. Where it goes.
  where: 'Where it goes',
  whereSub: (month: string) => `${month} so far, by category`,
  category: 'Category',
  share: 'Share',
  whereAria: (top: string, amount: string, p: string, total: string) => `This month's spending by category: ${total} in total. Largest: ${top}, ${amount} (${p}).`,
  whereTake: (top: string, p: string) => `${top} takes ${p} of this month's spending.`,
  whereEmpty: 'No spending logged this month yet.',
  // 4. Income vs. spending.
  incomeVs: 'Income vs. spending',
  incomeVsSub: 'Your monthly income counts by the days of each month, plus extra income',
  incomeVsSubFiltered: 'Logged income only: your monthly income has no account or label',
  income: 'Income',
  kept: 'Kept',
  incomeAria: (month: string, income: string, spending: string) => `Income vs. spending by month. ${month}: income ${income}, spending ${spending}.`,
  keptTake: (month: string, net: string, income: string, p: string) => `In ${month} you kept ${net} of ${income} (${p}).`,
  overTake: (month: string, over: string) => `In ${month} spending passed income by ${over}.`,
  noFlows: 'No income or spending in these months yet.',
  // 5. Projection.
  road: 'Projection to the goal',
  roadSub: (target: string) => `What you've saved since the goal started, and the road to ${target}`,
  saved: 'Saved',
  expected: 'Expected',
  range: '90% range',
  goal: 'Goal',
  arrival: 'Arrival',
  date: 'Date',
  roadAria: (saved: string, target: string, date: string, early: string, late: string) =>
    `Saved ${saved} of ${target}. Expected arrival ${date}; 90% range ${early} to ${late}.`,
  roadTake: (date: string, rate: string) => `At your recent pace of ${rate} a day, you get there around ${date}.`,
  roadBand: (early: string, late: string) => `90% range: ${early} to ${late}.`,
  roadEarly: (n: number) => `Early estimate: it settles after ${n} more ${n === 1 ? 'day' : 'days'} of logging.`,
  reachedAria: (saved: string, target: string) => `Goal reached: ${saved} saved of ${target}.`,
  reachedTake: 'You reached your goal. Time to celebrate, and to pick the next one.',
  notYetAria: (saved: string, target: string) => `Saved ${saved} of ${target}. No arrival date yet.`,
  notYetTake: (rate: string) =>
    `Not predictable yet: lately the goal isn't growing (${rate} a day), so there's no date to promise. A few days under the allowance will change that.`,
  notStarted: 'The goal starts soon: this chart fills in from its first day.',
  // 6. Net worth.
  wealth: 'Net worth over time',
  wealthSub: 'Every account at each month-end, and today',
  netWorth: 'Net worth',
  wealthAria: (net: string, change: string, since: string) => `Net worth today: ${net}; ${change} since ${since}.`,
  up: (delta: string) => `up ${delta}`,
  down: (delta: string) => `down ${delta}`,
  same: 'unchanged',
  wealthTake: (change: string, since: string, net: string) => `Your net worth is ${net}, ${change} since ${since}.`,
  noAccounts: 'Add an account to see your net worth over time.',
}

type Copy = typeof EN

const ES: Copy = {
  hint: 'Gráfico. Usa las flechas para leer cada valor.',
  showTable: 'Ver como tabla',
  today: 'Hoy',
  soFar: 'en curso',
  spending: 'Gastos',
  account: 'Cuenta',
  label: 'Etiqueta',
  all: 'Todas',
  filtered: 'Solo los movimientos que cumplen el filtro alimentan estos cuatro gráficos.',
  byMonth: 'Gastos por mes',
  byMonthSub: 'La línea punteada es tu promedio mensual',
  avg: 'Prom.',
  month: 'Mes',
  spent: 'Gastado',
  byMonthAria: (now, avg) => `Gastos por mes. Este mes, hasta hoy: ${now}.${avg ? ` Promedio mensual: ${avg}.` : ''}`,
  monthLess: (now, p, usual) => `Llevas ${now} este mes, ${p} menos de lo que sueles llevar a esta altura (${usual}).`,
  monthMore: (now, p, usual) => `Llevas ${now} este mes, ${p} más de lo que sueles llevar a esta altura (${usual}).`,
  monthSame: (now) => `Llevas ${now} este mes, más o menos lo que sueles llevar a esta altura.`,
  monthVsAvg: (now, avg) => `${now} en lo que va del mes, frente a un promedio mensual de ${avg}.`,
  monthFirst: (now) => `${now} en lo que va del mes. Tu promedio mensual aparece tras unas semanas de registros.`,
  last30: 'Últimos 30 días',
  last30Sub: 'Gasto diario frente a tu presupuesto del día',
  allowance: 'Presupuesto diario',
  within: 'Dentro del presupuesto',
  over: 'Por encima',
  day: 'Día',
  last30Aria: (total, allowance, n) =>
    `Gasto diario, últimos 30 días: ${total} en total; por encima del presupuesto diario de ${allowance} en ${n} ${n === 1 ? 'día' : 'días'}.`,
  overNone: 'Te mantuviste dentro del presupuesto diario los últimos 30 días.',
  overSome: (n) => `Te pasaste del presupuesto diario en ${n} de los últimos 30 días.`,
  where: 'A dónde se va',
  whereSub: (month) => `${month} hasta hoy, por categoría`,
  category: 'Categoría',
  share: 'Parte',
  whereAria: (top, amount, p, total) => `Gastos de este mes por categoría: ${total} en total. La mayor: ${top}, ${amount} (${p}).`,
  whereTake: (top, p) => `${top} se lleva el ${p} de los gastos de este mes.`,
  whereEmpty: 'Todavía no hay gastos este mes.',
  incomeVs: 'Ingresos vs. gastos',
  incomeVsSub: 'Tu ingreso mensual cuenta por los días de cada mes, más los ingresos extra',
  incomeVsSubFiltered: 'Solo ingresos registrados: tu ingreso mensual no tiene cuenta ni etiqueta',
  income: 'Ingresos',
  kept: 'Ahorrado',
  incomeAria: (month, income, spending) => `Ingresos vs. gastos por mes. ${month}: ingresos ${income}, gastos ${spending}.`,
  keptTake: (month, net, income, p) => `En ${month} guardaste ${net} de ${income} (${p}).`,
  overTake: (month, over) => `En ${month} los gastos superaron los ingresos en ${over}.`,
  noFlows: 'Todavía no hay ingresos ni gastos en estos meses.',
  road: 'Proyección a la meta',
  roadSub: (target) => `Lo ahorrado desde que empezó la meta y el camino hasta ${target}`,
  saved: 'Ahorrado',
  expected: 'Esperado',
  range: 'Rango del 90%',
  goal: 'Meta',
  arrival: 'Llegada',
  date: 'Fecha',
  roadAria: (saved, target, date, early, late) => `Llevas ${saved} de ${target}. Llegada esperada: ${date}; rango del 90%: de ${early} a ${late}.`,
  roadTake: (date, rate) => `A tu ritmo reciente de ${rate} al día, llegas hacia ${date}.`,
  roadBand: (early, late) => `Rango del 90%: de ${early} a ${late}.`,
  roadEarly: (n) => `Estimación temprana: se asienta tras ${n} ${n === 1 ? 'día' : 'días'} más de registros.`,
  reachedAria: (saved, target) => `Meta cumplida: ${saved} ahorrados de ${target}.`,
  reachedTake: 'Cumpliste tu meta. Hora de celebrar y de elegir la siguiente.',
  notYetAria: (saved, target) => `Llevas ${saved} de ${target}. Aún no hay fecha de llegada.`,
  notYetTake: (rate) =>
    `Aún no se puede predecir: últimamente la meta no crece (${rate} al día), así que no hay fecha que prometer. Unos días por debajo del presupuesto lo cambian.`,
  notStarted: 'La meta empieza pronto: este gráfico se llena desde su primer día.',
  wealth: 'Patrimonio en el tiempo',
  wealthSub: 'Todas tus cuentas al cierre de cada mes, y hoy',
  netWorth: 'Patrimonio',
  wealthAria: (net, change, since) => `Patrimonio hoy: ${net}; ${change} desde ${since}.`,
  up: (delta) => `${delta} más`,
  down: (delta) => `${delta} menos`,
  same: 'sin cambios',
  wealthTake: (change, since, net) => `Tu patrimonio es de ${net}, ${change} desde ${since}.`,
  noAccounts: 'Agrega una cuenta para ver tu patrimonio en el tiempo.',
}

const COPY: Record<Lang, Copy> = { en: EN, es: ES }

/** Everything a chart needs to speak: the copy, money and dates in the user's language. */
type Fmt = {
  c: Copy
  lang: Lang
  money: (n: number, compact?: boolean) => string
  monthName: (key: string) => string
  shortDay: (iso: string) => string
  longDay: (iso: string) => string
}

function makeFmt(lang: Lang, currency: Currency): Fmt {
  return {
    c: COPY[lang],
    lang,
    money: (n, compact = false) => formatMoney(n, currency, lang, compact),
    monthName: (key) => formatDay(monthStart(key), lang, { month: 'short' }),
    shortDay: (iso) => formatDay(iso, lang, { day: 'numeric', month: 'short' }),
    longDay: (iso) => formatDay(iso, lang, { day: 'numeric', month: 'short', year: 'numeric' }),
  }
}

export function Insights() {
  const { lang, goal, entries, accounts, derived } = useCloser()
  const [filter, setFilter] = useState<EntryFilter>(NO_FILTER)

  const options = useMemo(() => filterOptions(accounts, entries), [accounts, entries])
  // A chip whose account or label disappeared (deleted, renamed) falls back to «All».
  const active = useMemo<EntryFilter>(
    () => ({
      accountId: options.accounts.some((a) => a.id === filter.accountId) ? filter.accountId : null,
      tag: filter.tag !== null && options.tags.includes(filter.tag) ? filter.tag : null,
    }),
    [filter, options],
  )

  const data = useMemo(() => {
    if (!goal || !derived) return null
    const today = derived.today
    const since = trackingStart(goal, entries)
    const scoped = filterEntries(entries, active)
    return {
      byMonth: spendingByMonth(scoped, today, { since }),
      recent: recentDays(scoped, today, dailyAllowance(goal)),
      categories: categoryBreakdown(scoped, monthStart(monthKey(today)), today),
      flows: incomeVsSpending(goal, scoped, today, { since, baseIncome: !isFiltered(active) }),
      road: projection(goal, derived.series, derived.forecast, today),
      wealth: netWorthSeries(accounts, entries, today, { since }),
    }
  }, [goal, derived, entries, accounts, active])

  if (!goal || !derived || !data) return null
  const fmt = makeFmt(lang, goal.currency)
  const { c } = fmt
  const filtered = isFiltered(active)

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-2 lg:gap-5 lg:space-y-0">
      <RoadCard road={data.road} today={derived.today} fmt={fmt} />

      <section aria-labelledby="insights-spending" className="space-y-4 lg:order-1 lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-5 lg:space-y-0">
        <div className="space-y-2 px-1 pt-2 lg:col-span-2">
          <h2 id="insights-spending" className="text-lg font-bold tracking-tight">
            {c.spending}
          </h2>
          {options.accounts.length > 1 && (
            <ChipGroup
              legend={c.account}
              all={c.all}
              value={active.accountId}
              options={options.accounts.map((a) => ({ id: a.id, label: a.name }))}
              onChange={(accountId) => setFilter({ ...active, accountId })}
            />
          )}
          {options.tags.length > 0 && (
            <ChipGroup
              legend={c.label}
              all={c.all}
              value={active.tag}
              options={options.tags.map((t) => ({ id: t, label: `#${t}` }))}
              onChange={(tag) => setFilter({ ...active, tag })}
            />
          )}
          {filtered && (
            <p role="status" className="text-xs text-muted">
              {c.filtered}
            </p>
          )}
        </div>
        <ByMonthCard data={data.byMonth} fmt={fmt} />
        <Last30Card data={data.recent} allowance={dailyAllowance(goal)} today={derived.today} fmt={fmt} />
        <WhereCard rows={data.categories.rows} total={data.categories.total} month={monthKey(derived.today)} fmt={fmt} />
        <FlowsCard flows={data.flows} filtered={filtered} fmt={fmt} />
      </section>

      <WealthCard points={data.wealth} today={derived.today} fmt={fmt} />
    </div>
  )
}

// ---------------------------------------------------------------- the filter row

function ChipGroup({
  legend,
  all,
  value,
  options,
  onChange,
}: {
  legend: string
  all: string
  value: string | null
  options: { id: string; label: string }[]
  onChange: (id: string | null) => void
}) {
  const chip = (id: string | null, label: string) => {
    const on = value === id
    return (
      <button
        key={id ?? '*'}
        type="button"
        aria-pressed={on}
        onClick={() => onChange(id)}
        className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${focusRing} ${
          on ? 'border-brand/60 bg-brand/15 text-ink' : 'border-fill/10 bg-fill/5 text-muted hover:text-ink'
        }`}
      >
        {label}
      </button>
    )
  }
  return (
    <div role="group" aria-label={legend} className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
      <span className="w-16 shrink-0 text-xs text-muted">{legend}</span>
      {chip(null, all)}
      {options.map((o) => chip(o.id, o.label))}
    </div>
  )
}

// ---------------------------------------------------------------- chart chrome

function ChartCard({
  title,
  level = 'h3',
  sub,
  legend,
  takeaway,
  table,
  children,
}: {
  title: string
  /** A chart standing on its own is a section of the screen (h2); inside one it is an h3. */
  level?: 'h2' | 'h3'
  sub?: string
  legend?: ReactNode
  takeaway?: ReactNode
  table?: ReactNode
  children: ReactNode
}) {
  const Heading = level
  return (
    <Card>
      <Heading className="font-semibold">{title}</Heading>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      {legend && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{legend}</div>}
      <div className="mt-3">{children}</div>
      {takeaway && <p className="mt-3 text-sm text-ink/85">{takeaway}</p>}
      {table}
    </Card>
  )
}

/** A legend key that mirrors its mark: a block for bars and bands, a stroke for lines. */
function Key({ color, label, kind = 'bar', opacity = 1 }: { color: string; label: string; kind?: 'bar' | 'line' | 'dash'; opacity?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="14" height="10" aria-hidden className="shrink-0">
        {kind === 'bar' ? (
          <rect x="1" y="1" width="12" height="8" rx="2" fill={color} opacity={opacity} />
        ) : (
          <line x1="1" x2="13" y1="5" y2="5" stroke={color} strokeWidth="2" strokeDasharray={kind === 'dash' ? '3 3' : undefined} strokeLinecap="round" />
        )}
      </svg>
      {label}
    </span>
  )
}

function DataTable({ label, head, rows }: { label: string; head: string[]; rows: string[][] }) {
  return (
    <details className="mt-3 text-xs">
      <summary className={`cursor-pointer rounded text-muted hover:text-ink ${focusRing}`}>{label}</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr className="text-left text-muted">
              {head.map((h, i) => (
                <th key={h} scope="col" className={`py-1 font-medium ${i > 0 ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-fill/5">
            {rows.map((r) => (
              <tr key={r[0]}>
                {r.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="py-1 text-left font-normal">
                      {cell}
                    </th>
                  ) : (
                    <td key={i} className="py-1 text-right">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

function useWidth(): [(el: HTMLDivElement | null) => void, number] {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  // A phone-sized guess until the first measure, so the server render is already sensible.
  const [width, setWidth] = useState(320)
  useEffect(() => {
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, width]
}

type Tip = { title: string; rows: { label: string; value: string; color?: string }[] }

/** An interactive plot: the pointer snaps to the nearest item, the arrow keys step through them,
 * and the readout is mirrored to a live region. `xs` gives each item's centre in pixels. */
function Plot({
  label,
  hint,
  height,
  xs,
  tip,
  children,
}: {
  label: string
  hint: string
  height: number
  xs: (width: number) => number[]
  tip: (i: number) => Tip
  children: (width: number, active: number | null) => ReactNode
}) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const reduce = useReducedMotion()
  const centers = xs(width)
  const n = centers.length
  const current = active !== null && active < n ? active : null
  const readout = current !== null ? tip(current) : null

  const nearest = (x: number) => {
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(centers[i] - x) < Math.abs(centers[best] - x)) best = i
    return best
  }
  const onKey = (ev: KeyboardEvent) => {
    if (n === 0) return
    const step: Record<string, (i: number) => number> = {
      ArrowRight: (i) => Math.min(n - 1, i + 1),
      ArrowLeft: (i) => Math.max(0, i - 1),
      Home: () => 0,
      End: () => n - 1,
    }
    if (ev.key === 'Escape') return setActive(null)
    const move = step[ev.key]
    if (!move) return
    ev.preventDefault()
    setActive((i) => move(i ?? n - 1))
  }
  const left = current !== null ? Math.min(Math.max(centers[current], 72), width - 72) : 0

  return (
    <div ref={ref} className="relative">
      <div
        role="group"
        aria-label={hint}
        tabIndex={n > 0 ? 0 : -1}
        onKeyDown={onKey}
        onFocus={() => setActive((i) => i ?? n - 1)}
        onBlur={() => setActive(null)}
        className={`rounded-xl ${focusRing}`}
      >
        <svg
          role="img"
          aria-label={label}
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block touch-pan-y overflow-visible"
          onPointerDown={(ev) => n > 0 && setActive(nearest(ev.clientX - ev.currentTarget.getBoundingClientRect().left))}
          onPointerMove={(ev) => n > 0 && setActive(nearest(ev.clientX - ev.currentTarget.getBoundingClientRect().left))}
          onPointerLeave={() => setActive(null)}
        >
          <motion.g initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.5 }}>
            {children(width, current)}
          </motion.g>
        </svg>
      </div>
      {readout && (
        <div
          className="pointer-events-none absolute top-0 z-10 min-w-32 -translate-x-1/2 -translate-y-[calc(100%+6px)] rounded-xl border border-fill/10 bg-panel/95 px-3 py-2 text-xs shadow-xl shadow-black/30 backdrop-blur"
          style={{ left }}
          aria-hidden
        >
          <div className="mb-1 text-muted">{readout.title}</div>
          {readout.rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-muted">
                {r.color && <span className="h-0.5 w-3 rounded-full" style={{ background: r.color }} />}
                {r.label}
              </span>
              <b className="tabular-nums text-ink">{r.value}</b>
            </div>
          ))}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {readout ? `${readout.title}: ${readout.rows.map((r) => `${r.label} ${r.value}`).join(', ')}` : ''}
      </p>
    </div>
  )
}

const AXIS = { fontSize: 10, fill: 'var(--muted)', style: { fontVariantNumeric: 'tabular-nums' as const } }
/** Labels drawn over marks get a halo in the card's color so they stay readable. */
const HALO = { stroke: 'var(--panel)', strokeWidth: 3, paintOrder: 'stroke' as const, strokeLinejoin: 'round' as const }

/** Room for the widest tick label. */
function axisWidth(scale: Scale, label: (v: number) => string): number {
  return Math.max(28, Math.max(...scale.ticks.map((t) => label(t).length)) * 6 + 8)
}

function yOf(scale: Scale, top: number, height: number) {
  return (v: number) => top + height - ((Math.min(Math.max(v, scale.min), scale.max) - scale.min) / (scale.max - scale.min)) * height
}

function Grid({ scale, y, left, right, label }: { scale: Scale; y: (v: number) => number; left: number; right: number; label: (v: number) => string }) {
  return (
    <g>
      {scale.ticks.map((t) => {
        const yy = Math.round(y(t)) + 0.5
        return (
          <g key={t}>
            <line x1={left} x2={right} y1={yy} y2={yy} stroke="var(--line)" strokeWidth={1} />
            <text x={left - 6} y={yy} dy="0.32em" textAnchor="end" {...AXIS}>
              {label(t)}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** A limit, target or average: dashed, in the secondary ink, named with its number. */
function RefLine({ y, left, right, text, anchor = 'start' }: { y: number; left: number; right: number; text: string; anchor?: 'start' | 'end' }) {
  return (
    <g>
      <line x1={left} x2={right} y1={y} y2={y} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" />
      <text x={anchor === 'start' ? left + 4 : right - 2} y={y - 5} textAnchor={anchor} fontSize={10} fontWeight={600} fill="var(--muted)" {...HALO}>
        {text}
      </text>
    </g>
  )
}

function Dot({ x, y, color, r = 4.5 }: { x: number; y: number; color: string; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill={color} stroke="var(--panel)" strokeWidth={2} />
}

function SlotHighlight({ x, width, top, height }: { x: number; width: number; top: number; height: number }) {
  return <rect x={x} y={top} width={width} height={height} rx={6} fill="var(--track)" />
}

// ---------------------------------------------------------------- 1. spending by month

function ByMonthCard({ data, fmt }: { data: SpendingByMonth; fmt: Fmt }) {
  const { c, money, monthName } = fmt
  const { months, current, average, byThisDay } = data
  const now = money(current.amount)
  const change = relativeChange(current.amount, byThisDay)
  const takeaway =
    byThisDay !== null && change !== null
      ? change < -0.03
        ? c.monthLess(now, pct(change), money(byThisDay))
        : change > 0.03
          ? c.monthMore(now, pct(change), money(byThisDay))
          : c.monthSame(now)
      : average !== null
        ? c.monthVsAvg(now, money(average))
        : c.monthFirst(now)

  const height = 190
  const top = 16
  const bottom = 34
  const scale = niceScale(0, Math.max(average ?? 0, ...months.map((m) => m.amount)))
  const tick = (v: number) => money(v, true)
  const left = axisWidth(scale, tick)
  const plotH = height - top - bottom
  const y = yOf(scale, top, plotH)
  // The value label sits on the bar's tip, unless the average line runs there: then above the line.
  const valueY = (v: number) => {
    const tip = y(v) - 6
    return average !== null && Math.abs(tip - y(average)) < 12 ? Math.min(tip, y(average) - 6) : tip
  }
  const geometry = (width: number) => {
    const slot = (width - left - 4) / months.length
    return { slot, bw: Math.min(24, slot * 0.56) }
  }

  return (
    <ChartCard
      title={c.byMonth}
      sub={average !== null ? c.byMonthSub : undefined}
      takeaway={takeaway}
      table={
        <DataTable
          label={c.showTable}
          head={[c.month, c.spent]}
          rows={[...months.map((m) => [`${monthName(m.month)}${m.partial ? ` (${c.soFar})` : ''}`, money(m.amount)]), ...(average !== null ? [[c.avg, money(average)]] : [])]}
        />
      }
    >
      <Plot
        label={c.byMonthAria(now, average !== null ? money(average) : null)}
        hint={c.hint}
        height={height}
        xs={(w) => months.map((_, i) => left + geometry(w).slot * (i + 0.5))}
        tip={(i) => ({
          title: `${monthName(months[i].month)}${months[i].partial ? ` · ${c.soFar}` : ''}`,
          rows: [{ label: c.spent, value: money(months[i].amount), color: 'var(--brand)' }, ...(average !== null ? [{ label: c.avg, value: money(average), color: 'var(--muted)' }] : [])],
        })}
      >
        {(width, active) => {
          const { slot, bw } = geometry(width)
          return (
            <>
              <Grid scale={scale} y={y} left={left} right={width} label={tick} />
              {active !== null && <SlotHighlight x={left + slot * active + 2} width={slot - 4} top={top - 6} height={plotH + 6} />}
              {months.map((m, i) => {
                const cx = left + slot * (i + 0.5)
                const h = y(0) - y(m.amount)
                return (
                  <g key={m.month}>
                    <path d={barPath(cx - bw / 2, y(m.amount), bw, h)} fill="var(--brand)" opacity={m.partial ? 0.55 : 1} />
                    <text x={cx} y={height - bottom + 16} textAnchor="middle" {...AXIS}>
                      {monthName(m.month)}
                    </text>
                    {m.partial && (
                      <text x={cx} y={height - bottom + 28} textAnchor="middle" {...AXIS} fontStyle="italic">
                        {c.soFar}
                      </text>
                    )}
                    {m.partial && m.amount > 0 && (
                      <text x={cx} y={valueY(m.amount)} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--ink)" {...HALO}>
                        {money(m.amount, true)}
                      </text>
                    )}
                  </g>
                )
              })}
              {average !== null && <RefLine y={Math.round(y(average)) + 0.5} left={left} right={width} text={`${c.avg} ${money(average, true)}`} />}
            </>
          )
        }}
      </Plot>
    </ChartCard>
  )
}

// ---------------------------------------------------------------- 2. the last 30 days

function Last30Card({ data, allowance, today, fmt }: { data: RecentDays; allowance: number; today: string; fmt: Fmt }) {
  const { c, money, shortDay, longDay } = fmt
  const { days, overDays, total, cap } = data
  const height = 180
  const top = 18
  const bottom = 22
  const scale = niceScale(0, cap)
  const tick = (v: number) => money(v, true)
  const left = axisWidth(scale, tick)
  const plotH = height - top - bottom
  const y = yOf(scale, top, plotH)
  const slotOf = (width: number) => (width - left - 2) / days.length

  return (
    <ChartCard
      title={c.last30}
      sub={c.last30Sub}
      legend={
        <>
          <Key color="var(--brand)" label={c.within} />
          <Key color="var(--bad)" label={c.over} />
        </>
      }
      takeaway={overDays === 0 ? c.overNone : c.overSome(overDays)}
      table={<DataTable label={c.showTable} head={[c.day, c.spent]} rows={[...days].reverse().map((d) => [longDay(d.day), `${money(d.amount)}${d.over ? ' ▲' : ''}`])} />}
    >
      <Plot
        label={c.last30Aria(money(total), money(allowance), overDays)}
        hint={c.hint}
        height={height}
        xs={(w) => days.map((_, i) => left + slotOf(w) * (i + 0.5))}
        tip={(i) => ({
          title: days[i].day === today ? c.today : longDay(days[i].day),
          rows: [
            { label: c.spent, value: money(days[i].amount), color: days[i].over ? 'var(--bad)' : 'var(--brand)' },
            { label: c.allowance, value: money(allowance), color: 'var(--muted)' },
          ],
        })}
      >
        {(width, active) => {
          const slot = slotOf(width)
          const bw = Math.max(2, Math.min(24, slot - 2))
          return (
            <>
              <Grid scale={scale} y={y} left={left} right={width} label={tick} />
              {active !== null && <SlotHighlight x={left + slot * active} width={slot} top={top - 4} height={plotH + 4} />}
              {days.map((d, i) => {
                const cx = left + slot * (i + 0.5)
                const clipped = d.amount > scale.max
                const h = y(0) - y(d.amount)
                return (
                  <g key={d.day}>
                    <path d={barPath(cx - bw / 2, y(d.amount), bw, h, Math.min(4, bw / 2))} fill={d.over ? 'var(--bad)' : 'var(--brand)'} />
                    {clipped && (
                      <>
                        {/* A cut through the bar: it goes on past the top of the axis. */}
                        <line x1={cx - bw / 2 - 1} x2={cx + bw / 2 + 1} y1={top + 7} y2={top + 4} stroke="var(--panel)" strokeWidth={2} />
                        <text x={Math.min(Math.max(cx, left + 16), width - 16)} y={top - 5} textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--ink)" {...HALO}>
                          {money(d.amount, true)}
                        </text>
                      </>
                    )}
                  </g>
                )
              })}
              <RefLine y={Math.round(y(allowance)) + 0.5} left={left} right={width} text={`${c.allowance} ${money(allowance, true)}`} />
              <text x={left} y={height - 6} {...AXIS}>
                {shortDay(days[0].day)}
              </text>
              <text x={left + slot * 15} y={height - 6} textAnchor="middle" {...AXIS}>
                {shortDay(days[15].day)}
              </text>
              <text x={width} y={height - 6} textAnchor="end" {...AXIS}>
                {c.today}
              </text>
            </>
          )
        }}
      </Plot>
    </ChartCard>
  )
}

// ---------------------------------------------------------------- 3. where it goes

function WhereCard({ rows, total, month, fmt }: { rows: CategoryShare[]; total: number; month: string; fmt: Fmt }) {
  const { c, lang, money } = fmt
  const name = (r: CategoryShare) => (lang === 'es' ? CATEGORY_META[r.category].es : CATEGORY_META[r.category].en)
  const monthLong = formatDay(monthStart(month), lang, { month: 'long' })
  const top = rows[0]
  const max = top?.amount ?? 0
  return (
    <ChartCard title={c.where} sub={c.whereSub(monthLong.charAt(0).toUpperCase() + monthLong.slice(1))} takeaway={top ? c.whereTake(name(top), pct(top.share)) : undefined}>
      {top ? (
        <ul aria-label={c.whereAria(name(top), money(top.amount), pct(top.share), money(total))} className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.category} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg text-xs" style={{ background: `${CATEGORY_META[r.category].color}22` }} aria-hidden>
                  {CATEGORY_META[r.category].emoji}
                </span>
                <span className="truncate">{name(r)}</span>
              </span>
              <span className="h-3 rounded-full bg-fill/[0.04]">
                <span className="block h-full rounded-r-[4px] bg-brand" style={{ width: `${Math.max(2, (r.amount / max) * 100)}%` }} />
              </span>
              <span className="flex items-baseline justify-end gap-2 tabular-nums">
                <b className="font-semibold">{money(r.amount)}</b>
                <span className="w-9 text-right text-xs text-muted">{pct(r.share)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{c.whereEmpty}</p>
      )}
    </ChartCard>
  )
}

// ---------------------------------------------------------------- 4. income vs. spending

function FlowsCard({ flows, filtered, fmt }: { flows: MonthFlow[]; filtered: boolean; fmt: Fmt }) {
  const { c, money, monthName } = fmt
  const anything = flows.some((f) => f.income > 0 || f.spending > 0)
  // The story is the last complete month; this month only while it is the only one.
  const story = [...flows].reverse().find((f) => !f.partial && (f.income > 0 || f.spending > 0)) ?? flows[flows.length - 1]
  const storyName = formatDay(monthStart(story.month), fmt.lang, { month: 'long' })
  const takeaway = !anything
    ? c.noFlows
    : story.net >= 0
      ? story.income > 0
        ? c.keptTake(storyName, money(story.net), money(story.income), pct(story.net / story.income))
        : undefined
      : c.overTake(storyName, money(-story.net))

  const height = 190
  const top = 12
  const bottom = 34
  const scale = niceScale(0, Math.max(...flows.map((f) => Math.max(f.income, f.spending))))
  const tick = (v: number) => money(v, true)
  const left = axisWidth(scale, tick)
  const plotH = height - top - bottom
  const y = yOf(scale, top, plotH)
  const slotOf = (width: number) => (width - left - 4) / flows.length

  return (
    <ChartCard
      title={c.incomeVs}
      sub={filtered ? c.incomeVsSubFiltered : c.incomeVsSub}
      legend={
        <>
          <Key color="var(--brand)" label={c.income} />
          <Key color="var(--gold)" label={c.spending} />
        </>
      }
      takeaway={takeaway}
      table={
        <DataTable
          label={c.showTable}
          head={[c.month, c.income, c.spending, c.kept]}
          rows={flows.map((f) => [`${monthName(f.month)}${f.partial ? ` (${c.soFar})` : ''}`, money(f.income), money(f.spending), money(f.net)])}
        />
      }
    >
      {anything ? (
        <Plot
          label={c.incomeAria(monthName(story.month), money(story.income), money(story.spending))}
          hint={c.hint}
          height={height}
          xs={(w) => flows.map((_, i) => left + slotOf(w) * (i + 0.5))}
          tip={(i) => ({
            title: `${monthName(flows[i].month)}${flows[i].partial ? ` · ${c.soFar}` : ''}`,
            rows: [
              { label: c.income, value: money(flows[i].income), color: 'var(--brand)' },
              { label: c.spending, value: money(flows[i].spending), color: 'var(--gold)' },
              { label: c.kept, value: money(flows[i].net) },
            ],
          })}
        >
          {(width, active) => {
            const slot = slotOf(width)
            const bw = Math.min(16, (slot - 10) / 2)
            return (
              <>
                <Grid scale={scale} y={y} left={left} right={width} label={tick} />
                {active !== null && <SlotHighlight x={left + slot * active + 2} width={slot - 4} top={top - 4} height={plotH + 4} />}
                {flows.map((f, i) => {
                  const cx = left + slot * (i + 0.5)
                  const fade = f.partial ? 0.55 : 1
                  return (
                    <g key={f.month}>
                      {/* Income always left, spending right, a 2px gap between: position backs up color. */}
                      <path d={barPath(cx - bw - 1, y(f.income), bw, y(0) - y(f.income))} fill="var(--brand)" opacity={fade} />
                      <path d={barPath(cx + 1, y(f.spending), bw, y(0) - y(f.spending))} fill="var(--gold)" opacity={fade} />
                      <text x={cx} y={height - bottom + 16} textAnchor="middle" {...AXIS}>
                        {monthName(f.month)}
                      </text>
                      {f.partial && (
                        <text x={cx} y={height - bottom + 28} textAnchor="middle" {...AXIS} fontStyle="italic">
                          {c.soFar}
                        </text>
                      )}
                    </g>
                  )
                })}
              </>
            )
          }}
        </Plot>
      ) : null}
    </ChartCard>
  )
}

// ---------------------------------------------------------------- 5. projection to the goal

type RoadItem = { day: string; saved?: number; expected?: number; low?: number; high?: number }

function RoadCard({ road, today, fmt }: { road: Projection; today: string; fmt: Fmt }) {
  const { c, money, longDay } = fmt
  const monthYear = (iso: string) => formatDay(iso, fmt.lang, { month: 'short', year: 'numeric' })
  const saved = money(road.saved)
  const target = money(road.target)

  if (road.actual.length === 0) {
    return (
      <ChartCard title={c.road} level="h2" sub={c.roadSub(target)}>
        <p className="text-sm text-muted">{c.notStarted}</p>
      </ChartCard>
    )
  }

  let label: string
  let takeaway: ReactNode
  if (road.kind === 'eta') {
    label = c.roadAria(saved, target, longDay(road.arrival), monthYear(road.early), monthYear(road.late))
    takeaway = (
      <>
        {c.roadTake(longDay(road.arrival), money(road.rate))}{' '}
        <span className="text-muted">{road.sample < SETTLED_DAYS ? c.roadEarly(SETTLED_DAYS - road.sample) : c.roadBand(monthYear(road.early), monthYear(road.late))}</span>
      </>
    )
  } else if (road.kind === 'reached') {
    label = c.reachedAria(saved, target)
    takeaway = c.reachedTake
  } else {
    label = c.notYetAria(saved, target)
    takeaway = c.notYetTake(money(road.rate))
  }

  // Hover stops: the actual line, thinned to about 40 stops, then about 24 along the projection.
  const items: RoadItem[] = []
  const stride = Math.max(1, Math.ceil(road.actual.length / 40))
  road.actual.forEach((p, i) => {
    if (i % stride === 0 || i === road.actual.length - 1) items.push({ day: p.day, saved: p.value })
  })
  if (road.kind === 'eta') {
    const ahead = daysBetween(today, road.end)
    for (let k = 1; k <= 24; k++) {
      const day = addDays(today, Math.round((ahead * k) / 24))
      items.push({ day, expected: valueAt(road.expected, day), low: valueAt(road.slow, day), high: valueAt(road.fast, day) })
    }
  }

  const height = 220
  const top = 14
  const bottom = 24
  const scale = niceScale(0, Math.max(road.target, ...road.actual.map((p) => p.value)))
  const tick = (v: number) => money(v, true)
  const left = axisWidth(scale, tick)
  const plotH = height - top - bottom
  const y = yOf(scale, top, plotH)
  const span = Math.max(1, daysBetween(road.start, road.end))
  const xOf = (width: number) => (day: string) => left + (daysBetween(road.start, day) / span) * (width - left - 6)
  const path = (pts: Point[], x: (d: string) => number) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join('')

  return (
    <ChartCard
      title={c.road}
      level="h2"
      sub={c.roadSub(target)}
      legend={
        road.kind === 'eta' ? (
          <>
            <Key color="var(--brand)" label={c.saved} kind="line" />
            <Key color="var(--brand)" label={c.expected} kind="dash" />
            <Key color="var(--brand)" label={c.range} opacity={0.18} />
          </>
        ) : undefined
      }
      takeaway={takeaway}
      table={
        <DataTable
          label={c.showTable}
          head={[c.date, c.saved]}
          rows={[
            [longDay(road.start), money(road.actual[0].value)],
            [`${longDay(today)} (${c.today})`, saved],
            ...(road.kind === 'eta'
              ? [
                  [`${longDay(road.early)} (${c.range})`, target],
                  [`${longDay(road.arrival)} (${c.arrival})`, target],
                  [`${longDay(road.late)} (${c.range})`, target],
                ]
              : road.kind === 'reached' && road.reachedOn
                ? [[`${longDay(road.reachedOn)} (${c.goal})`, target]]
                : []),
          ]}
        />
      }
    >
      <Plot
        label={label}
        hint={c.hint}
        height={height}
        xs={(w) => items.map((it) => xOf(w)(it.day))}
        tip={(i) => {
          const it = items[i]
          if (it.saved !== undefined) return { title: it.day === today ? c.today : longDay(it.day), rows: [{ label: c.saved, value: money(it.saved), color: 'var(--brand)' }] }
          return {
            title: longDay(it.day),
            rows: [
              { label: c.expected, value: money(it.expected ?? 0), color: 'var(--brand)' },
              { label: c.range, value: `${money(it.low ?? 0, true)} – ${money(it.high ?? 0, true)}` },
            ],
          }
        }}
      >
        {(width, active) => {
          const x = xOf(width)
          const base = y(0)
          const actualPath = path(road.actual, x)
          const first = road.actual[0]
          const last = road.actual[road.actual.length - 1]
          const area = `${actualPath}L${x(last.day).toFixed(1)},${base}L${x(first.day).toFixed(1)},${base}Z`
          const it = active !== null ? items[active] : null
          const ticks: { x: number; text: string; anchor: 'start' | 'middle' | 'end' }[] = [{ x: left, text: monthYear(road.start), anchor: 'start' }]
          if (road.kind === 'eta') {
            const ax = x(road.arrival)
            ticks.push({ x: Math.min(ax, width - 30), text: monthYear(road.arrival), anchor: ax > width - 60 ? 'end' : 'middle' })
            if (width - ax > 90) ticks.push({ x: width, text: monthYear(road.end), anchor: 'end' })
          } else if (x(today) - left > 90) {
            ticks.push({ x: width, text: c.today, anchor: 'end' })
          }
          return (
            <>
              <Grid scale={scale} y={y} left={left} right={width} label={tick} />
              {road.kind === 'eta' && (
                <>
                  <path d={`${path(road.band, x)}Z`} fill="var(--brand)" opacity={0.12} />
                  <path d={path(road.expected, x)} fill="none" stroke="var(--brand)" strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" />
                  <line x1={x(road.arrival)} x2={x(road.arrival)} y1={y(road.target)} y2={base} stroke="var(--line)" strokeWidth={1} />
                </>
              )}
              <path d={area} fill="var(--brand)" opacity={0.1} />
              <path d={actualPath} fill="none" stroke="var(--brand)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              <RefLine y={Math.round(y(road.target)) + 0.5} left={left} right={width} text={`${c.goal} ${money(road.target, true)}`} />
              {it && (
                <line x1={x(it.day)} x2={x(it.day)} y1={top} y2={base} stroke="var(--muted)" strokeWidth={1} opacity={0.6} />
              )}
              {it && <Dot x={x(it.day)} y={y(it.saved ?? it.expected ?? 0)} color="var(--brand)" r={4} />}
              <Dot x={x(last.day)} y={y(last.value)} color="var(--brand)" />
              {road.kind === 'eta' && <Dot x={x(road.arrival)} y={y(road.target)} color="var(--gold)" />}
              {road.kind === 'reached' && road.reachedOn && <Dot x={x(road.reachedOn)} y={y(road.target)} color="var(--gold)" />}
              {ticks.map((t) => (
                <text key={`${t.text}${t.anchor}`} x={t.x} y={height - 6} textAnchor={t.anchor} {...AXIS} fontWeight={t.anchor === 'middle' ? 700 : undefined}>
                  {t.text}
                </text>
              ))}
            </>
          )
        }}
      </Plot>
    </ChartCard>
  )
}

// ---------------------------------------------------------------- 6. net worth over time

function WealthCard({ points, today, fmt }: { points: Point[]; today: string; fmt: Fmt }) {
  const { c, money, monthName, longDay } = fmt
  if (points.length === 0) {
    return (
      <ChartCard title={c.wealth} level="h2">
        <p className="text-sm text-muted">{c.noAccounts}</p>
      </ChartCard>
    )
  }
  const first = points[0]
  const last = points[points.length - 1]
  const delta = last.value - first.value
  const change = Math.round(delta) === 0 ? c.same : delta > 0 ? c.up(money(delta)) : c.down(money(-delta))
  const since = longDay(first.day)
  const nameOf = (p: Point) => (p.day === today ? c.today : monthName(monthKey(p.day)))

  const height = 190
  const top = 22
  const bottom = 22
  const values = points.map((p) => p.value)
  const scale = niceScale(Math.min(...values), Math.max(...values))
  const tick = (v: number) => money(v, true)
  const left = axisWidth(scale, tick)
  const plotH = height - top - bottom
  const y = yOf(scale, top, plotH)
  const span = Math.max(1, daysBetween(first.day, last.day))
  const xOf = (width: number) => (day: string) => left + 12 + (daysBetween(first.day, day) / span) * (width - left - 28)

  return (
    <Card>
      <h2 className="font-semibold">
        {c.wealth}
      </h2>
      <p className="mt-0.5 text-xs text-muted">{c.wealthSub}</p>
      <div className="mt-3">
        <Plot
          label={c.wealthAria(money(last.value), change, since)}
          hint={c.hint}
          height={height}
          xs={(w) => points.map((p) => xOf(w)(p.day))}
          tip={(i) => ({ title: points[i].day === today ? c.today : longDay(points[i].day), rows: [{ label: c.netWorth, value: money(points[i].value), color: 'var(--brand)' }] })}
        >
          {(width, active) => {
            const x = xOf(width)
            // Labels from the right, so «Today» always shows and a crowded month-end yields.
            const shown = new Set<number>()
            let lastX = Infinity
            for (let i = points.length - 1; i >= 0; i--) {
              const px = x(points[i].day)
              if (lastX - px >= 40) {
                shown.add(i)
                lastX = px
              }
            }
            return (
              <>
                <Grid scale={scale} y={y} left={left} right={width} label={tick} />
                {scale.min < 0 && scale.max > 0 && <line x1={left} x2={width} y1={y(0)} y2={y(0)} stroke="var(--muted)" strokeWidth={1} />}
                {active !== null && <line x1={x(points[active].day)} x2={x(points[active].day)} y1={top} y2={y(scale.min)} stroke="var(--muted)" strokeWidth={1} opacity={0.6} />}
                <path
                  d={points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join('')}
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {points.map((p, i) => (
                  <Dot key={p.day} x={x(p.day)} y={y(p.value)} color="var(--brand)" r={active === i ? 5.5 : 4} />
                ))}
                <text x={Math.min(x(last.day), width - 2)} y={y(last.value) - 10} textAnchor="end" fontSize={11} fontWeight={700} fill="var(--ink)" {...HALO}>
                  {money(last.value, true)}
                </text>
                {points.map((p, i) =>
                  shown.has(i) ? (
                    <text key={p.day} x={x(p.day)} y={height - 6} textAnchor={i === points.length - 1 ? 'end' : 'middle'} {...AXIS}>
                      {nameOf(p)}
                    </text>
                  ) : null,
                )}
              </>
            )
          }}
        </Plot>
      </div>
      <p className="mt-3 text-sm text-ink/85">{c.wealthTake(change, since, money(last.value))}</p>
      <DataTable label={c.showTable} head={[c.date, c.netWorth]} rows={points.map((p) => [p.day === today ? `${longDay(p.day)} (${c.today})` : longDay(p.day), money(p.value)])} />
    </Card>
  )
}
