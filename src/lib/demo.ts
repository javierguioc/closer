// Alex, the invented person of the demo: 74 days into saving for a down payment, with a
// believable month of lunches, rides and the occasional splurge. Seeded, so the demo looks the
// same every time; dated relative to today, so it always looks alive.
import { addDays, isoDay } from './dates'
import type { Entry, Goal, QuietDay } from './types'

const DAYS = 74

export function demoData(today = isoDay(new Date()), lang: 'en' | 'es' = 'en'): { goal: Goal; entries: Entry[]; quiet: QuietDay[] } {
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
  const rand = mulberry32(42)
  const entries: Entry[] = []
  const quiet: QuietDay[] = []
  let id = 0
  const push = (date: string, note: string, amount: number, category: Entry['category'], kind: Entry['kind'] = 'expense') =>
    entries.push({ id: `demo-${++id}`, date, note, amount, category, kind, source: 'demo' })

  for (let i = 0; i < DAYS; i++) {
    const date = addDays(goal.startDate, i)
    const weekday = new Date(date + 'T12:00:00').getDay()
    // Two days in the last three weeks with no log at all: the streak broke and came back.
    if (i === DAYS - 19 || i === DAYS - 33) continue
    if (weekday === 0 && rand() < 0.5) {
      quiet.push({ date })
      continue
    }
    push(date, pick(rand, ['Lunch at the corner place', 'Salad bowl', 'Tacos with the team', 'Sushi lunch']), round(9 + rand() * 9), 'food')
    if (rand() < 0.55) push(date, pick(rand, ['Uber to work', 'Bus card top-up', 'Metro']), round(3 + rand() * 11), 'transport')
    if (rand() < 0.35) push(date, pick(rand, ['Coffee', 'Groceries', 'Bakery']), round(4 + rand() * 22), 'food')
    if (rand() < 0.12) push(date, pick(rand, ['Movie night', 'Concert tickets', 'Streaming plan']), round(12 + rand() * 40), 'fun')
    if (rand() < 0.08) push(date, pick(rand, ['Sneakers', 'Birthday gift', 'Headphones']), round(30 + rand() * 70), 'shopping')
    if (i % 30 === 5) push(date, 'Rent', 1_250, 'home')
    if (i % 30 === 12) push(date, 'Internet + phone', 68, 'bills')
    if (i % 30 === 20) push(date, 'Pharmacy', round(14 + rand() * 20), 'health')
    if (i === 40) push(date, 'Freelance logo design', 650, 'income', 'income')
  }
  return { goal, entries, quiet }
}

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
