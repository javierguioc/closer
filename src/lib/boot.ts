// A demo link (/?demo) or a saved session opens the app, not the landing. The server can't know, so
// it sends the landing; this script, inlined in <head>, marks the page before it paints and the
// CSS shows the opening ring instead of a landing that would be swapped a moment later. The mark
// goes away once the session is open or could not be (closer-context.tsx).

export const MODE_KEY = 'closer.mode'

export const BOOT_SCRIPT = `(function(){try{var m=localStorage.getItem('${MODE_KEY}');if(location.pathname==='/'&&(new URLSearchParams(location.search).has('demo')||m==='local'||m==='cloud'))document.documentElement.dataset.boot='1'}catch(e){}})()`
