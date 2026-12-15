'use client'
// «Today's tips»: two or three recommendations built from the user's own numbers (src/lib/tips.ts),
// for a person, a household or a startup. A tap asks Closer AI to go deeper.
import { AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react'

import { useCloser } from './closer-context'
import { Card } from './ui'

const ICON = { good: CheckCircle2, warn: AlertTriangle, info: Lightbulb }
const TONE = { good: 'text-emerald-300', warn: 'text-amber-200', info: 'text-brand-2' }

export function TipsCard() {
  const { t, derived } = useCloser()
  if (!derived || derived.tips.length === 0) return null
  return (
    <Card label={t.tipsTitle}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Lightbulb size={18} className="text-gold" aria-hidden /> {t.tipsTitle}
      </h2>
      <ul className="mt-3 space-y-2.5">
        {derived.tips.map((tip) => {
          const Icon = ICON[tip.tone]
          return (
            <li key={tip.id} className="flex gap-2.5 text-sm leading-relaxed">
              <Icon size={17} className={`mt-0.5 shrink-0 ${TONE[tip.tone]}`} aria-hidden />
              <span>{tip.text}</span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
