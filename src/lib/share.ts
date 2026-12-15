// The words on a «share my progress» card. Only percentages, the streak and the arrival month:
// never an amount of money, so sharing a goal never shares a balance.
export type ShareFacts = {
  goalTitle: string
  /** 0–1 of the way to the goal. */
  ratio: number
  /** What today moved, as a share of the target (can be negative). */
  todayRatio: number
  streak: number
  /** The expected arrival, already formatted («June 2028»), or null when there is no date yet. */
  arrival: string | null
}

export type ShareCopy = { headline: string; sub: string; today: string; streak: string; arrival: string; footer: string; text: string }

const pct = (r: number, lang: 'en' | 'es') => {
  const v = (r * 100).toFixed(1)
  return lang === 'es' ? `${v.replace('.', ',')} %` : `${v}%`
}

export function shareCopy(f: ShareFacts, lang: 'en' | 'es'): ShareCopy {
  const title = f.goalTitle.length > 42 ? `${f.goalTitle.slice(0, 41)}…` : f.goalTitle
  const step = Math.abs(f.todayRatio) < 0.0005 ? null : pct(Math.abs(f.todayRatio), lang)
  if (lang === 'es') {
    return {
      headline: pct(f.ratio, 'es'),
      sub: `del camino a «${title}»`,
      today: step ? (f.todayRatio > 0 ? `+${step} más cerca hoy` : `${step} más lejos hoy`) : 'Un día más en el camino',
      streak: f.streak > 0 ? `🔥 ${f.streak} ${f.streak === 1 ? 'día' : 'días'} de racha` : '🔥 Empezando mi racha',
      arrival: f.arrival ? `Llego hacia ${f.arrival}` : 'Construyendo mi ritmo',
      footer: 'Closer · Cada día, más cerca.',
      text: `Voy en el ${pct(f.ratio, 'es')} del camino a «${title}» con ${f.streak} días de racha. Cada día, más cerca. #Closer`,
    }
  }
  return {
    headline: pct(f.ratio, 'en'),
    sub: `of the way to “${title}”`,
    today: step ? (f.todayRatio > 0 ? `+${step} closer today` : `${step} further today`) : 'One more day on the road',
    streak: f.streak > 0 ? `🔥 ${f.streak}-day streak` : '🔥 Starting my streak',
    arrival: f.arrival ? `Arriving around ${f.arrival}` : 'Building my pace',
    footer: 'Closer · Every day, closer.',
    text: `I'm ${pct(f.ratio, 'en')} of the way to “${title}” with a ${f.streak}-day streak. Every day, closer. #Closer`,
  }
}
