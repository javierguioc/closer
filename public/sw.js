// Closer without a connection: the page and its files, kept on this device.
//   Pages  — the network first, so a new version always wins; the stored page when nobody answers.
//   Files  — /_next/static never changes under the same name: stored once, used from then on.
//   The rest (AI routes, the backend, sign-in) is never touched or stored here.
const PAGES = 'closer-pages-v1'
const FILES = 'closer-files-v1'
const PAGE_WAIT = 4000
// Files of older versions pile up slowly; past this many, only the current ones stay.
const MOST_FILES = 200

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('closer-') && name !== PAGES && name !== FILES) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})

const isFile = (url) => url.origin === self.location.origin && url.pathname.startsWith('/_next/static/')

async function file(request) {
  const cache = await caches.open(FILES)
  const kept = await cache.match(request)
  if (kept) return kept
  const answer = await fetch(request)
  if (answer.ok) await cache.put(request, answer.clone()).catch(() => {})
  return answer
}

/** Stores a page only once everything it needs to open is stored too. */
async function keepPage(key, answer) {
  const html = await answer.clone().text()
  const files = await caches.open(FILES)
  const needs = new Set(html.match(/\/_next\/static\/[^"'\\\s)<>]+/g) ?? [])
  await Promise.all([...needs].map(async (path) => (await files.match(path)) || files.add(path)))
  await (await caches.open(PAGES)).put(key, answer)
}

async function page(event, url) {
  // Every address of the app (?demo, ?lang=es) is the same page.
  const key = url.pathname
  const fresh = fetch(event.request).then((answer) => {
    if (answer.ok && !answer.redirected && answer.headers.get('content-type')?.includes('text/html')) {
      event.waitUntil(keepPage(key, answer.clone()).catch(() => {}))
    }
    return answer
  })
  const kept = await (await caches.open(PAGES)).match(key)
  if (!kept) return fresh
  // A server that is down is as good as no connection.
  const usable = fresh.then((answer) => (answer.status >= 500 ? kept : answer)).catch(() => kept)
  return Promise.race([usable, new Promise((resolve) => setTimeout(() => resolve(kept), PAGE_WAIT))])
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (request.mode === 'navigate' && url.origin === self.location.origin && !url.pathname.startsWith('/api/')) event.respondWith(page(event, url))
  else if (isFile(url)) event.respondWith(file(request))
})

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'keep' || !Array.isArray(event.data.files)) return
  event.waitUntil(
    (async () => {
      const files = await caches.open(FILES)
      const wanted = event.data.files.map((x) => new URL(x, self.location.origin)).filter(isFile).map((u) => u.href)
      if ((await files.keys()).length > MOST_FILES) {
        for (const old of await files.keys()) if (!wanted.includes(old.url)) await files.delete(old)
      }
      await Promise.all(wanted.map(async (url) => (await files.match(url)) || files.add(url).catch(() => {})))
      // The page that sent this opened before the worker was in charge: store it now.
      const home = await fetch('/')
      if (home.ok) await keepPage('/', home).catch(() => {})
    })(),
  )
})
