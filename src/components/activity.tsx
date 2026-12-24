'use client'
// Every entry in one place: spending, income, transfers between accounts and value updates, with
// filters by account, label and type. Tap an entry to edit its amount, note, category, account
// and labels; delete has an undo. Today shows the latest few with the same list.
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, FileUp, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { allTags } from '@/lib/accounts'
import { CATEGORY_META } from '@/lib/categories'
import { formatDay } from '@/lib/i18n'
import { formatMoney } from '@/lib/money'
import { CATEGORIES, type Category, type Entry, type EntryKind } from '@/lib/types'

import { useCloser } from './closer-context'
import { LogBox } from './log'
import { StatementImport } from './statement'
import { Button, Card, focusRing } from './ui'

/** The list of entries with inline editing and undo for deletes. */
export function EntryList({ entries, empty }: { entries: Entry[]; empty: string }) {
  const { t, lang, goal, accounts, deleteEntry, addEntries } = useCloser()
  const [editing, setEditing] = useState<string | null>(null)
  const [undo, setUndo] = useState<Entry | null>(null)

  useEffect(() => {
    if (!undo) return
    const id = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(id)
  }, [undo])

  if (!goal) return null
  const m = (n: number) => formatMoney(n, goal.currency, lang)
  const name = (id?: string) => accounts.find((a) => a.id === id)?.name

  const remove = async (e: Entry) => {
    setEditing(null)
    await deleteEntry(e.id)
    setUndo(e)
  }
  const restore = async () => {
    if (!undo) return
    const { id, ...rest } = undo
    setUndo(null)
    // A fresh id comes back from the store; the old one is gone with the deleted row.
    void id
    await addEntries([rest])
  }

  return (
    <>
      {entries.length === 0 && <p className="text-sm text-muted">{empty}</p>}
      <ul className="divide-y divide-fill/5">
        {entries.map((e) => {
          const meta = CATEGORY_META[e.category]
          const sign = e.kind === 'income' ? '+' : e.kind === 'expense' ? '−' : e.kind === 'adjustment' ? (e.amount >= 0 ? '+' : '−') : ''
          const where = e.kind === 'transfer' ? `${name(e.accountId) ?? '?'} → ${name(e.toAccountId) ?? '?'}` : name(e.accountId)
          return editing === e.id ? (
            <li key={e.id} className="py-2">
              <EntryEditor entry={e} onClose={() => setEditing(null)} onDelete={() => void remove(e)} />
            </li>
          ) : (
            <li key={e.id}>
              <button
                onClick={() => setEditing(e.id)}
                className={`flex w-full items-center gap-3 rounded-xl py-2.5 text-left transition hover:bg-fill/[0.04] ${focusRing}`}
              >
                {/* The name is the visible text plus what the tap does, so voice control finds it. */}
                <span className="sr-only">{t.edit}: </span>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-fill/[0.06] text-lg" aria-hidden>
                  {meta.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{e.note}</span>
                  <span className="block truncate text-xs text-muted">
                    {formatDay(e.date, lang, { day: 'numeric', month: 'short' })} · {lang === 'es' ? meta.es : meta.en}
                    {where ? ` · ${where}` : ''}
                    {e.tags?.length ? ` · ${e.tags.map((x) => `#${x}`).join(' ')}` : ''}
                  </span>
                </span>
                <span className={`pr-1 text-sm font-semibold tabular-nums ${e.kind === 'income' || (e.kind === 'adjustment' && e.amount > 0) ? 'text-emerald-300' : e.kind === 'transfer' ? 'text-muted' : ''}`}>
                  {sign}
                  {m(Math.abs(e.amount))}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
        <AnimatePresence>
          {undo && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              role="status"
              className="pointer-events-auto flex items-center gap-4 rounded-2xl border border-fill/15 bg-panel/95 px-4 py-2.5 text-sm shadow-2xl shadow-black/60 backdrop-blur-xl"
            >
              <span>{t.deleted}</span>
              <button onClick={() => void restore()} className={`inline-flex items-center gap-1 rounded-lg font-semibold text-brand-2 hover:underline ${focusRing}`}>
                <Undo2 size={15} aria-hidden /> {t.undo}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  )
}

/** Inline editor for one entry; transfers edit both accounts. Delete lives here too (with undo). */
function EntryEditor({ entry, onClose, onDelete }: { entry: Entry; onClose: () => void; onDelete: () => void }) {
  const { t, lang, goal, accounts, updateEntry } = useCloser()
  const [amount, setAmount] = useState(String(Math.abs(entry.amount)))
  const [note, setNote] = useState(entry.note)
  const [category, setCategory] = useState<Category>(entry.category)
  const [accountId, setAccountId] = useState(entry.accountId ?? '')
  const [toAccountId, setToAccountId] = useState(entry.toAccountId ?? '')
  const [tags, setTags] = useState((entry.tags ?? []).join(', '))
  const [busy, setBusy] = useState(false)
  const value = Number(amount.replace(/[^\d.,]/g, '').replace(',', '.'))
  const isTransfer = entry.kind === 'transfer'
  const valid = Number.isFinite(value) && value > 0 && (!isTransfer || (accountId && toAccountId && accountId !== toAccountId))
  const field = `w-full rounded-xl border border-fill/10 bg-fill/5 px-3 py-2 text-sm outline-none focus:border-brand ${focusRing}`
  const options: Category[] = entry.kind === 'expense' ? CATEGORIES : [entry.category]

  const save = async () => {
    if (!valid) return
    setBusy(true)
    try {
      const labels = [...new Set(tags.split(/[,\s#]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))].slice(0, 5)
      await updateEntry({
        ...entry,
        // A value update keeps its sign (a fall stays a fall).
        amount: entry.kind === 'adjustment' && entry.amount < 0 ? -value : value,
        note: note.trim() || entry.note,
        category,
        accountId: accountId || undefined,
        toAccountId: isTransfer ? toAccountId || undefined : undefined,
        tags: labels.length ? labels : undefined,
      })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const accountSelect = (value: string, set: (v: string) => void, label: string, allowNone: boolean) => (
    <label className="block space-y-1">
      <span className="text-xs text-muted">{label}</span>
      <select className={field} value={value} onChange={(ev) => set(ev.target.value)}>
        {allowNone && (
          <option value="" className="bg-bg text-ink">
            {t.noAccount}
          </option>
        )}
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
      onSubmit={(ev) => {
        ev.preventDefault()
        void save()
      }}
      onKeyDown={(ev) => {
        if (ev.key === 'Escape') onClose()
      }}
      className="space-y-2 rounded-2xl border border-brand/40 bg-fill/[0.04] p-3"
      aria-label={`${t.edit}: ${entry.note}`}
    >
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <label className="block space-y-1">
          <span className="text-xs text-muted">{t.note}</span>
          <input className={field} value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={80} autoFocus />
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted">
            {t.amount} ({goal?.currency})
          </span>
          <input className={`${field} tabular-nums`} value={amount} onChange={(ev) => setAmount(ev.target.value)} inputMode="decimal" aria-invalid={!valid} />
        </label>
      </div>
      {entry.kind === 'expense' && (
        <label className="block space-y-1">
          <span className="text-xs text-muted">{t.category}</span>
          <select className={field} value={category} onChange={(ev) => setCategory(ev.target.value as Category)}>
            {options.map((c) => (
              <option key={c} value={c} className="bg-bg text-ink">
                {CATEGORY_META[c].emoji} {lang === 'es' ? CATEGORY_META[c].es : CATEGORY_META[c].en}
              </option>
            ))}
          </select>
        </label>
      )}
      {accounts.length > 0 &&
        (isTransfer ? (
          <div className="grid grid-cols-2 gap-2">
            {accountSelect(accountId, setAccountId, t.from, false)}
            {accountSelect(toAccountId, setToAccountId, t.to, false)}
          </div>
        ) : (
          accountSelect(accountId, setAccountId, t.paidWith, true)
        ))}
      <label className="block space-y-1">
        <span className="text-xs text-muted">{t.labels}</span>
        <input className={field} value={tags} onChange={(ev) => setTags(ev.target.value)} placeholder={t.labelsHint} maxLength={80} />
      </label>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" className="px-4 py-2" disabled={busy || !valid}>
          <Check size={15} aria-hidden /> {t.save}
        </Button>
        <Button type="button" variant="ghost" className="px-4 py-2" onClick={onClose}>
          {t.cancel}
        </Button>
        <button type="button" onClick={onDelete} className={`ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-rose-300 hover:bg-rose-400/10 ${focusRing}`}>
          <Trash2 size={15} aria-hidden /> {t.delete}
        </button>
      </div>
    </form>
  )
}

const PAGE = 40

/** The Activity tab: log box on top, then every entry with filters. */
export function Activity() {
  const { t, accounts, entries } = useCloser()
  const [account, setAccount] = useState('')
  const [tag, setTag] = useState('')
  const [kind, setKind] = useState<EntryKind | ''>('')
  const [shown, setShown] = useState(PAGE)
  const [importing, setImporting] = useState(false)
  const tags = useMemo(() => allTags(entries), [entries])

  const filtered = useMemo(
    () =>
      [...entries]
        .filter((e) => !account || e.accountId === account || e.toAccountId === account)
        .filter((e) => !tag || e.tags?.includes(tag))
        .filter((e) => !kind || e.kind === kind)
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [entries, account, tag, kind],
  )

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${focusRing} ${active ? 'border-brand/60 bg-brand/15 text-ink' : 'border-fill/12 bg-fill/5 text-muted hover:text-ink'}`

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[2fr_3fr] lg:items-start lg:gap-5 lg:space-y-0">
      <div className="space-y-4 lg:sticky lg:top-4">
        <LogBox compact />
        {importing && <StatementImport onClose={() => setImporting(false)} />}
      </div>
      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">{t.activityTitle}</h2>
          {!importing && (
            <Button variant="soft" className="px-3 py-2 text-xs" onClick={() => setImporting(true)}>
              <FileUp size={15} aria-hidden /> {t.statement.open}
            </Button>
          )}
        </div>
        <div className="mt-3 space-y-2">
          <div role="group" aria-label={t.filterKind} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button className={chip(!kind)} aria-pressed={!kind} onClick={() => setKind('')}>
              {t.filterAll}
            </button>
            {(['expense', 'income', 'transfer', 'adjustment'] as EntryKind[]).map((k) => (
              <button key={k} className={chip(kind === k)} aria-pressed={kind === k} onClick={() => setKind(kind === k ? '' : k)}>
                {t.kinds[k]}
              </button>
            ))}
          </div>
          {accounts.length > 0 && (
            <div role="group" aria-label={t.filterAccount} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button className={chip(!account)} aria-pressed={!account} onClick={() => setAccount('')}>
                {t.filterAccount}: {t.filterAll}
              </button>
              {accounts.map((a) => (
                <button key={a.id} className={chip(account === a.id)} aria-pressed={account === a.id} onClick={() => setAccount(account === a.id ? '' : a.id)}>
                  {a.name}
                </button>
              ))}
            </div>
          )}
          {tags.length > 0 && (
            <div role="group" aria-label={t.filterLabel} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {tags.map((x) => (
                <button key={x} className={chip(tag === x)} aria-pressed={tag === x} onClick={() => setTag(tag === x ? '' : x)}>
                  #{x}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="mt-2">
          <EntryList entries={filtered.slice(0, shown)} empty={entries.length ? t.nothingMatches : t.nothingYet} />
        </div>
        {filtered.length > shown && (
          <div className="mt-3 flex justify-center">
            <Button variant="ghost" onClick={() => setShown((n) => n + PAGE)}>
              {t.showMore} <ArrowRight size={15} aria-hidden />
            </Button>
          </div>
        )}
      </Card>
    </div>
  )
}
