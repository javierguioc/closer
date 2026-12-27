'use client'
// «Your week» (src/lib/week.ts): the seven days as dots, what brought the goal closer, what pushed it
// back and one thing to try, with an idea from Closer AI that arrives on its own once the card is seen.
import { CalendarDays, Sparkles, Target, TrendingDown, TrendingUp } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { formatDay } from '@/lib/i18n'
import { ownIdea, weekLines, type IdeaRequest } from '@/lib/week'

import { callAi, useCloser, WEEK_KEY, type Mode } from './closer-context'
import { Card, Pill } from './ui'

type Idea = { text: string; by: 'ai' | 'app' }

const DOT = { on: 'bg-emerald-300', over: 'bg-gold', empty: 'border border-fill/30' }

export function WeekCard() {
  const { t, lang, mode, goal, derived, offline } = useCloser()
  const w = derived?.week
  if (!goal || !w) return null
  const c = t.week
  const lines = weekLines(w.facts, lang)
  const short = (day: string) => formatDay(day, lang, { month: 'short', day: 'numeric' })
  const key = `${goal.id}|${w.to}|${lang}|${w.idea?.category}|${w.idea?.places.map((p) => p.note).join('|')}`

  return (
    <Card label={c.title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarDays size={18} className="text-brand-2" aria-hidden /> {c.title}
        </h2>
        <Pill>{c.week.replace('{n}', String(w.facts.week))}</Pill>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs text-muted">
        <span className="whitespace-nowrap">
          {short(w.from)} – {short(w.to)}
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="flex gap-1" aria-hidden>
            {w.days.map((d) => (
              <span key={d.day} title={`${short(d.day)}: ${c[d.state]}`} className={`size-2.5 rounded-full ${DOT[d.state]}`} />
            ))}
          </span>
          {c.onTrack.replace('{n}', String(w.facts.onTrack))}
        </span>
      </div>
      <ul className="mt-4 space-y-3 text-sm">
        <Line icon={<TrendingUp size={16} className="text-emerald-300" aria-hidden />} name={c.closer} text={lines.closer} />
        <Line icon={<TrendingDown size={16} className="text-gold" aria-hidden />} name={c.back} text={lines.back} />
        <Line icon={<Target size={16} className="text-brand-2" aria-hidden />} name={c.next} text={lines.next} />
      </ul>
      {w.idea && <IdeaLine key={key} id={key} request={w.idea} lang={lang} mode={mode} offline={offline} label={c.idea} fromApp={c.ideaApp} />}
    </Card>
  )
}

function Line({ icon, name, text }: { icon: ReactNode; name: string; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <p>
        <span className="block text-xs text-muted">{name}</span>
        {text}
      </p>
    </li>
  )
}

/** Asked once per week and kept on this device: opening Closer again neither waits nor spends. */
function IdeaLine({ id, request, lang, mode, offline, label, fromApp }: { id: string; request: IdeaRequest; lang: 'en' | 'es'; mode: Mode | null; offline: boolean; label: string; fromApp: string }) {
  const [idea, setIdea] = useState<Idea | null>(() => remembered(id))
  const box = useRef<HTMLDivElement>(null)
  // With no account there is no AI to ask, and with no connection nobody to answer.
  const rules = !idea && (mode === 'local' || offline)

  useEffect(() => {
    const el = box.current
    if (!el || idea || rules) return
    let on = true
    const watch = new IntersectionObserver((seen) => {
      if (!seen.some((s) => s.isIntersecting)) return
      watch.disconnect()
      callAi<{ idea: string; fallback?: boolean }>('/api/ai/idea', mode, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...request, lang }) })
        .then((r): Idea => ({ text: r.idea, by: r.fallback ? 'app' : 'ai' }))
        .catch((): Idea => ({ text: ownIdea(request, lang), by: 'app' }))
        .then((next) => {
          if (next.by === 'ai') localStorage.setItem(WEEK_KEY, JSON.stringify({ id, text: next.text }))
          if (on) setIdea(next)
        })
    })
    watch.observe(el)
    return () => {
      on = false
      watch.disconnect()
    }
    // `id` stands for the request: a new week, language or purchase remounts the line.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idea, rules, mode])

  const shown: Idea | null = idea ?? (rules ? { text: ownIdea(request, lang), by: 'app' } : null)
  return (
    <div ref={box} data-idea={shown?.by ?? 'waiting'} aria-live="polite" className="mt-4 min-h-[4.5rem] rounded-2xl border border-brand/40 bg-brand/10 px-3 py-2.5 text-sm">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-ink/85">
        <Sparkles size={13} className="text-gold" aria-hidden /> {shown?.by === 'app' ? fromApp : label}
      </span>
      {shown ? <p className="mt-1">{shown.text}</p> : <span className="mt-2 block h-3 w-3/4 animate-pulse rounded-full bg-fill/15" aria-hidden />}
    </div>
  )
}

function remembered(id: string): Idea | null {
  try {
    const kept = JSON.parse(localStorage.getItem(WEEK_KEY) ?? 'null') as { id?: string; text?: string } | null
    return kept?.id === id && kept.text ? { text: kept.text, by: 'ai' } : null
  } catch {
    return null
  }
}
