import { ImageResponse } from 'next/og'

import { AURORA, GLOW, RingSvg } from './brand'
import { SITE_TAGLINE } from './site'

export const alt = 'Closer: a progress ring at 33.4% of the way to the goal, and the tagline “Stop tracking expenses. Start getting closer.”'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#070b0a', backgroundImage: AURORA, color: '#f4f2ff', padding: '64px 72px', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 640 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 56, height: 56, borderRadius: 16, backgroundImage: GLOW, fontSize: 30, fontWeight: 800, color: '#fff' }}>R</div>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 800 }}>Closer</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', fontSize: 28, color: '#f5c451' }}>Your road to your first million.</div>
            <div style={{ display: 'flex', fontSize: 64, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5 }}>{SITE_TAGLINE}</div>
            <div style={{ display: 'flex', fontSize: 26, color: '#bcb8d6', lineHeight: 1.35 }}>
              Log spending like you talk or snap a receipt. See how far you are, your streak and the day you arrive.
            </div>
          </div>
          <div style={{ display: 'flex', fontSize: 22, color: '#bcb8d6' }}>AWS Amplify Gen 3 · Amazon Bedrock · Open source (MIT)</div>
        </div>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <RingSvg size={400} ratio={0.334} stroke={28} />
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ display: 'flex', fontSize: 84, fontWeight: 800, letterSpacing: -2 }}>33.4%</div>
            <div style={{ display: 'flex', fontSize: 28, color: '#bcb8d6' }}>of the way</div>
            <div style={{ display: 'flex', marginTop: 14, fontSize: 22, color: '#34d399', background: 'rgba(52,211,153,0.15)', padding: '6px 16px', borderRadius: 999 }}>+$118 closer today</div>
          </div>
        </div>
      </div>
    ),
    size,
  )
}
