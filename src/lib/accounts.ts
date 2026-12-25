// Balances, net worth and the share of each kind of asset, from the accounts and the entries that
// touch them. Pure functions: the screens, the AI agent and the tests read the same numbers.
import { parseAmounts, SPLIT } from './money'
import { ACCOUNT_KINDS, LIABILITY_KINDS, type Account, type AccountKind, type Entry } from './types'

/** How one entry changes one account's balance (0 when it does not touch it). */
export function effectOn(accountId: string, e: Entry): number {
  if (e.kind === 'transfer') {
    if (e.accountId === accountId && e.toAccountId === accountId) return 0
    if (e.accountId === accountId) return -e.amount
    if (e.toAccountId === accountId) return e.amount
    return 0
  }
  if (e.accountId !== accountId) return 0
  if (e.kind === 'expense') return -e.amount
  // income adds; an adjustment carries its own sign (a fall in value is negative).
  return e.amount
}

/** The balance of an account at the end of `asOf` (every entry when omitted). */
export function balance(account: Account, entries: Entry[], asOf?: string): number {
  let b = account.openingBalance
  for (const e of entries) if (!asOf || e.date <= asOf) b += effectOn(account.id, e)
  return round2(b)
}

export type NetWorth = {
  assets: number
  /** What is owed, as a positive number. */
  debts: number
  net: number
  accounts: { account: Account; balance: number }[]
  byKind: { kind: AccountKind; total: number }[]
  /** Cash, checking and savings: money you can use this week. */
  liquid: number
  /** Investments, crypto and retirement. */
  invested: number
  crypto: number
  /** Crypto as a share of all assets, 0–1. */
  cryptoShare: number
}

export function netWorth(accounts: Account[], entries: Entry[], asOf?: string): NetWorth {
  const rows = accounts.map((account) => ({ account, balance: balance(account, entries, asOf) }))
  const sum = (pred: (k: AccountKind) => boolean) => round2(rows.filter((r) => pred(r.account.kind)).reduce((s, r) => s + r.balance, 0))
  const assets = round2(rows.reduce((s, r) => s + Math.max(0, r.balance), 0))
  const debts = round2(rows.reduce((s, r) => s + Math.max(0, -r.balance), 0))
  const crypto = sum((k) => k === 'crypto')
  return {
    assets,
    debts,
    net: round2(assets - debts),
    accounts: rows,
    byKind: ACCOUNT_KINDS.map((kind) => ({ kind, total: sum((k) => k === kind) })).filter((x) => x.total !== 0),
    liquid: sum((k) => k === 'cash' || k === 'checking' || k === 'savings'),
    invested: sum((k) => k === 'investment' || k === 'crypto' || k === 'retirement'),
    crypto,
    cryptoShare: assets > 0 ? Math.max(0, crypto) / assets : 0,
  }
}

/** A liability is entered as «I owe 640» and stored as −640. */
export function signedOpening(kind: AccountKind, amount: number): number {
  return LIABILITY_KINDS.has(kind) ? -Math.abs(amount) : amount
}

/** «#work lunch 12 #team» → { text: 'lunch 12', tags: ['work', 'team'] }. */
export function splitTags(text: string): { text: string; tags: string[] } {
  const tags: string[] = []
  const rest = text.replace(/(^|\s)#([\p{L}\p{N}_-]{1,24})/gu, (_, sp: string, tag: string) => {
    const t = tag.toLowerCase()
    if (!tags.includes(t)) tags.push(t)
    return sp
  })
  return { text: rest.replace(/\s+/g, ' ').trim(), tags: tags.slice(0, 5) }
}

/**
 * The labels of each entry read from one sentence, by its amount. «groceries 85 #ana and taxi 18 #leo»:
 * each keeps its own. One label at the start or the end of the sentence is for all of them:
 * «lunch 14 and uber 9 on my card #work».
 */
export function tagsByEntry(text: string, amounts: number[]): string[][] {
  const all = splitTags(text).tags
  // A label closes its entry even without a comma or an «and»: «groceries 85 #ana taxi 18 #leo».
  const pieces = text
    .split(SPLIT)
    .flatMap((p) => p.split(/(?<=\d.*#[\p{L}\p{N}_-]+)\s+(?=[^#\s])/u))
    .map((p) => ({ tags: splitTags(p).tags, amount: parseAmounts(p)[0]?.value }))
    .filter((p) => p.amount !== undefined || p.tags.length)
  const tagged = pieces.filter((p) => p.tags.length)
  const shared = tagged.length === 1 && (tagged[0] === pieces.at(-1) || /^\s*#/.test(text))
  if (amounts.length < 2 || !tagged.length || shared) return amounts.map(() => all)
  const left = [...pieces]
  const own = amounts.map((amount) => {
    const at = left.findIndex((p) => p.amount === amount)
    return at < 0 ? null : left.splice(at, 1)[0].tags
  })
  // An amount the sentence does not show the same way: by its place in it, when the counts agree.
  return own.map((tags, i) => tags ?? (pieces.length === amounts.length ? pieces[i].tags : all))
}

/** Every label in use, most used first. */
export function allTags(entries: Entry[]): string[] {
  const count = new Map<string, number>()
  for (const e of entries) for (const t of e.tags ?? []) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
}

/** Only expenses and income move the goal; transfers and value changes do not. */
export const movesGoal = (e: Entry): boolean => e.kind === 'expense' || e.kind === 'income'

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
