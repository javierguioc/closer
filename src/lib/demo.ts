// Alex, the invented person of the demo: 74 days into saving for a down payment, with a
// believable month of lunches, rides and the occasional splurge, seven accounts (bank, savings,
// cash, an index fund, crypto, a credit card and a student loan), monthly transfers to savings and
// the card, market moves, and a few labels. Seeded, so the demo looks the same every time; dated
// relative to today, so it always looks alive, with the same figures on any day.
import { addDays, isoDay } from './dates'
import { dealOffers } from './deal'
import { shortcut } from './forecast'
import { dailyAllowance, everydaySpentOn, FIXED_CATEGORIES, netSeries, progress, streak } from './progress'
import type { Account, Deal, Entry, Goal, QuietDay } from './types'

const DAYS = 74

export function demoData(
  today = isoDay(new Date()),
  lang: 'en' | 'es' = 'en',
): { goal: Goal; entries: Entry[]; quiet: QuietDay[]; accounts: Account[]; deals: Deal[] } {
  const goal: Goal = {
    id: 'demo-goal',
    kind: 'home',
    title: lang === 'es' ? 'Cuota inicial de mi primera casa' : 'Down payment for my first home',
    target: 60_000,
    currency: 'USD',
    startingAmount: 12_400,
    monthlyIncome: 4_800,
    savingsRate: 0.25,
    startDate: addDays(today, -(DAYS - 1)),
    targetDate: addDays(today, 365 * 3),
    pledgeRate: 0.02,
    cause: lang === 'es' ? 'Refrigerios escolares en mi barrio' : 'School meals for kids in my neighborhood',
  }
  const es = lang === 'es'
  const accounts: Account[] = [
    { id: 'acc-checking', name: es ? 'Cuenta corriente' : 'Everyday checking', kind: 'checking', openingBalance: 3_150 },
    { id: 'acc-savings', name: es ? 'Ahorro para la casa' : 'House fund savings', kind: 'savings', openingBalance: 12_400 },
    { id: 'acc-cash', name: es ? 'Efectivo' : 'Cash wallet', kind: 'cash', openingBalance: 140 },
    { id: 'acc-index', name: es ? 'Fondo indexado' : 'Index fund', kind: 'investment', openingBalance: 6_200 },
    { id: 'acc-crypto', name: 'Bitcoin + Ether', kind: 'crypto', openingBalance: 2_050 },
    { id: 'acc-card', name: es ? 'Tarjeta de crédito' : 'Credit card', kind: 'credit', openingBalance: -420 },
    { id: 'acc-loan', name: es ? 'Crédito estudiantil' : 'Student loan', kind: 'loan', openingBalance: -9_300 },
  ]
  const rand = mulberry32(42)
  const entries: Entry[] = []
  const quiet: QuietDay[] = []
  let id = 0
  const push = (
    date: string,
    note: string,
    amount: number,
    category: Entry['category'],
    kind: Entry['kind'] = 'expense',
    accountId = 'acc-checking',
    extra: Partial<Entry> = {},
  ) => {
    const tags = extra.tags && es ? extra.tags.map((t) => ES_TAGS[t] ?? t) : extra.tags
    entries.push({ id: `demo-${++id}`, date, note: es ? (ES_NOTES[note] ?? note) : note, amount, category, kind, source: 'demo', accountId, ...extra, ...(tags ? { tags } : {}) })
  }
  const transfer = (date: string, note: string, amount: number, from: string, to: string) =>
    push(date, note, amount, 'transfer', 'transfer', from, { toAccountId: to })

  for (let i = 0; i < DAYS; i++) {
    // Three weeks ago Alex logged two days on the first one and nothing on the next two: one missed day
    // is forgiven, that many are not, so the streak on screen started after them.
    const date = addDays(goal.startDate, i === DAYS - 20 ? i - 1 : i)
    // Alex's own week (day 0 was a Monday), not the calendar's: the demo shows the same figures
    // whatever day it is opened, so a judge sees what the video shows.
    const weekday = (1 + i) % 7
    // Two days with no log at all.
    if (i === DAYS - 19 || i === DAYS - 33) continue
    if (weekday === 0 && rand() < 0.5) {
      quiet.push({ date })
      continue
    }
    const lunch = pick(rand, ['Lunch at the corner place', 'Salad bowl', 'Tacos with the team', 'Sushi lunch'])
    push(date, lunch, round(9 + rand() * 9), 'food', 'expense', rand() < 0.3 ? 'acc-cash' : 'acc-card', lunch === 'Tacos with the team' ? { tags: ['work'] } : {})
    if (rand() < 0.55) {
      const ride = pick(rand, ['Uber to work', 'Bus card top-up', 'Metro'])
      push(date, ride, round(3 + rand() * 11), 'transport', 'expense', 'acc-card', ride === 'Uber to work' ? { tags: ['work'] } : {})
    }
    if (rand() < 0.35) push(date, pick(rand, ['Coffee', 'Groceries', 'Bakery']), round(4 + rand() * 22), 'food', 'expense', 'acc-checking')
    if (rand() < 0.12) push(date, pick(rand, ['Movie night', 'Concert tickets', 'Streaming plan']), round(12 + rand() * 40), 'fun', 'expense', 'acc-card', { tags: ['date-night'] })
    if (rand() < 0.08) push(date, pick(rand, ['Sneakers', 'Birthday gift', 'Headphones']), round(30 + rand() * 70), 'shopping', 'expense', 'acc-card')
    if (i % 30 === 5) push(date, 'Rent', 1_250, 'home', 'expense', 'acc-checking')
    if (i % 30 === 6) transfer(date, es ? 'Ahorro del mes' : 'Monthly saving', 1_200, 'acc-checking', 'acc-savings')
    if (i % 30 === 8) transfer(date, es ? 'Pago de la tarjeta' : 'Card payment', 560, 'acc-checking', 'acc-card')
    if (i % 30 === 9) transfer(date, es ? 'Aporte al fondo' : 'Index fund contribution', 300, 'acc-checking', 'acc-index')
    if (i % 30 === 9) transfer(date, es ? 'Cuota del crédito' : 'Student loan payment', 250, 'acc-checking', 'acc-loan')
    if (i % 30 === 12) {
      push(date, 'Internet + phone', 39, 'bills', 'expense', 'acc-checking')
      push(date, 'TV streaming', 17, 'bills', 'expense', 'acc-checking')
      push(date, 'Music plan', 12, 'bills', 'expense', 'acc-checking')
    }
    if (i % 30 === 20) push(date, 'Pharmacy', round(14 + rand() * 20), 'health', 'expense', 'acc-card')
    if (i === 40) push(date, 'Freelance logo design', 650, 'income', 'income', 'acc-checking', { tags: ['freelance'] })
    if (i === 41) push(date, 'Weekend trip: bus tickets', 46, 'transport', 'expense', 'acc-card', { tags: ['trip'] })
    if (i === 42) push(date, 'Weekend trip: cabin', 180, 'fun', 'expense', 'acc-card', { tags: ['trip'] })
    if (i === 30 || i === 60) push(date, es ? 'Retiro de cajero' : 'ATM withdrawal', 100, 'transfer', 'transfer', 'acc-checking', { toAccountId: 'acc-cash' })
    if (i % 14 === 13) push(date, es ? 'Cambio de precio' : 'Market move', round((rand() - 0.42) * 260), 'adjustment', 'adjustment', 'acc-crypto')
    if (i % 30 === 29) push(date, es ? 'Rendimiento del mes' : 'Monthly return', round(40 + rand() * 90), 'adjustment', 'adjustment', 'acc-index')
  }
  // The salary is part of the goal's monthly income, so it never appears as an entry; it lands in
  // checking as a value update so the account balances stay believable.
  let real = entries.filter((e) => e.kind !== 'adjustment' || e.amount !== 0)
  // Since the streak broke (19 days ago) Alex has kept every day within the allowance: drop the
  // splurges that would say otherwise, so the demo shows a streak worth protecting.
  const allowance = dailyAllowance(goal)
  for (let i = DAYS - 18; i < DAYS; i++) {
    const date = addDays(goal.startDate, i)
    while (everydaySpentOn(real, date) > allowance) {
      const biggest = real
        .filter((e) => e.date === date && e.kind === 'expense' && !FIXED_CATEGORIES.has(e.category))
        .sort((a, b) => b.amount - a.amount)[0]
      real = real.filter((e) => e !== biggest)
    }
  }
  for (let m = 0; m * 30 + 1 < DAYS; m++) {
    real.push({ id: `demo-pay-${m}`, date: addDays(goal.startDate, m * 30 + 1), note: es ? 'Nómina' : 'Paycheck', amount: 4_800, category: 'adjustment', kind: 'adjustment', source: 'demo', accountId: 'acc-checking' })
  }
  // The deal Alex accepted ten days ago, exactly as Closer would have offered it that day: it ended kept,
  // so whoever opens the demo sees how one ends and can accept the next.
  const start = addDays(today, -10)
  const offer = dealOffers(real.filter((e) => e.date < start), start).find((o) => o.category === 'transport')
  const deals: Deal[] = offer ? [{ id: 'demo-deal', start, ...offer }] : []
  return { goal, entries: real.sort((a, b) => a.date.localeCompare(b.date)), quiet, accounts, deals }
}

// Alex speaks the user's language: the same invented month, in Spanish.
const ES_NOTES: Record<string, string> = {
  'Lunch at the corner place': 'Almuerzo en la esquina',
  'Salad bowl': 'Ensalada',
  'Tacos with the team': 'Tacos con el equipo',
  'Sushi lunch': 'Almuerzo de sushi',
  'Uber to work': 'Uber al trabajo',
  'Bus card top-up': 'Recarga del bus',
  Metro: 'Metro',
  Coffee: 'Café',
  Groceries: 'Mercado',
  Bakery: 'Panadería',
  'Movie night': 'Noche de cine',
  'Concert tickets': 'Boletas de concierto',
  'Streaming plan': 'Plan de streaming',
  Sneakers: 'Tenis',
  'Birthday gift': 'Regalo de cumpleaños',
  Headphones: 'Audífonos',
  Rent: 'Arriendo',
  'Internet + phone': 'Internet + celular',
  'TV streaming': 'Streaming de TV',
  'Music plan': 'Plan de música',
  Pharmacy: 'Droguería',
  'Freelance logo design': 'Diseño de logo freelance',
  'Weekend trip: bus tickets': 'Paseo: pasajes de bus',
  'Weekend trip: cabin': 'Paseo: cabaña',
}
const ES_TAGS: Record<string, string> = { work: 'trabajo', 'date-night': 'cita', trip: 'viaje', freelance: 'freelance' }

function round(n: number): number {
  return Math.round(n * 100) / 100
}

function pick<T>(rand: () => number, list: T[]): T {
  return list[Math.floor(rand() * list.length)]
}

/** A tiny seeded random generator, so the demo is the same on every visit. */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const isoToday = (): string => isoDay(new Date())

export type DemoPersona = 'alex' | 'family' | 'startup'
type DemoData = ReturnType<typeof demoData>

/** Every demo, by who it shows: Alex (personal), the Riveras (a household), Nova Labs (a startup). */
export function demoFor(persona: DemoPersona, today = isoDay(new Date()), lang: 'en' | 'es' = 'en'): DemoData {
  if (persona === 'family') return familyDemo(today, lang)
  if (persona === 'startup') return startupDemo(today, lang)
  return demoData(today, lang)
}

/** The Riveras: two incomes saving for their first home; everyday entries tagged with who spent. */
function familyDemo(today: string, lang: 'en' | 'es'): DemoData {
  const base = demoData(today, lang)
  const es = lang === 'es'
  const members = ['Ana', 'Leo']
  const rand = mulberry32(7)
  return {
    ...base,
    goal: {
      ...base.goal,
      id: 'demo-family',
      mode: 'family',
      kind: 'home',
      title: es ? 'Nuestra primera casa' : 'Our first home',
      startDate: addDays(today, -211), // their own journey, not Alex's day 74
      target: 90_000,
      startingAmount: 21_500,
      monthlyIncome: 7_400,
      savingsRate: 0.3,
      members,
      cause: es ? 'Biblioteca del colegio del barrio' : 'Our neighborhood school library',
    },
    entries: base.entries.map((e) => {
      if (e.kind !== 'expense' || e.category === 'home' || e.category === 'bills') return e
      const who = members[rand() < 0.55 ? 0 : 1].toLowerCase()
      return { ...e, tags: [...new Set([...(e.tags ?? []), who])] }
    }),
  }
}

/** Nova Labs: a seed-stage startup with paying customers, a team, ads and a cap table. Its goal is
 * runway: the ring shows months of cash against the 18 it wants. */
function startupDemo(today: string, lang: 'en' | 'es'): DemoData {
  const es = lang === 'es'
  const goal: Goal = {
    id: 'demo-startup',
    mode: 'startup',
    kind: 'runway',
    title: es ? 'Meta: 18 meses de runway' : 'Goal: 18 months of runway',
    target: 18,
    currency: 'USD',
    startingAmount: 420_000,
    monthlyIncome: 26_400,
    savingsRate: 0,
    startDate: addDays(today, -(DAYS - 1)),
    pledgeRate: 0.01,
    cause: es ? 'Becas de programación para jóvenes' : 'Coding scholarships for teens',
    startup: {
      customers: 220,
      newCustomers: 18,
      churn: 0.035,
      capTable: [
        { holder: 'Maya (CEO)', kind: 'founder', pct: 38 },
        { holder: 'Tomás (CTO)', kind: 'founder', pct: 32 },
        { holder: 'Seed fund', kind: 'investor', pct: 15 },
        { holder: 'Angels', kind: 'investor', pct: 5 },
        { holder: es ? 'Pool de opciones' : 'Option pool', kind: 'pool', pct: 10 },
      ],
    },
  }
  const accounts: Account[] = [
    { id: 'acc-op', name: es ? 'Cuenta operativa' : 'Operating account', kind: 'checking', openingBalance: 120_000 },
    { id: 'acc-reserve', name: es ? 'Reserva (CDT)' : 'Cash reserve (T-bills)', kind: 'savings', openingBalance: 300_000 },
    { id: 'acc-corp-card', name: es ? 'Tarjeta corporativa' : 'Company card', kind: 'credit', openingBalance: -6_200 },
  ]
  const rand = mulberry32(11)
  const entries: Entry[] = []
  let id = 0
  const push = (date: string, note: string, amount: number, category: Entry['category'], kind: Entry['kind'] = 'expense', accountId = 'acc-op', extra: Partial<Entry> = {}) =>
    entries.push({ id: `nova-${++id}`, date, note, amount, category, kind, source: 'demo', accountId, ...extra })
  for (let i = 0; i < DAYS; i++) {
    const date = addDays(goal.startDate, i)
    if (i % 30 === 1) push(date, es ? 'Nómina del equipo (6)' : 'Team payroll (6)', 41_000, 'payroll')
    if (i % 30 === 3) push(date, 'AWS', round(2_900 + rand() * 600), 'software', 'expense', 'acc-corp-card', { tags: ['infra'] })
    if (i % 30 === 3) push(date, 'Google Workspace + Slack + Figma', 640, 'software', 'expense', 'acc-corp-card')
    if (i % 30 === 4) push(date, es ? 'Herramientas de IA' : 'AI tools', 1_450, 'software', 'expense', 'acc-corp-card')
    if (i % 7 === 2) push(date, 'Google Ads', round(1_300 + rand() * 500), 'marketing', 'expense', 'acc-corp-card', { tags: ['growth'] })
    if (i % 7 === 5) push(date, 'LinkedIn Ads', round(700 + rand() * 300), 'marketing', 'expense', 'acc-corp-card', { tags: ['growth'] })
    if (i % 30 === 10) push(date, es ? 'Diseñador freelance' : 'Freelance designer', 3_200, 'contractors')
    if (i % 30 === 12) push(date, es ? 'Coworking' : 'Coworking', 1_800, 'home')
    if (i % 30 === 15) push(date, es ? 'Contador e impuestos' : 'Accountant + taxes', 2_100, 'taxes')
    if (rand() < 0.12) push(date, es ? 'Cena con cliente' : 'Customer dinner', round(60 + rand() * 120), 'food', 'expense', 'acc-corp-card', { tags: ['sales'] })
    if (i === 33) push(date, es ? 'Proyecto de implementación' : 'Implementation project', 9_500, 'income', 'income', 'acc-op', { tags: ['services'] })
    if (i === 61) push(date, es ? 'Plan anual por adelantado' : 'Annual plan prepaid', 14_400, 'income', 'income', 'acc-op', { tags: ['sales'] })
    if (i % 30 === 20) push(date, es ? 'Pago tarjeta corporativa' : 'Company card payment', 21_000, 'transfer', 'transfer', 'acc-op', { toAccountId: 'acc-corp-card' })
    // MRR lands in the operating account; it is the goal's monthly income, so a value update here.
    if (i % 30 === 0) push(date, es ? 'Ingresos recurrentes (MRR)' : 'Recurring revenue (MRR)', 26_400, 'adjustment', 'adjustment', 'acc-op')
  }
  return { goal, entries, quiet: [], accounts, deals: [] }
}

/** What the landing's example card shows: Alex's own ring, today, streak and arrival year, so the
 * landing, the demo and the video agree. */
export function demoHeadline(today = isoDay(new Date())) {
  const d = demoData(today)
  const p = progress(d.goal, d.entries, today)
  return { ratio: p.ratio, today: p.today, streak: streak(d.goal, d.entries, d.quiet, today).current }
}

/** What Alex's arrival becomes by spending `perDay` less every day: the same engine as the app's Shortcuts. */
export function demoWhatIf(today = isoDay(new Date())): (perDay: number) => { daysEarlier: number; date: string | null } {
  const d = demoData(today)
  const { remaining } = progress(d.goal, d.entries, today)
  const series = netSeries(d.goal, d.entries, today)
  return (perDay) => {
    const { after, daysSaved } = shortcut(series, remaining, today, perDay)
    return { daysEarlier: daysSaved ?? 0, date: after.kind === 'eta' ? after.date : null }
  }
}
