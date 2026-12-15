// The drawings the generated images share (Open Graph card and app icons), in the subset of
// CSS that next/og (Satori) understands: flexbox only, inline styles, plain SVG.
export const AURORA = [
  'radial-gradient(circle at 15% 20%, rgba(16, 185, 129, 0.45), transparent 55%)',
  'radial-gradient(circle at 88% 12%, rgba(20, 184, 166, 0.22), transparent 50%)',
  'radial-gradient(circle at 75% 95%, rgba(245, 196, 81, 0.14), transparent 55%)',
  'radial-gradient(circle at 10% 100%, rgba(16, 185, 129, 0.10), transparent 50%)',
].join(', ')

export const GLOW = 'linear-gradient(180deg, #059669 0%, #047857 100%)'

/** The progress ring, drawn the way the app draws it: a gradient arc and ticks every 10 %. */
export function RingSvg({ size, ratio, stroke }: { size: number; ratio: number; stroke: number }) {
  const r = (size - stroke) / 2 - stroke * 0.6
  const c = 2 * Math.PI * r
  const ticks = Array.from({ length: 10 }, (_, i) => {
    const a = ((i + 1) / 10) * 2 * Math.PI - Math.PI / 2
    const reached = (i + 1) / 10 <= ratio
    return { x: size / 2 + (r + stroke) * Math.cos(a), y: size / 2 + (r + stroke) * Math.sin(a), reached }
  })
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6ee7b7" />
          <stop offset="55%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.10)" strokeWidth={stroke} fill="none" />
      {ticks.map((t, i) => (
        <circle key={i} cx={t.x} cy={t.y} r={t.reached ? stroke * 0.2 : stroke * 0.13} fill={t.reached ? '#f5c451' : 'rgba(255,255,255,0.3)'} />
      ))}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke="url(#ring)"
        strokeWidth={stroke}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={`${c * ratio} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  )
}

/** The app icon: the ring around an «R» on the dark aurora. */
export function IconArt({ size }: { size: number }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        background: '#070b0a',
        backgroundImage: AURORA,
        borderRadius: size > 64 ? 0 : size * 0.22,
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <RingSvg size={Math.round(size * 0.86)} ratio={0.72} stroke={Math.max(3, Math.round(size * 0.09))} />
      </div>
      <div style={{ display: 'flex', color: '#ffffff', fontSize: Math.round(size * 0.42), fontWeight: 800, lineHeight: 1 }}>R</div>
    </div>
  )
}
