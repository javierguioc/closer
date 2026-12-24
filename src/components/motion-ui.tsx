'use client'
// The two parts of the app that need more than CSS: a number that counts up, and the confetti.
import confetti from 'canvas-confetti'
import { animate, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'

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

export function burst(kind: 'milestone' | 'streak') {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const colors = kind === 'milestone' ? ['#f5c451', '#10b981', '#6ee7b7', '#ffffff'] : ['#ff7a3d', '#f5c451', '#ff4d2e']
  confetti({ particleCount: 140, spread: 90, startVelocity: 45, origin: { y: 0.35 }, colors, scalar: 1.1 })
  setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 70, origin: { x: 0, y: 0.6 }, colors }), 220)
  setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 70, origin: { x: 1, y: 0.6 }, colors }), 380)
}
