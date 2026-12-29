'use client'
// Closer AI, the floating agent. It answers from the user's own numbers (goal, accounts, net worth,
// crypto, labels) and proposes actions — log spending, move money between accounts, add an
// account, update a value — that the user confirms with one tap. The model never touches the data:
// the server validates each proposal and only the user's tap runs it.
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeftRight, Check, Handshake, Loader2, Plus, RefreshCw, Send, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { allTags, signedOpening } from '@/lib/accounts'
import type { AgentAction, AgentReply, ChatTurn, Snapshot } from '@/lib/ai/port'
import { isYes, SETTLED } from '@/lib/words'
import { CATEGORY_META } from '@/lib/categories'
import { addDays } from '@/lib/dates'
import { errorMessage } from '@/lib/i18n'
import { formatMoney, formatPercent, oneDecimal } from '@/lib/money'

import { callAi, useCloser } from './closer-context'
import { focusRing } from './ui'

export type AgentTab = Extract<AgentAction, { type: 'open' }>['tab']

type Msg =
  | { role: 'user'; text: string }
  | { role: 'agent'; text: string; by?: 'bedrock' | 'local' | 'app'; actions: { action: AgentAction; state: 'open' | 'done' | 'skipped' | 'failed' }[] }
  | { role: 'error'; text: string; retry: string }

const SEEN_KEY = 'closer.agent.seen'

export function Agent({ onOpenTab }: { onOpenTab: (tab: AgentTab) => void }) {
  const { t, lang, goal, derived, entries, accounts, mode, addEntries, saveAccount, startDeal } = useCloser()
  // A shared link can open the agent: /?demo&agent
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('agent'))
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [seen, setSeen] = useState(() => (typeof localStorage === 'undefined' ? true : localStorage.getItem(SEEN_KEY) === derived?.today))
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])
  useEffect(() => {
    if (msgs.length > 0) endRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [msgs, busy])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const snapshot = useMemo<Snapshot | null>(() => {
    if (!goal || !derived) return null
    const since = addDays(derived.today, -89) > goal.startDate ? addDays(derived.today, -89) : goal.startDate
    const days = Math.max(1, Math.round((Date.parse(derived.today) - Date.parse(since)) / 86_400_000) + 1)
    const spent = entries.filter((e) => e.kind === 'expense' && e.date >= since).reduce((s, e) => s + e.amount, 0)
    const w = derived.wealth
    return {
      lang,
      goalTitle: goal.title,
      currency: goal.currency,
      target: goal.target,
      saved: Math.round(derived.progress.saved),
      ratio: derived.progress.ratio,
      allowance: Math.round(derived.progress.allowance),
      spentToday: derived.progress.spentToday,
      streak: derived.streak.current,
      etaDate: derived.forecast.kind === 'eta' ? derived.forecast.date : null,
      topCategories: derived.last30.byCategory.slice(0, 5).map((c) => ({ ...c, amount: Math.round(c.amount) })),
      bigExpenses: derived.last30.big,
      today: derived.today,
      monthlyIncome: goal.monthlyIncome,
      monthlySpend: Math.round((spent / days) * 30),
      accounts: w.accounts.map((r) => ({ id: r.account.id, name: r.account.name, kind: r.account.kind, balance: r.balance })),
      netWorth: { assets: w.assets, debts: w.debts, net: w.net, liquid: w.liquid, invested: w.invested, crypto: w.crypto, cryptoShare: Math.round(w.cryptoShare * 1000) / 1000 },
      recurring: derived.recurring.slice(0, 12).map((r) => ({ note: r.note, monthly: r.monthly, optional: r.optional })),
      deal: derived.deal
        ? {
            active: derived.deal.active ? { category: derived.deal.active.deal.category, limit: derived.deal.active.deal.limit, spent: derived.deal.active.spent, left: derived.deal.active.left, daysLeft: derived.deal.active.daysLeft } : undefined,
            last: derived.deal.last ? { category: derived.deal.last.deal.category, limit: derived.deal.last.deal.limit, spent: derived.deal.last.spent, state: derived.deal.last.state as 'kept' | 'missed' | 'unclear' } : undefined,
            offers: derived.deal.offers,
          }
        : undefined,
      tags: allTags(entries).slice(0, 20),
      mode: derived.mode,
      members: derived.mode === 'family' ? goal.members : undefined,
      startup:
        derived.startup && goal.mode === 'startup'
          ? {
              cash: derived.startup.cash,
              burn: derived.startup.burn,
              revenue: derived.startup.revenue,
              mrr: derived.startup.mrr,
              netBurn: derived.startup.netBurn,
              runwayMonths: derived.startup.runwayMonths,
              runwayGoalMonths: goal.target,
              zeroCashDate: derived.startup.zeroCashDate,
              cac: derived.startup.cac,
              arpu: derived.startup.arpu,
              ltv: derived.startup.ltv,
              ltvToCac: derived.startup.ltvToCac,
              paybackMonths: derived.startup.paybackMonths,
              topBurn: derived.startup.burnByCategory.slice(0, 5).map((c) => ({ category: c.category, amount: c.amount })),
              capTable: goal.startup?.capTable ?? [],
            }
          : undefined,
    }
  }, [goal, derived, entries, lang])

  if (!goal || !derived || !snapshot) return null
  const m = (n: number) => formatMoney(n, goal.currency, lang)
  const nameOf = (id?: string) => accounts.find((a) => a.id === id)?.name ?? '?'
  const left = derived.progress.allowance - derived.progress.spentToday

  const toggle = () => {
    setOpen((o) => !o)
    if (!seen) {
      localStorage.setItem(SEEN_KEY, derived.today)
      setSeen(true)
    }
  }

  const ask = async (q: string) => {
    if (!q.trim() || busy) return
    const history: ChatTurn[] = msgs.filter((x) => x.role !== 'error').map((x) => ({ role: x.role === 'user' ? 'user' : 'agent', text: x.role === 'agent' && (x.text === t.yesDone || x.actions.some((a) => a.state === 'done')) ? `${SETTLED} ${x.text}` : x.text }))
    // «Yes» to an open proposal is its button.
    const last = msgs.at(-1)
    if (isYes(q) && last?.role === 'agent') {
      const open = last.actions.flatMap((a, i) => (a.state === 'open' && a.action.type !== 'open' ? [i] : []))
      if (open.length) {
        setText('')
        setBusy(true)
        const states = []
        for (const i of open) states.push(await settle(msgs.length - 1, i, true))
        const text = states.every((x) => x === 'done') ? t.yesDone : t.errorGeneric
        setMsgs((all) => [...all, { role: 'user', text: q }, { role: 'agent', text, actions: [] }])
        setBusy(false)
        return
      }
    }
    setMsgs((all) => [...all, { role: 'user', text: q }])
    setText('')
    setBusy(true)
    try {
      const res = await callAi<AgentReply & { provider?: string }>('/api/ai/agent', mode, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: q, snapshot, history }),
      }).catch(async (e: unknown) => {
        // No connection: the rules answer from the same numbers, here in the browser.
        if (!(e instanceof Error) || e.message !== 'network') throw e
        const { LocalAi } = await import('@/lib/ai/local')
        const { by, ...reply } = await new LocalAi().agent(q, snapshot, history)
        return { ...reply, provider: by ?? 'local' }
      })
      setMsgs((all) => [...all, { role: 'agent', text: res.answer, by: res.provider === 'bedrock' || res.provider === 'local' || res.provider === 'app' ? res.provider : undefined, actions: res.actions.map((action) => ({ action, state: 'open' as const })) }])
    } catch (e) {
      setMsgs((all) => [...all, { role: 'error', text: errorMessage(t, e instanceof Error ? e.message : '', 'agent'), retry: q }])
    } finally {
      setBusy(false)
    }
  }

  const run = async (a: AgentAction) => {
    const today = derived.today
    switch (a.type) {
      case 'add_entries':
        return addEntries(a.entries.map((e) => ({ date: today, kind: e.kind, amount: e.amount, category: e.category, note: e.note, source: 'text' as const, accountId: e.accountId, ...(e.tags ? { tags: e.tags } : {}) })))
      case 'transfer':
        return addEntries([{ date: today, kind: 'transfer', amount: a.amount, category: 'transfer', note: a.note, source: 'text', accountId: a.fromAccountId, toAccountId: a.toAccountId }])
      case 'add_account':
        return void (await saveAccount({ id: '', name: a.name, kind: a.kind, openingBalance: signedOpening(a.kind, a.balance) }))
      case 'update_balance': {
        const acc = derived.wealth.accounts.find((r) => r.account.id === a.accountId)
        if (!acc) throw new Error('missing')
        const delta = Math.round((signedOpening(acc.account.kind, a.balance) - acc.balance) * 100) / 100
        if (delta === 0) return
        return addEntries([{ date: today, kind: 'adjustment', amount: delta, category: 'adjustment', note: lang === 'es' ? 'Saldo actualizado' : 'Balance updated', source: 'text', accountId: a.accountId }])
      }
      case 'start_deal': {
        // Only a deal the app itself offers right now can start.
        const offer = derived.deal?.offers.find((o) => o.category === a.category && o.limit === a.limit)
        if (!offer) throw new Error('missing')
        return startDeal(offer)
      }
      case 'open':
        setOpen(false)
        return onOpenTab(a.tab)
    }
  }

  const settle = async (mi: number, ai: number, confirm: boolean) => {
    const msg = msgs[mi]
    if (msg?.role !== 'agent') return 'failed'
    let state: 'done' | 'skipped' | 'failed' = 'skipped'
    if (confirm) {
      try {
        await run(msg.actions[ai].action)
        state = 'done'
      } catch {
        state = 'failed'
      }
    }
    setMsgs((all) => all.map((x, i) => (i === mi && x.role === 'agent' ? { ...x, actions: x.actions.map((y, j) => (j === ai ? { ...y, state } : y)) } : x)))
    return state
  }

  const describe = (a: AgentAction) => {
    switch (a.type) {
      case 'add_entries':
        return {
          icon: <Plus size={15} aria-hidden />,
          title: t.actionLog,
          lines: a.entries.map((e) => `${CATEGORY_META[e.category].emoji} ${e.note} ${e.kind === 'income' ? '+' : '−'}${m(e.amount)}${e.accountId ? ` · ${nameOf(e.accountId)}` : ''}${e.tags?.length ? ` · ${e.tags.map((x) => `#${x}`).join(' ')}` : ''}`),
        }
      case 'transfer':
        return { icon: <ArrowLeftRight size={15} aria-hidden />, title: t.actionTransfer, lines: [`${nameOf(a.fromAccountId)} → ${nameOf(a.toAccountId)} · ${m(a.amount)}`] }
      case 'add_account':
        return { icon: <Plus size={15} aria-hidden />, title: t.actionNewAccount, lines: [`${a.name} · ${t.accountKinds[a.kind]} · ${m(a.balance)}`] }
      case 'update_balance': {
        const now = derived.wealth.accounts.find((r) => r.account.id === a.accountId)?.balance ?? 0
        return { icon: <RefreshCw size={15} aria-hidden />, title: t.actionUpdate, lines: [`${nameOf(a.accountId)}: ${m(Math.abs(now))} → ${m(a.balance)}`] }
      }
      case 'start_deal':
        return { icon: <Handshake size={15} aria-hidden />, title: t.deal.title, lines: [`${CATEGORY_META[a.category].emoji} ${t.deal.line.replace('{category}', CATEGORY_META[a.category][lang]).replace('{limit}', m(a.limit)).replace('{usual}', m(a.usual))}`] }
      case 'open':
        return { icon: <Sparkles size={15} aria-hidden />, title: t.actionOpen, lines: [a.tab === 'insights' || a.tab === 'wealth' ? t.tabsMore[a.tab] : t.tabs[a.tab === 'log' ? 'log' : a.tab]] }
    }
  }

  return (
    <>
      {/* On a computer the panel opens to the side, so the numbers it talks about stay in sight. */}
      {/* Docked at the end of the tab bar, in a box as wide as the bar (so it lines up at any zoom)
          that leaves it room: it never covers content. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-lg justify-end px-4 pb-[calc(max(1rem,env(safe-area-inset-bottom))+0.375rem)]">
        <AnimatePresence>
          {!open && (
            <motion.button
              key="fab"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              onClick={toggle}
              aria-label={t.agentOpen}
              title={t.agentOpen}
              className={`btn-glow pointer-events-auto relative grid h-14 w-14 place-items-center rounded-full text-white shadow-2xl ${focusRing}`}
            >
              <Sparkles size={22} aria-hidden />
              {!seen && <span className="absolute right-1 top-1 h-3 w-3 rounded-full border-2 border-bg bg-gold" aria-hidden />}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            key="panel"
            role="dialog"
            aria-label={t.agentName}
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            exit={{ y: '110%' }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85vh] max-w-lg flex-col rounded-t-3xl border border-fill/12 bg-panel shadow-2xl shadow-black/60 sm:bottom-4 sm:rounded-3xl lg:mr-6 lg:w-[27rem] xl:mr-[max(1.5rem,calc((100vw-64rem)/2-6rem))]"
          >
            <header className="flex items-center justify-between gap-2 border-b border-fill/8 px-5 py-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <Sparkles size={18} className="text-brand-2" aria-hidden /> {t.agentName}
              </h2>
              <button onClick={() => setOpen(false)} aria-label={t.agentClose} className={`grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-fill/8 hover:text-ink ${focusRing}`}>
                <X size={18} aria-hidden />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-2xl bg-fill/5 p-2">
                  <div className="font-bold tabular-nums text-ink">
                    {/* A startup's goal is months of runway: show them, as the ring does, not the cash ratio. */}
                    {derived.startup
                      ? derived.startup.runwayMonths === null
                        ? '∞'
                        : `${oneDecimal(derived.startup.runwayMonths, lang)}/${goal.target}`
                      : formatPercent(derived.progress.ratio, lang)}
                  </div>
                  <div className="text-muted">{goal.title.length > 18 ? `${goal.title.slice(0, 17)}…` : goal.title}</div>
                </div>
                {derived.startup ? (
                  // A startup has no daily allowance: its second number is the net burn.
                  <div className="rounded-2xl bg-fill/5 p-2">
                    <div className="font-bold tabular-nums text-ink">{m(Math.abs(derived.startup.netBurn))}</div>
                    <div className="text-muted">{derived.startup.netBurn > 0 ? t.agentNetBurn : t.agentNetProfit}</div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-fill/5 p-2">
                    {/* Same figure, to the cent, as «left to spend today» on Today. */}
                    <div className={`font-bold tabular-nums ${left >= 0 ? 'text-ink' : 'text-rose-300'}`}>{m(Math.abs(left))}</div>
                    <div className="text-muted">{left >= 0 ? t.remindLeft : t.remindOver}</div>
                  </div>
                )}
                <div className="rounded-2xl bg-fill/5 p-2">
                  <div className="font-bold tabular-nums text-ink">{accounts.length ? m(Math.round(derived.wealth.net)) : '—'}</div>
                  <div className="text-muted">{t.netWorth}</div>
                </div>
              </div>

              {msgs.length === 0 && (
                <>
                  <p className="text-sm text-muted">{t.agentIntro}</p>
                  <div className="flex flex-wrap gap-2">
                    {/* A startup asks a CFO's questions, not a household's. */}
                    {(derived.mode === 'startup' ? t.agentChipsStartup : t.agentChips).map((c) => (
                      <button key={c} onClick={() => void ask(c)} className={`rounded-full border border-fill/12 bg-fill/5 px-3 py-1.5 text-left text-sm hover:bg-fill/10 ${focusRing}`}>
                        {c}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {msgs.map((msg, mi) => (
                <motion.div key={mi} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={msg.role === 'user' ? 'flex justify-end' : ''}>
                  <div
                    className={`max-w-[90%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${msg.role === 'user' ? 'btn-glow text-white' : msg.role === 'error' ? 'border border-rose-400/30 bg-rose-400/10 text-rose-100' : 'bg-fill/8'}`}
                  >
                    {msg.role === 'agent' ? <Reply text={msg.text} /> : msg.text}
                    {msg.role === 'error' && !busy && (
                      <button onClick={() => void ask(msg.retry)} className={`ml-2 rounded-md font-semibold underline ${focusRing}`}>
                        {t.retry}
                      </button>
                    )}
                  </div>
                  {/* Who wrote the answer: the model on Bedrock, Closer's own arithmetic, or the local rules when the model failed. */}
                  {msg.role === 'agent' && msg.by && !msg.text.includes('findahelpline.com') && (
                    <p className="mt-1 flex items-center gap-1 px-1 text-[11px] text-muted">
                      <Sparkles size={11} aria-hidden /> {msg.by === 'bedrock' ? t.agentByBedrock : msg.by === 'app' ? t.agentByApp : t.agentByLocal}
                    </p>
                  )}
                  {msg.role === 'agent' &&
                    msg.actions.map(({ action, state }, ai) => {
                      const d = describe(action)
                      return (
                        <div key={ai} className="mt-2 max-w-[90%] rounded-2xl border border-brand/40 bg-brand/[0.06] p-3 text-sm">
                          <div className="flex items-center gap-2 font-semibold text-brand-2">
                            {d.icon} {d.title}
                          </div>
                          <ul className="mt-1 space-y-0.5 text-ink">
                            {d.lines.map((l, k) => (
                              <li key={k} className="tabular-nums">
                                {l}
                              </li>
                            ))}
                          </ul>
                          <div className="mt-2 flex items-center gap-2">
                            {state === 'open' ? (
                              <>
                                <button onClick={() => void settle(mi, ai, true)} className={`btn-glow inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white ${focusRing}`}>
                                  <Check size={14} aria-hidden /> {action.type === 'open' ? t.actionOpen : t.doIt}
                                </button>
                                {action.type !== 'open' && (
                                  <button onClick={() => void settle(mi, ai, false)} className={`rounded-xl px-3 py-1.5 text-xs font-semibold text-muted hover:bg-fill/8 ${focusRing}`}>
                                    {t.skip}
                                  </button>
                                )}
                              </>
                            ) : (
                              <span className={`text-xs font-semibold ${state === 'done' ? 'text-emerald-300' : state === 'failed' ? 'text-rose-300' : 'text-muted'}`}>
                                {state === 'done' ? `✓ ${t.doneAction}` : state === 'failed' ? t.errorGeneric : t.skippedAction}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                </motion.div>
              ))}
              {busy && (
                <div className="inline-flex items-center gap-2 rounded-2xl bg-fill/8 px-4 py-3 text-sm text-muted">
                  <Loader2 size={14} className="animate-spin" aria-hidden /> {t.thinking}
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void ask(text)
              }}
              className="flex gap-2 border-t border-fill/8 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t.agentPlaceholder}
                aria-label={t.agentPlaceholder}
                maxLength={400}
                className="min-w-0 flex-1 rounded-2xl border border-fill/10 bg-fill/5 px-4 py-3 text-base outline-none placeholder:text-muted/80 focus:border-brand sm:text-sm"
              />
              <button className={`btn-glow grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white disabled:opacity-50 ${focusRing}`} disabled={busy || !text.trim()} aria-label={t.send} title={t.send}>
                {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Send size={18} aria-hidden />}
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** A reply as text; in the one that says where to find help (src/lib/ai/care.ts), each line is one tap away. */
function Reply({ text }: { text: string }) {
  if (!text.includes('findahelpline.com')) return text
  return text.split(/(findahelpline\.com|\b(?:988|106)\b)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part === 'findahelpline.com' ? 'https://findahelpline.com' : `tel:${part}`} {...(part === 'findahelpline.com' ? { target: '_blank', rel: 'noreferrer' } : {})} className={`rounded font-semibold underline ${focusRing}`}>
        {part}
      </a>
    ) : (
      part
    ),
  )
}
