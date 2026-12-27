// «Your week»: every seven days, three lines nobody had to ask for: what brought the goal closer, what
// pushed it back, and one thing to try. The code writes every line that has a figure. The AI adds the
// part a rule cannot: one small idea drawn from what the money actually went to, with no numbers in it
// (`checkedIdea`). Asked to retell the figures, the model kept the amounts and changed what they meant
// («you earned an extra $821»). Weeks count from the day the goal started. Pure TypeScript.
import { CATEGORY_META } from './categories'
import { addDays, daysBetween } from './dates'
import { DEAL_CATEGORIES, DEAL_MIN_LOGGED, dealOffers } from './deal'
import { formatMoney } from './money'
import { dailyAllowance, dailyNet, everydaySpentOn, FIXED_CATEGORIES } from './progress'
import type { Currency, DealCategory, Entry, Goal, QuietDay } from './types'

const WEEK = 7
/** A usual week is the middle one of up to four before it; with fewer than two there is no usual. */
const USUAL_WEEKS = 4
/** Under this share of a usual week, a change is noise. */
const NOTABLE = 0.15

export type Versus = { category: DealCategory; spent: number; usual: number; diff: number }

export type WeekFacts = {
  /** 1 for the first seven days of the goal. */
  week: number
  currency: Currency
  /** What the seven days added to the goal, bills included (negative: it went back). */
  net: number
  /** Rent and bills paid that week: planned, so never what «pushed back». */
  bills: number
  /** Days logged or marked quiet, and how many of them kept within the plan. */
  logged: number
  onTrack: number
  /** The everyday category that fell the most against a usual week, and the one that rose the most. */
  down: Versus | null
  up: Versus | null
  /** The largest everyday expense of the week. */
  biggest: { note: string; amount: number } | null
  /** One thing to try: back to usual, a smaller week, logging every day, or the same again. */
  next: { kind: 'back' | 'less'; category: DealCategory; amount: number; usual: number } | { kind: 'log' } | { kind: 'same' }
}

/** What the AI gets to think of an idea: a category and what was bought in it, never the amounts. */
export type IdeaRequest = { category: DealCategory; places: { note: string; times: number }[] }

export type WeekLines = { closer: string; back: string; next: string }

export type WeekDay = { day: string; state: 'on' | 'over' | 'empty' }
export type WeekReview = { from: string; to: string; days: WeekDay[]; facts: WeekFacts; idea: IdeaRequest | null }

const cents = (n: number) => Math.round(n * 100) / 100

const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** The last whole week of the goal, or null while there is none, or when too little of it was logged to judge. */
export function weekReview(goal: Goal, entries: Entry[], quiet: QuietDay[], today: string): WeekReview | null {
  const week = Math.floor(daysBetween(goal.startDate, today) / WEEK)
  if (week < 1) return null
  const from = addDays(goal.startDate, (week - 1) * WEEK)
  const to = addDays(from, WEEK - 1)
  const allowance = dailyAllowance(goal)
  const seen = new Set([...entries.map((e) => e.date), ...quiet.map((q) => q.date)])
  const days = Array.from({ length: WEEK }, (_, i): WeekDay => {
    const day = addDays(from, i)
    return { day, state: !seen.has(day) ? 'empty' : everydaySpentOn(entries, day) <= allowance ? 'on' : 'over' }
  })
  const logged = days.filter((d) => d.state !== 'empty').length
  if (logged < DEAL_MIN_LOGGED) return null

  const expenses = entries.filter((e) => e.kind === 'expense' && e.date >= from && e.date <= to)
  const spent = (category: Entry['category'], back = 0) =>
    cents(entries.filter((e) => e.kind === 'expense' && e.category === category && e.date >= addDays(from, -WEEK * back) && e.date <= addDays(to, -WEEK * back)).reduce((s, e) => s + e.amount, 0))
  const before = Math.min(USUAL_WEEKS, week - 1)
  const changes = before < 2 ? [] : DEAL_CATEGORIES.map((category): Versus => {
    const usual = Math.round(median(Array.from({ length: before }, (_, k) => spent(category, k + 1))))
    const now = spent(category)
    return { category, spent: now, usual, diff: cents(Math.abs(now - usual)) }
  }).filter((v) => v.usual > 0 && v.diff >= Math.max(v.usual * NOTABLE, allowance / 20))
  const most = (list: Versus[]) => list.sort((a, b) => b.diff - a.diff)[0] ?? null
  const down = most(changes.filter((v) => v.spent < v.usual))
  const up = most(changes.filter((v) => v.spent > v.usual))

  const everyday = expenses.filter((e) => (DEAL_CATEGORIES as string[]).includes(e.category))
  const biggest = [...everyday].sort((a, b) => b.amount - a.amount)[0]
  const offer = dealOffers(entries.filter((e) => e.date <= to), addDays(to, 1))[0]
  const next: WeekFacts['next'] = up
    ? { kind: 'back', category: up.category, amount: up.usual, usual: up.usual }
    : offer
      ? { kind: 'less', category: offer.category, amount: offer.limit, usual: offer.usual }
      : { kind: logged < WEEK ? 'log' : 'same' }
  // What the money of that category went to, the largest first.
  const places = new Map<string, { note: string; times: number; total: number }>()
  for (const e of everyday) {
    if (!('category' in next) || e.category !== next.category) continue
    const key = e.note.toLowerCase()
    const at = places.get(key) ?? { note: e.note, times: 0, total: 0 }
    places.set(key, { ...at, times: at.times + 1, total: at.total + e.amount })
  }
  const bought = [...places.values()].sort((a, b) => b.total - a.total).slice(0, 4).map(({ note, times }) => ({ note, times }))
  return {
    from,
    to,
    days,
    idea: 'category' in next && bought.length > 0 ? { category: next.category, places: bought } : null,
    facts: {
      week,
      currency: goal.currency,
      net: cents(days.reduce((s, d) => s + dailyNet(goal, entries, d.day), 0)),
      bills: cents(expenses.filter((e) => FIXED_CATEGORIES.has(e.category)).reduce((s, e) => s + e.amount, 0)),
      logged,
      onTrack: days.filter((d) => d.state === 'on').length,
      down,
      up,
      biggest: biggest ? { note: biggest.note, amount: biggest.amount } : null,
      next,
    },
  }
}

/** The three lines. Rent and bills are planned, so they are said as such and never as a slip. */
export function weekLines(f: WeekFacts, lang: 'en' | 'es'): WeekLines {
  const es = lang === 'es'
  const m = (n: number) => formatMoney(n, f.currency, lang)
  const name = (c: DealCategory) => CATEGORY_META[c][lang].toLowerCase()
  const { down, up, biggest, next } = f

  const moved = f.net > 0
    ? es ? `Quedaste ${m(f.net)} más cerca` : `You got ${m(f.net)} closer`
    : f.bills > 0 && f.net + f.bills > 0
      ? es ? `Pagaste ${m(f.bills)} en cuentas, como estaba planeado, y el resto de la semana te acercó ${m(cents(f.net + f.bills))}` : `You paid ${m(f.bills)} in bills, as planned, and the rest of the week brought you ${m(cents(f.net + f.bills))} closer`
      : es ? `Registraste ${f.logged} de 7 días, y verlo es el primer paso` : `You logged ${f.logged} of 7 days, and seeing it is the first step`
  const helped = down && down.spent === 0
    ? es ? `. En ${name(down.category)} no gastaste nada; lo normal son ${m(down.usual)}.` : `. Nothing went to ${name(down.category)}; a usual week is ${m(down.usual)}.`
    : down
      ? es ? `. En ${name(down.category)} gastaste ${m(down.spent)}, ${m(down.diff)} menos que en una semana normal.` : `. You spent ${m(down.spent)} on ${name(down.category)}, ${m(down.diff)} less than a usual week.`
      : f.onTrack > 0
        ? es ? `, con ${f.onTrack} de 7 días dentro de tu plan.` : `, with ${f.onTrack} of 7 days on plan.`
        : '.'

  const back = up
    ? es ? `En ${name(up.category)} se fueron ${m(up.spent)}, ${m(up.diff)} más que en una semana normal.` : `${m(up.spent)} went to ${name(up.category)}, ${m(up.diff)} more than a usual week.`
    : biggest
      ? f.week <= 2
        ? es ? `Tu gasto más grande: ${biggest.note}, ${m(biggest.amount)}.` : `Your biggest expense: ${biggest.note}, ${m(biggest.amount)}.`
        : es ? `Nada se salió de lo normal. Tu gasto más grande: ${biggest.note}, ${m(biggest.amount)}.` : `Nothing went over your usual week. Your biggest expense: ${biggest.note}, ${m(biggest.amount)}.`
      : es ? 'Nada te frenó esta semana.' : 'Nothing held you back this week.'

  const then = next.kind === 'back'
    ? es ? `Vuelve a tus ${m(next.amount)} de siempre en ${name(next.category)}.` : `Bring ${name(next.category)} back to your usual ${m(next.amount)}.`
    : next.kind === 'less'
      ? es ? `Prueba con ${m(next.amount)} en ${name(next.category)} en vez de ${m(next.usual)}.` : `Try ${m(next.amount)} on ${name(next.category)} instead of ${m(next.usual)}.`
      : next.kind === 'log'
        ? es ? 'Registra los siete días: así tu fecha de llegada será más exacta.' : 'Log all seven days: your arrival date gets sharper.'
        : es ? 'Repite lo mismo: va bien.' : 'Do the same again: it is working.'
  return { closer: moved + helped, back, next: then }
}

/** The app's own ideas, for when the model cannot answer: small, free, and none of them is «stop». */
const IDEAS: Record<DealCategory, { en: string; es: string }> = {
  food: { en: 'Cook once and make it last: tomorrow’s lunch is already paid for.', es: 'Cocina una vez y que alcance: el almuerzo de mañana ya está pago.' },
  transport: { en: 'Pick the one trip you could walk or share, and start there.', es: 'Elige el viaje que podrías hacer a pie o compartido, y empieza por ese.' },
  shopping: { en: 'Leave it in the cart until the weekend: if you still want it, it is yours.', es: 'Déjalo en el carrito hasta el fin de semana: si aún lo quieres, es tuyo.' },
  fun: { en: 'Keep the plan you enjoy the most, and bring the next one home.', es: 'Quédate con el plan que más disfrutas y haz el otro en casa.' },
}
export const ownIdea = (r: IdeaRequest, lang: 'en' | 'es'): string => IDEAS[r.category][lang]

const LONGEST = 170
/** A figure, in digits or in words: the model has none, so any it writes is made up. */
const FIGURE = /[\d$€%]|(?<![\p{L}])(twice|two|three|four|five|six|seven|eight|nine|ten|double|half|hundred|thousand|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doble|mitad|cien|mil)(?![\p{L}])/iu
const LECTURE = /(?<![\p{L}])(should have|shouldn['’]t|must|never|bad|fail\w*|shame|unfortunately|wast\w+|unnecessary|deber[ií]as? haber|debes|nunca|mal[ao]?|fall\w+|fracas\w+|lamentablemente|desperdici\w+|derroch\w+|innecesari\w+)(?![\p{L}])/iu
/** Not what this is for: money products, credit, and going without food or care. */
const OUT = /(?<![\p{L}])(invest\w*|invert\w*|inversi\w*|loans?|cr[eé]dit\w*|pr[eé]stam\w*|borrow\w*|stocks?|crypto\w*|cripto\w*|bitcoin|free trial|prueba gratis|skip(?:ping)? (?:meals?|lunch|dinner|breakfast)|salt[ae]r\w* (?:el |la |una )?(?:comidas?|almuerzo|cena|desayuno))(?![\p{L}])/iu
const SPAIN = /(?<![\p{L}])(vosotr[oa]s|os|vuestr[oa]s?|\p{L}+(?:áis|éis|asteis|isteis))(?![\p{L}])/iu

/** The model's idea if it can be shown as it is, or null: one or two short sentences, with no figure of
 * its own, no scolding, no money products, and in Latin American Spanish. */
export function checkedIdea(said: string, lang: 'en' | 'es'): string | null {
  const text = said.replace(/\s+/g, ' ').trim().replace(/^["«“]+|["»”]+$/g, '').trim()
    // A slip Nova makes in Spanish: «queda con» is another verb.
    .replace(/^Qu[eé]da(?:te)? con(?![\p{L}])/u, 'Quédate con')
  if (text.length < 20 || text.length > LONGEST || !/^[\p{Lu}¿¡]/u.test(text) || !/[.!?]$/.test(text)) return null
  if (/[{}<>*#`\[\]]|https?:/i.test(text)) return null
  if (FIGURE.test(text) || LECTURE.test(text) || OUT.test(text) || (lang === 'es' && SPAIN.test(text))) return null
  return text
}
