import { ImageResponse } from 'next/og'

import { AURORA, GLOW, RingSvg } from './brand'
import { SITE_TAGLINE } from './site'
import { demoHeadline } from '@/lib/demo'

export const alt = `Closer: the demo's progress ring, and the tagline “${SITE_TAGLINE}”`
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
  // The demo's own figures, as on the landing and in the video.
  const hero = demoHeadline()
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#070b0a', backgroundImage: AURORA, color: '#eef4f1', padding: '64px 72px', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 640 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 56, height: 56, borderRadius: 16, backgroundImage: GLOW, fontSize: 30, fontWeight: 800, color: '#fff' }}>C</div>
            <div style={{ display: 'flex', fontSize: 40, fontWeight: 800 }}>Closer</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', fontSize: 28, color: '#f5c451' }}>Every day, closer to your goal.</div>
            <div style={{ display: 'flex', fontSize: 64, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5 }}>{SITE_TAGLINE}</div>
            <div style={{ display: 'flex', fontSize: 26, color: '#a7b5af', lineHeight: 1.35 }}>
              Tell Closer AI what you spend, move and own. See how far you are, your streak, your net worth and the day you arrive.
            </div>
          </div>
          <div style={{ display: 'flex', fontSize: 22, color: '#a7b5af' }}>AWS Amplify Gen 3 · Amazon Bedrock · Open source (MIT)</div>
        </div>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
          <RingSvg size={400} ratio={hero.ratio} stroke={28} />
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ display: 'flex', fontSize: 84, fontWeight: 800, letterSpacing: -2 }}>{`${(hero.ratio * 100).toFixed(1)}%`}</div>
            <div style={{ display: 'flex', fontSize: 28, color: '#a7b5af' }}>of the way</div>
            <div style={{ display: 'flex', marginTop: 14, fontSize: 22, color: '#34d399', background: 'rgba(52,211,153,0.15)', padding: '6px 16px', borderRadius: 999 }}>{`+$${hero.today.toFixed(2)} closer today`}</div>
          </div>
        </div>
      </div>
    ),
    size,
  )
}
