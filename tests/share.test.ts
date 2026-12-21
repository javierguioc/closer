import { describe, expect, it } from 'vitest'

import { shareCopy } from '@/lib/share'

describe('the share card', () => {
  const facts = { goalTitle: 'Down payment for my first home', ratio: 0.315, todayRatio: 0.00195, streak: 18, arrival: 'June 2028' }

  it('says how far, today’s step, the streak and the arrival — in percentages only', () => {
    const c = shareCopy(facts, 'en')
    expect(c).toMatchObject({ headline: '31.5%', today: '+0.2% closer today', streak: '🔥 18-day streak', arrival: 'Arriving around June 2028' })
    expect(c.sub).toBe('of the way to “Down payment for my first home”')
    expect(JSON.stringify(c)).not.toMatch(/\$|\d{3,}[.,]\d/)
  })

  it('speaks Spanish with Spanish number formatting', () => {
    const c = shareCopy({ ...facts, streak: 1 }, 'es')
    expect(c).toMatchObject({ headline: '31,5\u00a0%', today: '+0,2\u00a0% más cerca hoy', streak: '🔥 1 día de racha' })
    expect(c.text).toContain('#Closer')
  })

  it('handles a bad day, no streak yet, no date yet and a long goal name', () => {
    const c = shareCopy({ goalTitle: 'x'.repeat(60), ratio: 0, todayRatio: -0.01, streak: 0, arrival: null }, 'en')
    expect(c).toMatchObject({ today: '1.0% further today', streak: '🔥 Starting my streak', arrival: 'Building my pace' })
    expect(c.sub.length).toBeLessThan(60)
  })
})
