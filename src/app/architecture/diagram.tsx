// The architecture as an SVG that screen readers and crawlers can read: a <title>, a <desc> with
// the whole flow in words, and text labels (no text baked into images). The page also lists the
// same flow as an ordered list right below it.
import type { ArchContent } from './content'

type Box = { x: number; y: number; w?: number; h?: number; title: string; sub?: string; tone?: 'aws' | 'core' | 'muted' }

const W = 170
const H = 64

function Node({ x, y, w = W, h = H, title, sub, tone = 'core' }: Box) {
  const stroke = tone === 'aws' ? 'var(--gold)' : tone === 'muted' ? 'var(--tick)' : 'var(--brand-2)'
  // One sub-line when it fits; otherwise break once, at the first « · ».
  const cut = sub ? sub.indexOf(' · ') : -1
  const lines = !sub ? [] : sub.length <= 26 || w > 300 || cut < 0 ? [sub] : [sub.slice(0, cut), sub.slice(cut + 3)]
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={14} style={{ fill: 'var(--panel)', stroke, strokeWidth: 1.5 }} />
      <text x={x + w / 2} y={y + (lines.length ? 24 : h / 2 + 5)} textAnchor="middle" style={{ fill: 'var(--ink)', fontSize: 14, fontWeight: 700 }}>
        {title}
      </text>
      {lines.map((line, i) => (
        <text key={line} x={x + w / 2} y={y + 42 + i * 14} textAnchor="middle" style={{ fill: 'var(--muted)', fontSize: 11 }}>
          {line}
        </text>
      ))}
    </g>
  )
}

function Arrow({ d, dashed }: { d: string; dashed?: boolean }) {
  return (
    <path
      d={d}
      className={dashed ? undefined : 'arch-flow'}
      markerEnd="url(#arch-arrow)"
      style={{ fill: 'none', stroke: dashed ? 'var(--tick)' : 'var(--brand-2)', strokeWidth: 1.75, strokeDasharray: dashed ? '4 5' : undefined }}
    />
  )
}

export function ArchitectureDiagram({ c }: { c: ArchContent }) {
  const l = c.labels
  return (
    <svg viewBox="0 0 1000 540" role="img" aria-labelledby="arch-svg-title arch-svg-desc" className="h-auto w-full">
      <title id="arch-svg-title">{c.diagramTitle}</title>
      <desc id="arch-svg-desc">{c.diagramDesc}</desc>
      <defs>
        <marker id="arch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--brand-2)' }} />
        </marker>
      </defs>

      {/* The AWS Cloud boundary */}
      <rect x={200} y={14} width={790} height={418} rx={22} style={{ fill: 'rgb(var(--fill) / 0.025)', stroke: 'var(--gold)', strokeOpacity: 0.55, strokeDasharray: '6 6' }} />
      <text x={222} y={40} style={{ fill: 'var(--gold)', fontSize: 13, fontWeight: 700, letterSpacing: 1 }}>
        {l.cloud.toUpperCase()}
      </text>

      {/* Bedrock: one service, two models */}
      <rect x={800} y={36} width={180} height={236} rx={18} style={{ fill: 'rgb(var(--fill) / 0.03)', stroke: 'var(--gold)', strokeWidth: 1.5 }} />
      <text x={890} y={62} textAnchor="middle" style={{ fill: 'var(--ink)', fontSize: 14, fontWeight: 800 }}>
        {l.bedrock}
      </text>
      <Node x={812} y={78} w={156} h={78} title="Nova Lite" sub={l.nova.split(' · ')[1]} tone="aws" />
      <Node x={812} y={172} w={156} h={78} title="Titan v2" sub={l.titan.split(' · ')[1]} tone="aws" />

      <Node x={20} y={232} title={l.user} />
      <Node x={220} y={232} title={l.hosting} sub={l.hostingSub} tone="aws" />
      <Node x={420} y={84} title={l.routes} sub={l.routesSub} />
      <Node x={610} y={84} title={l.port} sub={l.portSub} />
      <Node x={610} y={196} title={l.local.split(' · ')[0]} sub={l.local.split(' · ')[1]} tone="muted" />
      <Node x={420} y={340} title={l.auth} sub={l.authSub} tone="aws" />
      <Node x={610} y={340} w={370} title={l.data} sub={l.dataSub} tone="aws" />
      <Node x={220} y={462} title={l.ci} sub={l.ciSub} tone="muted" />
      <Node x={420} y={462} title={l.toolkit} sub={l.toolkitSub} tone="muted" />

      <Arrow d="M190,264 H218" />
      <Arrow d="M390,252 H405 V116 H418" />
      <Arrow d="M590,116 H608" />
      <Arrow d="M780,116 H798" />
      <Arrow d="M695,148 V194" dashed />
      <Arrow d="M390,276 H405 V372 H418" />
      <Arrow d="M590,372 H608" />
      <Arrow d="M390,494 H418" dashed />
      <Arrow d="M505,462 V448 H305 V298" dashed />
    </svg>
  )
}
