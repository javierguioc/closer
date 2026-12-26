// «The line of the day»: one short sentence under the ring that keeps you going, always built from
// your own numbers. No quotes, no «you can do it»: a good day says what it bought, a bad day says
// what is still yours, and the day the rent goes out is not a bad day. The code writes it, not the
// AI, so every figure in it is the one on screen. Pure: the same day shows the same line.
import { addDays, daysBetween } from './dates'
import { shortcut, type Forecast } from './forecast'
import { formatMoney, formatPercent } from './money'
import { everydaySpentOn, nextStreakMilestone, type Progress } from './progress'
import type { Entry, Goal, GoalKind } from './types'

export type Cheer = { id: string; text: string }

export type CheerInput = {
  goal: Goal
  entries: Entry[]
  today: string
  lang: 'en' | 'es'
  progress: Progress
  series: { day: string; net: number }[]
  streak: { current: number; todayCounts: boolean; forgiven: string | null }
  forecast: Forecast
}

const HOW: Record<GoalKind, { en: string; es: string }> = {
  million: { en: 'That is how a million is built', es: 'Así se construye un millón' },
  home: { en: 'That is how a home gets bought', es: 'Así se compra una casa' },
  safety: { en: 'That is how a safety net is made', es: 'Así se arma un colchón' },
  trip: { en: 'That is how a trip gets paid for', es: 'Así se paga un viaje' },
  car: { en: 'That is how a car gets bought', es: 'Así se compra un carro' },
  debt: { en: 'That is how a debt ends', es: 'Así se acaba una deuda' },
  education: { en: 'That is how an education gets paid for', es: 'Así se paga una educación' },
  custom: { en: 'That is how a goal is reached', es: 'Así se llega a una meta' },
  runway: { en: 'That is how a runway gets longer', es: 'Así se alarga el runway' },
}

/** A round amount near a tenth of the daily allowance: 1, 2 or 5 followed by zeros. */
export function smallCut(allowance: number): number {
  const x = Math.max(1, allowance / 10)
  const power = 10 ** Math.floor(Math.log10(x))
  return [5, 2, 1].map((n) => n * power).find((n) => n <= x) ?? power
}

export function dailyCheer(x: CheerInput): Cheer {
  const say = (id: string, en: string, es: string): Cheer => ({ id, text: x.lang === 'es' ? es : en })
  const m = (n: number) => formatMoney(n, x.goal.currency, x.lang)
  const { progress: p, streak: s } = x
  const pct = formatPercent(p.ratio, x.lang)

  if (x.forecast.kind === 'reached') {
    return say('reached', 'You made it. Every small day counted.', 'Llegaste. Cada día pequeño contó.')
  }
  if (x.entries.length === 0) {
    return say('first', 'Day one starts with one line: tell Closer what you spent today.', 'El primer día empieza con una línea: cuéntale a Closer qué gastaste hoy.')
  }

  if (p.today < 0) {
    // Rent and bills are planned: with everyday spending under control, this is not a slip.
    if (everydaySpentOn(x.entries, x.today) <= p.allowance) {
      return say('bills', `Bills went out today, and that was the plan. You are still ${pct} of the way.`, `Hoy tocó pagar cuentas, y eso estaba en el plan. Sigues en el ${pct} del camino.`)
    }
    return p.saved > 0
      ? say('setback', `Today took a step back, and ${pct} of the way is still yours. Tomorrow is a new day.`, `Hoy fue un paso atrás, y el ${pct} del camino sigue siendo tuyo. Mañana es otro día.`)
      : say('restart', 'Today took a step back. One good day is enough to start again.', 'Hoy fue un paso atrás. Un buen día basta para volver a empezar.')
  }

  // The day after a slip is the day people quit: say first that nothing was lost.
  if (s.current >= 2 && s.forgiven === addDays(x.today, -1)) {
    return say('forgiven', `Yesterday slipped, and your ${s.current}-day streak is still alive. Pick it up today.`, `Ayer se escapó, y tu racha de ${s.current} días sigue viva. Retómala hoy.`)
  }

  const lines: (Cheer | null)[] = []
  const how = HOW[x.goal.kind]
  lines.push(p.today > 0 ? say('step', `${m(p.today)} closer today. ${how.en}: one day at a time.`, `Hoy, ${m(p.today)} más cerca. ${how.es}: un día a la vez.`) : null)

  const cut = smallCut(p.allowance)
  const sooner = shortcut(x.series, p.remaining, x.today, cut).daysSaved ?? 0
  lines.push(sooner >= 2 ? say('shortcut', `${m(cut)} less a day gets you there ${sooner} days sooner.`, `Con ${m(cut)} menos al día llegas ${sooner} días antes.`) : null)

  const day = daysBetween(x.goal.startDate, x.today) + 1
  const start = x.goal.target > 0 ? x.goal.startingAmount / x.goal.target : 0
  lines.push(day >= 7 && p.ratio - start >= 0.01 ? say('road', `You started at ${formatPercent(start, x.lang)}. ${day} days later, you are at ${pct}.`, `Empezaste en el ${formatPercent(start, x.lang)}. ${day} días después, vas en el ${pct}.`) : null)

  const next = nextStreakMilestone(s.current)
  lines.push(s.current >= 2 ? say('streak', `${s.current} days ${s.forgiven ? '' : 'in a row '}on track. ${next - s.current} more and you reach ${next}.`, `${s.current} días ${s.forgiven ? '' : 'seguidos '}en tu plan. Con ${next - s.current} más llegas a ${next}.`) : null)

  const mark = Math.min(1, (Math.floor(p.ratio * 10 + 1e-9) + 1) / 10)
  const missing = x.goal.target * mark - p.saved
  lines.push(missing > 0 ? say('mark', `Next stop: ${Math.round(mark * 100)}%. You are ${m(missing)} away.`, `Próxima parada: el ${Math.round(mark * 100)}\u00a0%. Te faltan ${m(missing)}.`) : null)

  // A different line each day, among the ones that have something to say today.
  const ready = lines.filter((l) => l !== null)
  const turn = Math.abs(daysBetween('2026-01-01', x.today))
  return ready[turn % ready.length] ?? say('steady', `${pct} of the way. Today counts too.`, `Llevas el ${pct} del camino. Hoy también cuenta.`)
}
