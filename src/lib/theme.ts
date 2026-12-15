// Light, dark or follow the system. The choice is kept in localStorage and applied as
// `data-theme` on <html> before the first paint (THEME_SCRIPT, inlined by the root layout), so a
// light-mode visitor never sees a dark flash. Tokens for both themes live in globals.css.

export type ThemePref = 'system' | 'light' | 'dark'
export type Theme = 'light' | 'dark'

export const THEME_KEY = 'closer.theme'
export const THEME_PREFS: readonly ThemePref[] = ['system', 'light', 'dark']

export function readThemePref(raw: string | null | undefined): ThemePref {
  return raw === 'light' || raw === 'dark' ? raw : 'system'
}

export function resolveTheme(pref: ThemePref, systemPrefersLight: boolean): Theme {
  if (pref === 'system') return systemPrefersLight ? 'light' : 'dark'
  return pref
}

/** The switch cycles system → light → dark → system. */
export function nextThemePref(pref: ThemePref): ThemePref {
  return THEME_PREFS[(THEME_PREFS.indexOf(pref) + 1) % THEME_PREFS.length]
}

/** Runs in <head> before the body paints. Kept tiny and dependency-free; falls back to dark. */
export const THEME_SCRIPT = `(function(){var d=document.documentElement;try{var p=localStorage.getItem('${THEME_KEY}');var l=p==='light'||(p!=='dark'&&window.matchMedia('(prefers-color-scheme: light)').matches);d.dataset.theme=l?'light':'dark'}catch(e){d.dataset.theme='dark'}})()`
