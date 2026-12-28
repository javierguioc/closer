'use client'
// The shell: landing → sign-in (or demo) → onboarding → the five tabs, with Closer AI floating on top.
// The landing renders on the server too (no «loading» screen), so people, crawlers and AI judges
// see what Closer is in the first HTML. Everything after it is a second download, fetched while
// the visitor reads, so the first screen stays light.
import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'

import { type Arrival, arrivalOf, withoutArrival } from '@/lib/arrival'
import { keepOffline } from '@/lib/offline'
import { hasBackend } from '@/lib/store'

import { Landing } from './landing'
import { CloserProvider, useCloser } from './closer-context'
import { Opening } from './opening'

const loadMain = () => import('./main')
const Main = dynamic(() => loadMain().then((m) => m.Main), { ssr: false, loading: Opening })
const Auth = dynamic(() => import('./auth').then((m) => m.Auth), { ssr: false, loading: Opening })

/** Every part of the app that downloads later, so none is missing without a connection. */
const loadEverything = () => Promise.all([loadMain().then((m) => m.loadTabs()), import('./auth'), import('@/lib/ai/local')])

// A link into the demo or a saved session needs the app at once: ask for it before React starts.
if (typeof document !== 'undefined' && document.documentElement.dataset.boot) void loadMain()

export function App({ builtOn }: { builtOn: string }) {
  return (
    <CloserProvider>
      <Shell builtOn={builtOn} />
    </CloserProvider>
  )
}

function Shell({ builtOn }: { builtOn: string }) {
  const { mode, goal, ready, startLocal } = useCloser()
  const [wantsAuth, setWantsAuth] = useState(false)
  const [arrival, setArrival] = useState<Arrival | null>(null)
  const screen = !mode ? ((wantsAuth || arrival) && hasBackend() ? 'auth' : 'landing') : !goal ? 'onboarding' : 'main'

  useEffect(() => {
    // While the visitor reads the landing, bring the app: the demo then opens without a wait.
    const id = setTimeout(() => void loadMain().catch(() => {}), 2500)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    // Once the first screen is quiet, keep Closer on this device; the whole app, when it is in use.
    const id = setTimeout(() => void keepOffline(mode ? loadEverything : undefined), 4000)
    return () => clearTimeout(id)
  }, [mode])

  useEffect(() => {
    // The landing was hidden while a session came back (BOOT_SCRIPT); from here React decides.
    if (ready) delete document.documentElement.dataset.boot
  }, [ready])

  useEffect(() => {
    // Someone came from one of Closer's emails. Once the session was tried, the address goes back to
    // normal; a sign-in link that opened nothing is told on the sign-in screen, not on the landing.
    if (!ready) return
    const came = arrivalOf(window.location.search)
    if (!came) return
    window.history.replaceState(null, '', withoutArrival(window.location.href))
    if (came.kind === 'reset' || !mode) queueMicrotask(() => setArrival(came))
  }, [ready, mode])

  useEffect(() => {
    // They are in: the email did its job. Signing out later shows the landing, not a used link's screen.
    if (mode) queueMicrotask(() => setArrival(null))
  }, [mode])

  const shown = useRef(screen)
  useEffect(() => {
    // Every new screen starts at its top, wherever the previous one was scrolled to (the first
    // screen keeps the browser's own position, so links like /#faq still land).
    if (shown.current === screen) return
    shown.current = screen
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [screen])

  if (screen === 'auth') {
    return (<Auth
        arrival={arrival}
        onBack={() => {
          setArrival(null)
          setWantsAuth(false)
        }}
      />
    )
  }
  if (screen === 'landing') {
    return (
      <>
        {/* Shown instead of the landing while a demo link or a saved session opens (BOOT_SCRIPT). */}
        <div className="boot">
          <Opening />
        </div>
        <div className="landing">
          <Landing builtOn={builtOn} onStart={() => (hasBackend() ? setWantsAuth(true) : void startLocal())} />
        </div>
      </>
    )
  }
  return <Main />
}
