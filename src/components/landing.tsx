'use client'
// The landing: what Closer is in ten seconds (hero), how it works in three steps, what it runs on
// (AWS), and the questions people ask before trusting a money app. It renders on the server, so
// it is in the first HTML; its entrance animations are CSS and end visible even without JS.
import {
  ArrowRight,
  ChartColumn,
  Check,
  BrainCircuit,
  Camera,
  ChevronDown,
  Cloud,
  Code,
  Flame as FlameIcon,
  Footprints,
  HeartHandshake,
  Landmark,
  MessageCircle,
  Monitor,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Target,
} from 'lucide-react'
import Image from 'next/image'
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react'

import { REPO_URL } from '@/app/site'
import { isoDay } from '@/lib/dates'
import { demoHeadline, demoWhatIf } from '@/lib/demo'
import { formatDay } from '@/lib/i18n'
import { formatMoney, formatPercent } from '@/lib/money'
import { nextThemePref, readThemePref, resolveTheme, THEME_KEY, type ThemePref } from '@/lib/theme'

import { useCloser } from './closer-context'
import { Button, focusRing, Ring } from './ui'

// In the order of `features` in i18n.ts: agent, net worth, charts, logging, streak, give-back.
const FEATURE_ICONS = [Sparkles, Landmark, ChartColumn, Camera, FlameIcon, HeartHandshake]
const STEP_ICONS = [Target, MessageCircle, Footprints]
const AWS_ICONS = [Cloud, BrainCircuit, Code]

const delay = (s: number): CSSProperties => ({ animationDelay: `${s}s` })

export function Logo() {
  return (
    <div className="flex items-center gap-2 text-lg font-bold tracking-tight">
      <span className="grid h-8 w-8 place-items-center rounded-xl btn-glow text-sm text-white" aria-hidden>
        C
      </span>
      Closer
    </div>
  )
}

export function LangToggle() {
  const { t, lang, setLang } = useCloser()
  return (
    <button
      onClick={() => setLang(lang === 'en' ? 'es' : 'en')}
      aria-label={t.switchLanguage}
      lang={lang === 'en' ? 'es' : 'en'}
      className={`rounded-full border border-fill/15 px-3 py-1.5 text-xs text-muted transition hover:text-ink ${focusRing}`}
    >
      {t.language}
    </button>
  )
}

// The theme preference lives in localStorage; this store lets every switch on the page share it.
const themeListeners = new Set<() => void>()
function subscribeTheme(cb: () => void) {
  themeListeners.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    themeListeners.delete(cb)
    window.removeEventListener('storage', cb)
  }
}
function themePref(): ThemePref {
  try {
    return readThemePref(localStorage.getItem(THEME_KEY))
  } catch {
    return 'system'
  }
}
const serverThemePref = (): ThemePref => 'system'
const LIGHT_QUERY = '(prefers-color-scheme: light)'
function applyTheme(pref: ThemePref) {
  document.documentElement.dataset.theme = resolveTheme(pref, window.matchMedia(LIGHT_QUERY).matches)
}

export function ThemeToggle() {
  const { t } = useCloser()
  const pref = useSyncExternalStore(subscribeTheme, themePref, serverThemePref)
  useEffect(() => {
    applyTheme(pref)
    if (pref !== 'system') return
    // Following the system: repaint when the OS switches between light and dark.
    const media = window.matchMedia(LIGHT_QUERY)
    const onChange = () => applyTheme('system')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [pref])
  const next = nextThemePref(pref)
  const Icon = pref === 'light' ? Sun : pref === 'dark' ? Moon : Monitor
  const label = `${t.theme[pref]} · ${t.themeNext} ${t.theme[next].toLowerCase()}`
  return (
    <button
      onClick={() => {
        localStorage.setItem(THEME_KEY, next)
        themeListeners.forEach((l) => l())
      }}
      aria-label={label}
      title={label}
      className={`grid h-8 w-8 place-items-center rounded-full border border-fill/15 text-muted transition hover:text-ink ${focusRing}`}
    >
      <Icon size={15} aria-hidden />
    </button>
  )
}

/** Theme and language, side by side, for the landing and the app headers. */
export function Toggles() {
  return (
    <div className="flex items-center gap-2">
      <ThemeToggle />
      <LangToggle />
    </div>
  )
}

/** Alex's ring, and the one thing to try before signing up for anything: spend less, arrive sooner. */
function HeroCard({ builtOn }: { builtOn: string }) {
  const { t, lang } = useCloser()
  // The server and the first paint use the day the page was rendered; then the visitor's own day.
  const [day, setDay] = useState(builtOn)
  useEffect(() => {
    const id = setTimeout(() => setDay(isoDay(new Date())), 0)
    return () => clearTimeout(id)
  }, [])
  const [less, setLess] = useState(15)
  // Alex's own demo, computed, so the landing, the demo and the video agree.
  const hero = useMemo(() => demoHeadline(day), [day])
  const whatIf = useMemo(() => demoWhatIf(day), [day])
  const { daysEarlier, date } = whatIf(less)
  const heroPct = formatPercent(hero.ratio, lang)
  const heroToday = formatMoney(hero.today, 'USD', lang)
  const amount = formatMoney(less, 'USD', lang)
  return (
    <div className="glass rounded-[2rem] p-6">
      <Ring ratio={hero.ratio} size={230} label={`${heroPct} ${t.ofTheWay}, ${heroToday} ${t.closerToday}`}>
        <div className="text-5xl font-black tracking-tight">{heroPct}</div>
        <div className="text-sm text-muted">{t.ofTheWay}</div>
        <div className="mt-2 text-xs font-semibold text-emerald-300">
          +{heroToday} {t.closerToday}
        </div>
      </Ring>
      <div className="mt-6 flex items-end justify-between gap-4">
        <div>
          <div className="text-xs text-muted">{t.heroArrives}</div>
          <div className="text-2xl font-black tracking-tight tabular-nums">{date ? formatDay(date, lang, { month: 'long', year: 'numeric' }) : '—'}</div>
        </div>
        <div className={`pb-1 text-right text-sm font-semibold tabular-nums ${daysEarlier ? 'text-emerald-300' : 'text-muted'}`} aria-live="polite">
          {t.heroEarlier.replace('{n}', String(daysEarlier))}
        </div>
      </div>
      <div className="mt-4 border-t border-fill/10 pt-4">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <label htmlFor="hero-less" className="text-muted">
            {t.heroTry}
          </label>
          <span className="shrink-0 whitespace-nowrap tabular-nums">
            <b>{amount}</b> {t.heroLess}
          </span>
        </div>
        <input id="hero-less" type="range" min={0} max={40} step={1} value={less} onChange={(e) => setLess(Number(e.target.value))} aria-valuetext={`${amount} ${t.heroLess}`} className={`mt-2 h-6 w-full cursor-pointer rounded-md ${focusRing}`} />
      </div>
    </div>
  )
}

export function Landing({ builtOn, onStart }: { builtOn: string; onStart: () => void }) {
  const { t, lang, startDemo } = useCloser()
  const link = `rounded-md text-sm text-muted transition hover:text-ink ${focusRing}`

  const ctas = (center = false) => (
    <div className={center ? 'flex flex-col items-center' : ''}>
      <div className={`flex flex-wrap gap-3 ${center ? 'justify-center' : ''}`}>
        <Button onClick={() => void startDemo()} className="px-6 py-4 text-base">
          {t.tryDemo} <ArrowRight size={18} aria-hidden />
        </Button>
        <Button variant="ghost" onClick={onStart} className="px-6 py-4 text-base">
          {t.start}
        </Button>
      </div>
      <p className={`mt-3 flex flex-wrap items-center gap-2 text-sm text-muted ${center ? 'justify-center' : ''}`}>
        {t.orTry}
        <button onClick={() => void startDemo('family')} className={`rounded-full border border-fill/12 bg-fill/5 px-3 py-1 font-medium text-ink hover:bg-fill/10 ${focusRing}`}>
          👨‍👩‍👧 {t.tryFamily}
        </button>
        <button onClick={() => void startDemo('startup')} className={`rounded-full border border-fill/12 bg-fill/5 px-3 py-1 font-medium text-ink hover:bg-fill/10 ${focusRing}`}>
          🚀 {t.tryStartup}
        </button>
      </p>
    </div>
  )

  return (
    <>
      <a href="#main" className="sr-only rounded-xl bg-brand px-4 py-2 text-sm font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50">
        {t.skipToContent}
      </a>
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 pt-6">
        <Logo />
        <nav aria-label="Closer" className="flex items-center gap-5">
          <a href="#how" className={`hidden sm:inline ${link}`}>
            {t.nav.how}
          </a>
          <a href="#aws" className={`hidden sm:inline ${link}`}>
            {t.nav.aws}
          </a>
          <a href="#faq" className={`hidden sm:inline ${link}`}>
            {t.nav.faq}
          </a>
          <a href={lang === 'es' ? '/architecture?lang=es' : '/architecture'} className={`hidden sm:inline ${link}`}>
            {t.archNav}
          </a>
          <Toggles />
        </nav>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-5 pb-16">
        {/* Hero */}
        <section aria-labelledby="hero-title" className="mt-10 grid items-center gap-10 md:grid-cols-[1.1fr_1fr]">
          <div className="rise">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-fill/10 bg-fill/5 px-3 py-1 text-xs text-muted">
              <Sparkles size={14} className="text-gold" aria-hidden /> {t.tagline}
            </p>
            <h1 id="hero-title" className="text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
              <span className="text-gradient">{t.heroTitle}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted md:text-lg">{t.heroBody}</p>
            <div className="mt-8">{ctas()}</div>
            <p className="mt-4 text-xs text-muted">
              {t.free} {t.demoNote}
            </p>
          </div>

          <div className="rise relative" style={delay(0.15)}>
            <HeroCard builtOn={builtOn} />
          </div>
        </section>

        {/* Three ways: the same engine for a person, a household and a startup */}
        <section id="modes" aria-labelledby="modes-title" className="mt-20 scroll-mt-6">
          <h2 id="modes-title" className="text-2xl font-black tracking-tight md:text-3xl">
            {t.modesTitle}
          </h2>
          <p className="mt-2 text-muted">{t.modesLead}</p>
          <ul className="mt-6 grid gap-3 md:grid-cols-3">
            {t.modesCards.map((c, i) => (
              <li key={c.mode} className="rise glass flex flex-col rounded-3xl p-5" style={delay(0.08 + i * 0.06)}>
                <span className="text-3xl" aria-hidden>
                  {c.mode === 'personal' ? '🙋' : c.mode === 'family' ? '👨‍👩‍👧' : '🚀'}
                </span>
                <h3 className="mt-3 text-lg font-bold">{c.title}</h3>
                <p className="mt-1 flex-1 text-sm text-muted">{c.body}</p>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {c.points.map((x) => (
                    <li key={x} className="rounded-full bg-fill/8 px-2.5 py-1 text-xs font-medium text-ink/90">
                      {x}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => void startDemo(c.mode === 'personal' ? 'alex' : (c.mode as 'family' | 'startup'))}
                  className={`-mb-2 mt-2 inline-flex min-h-9 items-center gap-1.5 self-start rounded-xl text-sm font-semibold text-brand-2 hover:underline ${focusRing}`}
                >
                  {t.tryThis} <ArrowRight size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Closer AI, in action: what a judge should see in ten seconds */}
        <section id="agent" aria-labelledby="agent-title" className="mt-20 grid items-center gap-8 scroll-mt-6 md:grid-cols-2">
          <div className="rise" style={delay(0.05)}>
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-brand-2">
              <Sparkles size={16} aria-hidden /> {t.agentShowTitle}
            </p>
            <h2 id="agent-title" className="mt-2 text-2xl font-black tracking-tight md:text-3xl">
              {t.agentShowLead}
            </h2>
            <ul className="mt-5 space-y-2">
              {t.agentShowPoints.map((x) => (
                <li key={x} className="flex gap-2 text-sm text-muted">
                  <Check size={16} className="mt-0.5 shrink-0 text-brand-2" aria-hidden /> {x}
                </li>
              ))}
            </ul>
            {/* A full page load on purpose: the demo link (?demo&agent) is read on the first paint. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/?demo&agent" className={`mt-6 inline-flex items-center gap-2 rounded-2xl btn-glow px-5 py-3 text-sm font-semibold text-white ${focusRing}`}>
              <Sparkles size={16} aria-hidden /> {t.agentShowTry}
            </a>
          </div>
          <figure className="rise glass rounded-[2rem] p-5" style={delay(0.15)} aria-label={t.agentShowTitle}>
            <div className="flex items-center gap-2 border-b border-fill/8 pb-3 font-semibold">
              <Sparkles size={16} className="text-brand-2" aria-hidden /> Closer AI
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl btn-glow px-4 py-2.5 text-white">{t.agentShowChat.user1}</p>
              <p className="max-w-[90%] rounded-2xl bg-fill/8 px-4 py-2.5">{t.agentShowChat.reply1}</p>
              <div className="max-w-[90%] rounded-2xl border border-brand/40 bg-brand/[0.06] p-3">
                <div className="flex items-center gap-1.5 font-semibold text-brand-2">
                  <Plus size={14} aria-hidden /> {t.actionLog}
                </div>
                <ul className="mt-1 space-y-0.5">
                  {t.agentShowChat.lines1.map((l) => (
                    <li key={l} className="tabular-nums">
                      {l}
                    </li>
                  ))}
                </ul>
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-xl btn-glow px-3 py-1.5 text-xs font-semibold text-white">
                  <Check size={13} aria-hidden /> {t.doIt}
                </span>
              </div>
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl btn-glow px-4 py-2.5 text-white">{t.agentShowChat.user2}</p>
              <p className="max-w-[90%] rounded-2xl bg-fill/8 px-4 py-2.5">{t.agentShowChat.reply2}</p>
            </div>
          </figure>
        </section>

        {/* Features */}
        <section aria-labelledby="features-title" className="mt-20">
          <h2 id="features-title" className="text-2xl font-black tracking-tight md:text-3xl">
            {t.featuresTitle}
          </h2>
          <div className="mt-6 grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
            <ul className="divide-y divide-fill/10">
              {t.features.map((f, i) => {
                const Icon = FEATURE_ICONS[i]
                return (
                  <li key={f.title} className="flex gap-4 py-4">
                    <Icon className="mt-0.5 shrink-0 text-brand-2" size={22} aria-hidden />
                    <div>
                      <h3 className="font-semibold">{f.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{f.body}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
            {/* The app itself, on a phone: Alex's demo. */}
            <div className="flex items-start justify-center gap-4">
              {(['insights', 'recurring'] as const).map((shot, i) => (
                <Image
                  key={shot}
                  src={`/shots/${shot}.webp`}
                  alt={t.shotAlt[shot]}
                  width={390}
                  height={780}
                  sizes="(min-width: 1024px) 220px, 44vw"
                  loading="lazy"
                  unoptimized
                  className={`h-auto w-[calc(50%-0.5rem)] max-w-[220px] rounded-[1.75rem] border border-fill/15 shadow-2xl shadow-black/40 ${i ? 'mt-12' : ''}`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" aria-labelledby="how-title" className="mt-20 scroll-mt-6">
          <h2 id="how-title" className="text-2xl font-black tracking-tight md:text-3xl">
            {t.howTitle}
          </h2>
          <p className="mt-2 text-muted">{t.howLead}</p>
          <ol className="mt-6 grid gap-3 md:grid-cols-3">
            {t.how.map((step, i) => {
              const Icon = STEP_ICONS[i]
              return (
                <li key={step.title} className="glass relative rounded-3xl p-5">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl btn-glow text-sm font-black text-white" aria-hidden>
                      {i + 1}
                    </span>
                    <Icon className="text-gold" size={20} aria-hidden />
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.body}</p>
                </li>
              )
            })}
          </ol>
        </section>

        {/* Built on AWS */}
        <section id="aws" aria-labelledby="aws-title" className="mt-20 scroll-mt-6">
          <h2 id="aws-title" className="text-2xl font-black tracking-tight md:text-3xl">
            {t.awsTitle}
          </h2>
          <p className="mt-2 text-muted">{t.awsLead}</p>
          <ul className="mt-6 grid gap-3 md:grid-cols-3">
            {t.aws.map((a, i) => {
              const Icon = AWS_ICONS[i]
              return (
                <li key={a.name} className="rounded-3xl border border-fill/10 bg-fill/[0.03] p-5">
                  <div className="flex items-center gap-2">
                    <Icon className="text-brand-2" size={20} aria-hidden />
                    <h3 className="font-bold">{a.name}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{a.body}</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={a.name}>
                    {a.tags.map((tag) => (
                      <li key={tag} className="rounded-full bg-fill/8 px-2.5 py-1 text-xs font-medium text-ink/90">
                        {tag}
                      </li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ul>
          <a
            href={lang === 'es' ? '/architecture?lang=es' : '/architecture'}
            className={`mt-6 inline-flex items-center gap-2 rounded-2xl border border-gold/40 bg-gold/10 px-5 py-3 text-sm font-semibold text-ink transition hover:bg-gold/20 ${focusRing}`}
          >
            <Code size={18} className="text-gold" aria-hidden />
            {t.archCta}
            <ArrowRight size={16} aria-hidden />
          </a>
        </section>

        {/* FAQ */}
        <section id="faq" aria-labelledby="faq-title" className="mt-20 scroll-mt-6">
          <h2 id="faq-title" className="text-2xl font-black tracking-tight md:text-3xl">
            {t.faqTitle}
          </h2>
          <div className="mt-6 space-y-2">
            {t.faq.map((f) => (
              <details key={f.q} className="glass group rounded-2xl px-5 py-4">
                <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded-md font-semibold [&::-webkit-details-marker]:hidden ${focusRing}`}>
                  <h3>{f.q}</h3>
                  <ChevronDown size={18} className="shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Last call */}
        <section aria-labelledby="cta-title" className="glass mt-20 rounded-[2rem] p-8 text-center">
          <h2 id="cta-title" className="text-2xl font-black tracking-tight md:text-3xl">
            <span className="text-gradient">{t.ctaTitle}</span>
          </h2>
          <div className="mt-6">{ctas(true)}</div>
        </section>
      </main>

      <footer className="mx-auto max-w-5xl space-y-1 px-5 pb-10 text-center text-xs text-muted">
        <p>{t.poweredBy}</p>
        <p>{t.footerNote}</p>
        <p>
          <a href={REPO_URL} className={`underline underline-offset-2 hover:text-ink ${focusRing}`} rel="noopener">
            GitHub · {REPO_URL.replace('https://', '')}
          </a>
          {' · '}
          <a href={lang === 'es' ? '/privacy?lang=es' : '/privacy'} className={`underline underline-offset-2 hover:text-ink ${focusRing}`}>
            {t.privacyLink}
          </a>
        </p>
      </footer>
    </>
  )
}
