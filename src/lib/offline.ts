'use client'
// Keeps the app itself on this device, so Closer opens without a connection. The service worker
// (public/sw.js) stores the page and its files; this hands it the ones already downloaded before it
// was in charge. The person's money never goes there: that is sync.ts, and it is wiped at sign-out.

export async function keepOffline(loadRest?: () => Promise<unknown>): Promise<void> {
  // In development the files change under the same name: a stored one would hide the edit.
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
  try {
    await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    await loadRest?.()
    const { active } = await navigator.serviceWorker.ready
    const files = performance
      .getEntriesByType('resource')
      .map((r) => new URL(r.name))
      .filter((u) => u.origin === location.origin && u.pathname.startsWith('/_next/static/'))
      .map((u) => u.href)
    active?.postMessage({ type: 'keep', files: [...new Set(files)] })
  } catch {
    // Private windows and full disks refuse: Closer works as before, with a connection.
  }
}
