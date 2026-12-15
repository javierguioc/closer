'use client'
// «Share my progress»: draws a 1080×1350 card (the size social feeds show whole) with the ring,
// the percentage, today's step, the streak and the arrival month — percentages only, never money
// — then opens the phone's share sheet, or downloads the PNG where sharing files isn't supported.
import { Check, Loader2, Share2 } from 'lucide-react'
import { useState } from 'react'

import { formatDay } from '@/lib/i18n'
import { shareCopy, type ShareCopy } from '@/lib/share'

import { useCloser } from './closer-context'
import { focusRing } from './ui'

const W = 1080
const H = 1350

export function ShareButton() {
  const { t, lang, goal, derived } = useCloser()
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  if (!goal || !derived) return null

  const share = async () => {
    setState('busy')
    try {
      const f = derived.forecast
      const copy = shareCopy(
        {
          goalTitle: goal.title,
          ratio: derived.progress.ratio,
          todayRatio: goal.target > 0 ? derived.progress.today / goal.target : 0,
          streak: derived.streak.current,
          arrival: f.kind === 'eta' ? formatDay(f.date, lang) : null,
        },
        lang,
      )
      const blob = await drawCard(copy, derived.progress.ratio, window.location.host)
      const file = new File([blob], 'closer-progress.png', { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: copy.text })
      } else {
        const url = URL.createObjectURL(blob)
        const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setState('done')
      setTimeout(() => setState('idle'), 2500)
    } catch {
      // Closing the share sheet is not an error worth showing.
      setState('idle')
    }
  }

  return (
    <button
      onClick={() => void share()}
      disabled={state === 'busy'}
      className={`inline-flex items-center gap-1.5 rounded-full border border-fill/12 bg-fill/5 px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-ink disabled:opacity-60 ${focusRing}`}
    >
      {state === 'busy' ? <Loader2 size={14} className="animate-spin" aria-hidden /> : state === 'done' ? <Check size={14} aria-hidden /> : <Share2 size={14} aria-hidden />}
      {state === 'done' ? t.shareDone : t.shareProgress}
    </button>
  )
}

/** The card, drawn on a canvas in the brand's colors (dark, emerald, a touch of gold). */
async function drawCard(c: ShareCopy, ratio: number, host: string): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')!
  await document.fonts?.ready

  const bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#0b1411')
  bg.addColorStop(1, '#070b0a')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  const glow = g.createRadialGradient(W * 0.2, H * 0.15, 0, W * 0.2, H * 0.15, W * 0.8)
  glow.addColorStop(0, 'rgba(16,185,129,0.28)')
  glow.addColorStop(1, 'rgba(16,185,129,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)

  const font = (weight: number, size: number) => `${weight} ${size}px Geist, ui-sans-serif, system-ui, sans-serif`
  g.textAlign = 'center'

  // Logo
  g.fillStyle = '#059669'
  roundRect(g, W / 2 - 150, 90, 64, 64, 18)
  g.fill()
  g.fillStyle = '#ffffff'
  g.font = font(800, 36)
  g.fillText('C', W / 2 - 118, 135)
  g.textAlign = 'left'
  g.fillStyle = '#eef4f1'
  g.font = font(800, 44)
  g.fillText('Closer', W / 2 - 66, 138)
  g.textAlign = 'center'

  // Ring
  const cx = W / 2
  const cy = 560
  const r = 250
  g.lineWidth = 34
  g.lineCap = 'round'
  g.strokeStyle = 'rgba(255,255,255,0.08)'
  g.beginPath()
  g.arc(cx, cy, r, 0, Math.PI * 2)
  g.stroke()
  const arc = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  arc.addColorStop(0, '#6ee7b7')
  arc.addColorStop(0.55, '#10b981')
  arc.addColorStop(1, '#047857')
  g.strokeStyle = arc
  g.beginPath()
  g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.max(0.01, Math.min(1, ratio)) * Math.PI * 2)
  g.stroke()
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    g.fillStyle = i / 10 <= ratio ? '#f5c451' : 'rgba(255,255,255,0.22)'
    g.beginPath()
    g.arc(cx + (r + 52) * Math.cos(a), cy + (r + 52) * Math.sin(a), i / 10 <= ratio ? 8 : 5, 0, Math.PI * 2)
    g.fill()
  }

  g.fillStyle = '#ffffff'
  g.font = font(900, 132)
  g.fillText(c.headline, cx, cy + 30)
  g.fillStyle = '#a7b5af'
  g.font = font(500, 34)
  wrap(g, c.sub, cx, cy + 95, 420, 42)

  // Today, streak, arrival
  const lines = [
    { text: c.today, color: '#6ee7b7' },
    { text: c.streak, color: '#fbbf6a' },
    { text: c.arrival, color: '#eef4f1' },
  ]
  lines.forEach((l, i) => {
    const y = 960 + i * 92
    g.fillStyle = 'rgba(255,255,255,0.06)'
    roundRect(g, W / 2 - 360, y - 56, 720, 76, 38)
    g.fill()
    g.fillStyle = l.color
    g.font = font(700, 38)
    g.fillText(l.text, cx, y - 5)
  })

  g.fillStyle = '#a7b5af'
  g.font = font(500, 30)
  g.fillText(c.footer, cx, H - 90)
  g.fillStyle = 'rgba(167,181,175,0.7)'
  g.font = font(500, 26)
  g.fillText(host, cx, H - 50)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/png'))
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** Centered text wrapped to `max` pixels, two lines at most. */
function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (g.measureText(next).width > max && line) {
      lines.push(line)
      line = w
    } else line = next
  }
  lines.push(line)
  lines.slice(0, 2).forEach((l, i) => g.fillText(i === 1 && lines.length > 2 ? `${l}…` : l, x, y + i * lh))
}
