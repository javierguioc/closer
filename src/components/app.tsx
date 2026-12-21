'use client'
// The shell: landing → sign-in (or demo) → onboarding → the five tabs, with Closer AI floating on top.
// The landing renders on the server too (no «loading» screen), so people, crawlers and AI judges
// see what Closer is in the first HTML; a saved session swaps in once the browser restores it.
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ChartColumn, Compass, Landmark, PenLine, Target } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { backend } from '@/lib/store'

import { Auth } from './auth'
import { Activity } from './activity'
import { Agent, type AgentTab } from './agent'
import { Landing, Logo, Toggles } from './landing'
import { FamilyCard } from './family'
import { Insights } from './insights'
import { Onboarding } from './onboarding'
import { CloserProvider, useCloser } from './closer-context'
import { EquityCard, StartupSettings } from './startup'
import { Today } from './today'
import { Wealth } from './wealth'
import { burst, Button, Card, focusRing } from './ui'

export function App() {
  return (
    <CloserProvider>
      {/* «user»: transforms and layout animations stop when the OS asks for reduced motion. */}
      <MotionConfig reducedMotion="user">
        <Shell />
      </MotionConfig>
    </CloserProvider>
  )
}

type Tab = AgentTab

function Shell() {
  const { mode, goal, startLocal } = useCloser()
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
  const { t, mode, exit, celebrate, clearCelebrate, goal } = useCloser()
  const [tab, setTab] = useState<Tab>(() => {
    // A shared link can open a tab: /?demo&tab=insights
    const wanted = new URLSearchParams(window.location.search).get('tab')
    return (['home', 'log', 'insights', 'wealth', 'goal'] as const).find((x) => x === wanted) ?? 'home'
  })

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
    { id: 'insights', icon: ChartColumn, label: t.tabsMore.insights },
    { id: 'wealth', icon: Landmark, label: t.tabsMore.wealth },
    { id: 'goal', icon: Target, label: t.tabs.goal },
  ]

  const signOut = async () => {
    if (mode === 'cloud') await backend()?.auth.signOut()
    exit()
  }

  return (
    // The bottom padding clears the fixed tab bar (≈ 6 rem) plus the phone's home indicator.
    <div className="mx-auto max-w-lg px-4 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-4">
      {mode === 'demo' && (
        <div role="note" className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/10 px-4 py-2 text-xs text-amber-100">
          <span>{goal?.mode === 'family' ? t.demoBannerFamily : goal?.mode === 'startup' ? t.demoBannerStartup : t.demoBanner}</span>
          <button onClick={exit} className={`-my-1 -mr-2 min-h-9 shrink-0 rounded-md px-2 font-semibold underline ${focusRing}`}>
            {t.exitDemo}
          </button>
        </div>
      )}
      <header className="mb-4 flex items-center justify-between">
        <Logo />
        <Toggles />
      </header>

      <main id="main">
        <h1 className="sr-only">
          Closer — {tab === 'insights' || tab === 'wealth' ? t.tabsMore[tab] : t.tabs[tab]}
          {goal ? `: ${goal.title}` : ''}
        </h1>
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
            {tab === 'home' && <Today />}
            {tab === 'log' && <Activity />}
            {tab === 'insights' && (
              <div className="space-y-4">
                <FamilyCard />
                <Insights />
              </div>
            )}
            {tab === 'wealth' && (
              <div className="space-y-4">
                <Wealth />
                {goal?.mode === 'startup' && <EquityCard />}
              </div>
            )}
            {tab === 'goal' && (
              <div className="space-y-4">
                <Onboarding initial={goal} onDone={() => go('home')} />
                {goal?.mode === 'startup' && <StartupSettings key={goal.id} />}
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
              className="rounded-2xl border border-fill/20 bg-panel/95 px-6 py-3 text-center shadow-2xl shadow-black/60 backdrop-blur-xl"
            >
              <div className="text-2xl font-black text-gradient">{celebrate.kind === 'milestone' ? `${celebrate.value}% 🏆` : `🔥 ${celebrate.value}`}</div>
              <div className="text-sm font-semibold text-ink">{celebrate.kind === 'milestone' ? t.milestoneReached : t.streakKept}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Agent onOpenTab={go} />

      {/* Content scrolling under the tab bar fades out instead of peeking beside the docked AI button. */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-28 bg-gradient-to-t from-bg via-bg/90 to-transparent" />
      <nav aria-label={t.tabsLabel} className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {/* Room at the end for the Closer AI button, docked here rather than floating over content;
            the bar's empty edges let taps through to it. */}
        <div className="pointer-events-auto mr-[4.25rem] grid grid-cols-5 rounded-3xl border border-fill/10 bg-panel-2/95 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl">
          {tabs.map((x) => (
            <button
              key={x.id}
              onClick={() => go(x.id)}
              aria-current={tab === x.id ? 'page' : undefined}
              className={`relative flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition ${focusRing} ${tab === x.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
            >
              {tab === x.id && <motion.span layoutId="tab" className="absolute inset-0 rounded-2xl bg-fill/10" transition={{ type: 'spring', bounce: 0.25, duration: 0.45 }} />}
              <x.icon size={20} className="relative" aria-hidden />
              <span className="relative">{x.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
