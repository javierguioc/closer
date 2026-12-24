'use client'
// «Wealth»: what you own and what you owe, account by account, added up into your net worth.
// Add an account, move money between two of them (a transfer never changes the net worth), or
// set an account's value today (an investment that moved): that is recorded as a value update,
// never as spending, so the goal only counts what you really earned and spent.
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeftRight, Bitcoin, Check, ChartLine, CreditCard, HandCoins, House, Landmark, PiggyBank, Plus, Sunrise, Trash2, Wallet, type LucideIcon } from 'lucide-react'
import { useState } from 'react'

import { signedOpening } from '@/lib/accounts'
import { isoToday } from '@/lib/demo'
import { formatMoney, formatPercent } from '@/lib/money'
import { ACCOUNT_KINDS, LIABILITY_KINDS, type Account, type AccountKind } from '@/lib/types'

import { useCloser } from './closer-context'
import { Counter } from './motion-ui'
import { Button, Card, focusRing, Pill } from './ui'

export const KIND_ICON: Record<AccountKind, LucideIcon> = {
  cash: Wallet,
  checking: Landmark,
  savings: PiggyBank,
  investment: ChartLine,
  crypto: Bitcoin,
  retirement: Sunrise,
  property: House,
  credit: CreditCard,
  loan: HandCoins,
}

type Group = 'liquid' | 'invested' | 'crypto' | 'property' | 'debts'
const GROUP_OF: Record<AccountKind, Group> = {
  cash: 'liquid',
  checking: 'liquid',
  savings: 'liquid',
  investment: 'invested',
  retirement: 'invested',
  crypto: 'crypto',
  property: 'property',
  credit: 'debts',
  loan: 'debts',
}
const GROUPS: Group[] = ['liquid', 'invested', 'crypto', 'property', 'debts']
// Shades of the one brand hue, gold for crypto: the split reads at a glance without a rainbow.
const GROUP_COLOR: Record<Exclude<Group, 'debts'>, string> = {
  liquid: 'var(--ring-a)',
  invested: 'var(--ring-b)',
  crypto: 'var(--gold)',
  property: 'var(--ring-c)',
}

type Panel = { kind: 'new'; preset?: AccountKind } | { kind: 'edit'; id: string } | { kind: 'transfer' } | null

export function Wealth() {
  const { t, lang, goal, derived, accounts } = useCloser()
  const [panel, setPanel] = useState<Panel>(null)
  if (!goal || !derived) return null
  const w = derived.wealth
  const m = (n: number, compact = false) => formatMoney(n, goal.currency, lang, compact)
  const split = (['liquid', 'invested', 'crypto', 'property'] as const)
    .map((g) => ({ g, v: w.accounts.filter((r) => GROUP_OF[r.account.kind] === g).reduce((s, r) => s + Math.max(0, r.balance), 0) }))
    .filter((x) => x.v > 0)

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[2fr_3fr] lg:items-start lg:gap-5 lg:space-y-0">
      <Card label={t.netWorth}>
        <div className="text-sm text-muted">{t.netWorth}</div>
        <div className="mt-1 text-4xl font-black tracking-tight">
          <Counter value={w.net} format={(n) => m(Math.round(n))} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl bg-fill/5 p-3">
            <div className="text-xs text-muted">{t.assets}</div>
            <div className="font-bold tabular-nums">{m(w.assets)}</div>
          </div>
          <div className="rounded-2xl bg-fill/5 p-3">
            <div className="text-xs text-muted">{t.debts}</div>
            <div className="font-bold tabular-nums text-rose-300">{w.debts > 0 ? `−${m(w.debts)}` : m(0)}</div>
          </div>
        </div>
        {split.length > 0 && (
          <>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-fill/8" role="img" aria-label={split.map((x) => `${t.accountGroups[x.g]} ${Math.round((x.v / w.assets) * 100)}%`).join(', ')}>
              {split.map((x) => (
                <motion.div key={x.g} initial={{ width: 0 }} animate={{ width: `${(x.v / w.assets) * 100}%` }} transition={{ duration: 0.9 }} style={{ background: GROUP_COLOR[x.g] }} />
              ))}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {split.map((x) => (
                <li key={x.g} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: GROUP_COLOR[x.g] }} aria-hidden />
                  {t.accountGroups[x.g]} · <span className="tabular-nums text-ink">{m(x.v, true)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {w.crypto > 0 && (
          <div className="mt-3">
            <Pill tone={w.cryptoShare > 0.1 ? 'gold' : 'neutral'}>
              <Bitcoin size={13} aria-hidden /> {formatPercent(w.cryptoShare, lang)} {t.cryptoShare}
            </Pill>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">{t.accountsTitle}</h2>
        <div className={`mt-3 grid gap-2 ${accounts.length >= 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {accounts.length >= 2 && (
            <Button variant="soft" className="whitespace-nowrap px-3 py-2.5" onClick={() => setPanel(panel?.kind === 'transfer' ? null : { kind: 'transfer' })} aria-expanded={panel?.kind === 'transfer'}>
              <ArrowLeftRight size={15} aria-hidden /> {t.transfer}
            </Button>
          )}
          <Button className="whitespace-nowrap px-3 py-2.5" onClick={() => setPanel(panel?.kind === 'new' ? null : { kind: 'new' })} aria-expanded={panel?.kind === 'new'}>
            <Plus size={15} aria-hidden /> {t.addAccount}
          </Button>
        </div>

        <AnimatePresence initial={false}>
          {panel?.kind === 'transfer' && (
            <motion.div key="transfer" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <TransferForm onDone={() => setPanel(null)} />
            </motion.div>
          )}
          {panel?.kind === 'new' && (
            <motion.div key="new" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <AccountForm preset={panel.preset} onDone={() => setPanel(null)} />
            </motion.div>
          )}
        </AnimatePresence>

        {accounts.length === 0 && panel === null && (
          <div className="mt-4 rounded-2xl border border-dashed border-fill/15 p-4">
            <div className="font-semibold">{t.noAccounts}</div>
            <p className="mt-1 text-sm text-muted">{t.noAccountsBody}</p>
            <div className="mt-3 text-xs text-muted">{t.quickAccounts}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {(['checking', 'savings', 'cash', 'crypto', 'credit'] as AccountKind[]).map((k) => {
                const Icon = KIND_ICON[k]
                return (
                  <button key={k} onClick={() => setPanel({ kind: 'new', preset: k })} className={`inline-flex items-center gap-1.5 rounded-full border border-fill/12 bg-fill/5 px-3 py-1.5 text-sm hover:bg-fill/10 ${focusRing}`}>
                    <Icon size={14} aria-hidden /> {t.accountKinds[k]}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-4">
          {GROUPS.map((g) => {
            const rows = w.accounts.filter((r) => GROUP_OF[r.account.kind] === g)
            if (!rows.length) return null
            const total = rows.reduce((s, r) => s + r.balance, 0)
            return (
              <div key={g}>
                <div className="flex items-baseline justify-between text-xs font-semibold uppercase tracking-wide text-muted">
                  <h3>{t.accountGroups[g]}</h3>
                  <span className="tabular-nums">{total < 0 ? `−${m(-total)}` : m(total)}</span>
                </div>
                <ul className="mt-1 divide-y divide-fill/5">
                  {rows.map(({ account, balance }) => {
                    const Icon = KIND_ICON[account.kind]
                    const open = panel?.kind === 'edit' && panel.id === account.id
                    return (
                      <li key={account.id}>
                        <button
                          onClick={() => setPanel(open ? null : { kind: 'edit', id: account.id })}
                          aria-expanded={open}
                          className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-left transition hover:bg-fill/[0.04] ${focusRing}`}
                        >
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-fill/[0.06] text-brand-2" aria-hidden>
                            <Icon size={18} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{account.name}</span>
                            <span className="text-xs text-muted">{t.accountKinds[account.kind]}</span>
                          </span>
                          <span className={`pr-1 text-sm font-semibold tabular-nums ${balance < 0 ? 'text-rose-300' : ''}`}>{balance < 0 ? `−${m(-balance)}` : m(balance)}</span>
                        </button>
                        <AnimatePresence initial={false}>
                          {open && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                              <AccountForm account={account} balance={balance} onDone={() => setPanel(null)} />
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}

const field = `w-full rounded-xl border border-fill/10 bg-fill/5 px-3 py-2 text-sm outline-none focus:border-brand ${focusRing}`
const toNumber = (s: string) => Number(s.replace(/[^\d.,-]/g, '').replace(',', '.'))

/** New account, or edit one: name, type and its balance today. */
function AccountForm({ account, balance = 0, preset, onDone }: { account?: Account; balance?: number; preset?: AccountKind; onDone: () => void }) {
  const { t, lang, goal, saveAccount, deleteAccount, addEntries } = useCloser()
  const [name, setName] = useState(account?.name ?? (preset ? t.accountKinds[preset] : ''))
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? preset ?? 'checking')
  const [amount, setAmount] = useState(String(Math.abs(balance)))
  const [busy, setBusy] = useState(false)
  const value = toNumber(amount)
  const valid = name.trim().length > 0 && Number.isFinite(value) && value >= 0
  const owed = LIABILITY_KINDS.has(kind)

  const save = async () => {
    if (!valid || !goal) return
    setBusy(true)
    try {
      if (!account) {
        await saveAccount({ id: '', name: name.trim(), kind, openingBalance: signedOpening(kind, value) })
      } else {
        await saveAccount({ ...account, name: name.trim(), kind })
        const delta = Math.round((signedOpening(kind, value) - balance) * 100) / 100
        if (delta !== 0) {
          await addEntries([
            { date: isoToday(), kind: 'adjustment', amount: delta, category: 'adjustment', note: lang === 'es' ? 'Saldo actualizado' : 'Balance updated', source: 'manual', accountId: account.id },
          ])
        }
      }
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      className="my-2 space-y-2 rounded-2xl border border-brand/40 bg-fill/[0.04] p-3"
      aria-label={account ? `${t.edit}: ${account.name}` : t.addAccount}
    >
      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <span className="text-xs text-muted">{t.accountName}</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted">{t.accountKind}</span>
          <select className={field} value={kind} onChange={(e) => setKind(e.target.value as AccountKind)}>
            {ACCOUNT_KINDS.map((k) => (
              <option key={k} value={k} className="bg-bg text-ink">
                {t.accountKinds[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-muted">
          {owed ? t.owedNow : t.balanceNow} ({goal?.currency})
        </span>
        <input className={`${field} tabular-nums`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" aria-invalid={!valid} />
      </label>
      {account && <p className="text-xs text-muted">{t.openingHint}</p>}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" className="px-4 py-2" disabled={busy || !valid}>
          <Check size={15} aria-hidden /> {t.save}
        </Button>
        <Button type="button" variant="ghost" className="px-4 py-2" onClick={onDone}>
          {t.cancel}
        </Button>
        {account && (
          <button
            type="button"
            title={t.deleteAccountHint}
            onClick={() => void deleteAccount(account.id).then(onDone)}
            className={`ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-400/10 ${focusRing}`}
          >
            <Trash2 size={15} aria-hidden /> {t.deleteAccount}
          </button>
        )}
      </div>
    </form>
  )
}

/** Money moved between two accounts: one entry, out of one and into the other. */
function TransferForm({ onDone }: { onDone: () => void }) {
  const { t, goal, accounts, addEntries } = useCloser()
  const [from, setFrom] = useState(accounts.find((a) => a.kind === 'checking')?.id ?? accounts[0]?.id ?? '')
  const [to, setTo] = useState(accounts.find((a) => a.kind === 'savings')?.id ?? accounts.find((a) => a.id !== from)?.id ?? '')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(isoToday())
  const [busy, setBusy] = useState(false)
  const value = toNumber(amount)
  const valid = from && to && from !== to && Number.isFinite(value) && value > 0

  const save = async () => {
    if (!valid) return
    setBusy(true)
    try {
      await addEntries([{ date, kind: 'transfer', amount: value, category: 'transfer', note: note.trim() || t.transfer, source: 'manual', accountId: from, toAccountId: to }])
      onDone()
    } finally {
      setBusy(false)
    }
  }

  const select = (value: string, set: (v: string) => void, label: string) => (
    <label className="block space-y-1">
      <span className="text-xs text-muted">{label}</span>
      <select className={field} value={value} onChange={(e) => set(e.target.value)}>
        {accounts.map((a) => (
          <option key={a.id} value={a.id} className="bg-bg text-ink">
            {a.name}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
      className="my-3 space-y-2 rounded-2xl border border-brand/40 bg-fill/[0.04] p-3"
      aria-label={t.transfer}
    >
      <div className="grid grid-cols-2 gap-2">
        {select(from, setFrom, t.from)}
        {select(to, setTo, t.to)}
      </div>
      <div className="grid grid-cols-[7rem_1fr] gap-2">
        <label className="block space-y-1">
          <span className="text-xs text-muted">
            {t.amount} ({goal?.currency})
          </span>
          <input className={`${field} tabular-nums`} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" autoFocus />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted">{t.note}</span>
          <input className={field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder={t.transfer} />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-muted">{t.date}</span>
        <input type="date" className={field} value={date} max={isoToday()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="flex gap-2 pt-1">
        <Button type="submit" className="px-4 py-2" disabled={busy || !valid}>
          <ArrowLeftRight size={15} aria-hidden /> {t.transfer}
        </Button>
        <Button type="button" variant="ghost" className="px-4 py-2" onClick={onDone}>
          {t.cancel}
        </Button>
      </div>
    </form>
  )
}
