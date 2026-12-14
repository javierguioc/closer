'use client'
// The shell: landing → sign-in (or demo) → onboarding → the four tabs.
// The landing renders on the server too (no «loading» screen), so people, crawlers and AI judges
// see what Rumbo is in the first HTML; a saved session swaps in once the browser restores it.
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { Compass, MessageCircle, PenLine, Target } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { backend } from '@/lib/store'

import { Auth } from './auth'
import { Coach } from './coach'
import { Landing, LangToggle, Logo } from './landing'
import { LogBox } from './log'
import { Onboarding } from './onboarding'
import { RumboProvider, useRumbo } from './rumbo-context'
import { Today } from './today'
import { burst, Button, Card, focusRing } from './ui'

export function App() {
  return (
    <RumboProvider>
      {/* «user»: transforms and layout animations stop when the OS asks for reduced motion. */}
      <MotionConfig reducedMotion="user">
        <Shell />
      </MotionConfig>
    </RumboProvider>
  )
}

type Tab = 'home' | 'log' | 'coach' | 'goal'

function Shell() {
  const { mode, goal, startLocal } = useRumbo()
  const [wantsAuth, setWantsAuth] = useState(false)
  const screen = !mode ? (wantsAuth && backend() ? 'auth' : 'landing') : !goal ? 'onboarding' : 'main'

  const shown = useRef(screen)
  useEffect(() => {
    // Every new screen starts at its top, wherever the previous one was scrolled to (the first
    // screen keeps the browser's own position, so links like /#faq still land).
    if (shown.current === screen) return
    shown.current = screen
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [screen])

  if (screen === 'auth') return <Auth onBack={() => setWantsAuth(false)} />
  if (screen === 'landing') return <Landing onStart={() => (backend() ? setWantsAuth(true) : void startLocal())} />
  if (screen === 'onboarding') return <Onboarding />
  return <Main />
}

function Main() {
  const { t, mode, exit, celebrate, clearCelebrate, goal } = useRumbo()
  const [tab, setTab] = useState<Tab>('home')

  useEffect(() => {
    if (!celebrate) return
    burst(celebrate.kind)
    const id = setTimeout(clearCelebrate, 3200)
    return () => clearTimeout(id)
  }, [celebrate, clearCelebrate])

  const go = (next: Tab) => {
    setTab(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const tabs: { id: Tab; icon: typeof Compass; label: string }[] = [
    { id: 'home', icon: Compass, label: t.tabs.home },
    { id: 'log', icon: PenLine, label: t.tabs.log },
    { id: 'coach', icon: MessageCircle, label: t.tabs.coach },
    { id: 'goal', icon: Target, label: t.tabs.goal },
  ]

  const signOut = async () => {
    if (mode === 'cloud') await backend()?.auth.signOut()
    exit()
  }

  return (
    // The bottom padding clears the fixed tab bar (≈ 6 rem) plus the phone's home indicator.
    <div className="mx-auto max-w-lg px-4 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-4">
      {mode === 'demo' && (
        <div role="note" className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/10 px-4 py-2 text-xs text-amber-100">
          <span>{t.demoBanner}</span>
          <button onClick={exit} className={`shrink-0 rounded-md font-semibold underline ${focusRing}`}>
            {t.exitDemo}
          </button>
        </div>
      )}
      <header className="mb-4 flex items-center justify-between">
        <Logo />
        <LangToggle />
      </header>

      <main id="main">
        <h1 className="sr-only">
          Rumbo — {t.tabs[tab]}
          {goal ? `: ${goal.title}` : ''}
        </h1>
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
            {tab === 'home' && <Today />}
            {tab === 'log' && <LogBox />}
            {tab === 'coach' && <Coach />}
            {tab === 'goal' && (
              <div className="space-y-4">
                <Onboarding initial={goal} onDone={() => go('home')} />
                <Card className="flex justify-center">
                  <Button variant="ghost" onClick={() => void signOut()}>
                    {mode === 'demo' ? t.exitDemo : t.signOut}
                  </Button>
                </Card>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
        <AnimatePresence>
          {celebrate && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              role="status"
              className="rounded-2xl border border-white/20 bg-[#16112c]/95 px-6 py-3 text-center shadow-2xl shadow-black/60 backdrop-blur-xl"
            >
              <div className="text-2xl font-black text-gradient">{celebrate.kind === 'milestone' ? `${celebrate.value}% 🏆` : `🔥 ${celebrate.value}`}</div>
              <div className="text-sm font-semibold text-ink">{celebrate.kind === 'milestone' ? t.milestoneReached : t.streakKept}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <nav aria-label={t.tabsLabel} className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="glass grid grid-cols-4 rounded-3xl bg-[#0d0b1c]/80 p-1.5">
          {tabs.map((x) => (
            <button
              key={x.id}
              onClick={() => go(x.id)}
              aria-current={tab === x.id ? 'page' : undefined}
              className={`relative flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition ${focusRing} ${tab === x.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
            >
              {tab === x.id && <motion.span layoutId="tab" className="absolute inset-0 rounded-2xl bg-white/10" transition={{ type: 'spring', bounce: 0.25, duration: 0.45 }} />}
              <x.icon size={20} className="relative" aria-hidden />
              <span className="relative">{x.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
