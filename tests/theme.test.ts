import { describe, expect, it } from 'vitest'

import { DICTS } from '@/lib/i18n'
import { nextThemePref, readThemePref, resolveTheme, THEME_KEY, THEME_PREFS, THEME_SCRIPT } from '@/lib/theme'

describe('light and dark themes', () => {
  it('reads a stored preference and treats anything else as following the system', () => {
    expect(readThemePref('light')).toBe('light')
    expect(readThemePref('dark')).toBe('dark')
    expect(readThemePref(null)).toBe('system')
    expect(readThemePref('neon')).toBe('system')
  })

  it('follows the system only when asked to', () => {
    expect(resolveTheme('system', true)).toBe('light')
    expect(resolveTheme('system', false)).toBe('dark')
    expect(resolveTheme('dark', true)).toBe('dark')
    expect(resolveTheme('light', false)).toBe('light')
  })

  it('cycles system → light → dark → system', () => {
    expect(THEME_PREFS.map(nextThemePref)).toEqual(['light', 'dark', 'system'])
  })

  it('names every theme in both languages', () => {
    for (const t of Object.values(DICTS)) for (const p of THEME_PREFS) expect(t.theme[p]).toMatch(/\S/)
  })

  it('sets the theme before paint from the same storage key, falling back to dark', () => {
    const html: { dataset: Record<string, string> } = { dataset: {} }
    const run = (stored: string | null, prefersLight: boolean, throws = false) => {
      const g = globalThis as Record<string, unknown>
      g.document = { documentElement: html }
      g.window = { matchMedia: () => ({ matches: prefersLight }) }
      g.localStorage = {
        getItem: (k: string) => {
          if (throws) throw new Error('blocked')
          return k === THEME_KEY ? stored : null
        },
      }
      new Function(THEME_SCRIPT)()
      delete g.document
      delete g.window
      delete g.localStorage
      return html.dataset.theme
    }
    expect(run(null, true)).toBe('light')
    expect(run(null, false)).toBe('dark')
    expect(run('dark', true)).toBe('dark')
    expect(run('light', false)).toBe('light')
    expect(run(null, true, true)).toBe('dark')
  })
})
