// A demo link (/?demo), a link from an email, Google's page or a saved session opens the app, not the landing. The server can't know, so
// it sends the landing; this script, inlined in <head>, marks the page before it paints and the
// CSS shows the opening ring instead of a landing that would be swapped a moment later. The mark
// goes away once the session is open or could not be (closer-context.tsx).

export const MODE_KEY = 'closer.mode'

/** The address without what opens the demo: a reload then keeps the person where they went next. */
export function withoutDemo(href: string): string {
  const url = new URL(href)
  if (!url.searchParams.has('demo')) return href
  for (const key of ['demo', 'tab', 'agent']) url.searchParams.delete(key)
  return url.toString()
}

export const BOOT_SCRIPT = `(function(){try{var m=localStorage.getItem('${MODE_KEY}'),p=new URLSearchParams(location.search);if(location.pathname==='/'&&(p.has('demo')||p.has('signin')||p.has('reset')||p.has('amplifygen3_code')||p.has('amplifygen3_resume')||m==='local'||m==='cloud'))document.documentElement.dataset.boot='1'}catch(e){}})()`
