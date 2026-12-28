'use client'
// The app itself, once there is a session: the five tabs, with Closer AI docked beside them. It is
// a separate download from the landing, and the tabs behind the first one load right after it.
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ChartColumn, CloudCheck, CloudOff, Compass, Landmark, PenLine, Target, WifiOff, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

import { Activity } from './activity'
import { Agent, type AgentTab } from './agent'
import { useCloser } from './closer-context'
import { FamilyCard } from './family'
import { Logo, Toggles } from './landing'
import { burst } from './motion-ui'
import { Onboarding } from './onboarding'
import { PasskeyCard } from './passkey'
import { ReminderCard } from './reminder'
import { Today } from './today'
import { Button, Card, focusRing } from './ui'
import { Who } from './who'

const loadInsights = () => import('./insights')
const loadWealth = () => import('./wealth')
const loadStartup = () => import('./startup')
const Insights = dynamic(() => loadInsights().then((m) => m.Insights), { ssr: false })
const Wealth = dynamic(() => loadWealth().then((m) => m.Wealth), { ssr: false })
const EquityCard = dynamic(() => loadStartup().then((m) => m.EquityCard), { ssr: false })
const StartupSettings = dynamic(() => loadStartup().then((m) => m.StartupSettings), { ssr: false })

/** The tabs that download after the first screen. */
export const loadTabs = () => Promise.allSettled([loadInsights(), loadWealth(), loadStartup()])

/** «user»: transforms and layout animations stop when the OS asks for reduced motion. */
export function Main() {
  const { goal } = useCloser()
  useEffect(() => {
    // The first screen is up: fetch the other tabs so they open at once.
    const id = setTimeout(() => void loadTabs(), 600)
    return () => clearTimeout(id)
  }, [])
  return <MotionConfig reducedMotion="user">{goal ? <Screens /> : <Onboarding />}</MotionConfig>
}

/** Says when there is no connection, what waits because of it, and when it got through. */
function Connection() {
  const { t, mode, offline, sync, synced } = useCloser()
  const many = (one: string, more: string, n: number) => (n === 1 ? one : more.replace('{n}', String(n)))
  const waiting = sync.pending > 0 ? many(t.offline.waitingOne, t.offline.waiting, sync.pending) : ''
  const text = offline
    ? `${t.offline.title} ${waiting || (mode === 'cloud' ? t.offline.cloud : t.offline.here)}`
    : sync.waiting === 'signin'
      ? `${t.offline.signIn} ${waiting}`
      : synced > 0
        ? many(t.offline.syncedOne, t.offline.synced, synced)
        : ''
  const Icon = offline ? WifiOff : sync.waiting ? CloudOff : CloudCheck
  return (
    <div aria-live="polite" data-connection={offline ? 'offline' : sync.waiting ?? (synced ? 'synced' : 'ok')}>
      {text && (
        <p className={`mb-4 flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm ${synced > 0 && !offline ? 'border-brand/30 bg-brand/10' : 'border-fill/15 bg-fill/8'}`}>
          <Icon size={18} className={`shrink-0 ${synced > 0 && !offline ? 'text-brand' : 'text-muted'}`} aria-hidden />
          <span>{text.trim()}</span>
        </p>
      )}
      {sync.refused > 0 && <p className="mb-4 rounded-2xl border border-rose-300/30 px-4 py-2.5 text-sm text-rose-300">{many(t.offline.refusedOne, t.offline.refused, sync.refused)}</p>}
    </div>
  )
}

type Tab = AgentTab

function Screens() {
  const { t, mode, exit, join, signOut, celebrate, clearCelebrate, goal } = useCloser()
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

  const [stuck, setStuck] = useState(false)

  return (
    // The bottom padding clears the fixed tab bar (≈ 6 rem) plus the phone's home indicator.
    <div className="mx-auto max-w-lg lg:max-w-5xl px-4 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-4">
      {mode === 'demo' && (
        <div role="note" className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/10 px-4 py-2 text-xs text-amber-100">
          <span>{goal?.mode === 'family' ? t.demoBannerFamily : goal?.mode === 'startup' ? t.demoBannerStartup : t.demoBanner}</span>
          <span className="-my-1 -mr-3 flex shrink-0 items-center">
            <button onClick={join} className={`min-h-9 rounded-xl bg-amber-300 px-3 font-bold text-amber-950 hover:bg-amber-200 ${focusRing}`}>
              {t.startMine}
            </button>
            <button onClick={exit} aria-label={t.exitDemo} title={t.exitDemo} className={`grid h-9 w-9 place-items-center rounded-xl ${focusRing}`}>
              <X size={16} aria-hidden />
            </button>
          </span>
        </div>
      )}
      <header className="mb-4 flex items-center justify-between">
        <Logo />
        <Toggles />
      </header>

      <Connection />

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
              <div className="mx-auto max-w-lg space-y-4">
                <Onboarding initial={goal} onDone={() => go('home')} />
                {goal?.mode === 'startup' && <StartupSettings key={goal.id} />}
                <ReminderCard />
                <PasskeyCard />
                <Card className="flex flex-col items-center gap-2">
                  <Who />
                  <Button variant="ghost" onClick={() => void signOut().catch(() => false).then((out) => setStuck(!out))}>
                    {mode === 'demo' ? t.exitDemo : t.signOut}
                  </Button>
                  {stuck && (
                    <p role="alert" className="text-center text-xs text-rose-300">
                      {t.offline.signOut}
                    </p>
                  )}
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
            the bar's empty edges let taps through to it. Each tab is as wide as its word needs:
            «Patrimonio» does not fit in a fifth of a small phone. */}
        <div className="pointer-events-auto mr-[4.25rem] flex rounded-3xl border border-fill/10 bg-panel-2/95 p-1.5 shadow-2xl shadow-black/30 backdrop-blur-xl">
          {tabs.map((x) => (
            <button
              key={x.id}
              onClick={() => go(x.id)}
              aria-current={tab === x.id ? 'page' : undefined}
              className={`relative flex flex-auto flex-col items-center gap-0.5 rounded-2xl px-1 py-2 text-[11px] font-semibold transition ${focusRing} ${tab === x.id ? 'text-ink' : 'text-muted hover:text-ink'}`}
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
