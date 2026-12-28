import { describe, expect, it } from 'vitest'

import { arrivalOf, returnUrl, withoutArrival } from '@/lib/arrival'
import { BOOT_SCRIPT, withoutDemo } from '@/lib/boot'

describe('coming back from one of Closer’s emails', () => {
  it('knows a sign-in link and a password link from an ordinary visit', () => {
    expect(arrivalOf('?signin=link&lang=es')).toEqual({ kind: 'link' })
    expect(arrivalOf('?amplifygen3_code=abc&amplifygen3_return=Lz8')).toEqual({ kind: 'link' })
    expect(arrivalOf('?reset=1&lang=es&token=abc')).toEqual({ kind: 'reset', token: 'abc' })
    for (const plain of ['', '?demo', '?lang=es', '?reset=1', '?token=abc', '?signin=password']) expect(arrivalOf(plain)).toBeNull()
  })

  it('brings the person back in the language they asked in', () => {
    const link = new URL(returnUrl('https://closer.amplify.app', 'link', 'es'))
    expect(arrivalOf(link.search)).toEqual({ kind: 'link' })
    expect(link.searchParams.get('lang')).toBe('es')
    // The backend adds the token to the address it was given.
    expect(arrivalOf(`${new URL(returnUrl('https://closer.amplify.app', 'reset', 'en')).search}&token=t`)).toEqual({ kind: 'reset', token: 't' })
  })

  it('takes the token out of the address and leaves the rest', () => {
    expect(withoutArrival('https://closer.amplify.app/?reset=1&lang=es&token=abc#faq')).toBe('/?lang=es#faq')
    expect(withoutArrival('https://closer.amplify.app/?signin=link')).toBe('/')
  })

  it('shows the opening ring, not the landing, while a link signs the person in', () => {
    const boots = (search: string) => {
      const dataset: Record<string, string> = {}
      new Function('localStorage', 'location', 'document', BOOT_SCRIPT)({ getItem: () => null }, { pathname: '/', search }, { documentElement: { dataset } })
      return dataset.boot === '1'
    }
    for (const search of ['?signin=link', '?reset=1&token=a', '?amplifygen3_code=a', '?demo']) expect(boots(search)).toBe(true)
    expect(boots('?lang=es')).toBe(false)
  })
  it('leaves the demo out of the address, and nothing else', () => {
    expect(withoutDemo('https://closer.test/?demo=family&tab=goal&agent&lang=es')).toBe('https://closer.test/?lang=es')
    expect(withoutDemo('https://closer.test/?demo')).toBe('https://closer.test/')
    // Without a demo there is nothing to clean: another page's «tab» stays.
    expect(withoutDemo('https://closer.test/?tab=goal#faq')).toBe('https://closer.test/?tab=goal#faq')
  })
})
