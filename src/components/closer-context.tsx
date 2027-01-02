'use client'
// The app's state in one place: language, where data lives (demo, local, cloud), the goal and
// its entries, and every number the screens show, computed once per change.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { arrivalOf } from '@/lib/arrival'
import { netWorth, type NetWorth } from '@/lib/accounts'
import { MODE_KEY, withoutDemo } from '@/lib/boot'
import { demoFor, isoToday, type DemoPersona } from '@/lib/demo'
import { addDays } from '@/lib/dates'
import { dealBoard, type DealBoard, type DealOffer } from '@/lib/deal'
import { forecast, type Forecast } from '@/lib/forecast'
import { DICTS, type Dict, type Lang } from '@/lib/i18n'
import { impact, journeyDay, milestones, netSeries, progress, streak, type Progress, type Streak } from '@/lib/progress'
import { closeStrangers } from '@/lib/passkey'
import { recurring, type Recurring } from '@/lib/recurring'
import { backend, CloudStore, emptySnapshot, hasBackend, localStore, MemoryStore, type Snapshot, type Store } from '@/lib/store'
import { doneLeaving, finishLeaving, openCloud, startLeaving, SyncedStore, type SyncState } from '@/lib/sync'
import { startupMetrics, type StartupMetrics } from '@/lib/startup'
import { dailyTips, type Tip } from '@/lib/tips'
import { weekReview, type WeekReview } from '@/lib/week'
import { goalMode, type Account, type Category, type Entry, type Goal, type GoalMode } from '@/lib/types'

export type Mode = 'demo' | 'local' | 'cloud'

type Derived = {
  today: string
  progress: Progress
  streak: Streak
  /** Today was marked as a day with no spending. */
  quietToday: boolean
  forecast: Forecast
  series: { day: string; net: number }[]
  impact: { promised: number; reached: number; next: number | null }
  milestones: { pct: number; reached: boolean; pledge: number }[]
  journeyDay: number
  last30: { byCategory: { category: Category; amount: number }[]; big: { note: string; amount: number }[] }
  /** Balances, assets, debts and net worth across the user's accounts. */
  wealth: NetWorth
  mode: GoalMode
  /** Startup mode: burn, revenue, runway, CAC, LTV… (null otherwise). */
  startup: StartupMetrics | null
  /** Startup mode: months of runway against the months the goal wants, 0–1 (1 when profitable). */
  runwayRatio: number | null
  /** Today's two or three recommendations, from the user's own numbers. */
  tips: Tip[]
  /** Payments that repeat, found in the entries, the biggest per month first. */
  recurring: Recurring[]
  /** The deal of the week: the one running, how the last ended, the next to offer (null for a startup). */
  deal: DealBoard | null
  /** The last whole week of the goal, told (null for a startup, or with too little logged). */
  week: WeekReview | null
}

type Ctx = {
  lang: Lang
  t: Dict
  setLang: (l: Lang) => void
  mode: Mode | null
  ready: boolean
  goal: Goal | null
  entries: Entry[]
  accounts: Account[]
  derived: Derived | null
  /** Examples of the user's own categories, for the AI to learn from. */
  examples: { note: string; category: Category }[]
  startDemo: (persona?: DemoPersona) => Promise<void>
  startLocal: () => Promise<void>
  startCloud: () => Promise<void>
  exit: () => void
  /** Someone wants their own Closer: the account screen is open. */
  joining: boolean
  /** Leaves the demo for one's own Closer: the session this browser already has, or the account screen. */
  join: () => void
  stopJoining: () => void
  /** Who the money was for in the demo just left, to start there. */
  like: GoalMode
  /** Ends the session. False, with nothing changed, when there is no connection to end it with. */
  signOut: () => Promise<boolean>
  /** No connection right now (or nobody answers). */
  offline: boolean
  /** What waits to reach the cloud, and why. */
  sync: SyncState
  /** Changes that had been waiting and just reached the cloud (0 most of the time). */
  synced: number
  saveGoal: (g: Goal) => Promise<void>
  addEntries: (e: Omit<Entry, 'id'>[]) => Promise<Entry[]>
  deleteEntry: (id: string) => Promise<void>
  deleteEntries: (ids: string[]) => Promise<void>
  updateEntry: (e: Entry) => Promise<void>
  markQuiet: () => Promise<void>
  saveAccount: (a: Account) => Promise<Account | null>
  deleteAccount: (id: string) => Promise<void>
  /** Starts a deal of the week today. */
  startDeal: (offer: DealOffer) => Promise<void>
  dropDeal: (id: string) => Promise<void>
  celebrate: { kind: 'milestone' | 'streak'; value: number } | null
  clearCelebrate: () => void
}

const CloserContext = createContext<Ctx | null>(null)

export function useCloser(): Ctx {
  const ctx = useContext(CloserContext)
  if (!ctx) throw new Error('useCloser outside CloserProvider')
  return ctx
}

const LANG_KEY = 'closer.lang'
/** The week's idea from Closer AI, kept on this device until the session ends. */
export const WEEK_KEY = 'closer.week'
const IN_SYNC: SyncState = { pending: 0, waiting: null, refused: 0 }
/** How often a waiting change is tried again while the page is open. */
const TRY_AGAIN = 15_000

export function CloserProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en')
  const [store, setStore] = useState<Store | null>(null)
  const [data, setData] = useState<Snapshot>(emptySnapshot)
  const [ready, setReady] = useState(false)
  const [celebrate, setCelebrate] = useState<Ctx['celebrate']>(null)
  const [online, setOnline] = useState(true)
  const [sync, setSync] = useState<SyncState>(IN_SYNC)
  const [synced, setSynced] = useState(0)
  const [joining, setJoining] = useState(false)
  const [like, setLike] = useState<GoalMode>('personal')
  // The latest answer, for a session that opens a moment after it was asked for.
  const wantsIn = useRef(false)
  const today = isoToday()
  // Set once the user opens a session themselves, so restoring the saved one never overrides it.
  const chosen = useRef(false)

  const open = useCallback(async (s: Store) => {
    chosen.current = true
    // Read first, then switch: a slow or failed load never shows an empty app.
    const snapshot = await s.load()
    wantsIn.current = false
    setJoining(false)
    setStore(s)
    setData(snapshot)
    localStorage.setItem(MODE_KEY, s.mode)
  }, [])

  const startDemo = useCallback(
    async (persona: DemoPersona = 'alex') => {
      await open(new MemoryStore('demo', demoFor(persona, today, lang)))
    },
    [open, today, lang],
  )
  const startLocal = useCallback(async () => open(localStore()), [open])
  const startCloud = useCallback(async () => {
    const db = await backend()
    if (!db) return open(localStore())
    const s = await openCloud(new CloudStore(db), db.auth, setSync)
    if (!s) throw new Error('sign_in')
    doneLeaving()
    await open(s)
  }, [open])

  useEffect(() => {
    // Restore the language the user picked and the last place they were, after the first paint.
    const saved = localStorage.getItem(LANG_KEY)
    const mode = localStorage.getItem(MODE_KEY)
    const go = async () => {
      await Promise.resolve() // after the first paint: the server rendered English
      // English unless the user picked Spanish themselves (or a shared link says ?lang=es).
      const params = new URLSearchParams(window.location.search)
      const lang: Lang = params.get('lang') === 'es' || (saved === 'es' && params.get('lang') !== 'en') ? 'es' : 'en'
      setLangState(lang)
      const came = arrivalOf(window.location.search)
      try {
        // Someone tapped «Sign out» and closed the page before the answer. A link from an email, or
        // Google, is a new session: nothing to end.
        if (came?.kind === 'link' || came?.kind === 'google') doneLeaving()
        else finishLeaving(async () => (await backend())?.auth.signOut()).catch(() => {})
        // A shared link straight into the demo: /?demo (with &tab=wealth to open a tab).
        const persona = params.get('demo')
        if (params.has('demo') && !chosen.current) {
          await open(new MemoryStore('demo', demoFor(persona === 'family' || persona === 'startup' ? persona : 'alex', today, lang)))
        }
        // A password link shows its own screen first: nobody's session opens under it.
        else if (came?.kind === 'reset') return
        else if (mode === 'local' && !came && !chosen.current) await startLocal()
        else if (mode === 'cloud' || came) {
          const db = await backend()
          // With no connection this opens the copy this device keeps.
          const s = db && (await openCloud(new CloudStore(db), db.auth, setSync))
          // Both prove the email. After a new password this still closes the passkeys from before it.
          if (db && s && came) await closeStrangers(db, true).catch(() => {})
          if (s && !chosen.current) await open(s)
        }
      } catch {
        // A session that cannot be restored leaves the landing on screen.
      } finally {
        setReady(true)
      }
    }
    void go()
  }, [open, startLocal, today])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    localStorage.setItem(LANG_KEY, l)
  }, [])

  useEffect(() => {
    // <html lang> follows the language, for screen readers and translators.
    document.documentElement.lang = lang
  }, [lang])

  const exit = useCallback(() => {
    localStorage.removeItem(MODE_KEY)
    localStorage.removeItem(WEEK_KEY)
    window.history.replaceState(null, '', withoutDemo(window.location.href))
    setStore(null)
    setData(emptySnapshot())
  }, [])

  const stopJoining = useCallback(() => {
    wantsIn.current = false
    setJoining(false)
  }, [])

  const demoOf = store?.mode === 'demo' ? goalMode(data.goal) : null
  const join = useCallback(() => {
    if (demoOf) setLike(demoOf)
    if (!hasBackend()) return void startLocal()
    exit()
    wantsIn.current = true
    setJoining(true)
    // Looking at the demo does not sign anyone out: whoever has a session goes straight to it.
    const back = async () => {
      const db = await backend()
      await finishLeaving(async () => db?.auth.signOut())
      const s = db && (await openCloud(new CloudStore(db), db.auth, setSync))
      if (s && wantsIn.current) await open(s)
    }
    back().catch(() => {})
  }, [demoOf, exit, open, startLocal])

  useEffect(() => {
    const heard = () => setOnline(navigator.onLine)
    heard()
    window.addEventListener('online', heard)
    window.addEventListener('offline', heard)
    return () => {
      window.removeEventListener('online', heard)
      window.removeEventListener('offline', heard)
    }
  }, [])

  const waits = sync.waiting === 'offline' || sync.pending > 0
  useEffect(() => {
    // Changes that wait go out when the connection is back, when the page is looked at again, and
    // every few seconds meanwhile: «online» only says there is a network, not that it works.
    if (!(store instanceof SyncedStore) || !waits || !online) return
    let on = true
    const send = async () => {
      if (document.visibilityState === 'hidden') return
      const before = store.state.pending
      const next = await store.retry().catch(() => null)
      if (!on || !next) return
      setData(next)
      if (before > 0 && store.state.pending === 0) setSynced(before)
    }
    void send()
    const id = setInterval(() => void send(), TRY_AGAIN)
    const seen = () => void send()
    document.addEventListener('visibilitychange', seen)
    return () => {
      on = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [store, waits, online])

  useEffect(() => {
    if (!synced) return
    const id = setTimeout(() => setSynced(0), 6000)
    return () => clearTimeout(id)
  }, [synced])

  const signOut = useCallback(async () => {
    if (store instanceof SyncedStore) {
      // What waits goes out first. With no connection the session cannot be ended either: stay in,
      // rather than say «signed out» on a phone that still is.
      if (store.state.pending > 0 || store.state.waiting) await store.retry().catch(() => {})
      if (!navigator.onLine || store.state.waiting === 'offline') return false
      const db = await backend()
      // The next person on this browser must not get this one's reminder. Never worth waiting long for.
      if (db && mayRemind()) await Promise.race([silence(db), new Promise((done) => setTimeout(done, 4000))])
      startLeaving()
      localStorage.removeItem(MODE_KEY)
      // A page that is closing gets an error here, not an answer: then it stays to do.
      const answer = await db?.auth.signOut()
      if (!answer?.error) doneLeaving()
      store.forget()
      setSync(IN_SYNC)
    }
    exit()
    return true
  }, [store, exit])

  const derived = useMemo<Derived | null>(() => {
    const goal = data.goal
    if (!goal) return null
    const p = progress(goal, data.entries, today)
    const series = netSeries(goal, data.entries, today)
    const from = addDays(today, -29)
    const recent = data.entries.filter((e) => e.date >= from && e.kind === 'expense')
    const byCat = new Map<Category, number>()
    for (const e of recent) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount)
    return {
      today,
      progress: p,
      streak: streak(goal, data.entries, data.quiet, today),
      quietToday: data.quiet.some((q) => q.date === today),
      forecast: forecast(series, p.remaining, today),
      series,
      impact: impact(goal, p.saved),
      milestones: milestones(goal, p.saved),
      journeyDay: journeyDay(goal, today),
      last30: {
        byCategory: [...byCat].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
        big: [...recent].sort((a, b) => b.amount - a.amount).slice(0, 3).map((e) => ({ note: e.note, amount: e.amount })),
      },
      recurring: recurring(data.entries, today),
      deal: goalMode(goal) === 'startup' ? null : dealBoard({ deals: data.deals, entries: data.entries, quiet: data.quiet, today, series, remaining: p.remaining }),
      week: goalMode(goal) === 'startup' ? null : weekReview(goal, data.entries, data.quiet, today),
      ...modeDerived(goal, data, today, p, series, lang),
    }
  }, [data, today, lang])

  const examples = useMemo(
    () =>
      [...data.entries]
        .filter((e) => e.kind === 'expense' && e.note)
        .reverse()
        .slice(0, 60)
        .map((e) => ({ note: e.note, category: e.category })),
    [data.entries],
  )

  /** Runs a change, then celebrates a milestone or streak record it caused. */
  const mutate = useCallback(
    async (change: (s: Store) => Promise<void>) => {
      if (!store) return
      const before = derived
      await change(store)
      const next = await store.load()
      setData(next)
      if (before && next.goal) {
        const p = progress(next.goal, next.entries, today)
        const reachedBefore = before.milestones.filter((m) => m.reached).length
        const reachedNow = milestones(next.goal, p.saved).filter((m) => m.reached).length
        const st = streak(next.goal, next.entries, next.quiet, today)
        if (reachedNow > reachedBefore) setCelebrate({ kind: 'milestone', value: reachedNow * 10 })
        else if (st.current > before.streak.current && [3, 7, 14, 30, 60, 100, 365].includes(st.current)) {
          setCelebrate({ kind: 'streak', value: st.current })
        } else if (st.todayCounts && !before.streak.todayCounts) setCelebrate({ kind: 'streak', value: st.current })
      }
    },
    [store, derived, today],
  )

  const value: Ctx = {
    lang,
    t: DICTS[lang],
    setLang,
    mode: store?.mode ?? null,
    ready,
    goal: data.goal,
    entries: data.entries,
    accounts: data.accounts,
    derived,
    examples,
    startDemo,
    startLocal,
    startCloud,
    exit,
    joining,
    join,
    stopJoining,
    like,
    signOut,
    offline: !online || sync.waiting === 'offline',
    sync,
    synced,
    saveGoal: (g) => mutate(async (s) => void (await s.saveGoal(g))),
    addEntries: async (e) => {
      let added: Entry[] = []
      await mutate(async (s) => void (added = await s.addEntries(e)))
      return added
    },
    deleteEntry: (id) => mutate((s) => s.deleteEntry(id)),
    deleteEntries: (ids) => mutate((s) => s.deleteEntries(ids)),
    updateEntry: (e) => mutate((s) => s.updateEntry(e)),
    markQuiet: () => mutate((s) => s.addQuiet(today)),
    saveAccount: async (a) => {
      let saved: Account | null = null
      await mutate(async (s) => void (saved = await s.saveAccount(a)))
      return saved
    },
    deleteAccount: (id) => mutate((s) => s.deleteAccount(id)),
    startDeal: (offer) => mutate((s) => s.saveDeal({ start: today, category: offer.category, usual: offer.usual, limit: offer.limit })),
    dropDeal: (id) => mutate((s) => s.deleteDeal(id)),
    celebrate,
    clearCelebrate: () => setCelebrate(null),
  }
  return <CloserContext.Provider value={value}>{children}</CloserContext.Provider>
}

/** What depends on the goal's mode: net worth, startup metrics and runway, and today's tips. */
function modeDerived(
  goal: Goal,
  data: Snapshot,
  today: string,
  p: Progress,
  series: { day: string; net: number }[],
  lang: Lang,
): Pick<Derived, 'wealth' | 'mode' | 'startup' | 'runwayRatio' | 'tips'> {
  const wealth = netWorth(data.accounts, data.entries)
  const mode = goalMode(goal)
  // A startup's cash is its bank accounts when it has them; otherwise the goal's running balance.
  const startup = mode === 'startup' ? startupMetrics(goal, data.entries, today, data.accounts.length ? wealth.liquid : p.saved) : null
  const runwayRatio = startup ? (startup.runwayMonths === null ? 1 : Math.min(1, startup.runwayMonths / Math.max(1, goal.target))) : null
  const st = streak(goal, data.entries, data.quiet, today)
  const tips = dailyTips({
    goal,
    entries: data.entries,
    quiet: data.quiet,
    today,
    lang,
    series,
    remaining: p.remaining,
    allowance: p.allowance,
    spentToday: p.spentToday,
    streak: st.current,
    streakSpare: st.spare,
    wealth: data.accounts.length ? wealth : null,
    startup,
  })
  return { wealth, mode, startup, runwayRatio, tips }
}

/** Without this permission there is no reminder here to turn off, and signing out need not look for one. */
const mayRemind = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && Notification.permission === 'granted'

/** Turns off the daily reminder on this browser, if it has one. */
async function silence(db: NonNullable<Awaited<ReturnType<typeof backend>>>) {
  await import('@/lib/reminder-device').then((m) => m.turnOff(db)).catch(() => {})
}

/** An answer that takes longer than this is not coming: the connection is there but does not work. */
const AI_WAIT = 30_000

/** Fetch an AI route, sending the demo flag when in the demo. Throws `network` without a connection. */
export async function callAi<T>(path: string, mode: Mode | null, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers)
  if (mode === 'demo') headers.set('x-closer-demo', '1')
  let res: Response
  try {
    res = await fetch(path, { ...init, headers, credentials: 'same-origin', signal: AbortSignal.timeout(AI_WAIT) })
  } catch {
    throw new Error('network')
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw Object.assign(new Error(body.error ?? `http_${res.status}`), { status: res.status })
  return body
}
