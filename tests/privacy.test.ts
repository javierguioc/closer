// /privacy is a promise to the person and the page Google shows whoever signs in with it.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { CONTACT, PRIVACY } from '@/app/privacy/content'

describe('/privacy', () => {
  it('says the same in both languages', () => {
    const shape = (lang: 'en' | 'es') => PRIVACY[lang].parts.map((p) => [p.id, p.items.length])
    expect(shape('es')).toEqual(shape('en'))
  })

  it('says what Google gives, and how to delete an account', () => {
    for (const c of Object.values(PRIVACY)) {
      expect(c.parts.map((p) => p.id)).toContain('google')
      expect(c.contact).toMatch(/delete the whole account|borrar la cuenta entera/)
    }
    expect(CONTACT).toMatch(/^\S+@\S+\.\S+$/)
  })

  it('can be reached from the landing', () => {
    expect(readFileSync('src/components/landing.tsx', 'utf8')).toContain("'/privacy'")
  })
})
