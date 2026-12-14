'use client'
// The building blocks: the glowing progress ring, an animated counter, the flame, cards and buttons.
import confetti from 'canvas-confetti'
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'

export function Card({ children, className = '', label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <section aria-label={label} className={`glass rounded-3xl p-5 ${className}`}>
      {children}
    </section>
  )
}

/** Focus ring for anything clickable that is not a <Button>. */
export const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-brand-2 focus-visible:ring-offset-2 focus-visible:ring-offset-bg'

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' }) {
  const styles = {
    primary: 'btn-glow shine text-white',
    ghost: 'border border-white/15 text-ink hover:bg-white/5',
    soft: 'bg-white/8 text-ink hover:bg-white/12',
  }[variant]
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing} ${styles} ${className}`}
    />
  )
}

/** A number that counts up to its value. */
export function Counter({ value, format, className = '' }: { value: number; format: (n: number) => string; className?: string }) {
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  const [shown, setShown] = useState(format(0))
  const reduce = useReducedMotion()
  useEffect(() => {
    const controls = animate(mv, value, { duration: reduce ? 0 : 1.4, ease: [0.16, 1, 0.3, 1] })
    const unsub = text.on('change', setShown)
    return () => {
      controls.stop()
      unsub()
    }
  }, [mv, text, value, reduce])
  return <span className={`tabular-nums ${className}`}>{shown}</span>
}

/** The progress ring: a gradient arc with a glowing head and tick marks every 10 %. Screen
 * readers hear `label` (e.g. «33.4% of the way») instead of the drawing. */
export function Ring({ ratio, size = 260, label, children }: { ratio: number; size?: number; label: string; children?: ReactNode }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const stroke = 18
  const r = (size - stroke) / 2 - 6
  const c = 2 * Math.PI * r
  const clamped = Math.max(0.004, Math.min(1, ratio))
  const angle = clamped * 2 * Math.PI - Math.PI / 2
  const head = { x: size / 2 + r * Math.cos(angle), y: size / 2 + r * Math.sin(angle) }
  return (
    <div role="img" aria-label={label} className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="h-full w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7c5cff" />
            <stop offset="50%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#ffcf4a" />
          </linearGradient>
          <filter id={`f${id}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} fill="none" />
        {Array.from({ length: 10 }, (_, i) => {
          const a = ((i + 1) / 10) * 2 * Math.PI - Math.PI / 2
          const reached = (i + 1) / 10 <= ratio
          return (
            <circle
              key={i}
              cx={size / 2 + (r + stroke) * Math.cos(a)}
              cy={size / 2 + (r + stroke) * Math.sin(a)}
              r={reached ? 3.2 : 2}
              fill={reached ? '#ffcf4a' : 'rgba(255,255,255,0.25)'}
            />
          )
        })}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#g${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - clamped) }}
          transition={{ duration: reduce ? 0 : 1.6, ease: [0.16, 1, 0.3, 1] }}
          style={{ filter: 'drop-shadow(0 0 14px rgba(124,92,255,.55))' }}
        />
        <motion.circle
          cx={head.x}
          cy={head.y}
          r={stroke / 1.6}
          fill="#fff"
          filter={`url(#f${id})`}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 0.9 }}
          transition={{ delay: reduce ? 0 : 1.3 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-hidden>
        {children}
      </div>
    </div>
  )
}

export function Flame({ size = 28, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={lit ? 'flame' : 'opacity-40 grayscale'} aria-hidden>
      <defs>
        <linearGradient id="flameg" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ff4d2e" />
          <stop offset=".6" stopColor="#ff9a3d" />
          <stop offset="1" stopColor="#ffe066" />
        </linearGradient>
      </defs>
      <path
        fill="url(#flameg)"
        d="M12 2c.6 3.2-1.4 5-3 6.8C7.4 10.6 6 12.4 6 15a6 6 0 0 0 12 0c0-2.2-1-3.9-2.2-5.2.1 1.6-.6 2.9-1.8 3.4.5-2.9-.4-6.6-2-11.2Z"
      />
    </svg>
  )
}

export function burst(kind: 'milestone' | 'streak') {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const colors = kind === 'milestone' ? ['#ffcf4a', '#7c5cff', '#22d3ee', '#ffffff'] : ['#ff7a3d', '#ffcf4a', '#ff4d2e']
  confetti({ particleCount: 140, spread: 90, startVelocity: 45, origin: { y: 0.35 }, colors, scalar: 1.1 })
  setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 70, origin: { x: 0, y: 0.6 }, colors }), 220)
  setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 70, origin: { x: 1, y: 0.6 }, colors }), 380)
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'gold' }) {
  const t = {
    neutral: 'bg-white/8 text-muted',
    good: 'bg-emerald-400/15 text-emerald-300',
    bad: 'bg-rose-400/15 text-rose-300',
    gold: 'bg-amber-300/15 text-amber-200',
  }[tone]
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${t}`}>{children}</span>
}
