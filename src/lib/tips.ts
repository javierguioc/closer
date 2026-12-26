// Today's recommendations: two or three short, concrete tips built from the user's own numbers —
// never generic advice. Each mode gets its own: a person, a household, or a startup's founder.
// Pure: Today shows them, the agent repeats them, the tests pin them down.
import type { NetWorth } from './accounts'
import { CATEGORY_META } from './categories'
import { addDays } from './dates'
import { shortcut } from './forecast'
import { formatMoney, oneDecimal } from './money'
import type { StartupMetrics } from './startup'
import { goalMode, type Entry, type Goal, type QuietDay, type SpendCategory } from './types'

export type Tip = { id: string; tone: 'good' | 'warn' | 'info'; text: string }

export type TipInput = {
  goal: Goal
  entries: Entry[]
  quiet: QuietDay[]
  today: string
  lang: 'en' | 'es'
  series: { day: string; net: number }[]
  remaining: number
  allowance: number
  spentToday: number
  streak: number
  /** A missed day would be forgiven today. */
  streakSpare: boolean
  wealth: NetWorth | null
  startup: StartupMetrics | null
}

const sumBy = (entries: Entry[], from: string, to: string, pick: (e: Entry) => boolean) =>
  entries.filter((e) => e.kind === 'expense' && e.date >= from && e.date <= to && pick(e)).reduce((s, e) => s + e.amount, 0)

export function dailyTips(x: TipInput): Tip[] {
  const es = x.lang === 'es'
  const m = (n: number) => formatMoney(Math.round(n), x.goal.currency, x.lang)
  const tips: (Tip & { rank: number })[] = []
  const mode = goalMode(x.goal)
  const thisFrom = addDays(x.today, -29)
  const prevFrom = addDays(x.today, -59)
  const prevTo = addDays(x.today, -30)

  if (mode === 'startup' && x.startup) {
    const s = x.startup
    if (s.runwayMonths === null) {
      tips.push({ id: 'alive', tone: 'good', rank: 1, text: es ? 'Default alive: tus ingresos ya cubren lo que gastas. Cada mes suma caja.' : 'Default alive: revenue already covers your burn. Every month adds cash.' })
    } else if (s.runwayMonths < 6) {
      tips.push({ id: 'runway', tone: 'warn', rank: 0, text: es ? `Te quedan ${oneDecimal(s.runwayMonths, x.lang)} meses de caja (hasta ${s.zeroCashDate}). Levanta capital o recorta ${m(s.netBurn * 0.2)} al mes ya.` : `${oneDecimal(s.runwayMonths, x.lang)} months of runway left (cash runs out ${s.zeroCashDate}). Start raising, or cut ${m(s.netBurn * 0.2)} a month now.` })
    } else if (s.runwayMonths < 12) {
      tips.push({ id: 'runway', tone: 'info', rank: 1, text: es ? `${oneDecimal(s.runwayMonths, x.lang)} meses de caja. Empieza a preparar la próxima ronda unos 6 meses antes de quedarte sin caja.` : `${oneDecimal(s.runwayMonths, x.lang)} months of runway. Start your next round about 6 months before the cash runs out.` })
    } else if (s.runwayMonths < x.goal.target) {
      // How much monthly burn to trim so today's cash lasts the months the goal asks for.
      const cut = s.netBurn - s.cash / x.goal.target
      tips.push({ id: 'runway', tone: 'info', rank: 1, text: es ? `${oneDecimal(s.runwayMonths, x.lang)} de tus ${x.goal.target} meses de runway. Recortar ${m(cut)} al mes de burn te lleva a la meta.` : `${oneDecimal(s.runwayMonths, x.lang)} of your ${x.goal.target} months of runway. Trimming ${m(cut)} a month of burn gets you there.` })
    } else {
      tips.push({ id: 'runway', tone: 'good', rank: 2, text: es ? `${oneDecimal(s.runwayMonths, x.lang)} meses de runway: superas tu meta de ${x.goal.target}.` : `${oneDecimal(s.runwayMonths, x.lang)} months of runway: past your ${x.goal.target}-month goal.` })
    }
    if (s.ltvToCac !== null) {
      tips.push(
        s.ltvToCac < 3
          ? { id: 'ltv', tone: 'warn', rank: 1, text: es ? `LTV:CAC es ${oneDecimal(s.ltvToCac, x.lang)}. Por debajo de 3 suele significar que adquirir clientes cuesta demasiado: revisa los canales de marketing.` : `LTV:CAC is ${oneDecimal(s.ltvToCac, x.lang)}. Under 3 usually means customers cost too much to acquire: review your marketing channels.` }
          : { id: 'ltv', tone: 'good', rank: 3, text: es ? `LTV:CAC de ${oneDecimal(s.ltvToCac, x.lang)}: cada dólar en adquisición vuelve ${oneDecimal(s.ltvToCac, x.lang)} veces.` : `LTV:CAC of ${oneDecimal(s.ltvToCac, x.lang)}: every dollar on acquisition comes back ${oneDecimal(s.ltvToCac, x.lang)} times.` },
      )
    }
    if (s.paybackMonths !== null && s.paybackMonths > 12) {
      tips.push({ id: 'payback', tone: 'warn', rank: 2, text: es ? `Recuperar lo que cuesta un cliente toma ${oneDecimal(s.paybackMonths, x.lang)} meses. Menos de 12 es lo sano.` : `Paying back a customer's CAC takes ${oneDecimal(s.paybackMonths, x.lang)} months. Under 12 is healthy.` })
    }
    const software = s.burnByCategory.find((c) => c.category === 'software')
    if (software && software.share > 0.15) {
      tips.push({ id: 'software', tone: 'info', rank: 2, text: es ? `El software es el ${Math.round(software.share * 100)} % de tu burn (${m(software.amount)}). Revisa suscripciones duplicadas o sin uso.` : `Software is ${Math.round(software.share * 100)}% of your burn (${m(software.amount)}). Audit overlapping or unused subscriptions.` })
    }
  } else {
    // The category that grew most against the month before, and what trimming it would buy.
    const cats = new Set<SpendCategory>(x.entries.filter((e) => e.kind === 'expense').map((e) => e.category as SpendCategory))
    let best: { cat: SpendCategory; now: number; before: number } | null = null
    for (const cat of cats) {
      if (cat === 'home' || cat === 'bills') continue
      const now = sumBy(x.entries, thisFrom, x.today, (e) => e.category === cat)
      const before = sumBy(x.entries, prevFrom, prevTo, (e) => e.category === cat)
      if (before > 0 && now > before * 1.15 && now - before > x.allowance * 0.5 && (!best || now - before > best.now - best.before)) best = { cat, now, before }
    }
    if (best) {
      const perDay = Math.max(1, Math.round((best.now - best.before) / 30))
      const sc = shortcut(x.series, x.remaining, x.today, perDay)
      const name = CATEGORY_META[best.cat][x.lang].toLowerCase()
      const pct = Math.round((best.now / best.before - 1) * 100)
      tips.push({
        id: 'category',
        tone: 'warn',
        rank: 1,
        text: es
          ? `Gastaste ${pct} % más en ${name} que el mes anterior.${sc.daysSaved ? ` ${m(perDay)} menos al día te acerca ${sc.daysSaved} días a tu meta.` : ''}`
          : `You spent ${pct}% more on ${name} than the month before.${sc.daysSaved ? ` ${m(perDay)} less a day brings your goal ${sc.daysSaved} days closer.` : ''}`,
      })
    }
    const owed = x.wealth?.accounts.filter((r) => r.account.kind === 'credit' && r.balance < 0).reduce((s, r) => s - r.balance, 0) ?? 0
    if (owed > 0) {
      tips.push({ id: 'card', tone: 'info', rank: 2, text: es ? `Tu tarjeta debe ${m(owed)}. Pagarla completa antes del corte evita intereses.` : `Your card owes ${m(owed)}. Paying it in full before the statement date avoids interest.` })
    }
    if (x.wealth && x.wealth.accounts.length && x.goal.kind !== 'safety') {
      const spend90 = sumBy(x.entries, addDays(x.today, -89), x.today, () => true) / 3
      const months = spend90 > 0 ? x.wealth.liquid / spend90 : 0
      if (spend90 > 0 && months < 3) {
        tips.push({ id: 'emergency', tone: 'warn', rank: 2, text: es ? `Tienes ${oneDecimal(months, x.lang)} meses de gastos en efectivo. Lo recomendado es al menos 3 antes de invertir.` : `You have ${oneDecimal(months, x.lang)} months of spending in cash. Aim for at least 3 before investing.` })
      }
    }
    if (mode === 'family' && x.goal.members?.length) {
      const per = x.goal.members
        .map((name) => ({ name, now: sumBy(x.entries, thisFrom, x.today, (e) => !!e.tags?.includes(name.toLowerCase())) }))
        .filter((p) => p.now > 0)
        .sort((a, b) => b.now - a.now)
      if (per.length >= 2) {
        const total = per.reduce((s, p) => s + p.now, 0)
        tips.push({ id: 'family', tone: 'info', rank: 3, text: es ? `Este mes, ${per[0].name} lleva el ${Math.round((per[0].now / total) * 100)} % del gasto con etiqueta de la familia (${m(per[0].now)}).` : `This month ${per[0].name} accounts for ${Math.round((per[0].now / total) * 100)}% of the household's tagged spending (${m(per[0].now)}).` })
      }
    }
  }

  const logged = x.entries.some((e) => e.date === x.today) || x.quiet.some((q) => q.date === x.today)
  if (x.streak > 0 && !logged) {
    // With the week's free day in hand nothing is lost today: say what logging adds instead.
    const text = x.streakSpare
      ? es ? `Registra algo hoy y tu racha de ${x.streak} días sube a ${x.streak + 1}.` : `Log something today and your ${x.streak}-day streak grows to ${x.streak + 1}.`
      : es ? `Registra algo hoy para no perder tu racha de ${x.streak} días.` : `Log something today to keep your ${x.streak}-day streak.`
    tips.push({ id: 'streak', tone: 'info', rank: 0.5, text })
  } else if (mode !== 'startup') {
    const left = x.allowance - x.spentToday
    tips.push(
      left >= 0
        ? { id: 'today', tone: 'good', rank: 4, text: es ? `Hoy te quedan ${formatMoney(left, x.goal.currency, x.lang)} para gastar sin frenar tu meta.` : `You can still spend ${formatMoney(left, x.goal.currency, x.lang)} today without slowing your goal.` }
        : { id: 'today', tone: 'warn', rank: 1.5, text: es ? `Hoy vas ${m(-left)} por encima de tu margen. Mañana es un buen día para un día tranquilo.` : `Today you're ${m(-left)} over your daily room. Tomorrow is a good day for a quiet day.` },
    )
  }
  return tips
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3)
    .map(({ id, tone, text }) => ({ id, tone, text }))
}
