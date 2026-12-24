'use client'
// Startup mode: the runway ring and the vital signs (Today), the cap table with a dilution
// simulator, and the editor of what a founder tracks besides money (Goal tab). Every number comes
// from `src/lib/startup.ts`; these screens only lay it out.
import { motion, useReducedMotion } from 'motion/react'
import { AlertTriangle, Calculator, ChartPie, Check, Gauge, Info, Plus, Rocket, Trash2, TrendingDown, TrendingUp } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'

import { CATEGORY_META } from '@/lib/categories'
import { formatDay, type Lang } from '@/lib/i18n'
import { formatMoney, parseAmounts } from '@/lib/money'
import { capTable, dilute } from '@/lib/startup'
import type { CapTableRow, Currency, StartupProfile } from '@/lib/types'

import { useCloser } from './closer-context'
import { Counter } from './motion-ui'
import { Button, Card, focusRing, Pill, Ring } from './ui'

type Kind = CapTableRow['kind']
const KINDS: Kind[] = ['founder', 'investor', 'pool', 'other']

const COPY = {
  en: {
    runway: 'Runway',
    monthsOfRunway: 'months of runway',
    goal: 'goal',
    months: 'months',
    mo: 'mo',
    perMonth: '/mo',
    defaultAlive: 'Default alive',
    defaultAliveHelp: 'revenue covers the burn',
    profitable: 'Profitable',
    netBurnPill: 'net burn',
    vitals: 'Vital signs',
    cash: 'Cash',
    burn30: 'Burn (30 days)',
    revenue30: 'Revenue (30 days)',
    mrr: 'MRR',
    netBurn: 'Net burn',
    netProfit: 'Net profit',
    zeroCash: 'Cash runs out',
    unitEconomics: 'Unit economics',
    cac: 'CAC',
    arpu: 'ARPU',
    ltv: 'LTV',
    ltvCac: 'LTV:CAC',
    payback: 'Payback',
    ltvCacGood: 'healthy (3× or more)',
    ltvCacLow: 'aim for 3× or more',
    unitHintMissing: 'Add customers, new customers in the last 30 days and monthly churn in the Goal tab to see these.',
    unitHintPartial: 'Some of these need customers, new customers or churn (Goal tab) and marketing spend in the last 30 days.',
    whereBurn: 'Where the burn goes',
    ofBurn: 'of burn',
    noBurn: 'No spending logged in the last 30 days.',
    equity: 'Cap table',
    equityEmpty: 'No cap table yet. Add who owns the company in the Goal tab.',
    kinds: { founder: 'Founder', investor: 'Investor', pool: 'Option pool', other: 'Other' } as Record<Kind, string>,
    kindsPlural: { founder: 'Founders', investor: 'Investors', pool: 'Pool', other: 'Other' } as Record<Kind, string>,
    unallocated: 'Unallocated',
    invalidTable: 'Invalid: the cap table adds up to more than 100%',
    simulate: 'Simulate a round',
    simulateHelp: 'Try a raise and see what everyone owns after it. Nothing is saved.',
    raise: 'Raise',
    preMoney: 'Pre-money valuation',
    postMoney: 'Post-money',
    newInvestor: 'New investor',
    newInvestorShare: 'New investor gets',
    simHint: 'Enter a raise and a pre-money valuation above zero.',
    before: 'Before',
    after: 'After',
    ownershipAfter: 'Ownership after the round',
    settings: 'Startup profile',
    settingsHelp: 'These feed CAC, ARPU, LTV and payback. Monthly income above is your MRR.',
    customers: 'Paying customers',
    newCustomers: 'New customers (last 30 days)',
    churn: 'Monthly churn (%)',
    capTableEditor: 'Cap table',
    holder: 'Holder',
    holderPlaceholder: 'Name',
    kind: 'Kind',
    pct: 'Ownership (%)',
    remove: 'Remove',
    addHolder: 'Add holder',
    total: 'Total',
    left: 'left',
    over: 'over',
    save: 'Save startup profile',
    saved: 'Saved',
    cannotSave: 'Cannot save yet:',
    errCustomers: 'paying customers must be a whole number, 0 or more',
    errNewCustomers: 'new customers must be a whole number, 0 or more',
    errChurn: 'churn must be between 0 and 100%',
    errHolder: (n: number) => `row ${n} needs a holder name`,
    errPct: (n: number) => `row ${n} needs a share between 0 and 100%`,
    errTotal: 'the cap table adds up to more than 100%',
    row: 'row',
  },
  es: {
    runway: 'Runway',
    monthsOfRunway: 'meses de runway',
    goal: 'meta',
    months: 'meses',
    mo: 'meses',
    perMonth: '/mes',
    defaultAlive: 'Autosostenible',
    defaultAliveHelp: 'los ingresos cubren el gasto',
    profitable: 'Rentable',
    netBurnPill: 'de burn neto',
    vitals: 'Signos vitales',
    cash: 'Caja',
    burn30: 'Burn (30 días)',
    revenue30: 'Ingresos (30 días)',
    mrr: 'MRR',
    netBurn: 'Burn neto',
    netProfit: 'Ganancia neta',
    zeroCash: 'Se acaba la caja',
    unitEconomics: 'Economía unitaria',
    cac: 'CAC',
    arpu: 'ARPU',
    ltv: 'LTV',
    ltvCac: 'LTV:CAC',
    payback: 'Recuperación',
    ltvCacGood: 'sano (3× o más)',
    ltvCacLow: 'apunta a 3× o más',
    unitHintMissing: 'Agrega clientes, clientes nuevos de los últimos 30 días y churn mensual en la pestaña Meta para verlos.',
    unitHintPartial: 'Algunos necesitan clientes, clientes nuevos o churn (pestaña Meta) y gasto en marketing de los últimos 30 días.',
    whereBurn: 'A dónde se va el dinero',
    ofBurn: 'del burn',
    noBurn: 'No hay gastos registrados en los últimos 30 días.',
    equity: 'Cap table',
    equityEmpty: 'Todavía no hay cap table. Agrega quién es dueño de la empresa en la pestaña Meta.',
    kinds: { founder: 'Fundador', investor: 'Inversionista', pool: 'Pool de opciones', other: 'Otro' } as Record<Kind, string>,
    kindsPlural: { founder: 'Fundadores', investor: 'Inversionistas', pool: 'Pool', other: 'Otros' } as Record<Kind, string>,
    unallocated: 'Sin asignar',
    invalidTable: 'Inválida: la cap table suma más de 100%',
    simulate: 'Simula una ronda',
    simulateHelp: 'Prueba una ronda y mira con cuánto queda cada uno. No se guarda nada.',
    raise: 'Monto a levantar',
    preMoney: 'Valoración pre-money',
    postMoney: 'Post-money',
    newInvestor: 'Nuevo inversionista',
    newInvestorShare: 'El nuevo inversionista recibe',
    simHint: 'Escribe un monto y una valoración pre-money mayores que cero.',
    before: 'Antes',
    after: 'Después',
    ownershipAfter: 'Participación después de la ronda',
    settings: 'Perfil de la startup',
    settingsHelp: 'Con esto se calculan CAC, ARPU, LTV y recuperación. El ingreso mensual de arriba es tu MRR.',
    customers: 'Clientes que pagan',
    newCustomers: 'Clientes nuevos (últimos 30 días)',
    churn: 'Churn mensual (%)',
    capTableEditor: 'Cap table',
    holder: 'Titular',
    holderPlaceholder: 'Nombre',
    kind: 'Tipo',
    pct: 'Participación (%)',
    remove: 'Quitar',
    addHolder: 'Agregar titular',
    total: 'Total',
    left: 'libre',
    over: 'de más',
    save: 'Guardar perfil',
    saved: 'Guardado',
    cannotSave: 'Aún no se puede guardar:',
    errCustomers: 'los clientes deben ser un número entero, 0 o más',
    errNewCustomers: 'los clientes nuevos deben ser un número entero, 0 o más',
    errChurn: 'el churn debe estar entre 0 y 100%',
    errHolder: (n: number) => `la fila ${n} necesita el nombre del titular`,
    errPct: (n: number) => `la fila ${n} necesita una participación entre 0 y 100%`,
    errTotal: 'la cap table suma más de 100%',
    row: 'fila',
  },
}

type Copy = (typeof COPY)['en']

const locale = (lang: Lang) => (lang === 'es' ? 'es-CO' : 'en-US')

/** «15.9» / «15,9»: one decimal, kept. */
const oneDecimal = (n: number, lang: Lang) => new Intl.NumberFormat(locale(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)

/** «38%», «12.5%»: at most one decimal. */
const pctText = (n: number, lang: Lang) => `${new Intl.NumberFormat(locale(lang), { maximumFractionDigits: 1 }).format(n)}%`

/** Full amounts, compact past a million so a tile never overflows on a phone. */
const tileMoney = (n: number, currency: Currency, lang: Lang) => formatMoney(n, currency, lang, Math.abs(n) >= 1_000_000)

/** A count or a percentage typed by hand: «18», «3,5», «3.5». Empty is NaN. */
function parseNum(s: string): number {
  const t = s.trim().replace(',', '.')
  return t === '' ? NaN : Number(t)
}

/** Money typed by hand: «750000», «750,000», «$ 750.000», «1.5M», «2 millones». Empty is null. */
function parseMoney(s: string): number | null {
  const t = s.trim()
  if (!t) return null
  if (t.includes('-')) return NaN
  if (/^0+(?:[.,]0+)?$/.test(t)) return 0
  const found = parseAmounts(t)
  return found.length === 1 ? found[0].value : NaN
}

/** Two significant digits: a round number to start the simulator with. */
function nice(n: number): number {
  if (n <= 0) return 0
  const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1)
  return Math.round(n / p) * p
}

const field = `w-full rounded-xl border border-fill/10 bg-fill/5 px-3 py-2 text-sm outline-none focus:border-brand ${focusRing}`
const tile = 'rounded-2xl bg-fill/5 p-3'

// ───────────────────────────────────────────────────────────────── Today ──

/** The top of the Today tab in startup mode: the runway ring, the vital signs, unit economics and
 * where the burn goes. Renders nothing outside startup mode. */
export function StartupToday() {
  const { lang, goal, derived } = useCloser()
  const reduce = useReducedMotion()
  if (!goal || !derived?.startup) return null
  const s = derived.startup
  const c = COPY[lang]
  const m = (n: number) => tileMoney(n, goal.currency, lang)
  const alive = s.runwayMonths === null
  const profitable = s.netBurn <= 0
  const months = s.runwayMonths ?? 0
  const ringLabel = alive
    ? `${c.defaultAlive}: ${c.defaultAliveHelp}. ${c.goal}: ${goal.target} ${c.months}.`
    : `${oneDecimal(months, lang)} ${c.monthsOfRunway}, ${c.goal} ${goal.target}. ${c.netBurn}: ${m(s.netBurn)}${c.perMonth}.`

  const shortRunway = !alive && months < 6
  const kpis: { label: string; value: string; tone?: string }[] = [
    { label: c.cash, value: m(s.cash) },
    { label: c.burn30, value: m(s.burn) },
    { label: c.revenue30, value: m(s.revenue) },
    { label: c.mrr, value: m(s.mrr) },
    profitable
      ? { label: c.netProfit, value: `+${m(-s.netBurn)}`, tone: 'text-emerald-300' }
      : { label: c.netBurn, value: m(s.netBurn) },
    {
      label: c.zeroCash,
      value: s.zeroCashDate ? formatDay(s.zeroCashDate, lang, { day: 'numeric', month: 'short', year: 'numeric' }) : '—',
      tone: shortRunway ? 'text-rose-300' : undefined,
    },
  ]

  const unitMissing = !goal.startup
  const anyNull = [s.cac, s.arpu, s.ltv, s.ltvToCac, s.paybackMonths].some((v) => v === null)
  const ltvGood = s.ltvToCac !== null && s.ltvToCac >= 3
  const unit: { label: string; value: string; tone?: string; note?: string }[] = [
    { label: c.cac, value: s.cac === null ? '—' : m(s.cac) },
    { label: c.arpu, value: s.arpu === null ? '—' : `${m(s.arpu)}${c.perMonth}` },
    { label: c.ltv, value: s.ltv === null ? '—' : m(s.ltv) },
    {
      label: c.ltvCac,
      value: s.ltvToCac === null ? '—' : `${oneDecimal(s.ltvToCac, lang)}×`,
      tone: s.ltvToCac === null ? undefined : ltvGood ? 'text-emerald-300' : 'text-amber-200',
      note: s.ltvToCac === null ? undefined : ltvGood ? c.ltvCacGood : c.ltvCacLow,
    },
    { label: c.payback, value: s.paybackMonths === null ? '—' : `${oneDecimal(s.paybackMonths, lang)} ${c.mo}` },
  ]

  const top = s.burnByCategory.slice(0, 5)

  return (
    <div className="space-y-4">
      <Card className="relative overflow-hidden pt-6" label={c.runway}>
        <div className="mb-1 flex items-center justify-between gap-3 text-xs text-muted">
          <h2 className="flex items-center gap-1.5 font-semibold text-ink/80">
            <Rocket size={14} className="text-brand-2" aria-hidden /> {c.runway}
          </h2>
          <span className="truncate font-semibold text-ink/80">{goal.title}</span>
        </div>
        <Ring ratio={derived.runwayRatio ?? 0} size={248} label={ringLabel}>
          {alive ? (
            <>
              <div className="px-6 text-3xl font-black tracking-tight text-gradient">{c.defaultAlive}</div>
              <div className="mt-1 px-8 text-xs text-muted">{c.defaultAliveHelp}</div>
            </>
          ) : (
            <>
              <Counter value={months} format={(n) => oneDecimal(n, lang)} className="text-5xl font-black tracking-tight" />
              <div className="text-sm text-muted">{c.monthsOfRunway}</div>
            </>
          )}
          <div className="mt-1 text-xs text-muted">
            {c.goal}: <span className="font-semibold text-ink tabular-nums">{goal.target}</span>
          </div>
        </Ring>
        <div className="mt-2 flex justify-center">
          {profitable ? (
            <Pill tone="good">
              <TrendingUp size={13} aria-hidden /> {c.profitable} · +{m(-s.netBurn)}
              {c.perMonth}
            </Pill>
          ) : (
            <Pill tone={(derived.runwayRatio ?? 0) >= 1 ? 'good' : shortRunway ? 'bad' : 'gold'}>
              <TrendingDown size={13} aria-hidden /> {m(s.netBurn)}
              {c.perMonth} {c.netBurnPill}
            </Pill>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 font-semibold">
          <Gauge size={18} className="text-brand-2" aria-hidden /> {c.vitals}
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          {kpis.map((k) => (
            <div key={k.label} className={tile}>
              <dt className="text-xs text-muted">{k.label}</dt>
              <dd className={`mt-0.5 text-lg font-bold tabular-nums ${k.tone ?? ''}`}>{k.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 font-semibold">
          <Calculator size={18} className="text-gold" aria-hidden /> {c.unitEconomics}
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          {unit.map((u) => (
            <div key={u.label} className={tile}>
              <dt className="text-xs text-muted">{u.label}</dt>
              <dd className={`mt-0.5 text-lg font-bold tabular-nums ${u.tone ?? ''}`}>{u.value}</dd>
              {u.note && <dd className={`text-[11px] ${u.tone ?? 'text-muted'}`}>{u.note}</dd>}
            </div>
          ))}
        </dl>
        {(unitMissing || anyNull) && (
          <p className="mt-3 flex items-start gap-2 text-xs text-muted">
            <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
            {unitMissing ? c.unitHintMissing : c.unitHintPartial}
          </p>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">{c.whereBurn}</h2>
        {top.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{c.noBurn}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {top.map((b) => {
              const meta = CATEGORY_META[b.category]
              const name = meta[lang]
              const share = pctText(b.share * 100, lang)
              return (
                <li key={b.category}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">
                      <span aria-hidden>{meta.emoji}</span> {name}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      <b>{m(b.amount)}</b> <span className="text-xs text-muted">{share}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-fill/8" role="img" aria-label={`${name}: ${m(b.amount)}, ${share} ${c.ofBurn}`}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: 'linear-gradient(90deg, var(--ring-c), var(--ring-a))' }}
                      initial={reduce ? false : { width: 0 }}
                      animate={{ width: `${Math.max(1, b.share * 100)}%` }}
                      transition={{ duration: reduce ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}

// ──────────────────────────────────────────────────────────────── Equity ──

const KIND_ORDER: Record<Kind, number> = { founder: 0, investor: 1, pool: 2, other: 3 }
// Founders in shades of the brand, investors in shades of gold, the pool and others muted.
const FOUNDER_SHADES = ['var(--ring-b)', 'var(--ring-a)', 'var(--ring-c)', 'var(--brand-2)']
const INVESTOR_SHADES = [100, 72, 52, 38].map((p) => `color-mix(in srgb, var(--gold) ${p}%, transparent)`)
const POOL_COLOR = 'rgb(var(--fill) / 0.28)'
const OTHER_COLOR = 'rgb(var(--fill) / 0.45)'

type Holding = { holder: string; kind: Kind; pct: number }

/** Founders, then investors, the pool and others; biggest first within each. */
const ordered = <T extends Holding>(rows: T[]) => [...rows].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.pct - a.pct)

/** A colour per holder, stable between the table today and after a simulated round. */
function colorsFor(rows: Holding[]): Map<string, string> {
  const count: Record<Kind, number> = { founder: 0, investor: 0, pool: 0, other: 0 }
  const map = new Map<string, string>()
  for (const r of ordered(rows)) {
    const i = count[r.kind]++
    const color =
      r.kind === 'founder' ? FOUNDER_SHADES[i % FOUNDER_SHADES.length] : r.kind === 'investor' ? INVESTOR_SHADES[i % INVESTOR_SHADES.length] : r.kind === 'pool' ? POOL_COLOR : OTHER_COLOR
    map.set(`${r.kind}:${r.holder}`, color)
  }
  return map
}

function StackedBar({ rows, colors, label, reduce }: { rows: Holding[]; colors: Map<string, string>; label: string; reduce: boolean }) {
  const total = rows.reduce((s, r) => s + r.pct, 0)
  const scale = Math.max(100, total)
  return (
    <div className="flex h-3.5 gap-px overflow-hidden rounded-full bg-fill/8" role="img" aria-label={label}>
      {ordered(rows).map((r, i) => (
        <motion.div
          key={`${r.kind}:${r.holder}:${i}`}
          className="h-full first:rounded-l-full"
          style={{ background: colors.get(`${r.kind}:${r.holder}`) }}
          initial={reduce ? false : { width: 0 }}
          animate={{ width: `${(r.pct / scale) * 100}%` }}
          transition={{ duration: reduce ? 0 : 0.8, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </div>
  )
}

/** Who owns the company, and what a new round would do to everyone. Saves nothing. */
export function EquityCard() {
  const { lang, goal, derived } = useCloser()
  const reduce = useReducedMotion() ?? false
  const ids = useId()
  const burn = derived?.startup?.burn ?? 0
  // A starting point for the simulator: about a year of gross burn, at 20 % dilution.
  const [raise, setRaise] = useState(() => (burn > 0 ? new Intl.NumberFormat(locale(lang)).format(nice(burn * 12)) : ''))
  const [pre, setPre] = useState(() => (burn > 0 ? new Intl.NumberFormat(locale(lang)).format(nice(burn * 12) * 4) : ''))

  const table = useMemo(() => capTable(goal?.startup?.capTable ?? []), [goal?.startup?.capTable])
  const holdings: Holding[] = useMemo(() => table.rows.map(({ holder, kind, pct }) => ({ holder, kind, pct })), [table])

  if (!goal) return null
  const c = COPY[lang]
  const m = (n: number) => tileMoney(n, goal.currency, lang)

  if (holdings.length === 0) {
    return (
      <Card>
        <h2 className="flex items-center gap-2 font-semibold">
          <ChartPie size={18} className="text-gold" aria-hidden /> {c.equity}
        </h2>
        <p className="mt-2 text-sm text-muted">{c.equityEmpty}</p>
      </Card>
    )
  }

  const total = holdings.reduce((s, r) => s + r.pct, 0)
  const raiseN = parseMoney(raise)
  const preN = parseMoney(pre)
  const simOk = raiseN !== null && preN !== null && Number.isFinite(raiseN) && Number.isFinite(preN) && raiseN > 0 && preN > 0
  const after: Holding[] = simOk ? dilute(holdings, raiseN, preN, c.newInvestor) : []
  const newRow = simOk ? after[after.length - 1] : null
  const colors = colorsFor(simOk ? after : holdings)
  const beforeOf = new Map(holdings.map((h) => [`${h.kind}:${h.holder}`, h.pct]))
  const describe = (rows: Holding[]) => ordered(rows).map((r) => `${r.holder} ${pctText(r.pct, lang)}`).join(', ')
  const groups = KINDS.map((k) => ({ k, v: table[k === 'founder' ? 'founders' : k === 'investor' ? 'investors' : k] })).filter((g) => g.v > 0)

  return (
    <Card>
      <h2 className="flex items-center gap-2 font-semibold">
        <ChartPie size={18} className="text-gold" aria-hidden /> {c.equity}
      </h2>
      <div className="mt-3">
        <StackedBar rows={holdings} colors={colors} reduce={reduce} label={`${c.equity}: ${describe(holdings)}${table.unallocated > 0 ? `, ${c.unallocated} ${pctText(table.unallocated, lang)}` : ''}`} />
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {groups.map((g) => (
          <span key={g.k}>
            {c.kindsPlural[g.k]} <b className="tabular-nums text-ink">{pctText(g.v, lang)}</b>
          </span>
        ))}
      </p>

      {!table.valid && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            {c.invalidTable} ({pctText(total, lang)}).
          </span>
        </p>
      )}

      <ul className="mt-3 divide-y divide-fill/5">
        {ordered(holdings).map((r, i) => (
          <li key={`${r.kind}:${r.holder}:${i}`} className="flex items-center gap-3 py-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors.get(`${r.kind}:${r.holder}`) }} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{r.holder}</span>
              <span className="text-xs text-muted">{c.kinds[r.kind]}</span>
            </span>
            <span className="text-sm font-semibold tabular-nums">{pctText(r.pct, lang)}</span>
          </li>
        ))}
        {table.unallocated > 0 && (
          <li className="flex items-center gap-3 py-2 text-muted">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-fill/25" aria-hidden />
            <span className="flex-1 text-sm">{c.unallocated}</span>
            <span className="text-sm font-semibold tabular-nums">{pctText(table.unallocated, lang)}</span>
          </li>
        )}
      </ul>

      <section aria-labelledby={`${ids}-sim`} className="mt-4 border-t border-fill/10 pt-4">
        <h3 id={`${ids}-sim`} className="flex items-center gap-2 text-sm font-semibold">
          <Calculator size={16} className="text-brand-2" aria-hidden /> {c.simulate}
        </h3>
        <p className="mt-1 text-xs text-muted">{c.simulateHelp}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-xs text-muted">
              {c.raise} ({goal.currency})
            </span>
            <input
              className={`${field} tabular-nums`}
              value={raise}
              onChange={(e) => setRaise(e.target.value)}
              inputMode="decimal"
              aria-invalid={raiseN !== null && !(Number.isFinite(raiseN) && raiseN > 0)}
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-muted">
              {c.preMoney} ({goal.currency})
            </span>
            <input
              className={`${field} tabular-nums`}
              value={pre}
              onChange={(e) => setPre(e.target.value)}
              inputMode="decimal"
              aria-invalid={preN !== null && !(Number.isFinite(preN) && preN > 0)}
            />
          </label>
        </div>

        <div className="mt-3" aria-live="polite">
          {!simOk || !newRow ? (
            <p className="text-sm text-muted">{c.simHint}</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-2">
                <div className={tile}>
                  <dt className="text-xs text-muted">{c.postMoney}</dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums">{m(preN + raiseN)}</dd>
                </div>
                <div className={tile}>
                  <dt className="text-xs text-muted">{c.newInvestorShare}</dt>
                  <dd className="mt-0.5 text-lg font-bold tabular-nums text-gold">{pctText(newRow.pct, lang)}</dd>
                </div>
              </dl>
              <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">{c.ownershipAfter}</h4>
              <div className="mt-2">
                <StackedBar rows={after} colors={colors} reduce={reduce} label={`${c.ownershipAfter}: ${describe(after)}`} />
              </div>
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="text-xs text-muted">
                    <th scope="col" className="py-1 text-left font-normal">
                      {c.holder}
                    </th>
                    <th scope="col" className="py-1 text-right font-normal">
                      {c.before}
                    </th>
                    <th scope="col" className="py-1 text-right font-normal">
                      {c.after}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fill/5">
                  {ordered(after).map((r, i) => {
                    const key = `${r.kind}:${r.holder}`
                    const was = r === newRow ? undefined : beforeOf.get(key)
                    return (
                      <tr key={`${key}:${i}`}>
                        <th scope="row" className="py-1.5 text-left font-medium">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colors.get(key) }} aria-hidden />
                            <span className="truncate">{r.holder}</span>
                          </span>
                        </th>
                        <td className="py-1.5 text-right tabular-nums text-muted">{was === undefined ? '—' : pctText(was, lang)}</td>
                        <td className={`py-1.5 text-right font-semibold tabular-nums ${r === newRow ? 'text-gold' : ''}`}>{pctText(r.pct, lang)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </>
          )}
        </div>
      </section>
    </Card>
  )
}

// ────────────────────────────────────────────────────────────── Settings ──

type DraftRow = { id: string; holder: string; kind: Kind; pct: string }
type Draft = { customers: string; newCustomers: string; churn: string; rows: DraftRow[] }

function draftFrom(p: StartupProfile | undefined): Draft {
  return {
    customers: p ? String(p.customers) : '',
    newCustomers: p ? String(p.newCustomers) : '',
    churn: p ? String(Math.round(p.churn * 10000) / 100) : '',
    rows: (p?.capTable ?? []).map((r, i) => ({ id: `r${i}`, holder: r.holder, kind: r.kind, pct: String(r.pct) })),
  }
}

const isCount = (n: number) => Number.isFinite(n) && Number.isInteger(n) && n >= 0

/** What the draft would save, or the reasons it cannot. Blank optional fields count as zero; a row
 * left fully empty is dropped. */
function validate(d: Draft, c: Copy): { profile: StartupProfile | null; errors: string[]; total: number } {
  const errors: string[] = []
  const customers = d.customers.trim() === '' ? 0 : parseNum(d.customers)
  const newCustomers = d.newCustomers.trim() === '' ? 0 : parseNum(d.newCustomers)
  const churn = d.churn.trim() === '' ? 0 : parseNum(d.churn)
  if (!isCount(customers)) errors.push(c.errCustomers)
  if (!isCount(newCustomers)) errors.push(c.errNewCustomers)
  if (!(Number.isFinite(churn) && churn >= 0 && churn <= 100)) errors.push(c.errChurn)

  const rows: CapTableRow[] = []
  let total = 0
  d.rows.forEach((r, i) => {
    const holder = r.holder.trim()
    if (!holder && r.pct.trim() === '') return
    const pct = parseNum(r.pct)
    if (!holder) errors.push(c.errHolder(i + 1))
    if (!(Number.isFinite(pct) && pct > 0 && pct <= 100)) errors.push(c.errPct(i + 1))
    else total += pct
    rows.push({ holder, kind: r.kind, pct })
  })
  total = Math.round(total * 100) / 100
  if (total > 100.0001) errors.push(c.errTotal)

  const profile = errors.length ? null : { customers, newCustomers, churn: Math.round((churn / 100) * 10000) / 10000, capTable: rows }
  return { profile, errors, total }
}

/** The Goal tab's editor of what a startup tracks besides money: customers, new customers, churn
 * and the cap table. Saving writes `goal.startup`; nothing else on the goal changes. */
export function StartupSettings() {
  const { lang, goal, saveGoal } = useCloser()
  const ids = useId()
  const [draft, setDraft] = useState<Draft>(() => draftFrom(goal?.startup))
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const nextId = useRef(0)

  if (!goal) return null
  const c = COPY[lang]
  const { profile, errors, total } = validate(draft, c)
  const left = Math.round((100 - total) * 100) / 100

  const change = (patch: Partial<Draft>) => {
    setSaved(false)
    setDraft((d) => ({ ...d, ...patch }))
  }
  const changeRow = (id: string, patch: Partial<DraftRow>) => {
    setSaved(false)
    setDraft((d) => ({ ...d, rows: d.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  }
  const addRow = () => {
    setSaved(false)
    const id = `n${++nextId.current}`
    setDraft((d) => ({ ...d, rows: [...d.rows, { id, holder: '', kind: d.rows.length === 0 ? 'founder' : 'investor', pct: '' }] }))
  }
  const removeRow = (id: string) => {
    setSaved(false)
    setDraft((d) => ({ ...d, rows: d.rows.filter((r) => r.id !== id) }))
  }

  const save = async () => {
    if (!profile) return
    setBusy(true)
    try {
      await saveGoal({ ...goal, startup: profile })
      setSaved(true)
    } finally {
      setBusy(false)
    }
  }

  const numberField = (id: string, label: string, value: string, onChange: (v: string) => void, invalid: boolean, mode: 'numeric' | 'decimal') => (
    <label htmlFor={id} className="block space-y-1">
      <span className="text-xs text-muted">{label}</span>
      <input id={id} className={`${field} tabular-nums`} value={value} onChange={(e) => onChange(e.target.value)} inputMode={mode} aria-invalid={invalid} />
    </label>
  )

  const customersN = draft.customers.trim() === '' ? 0 : parseNum(draft.customers)
  const newN = draft.newCustomers.trim() === '' ? 0 : parseNum(draft.newCustomers)
  const churnN = draft.churn.trim() === '' ? 0 : parseNum(draft.churn)

  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        aria-labelledby={`${ids}-title`}
      >
        <h2 id={`${ids}-title`} className="flex items-center gap-2 font-semibold">
          <Rocket size={18} className="text-brand-2" aria-hidden /> {c.settings}
        </h2>
        <p className="mt-1 text-xs text-muted">{c.settingsHelp}</p>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {numberField(`${ids}-cust`, c.customers, draft.customers, (v) => change({ customers: v }), !isCount(customersN), 'numeric')}
          {numberField(`${ids}-new`, c.newCustomers, draft.newCustomers, (v) => change({ newCustomers: v }), !isCount(newN), 'numeric')}
          {numberField(`${ids}-churn`, c.churn, draft.churn, (v) => change({ churn: v }), !(Number.isFinite(churnN) && churnN >= 0 && churnN <= 100), 'decimal')}
        </div>

        <fieldset className="mt-5">
          <legend className="flex w-full items-center gap-2 text-sm font-semibold">
            <ChartPie size={16} className="text-gold" aria-hidden /> {c.capTableEditor}
          </legend>
          <ul className="mt-2 space-y-2">
            {draft.rows.map((r, i) => {
              const pctN = parseNum(r.pct)
              const rowLabel = `${c.row} ${i + 1}`
              return (
                <li key={r.id} className="space-y-2 rounded-2xl border border-fill/10 bg-fill/[0.03] p-2.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <label htmlFor={`${ids}-${r.id}-h`} className="sr-only">
                      {c.holder}, {rowLabel}
                    </label>
                    <input
                      id={`${ids}-${r.id}-h`}
                      className={field}
                      value={r.holder}
                      placeholder={c.holderPlaceholder}
                      maxLength={40}
                      onChange={(e) => changeRow(r.id, { holder: e.target.value })}
                      aria-invalid={!r.holder.trim() && r.pct.trim() !== ''}
                    />
                    <button
                      type="button"
                      onClick={() => removeRow(r.id)}
                      aria-label={`${c.remove}: ${r.holder.trim() || rowLabel}`}
                      className={`grid h-9 w-9 place-items-center rounded-xl text-rose-300 hover:bg-rose-400/10 ${focusRing}`}
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
                    <label htmlFor={`${ids}-${r.id}-k`} className="sr-only">
                      {c.kind}, {rowLabel}
                    </label>
                    <select id={`${ids}-${r.id}-k`} className={field} value={r.kind} onChange={(e) => changeRow(r.id, { kind: e.target.value as Kind })}>
                      {KINDS.map((k) => (
                        <option key={k} value={k} className="bg-bg text-ink">
                          {c.kinds[k]}
                        </option>
                      ))}
                    </select>
                    <label htmlFor={`${ids}-${r.id}-p`} className="sr-only">
                      {c.pct}, {rowLabel}
                    </label>
                    <div className="relative">
                      <input
                        id={`${ids}-${r.id}-p`}
                        className={`${field} pr-7 text-right tabular-nums`}
                        value={r.pct}
                        inputMode="decimal"
                        onChange={(e) => changeRow(r.id, { pct: e.target.value })}
                        aria-invalid={(r.holder.trim() !== '' || r.pct.trim() !== '') && !(Number.isFinite(pctN) && pctN > 0 && pctN <= 100)}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted" aria-hidden>
                        %
                      </span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={addRow} className={`inline-flex items-center gap-1.5 rounded-xl bg-fill/8 px-3 py-2 text-xs font-semibold hover:bg-fill/12 ${focusRing}`}>
              <Plus size={14} aria-hidden /> {c.addHolder}
            </button>
            <p className={`text-sm tabular-nums ${left < 0 ? 'font-semibold text-rose-300' : 'text-muted'}`} aria-live="polite">
              {c.total}: <b className={left < 0 ? '' : 'text-ink'}>{pctText(total, lang)}</b>
              {left !== 0 && (
                <span>
                  {' '}
                  · {pctText(Math.abs(left), lang)} {left > 0 ? c.left : c.over}
                </span>
              )}
            </p>
          </div>
        </fieldset>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button type="submit" className="px-4 py-2" disabled={busy || !profile} aria-describedby={errors.length ? `${ids}-errors` : undefined}>
            <Check size={15} aria-hidden /> {c.save}
          </Button>
          <span role="status" className="text-sm font-semibold text-emerald-300">
            {saved ? c.saved : ''}
          </span>
        </div>
        {errors.length > 0 && (
          <div id={`${ids}-errors`} className="mt-3 rounded-2xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-300" aria-live="polite">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle size={15} aria-hidden /> {c.cannotSave}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-6">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </Card>
  )
}
