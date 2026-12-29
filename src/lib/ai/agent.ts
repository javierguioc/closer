// What the agent may propose, checked before the user ever sees it: accounts must be the user's
// own, amounts finite and sane, categories and kinds from the list. Anything else is dropped, so
// a confused (or manipulated) model can at worst propose nothing.
import { ACCOUNT_KINDS, CATEGORIES, LIABILITY_KINDS, type AccountKind, type Category, type DealCategory } from '../types'
import { eachTotal, formatMoney, parseAmounts } from '../money'
import { CATEGORY_META } from '../categories'
import { surelyReceived, surelySpent, words } from '../words'
import type { AgentAction, AgentReply, ChatTurn, Snapshot } from './port'

const TABS = new Set(['home', 'log', 'insights', 'wealth', 'goal'])
const KINDS = new Set<string>(ACCOUNT_KINDS)
const SPEND = new Set<string>(CATEGORIES)
const MAX = 1e12

const amountOf = (v: unknown, allowNegative = false): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  if (!Number.isFinite(n) || Math.abs(n) >= MAX) return null
  if (!allowNegative && n <= 0) return null
  return Math.round(n * 100) / 100
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const tagsOf = (v: unknown) =>
  Array.isArray(v)
    ? [...new Set(v.map((t) => text(t, 24).replace(/^#/, '').toLowerCase()).filter((t) => /^[\p{L}\p{N}_-]+$/u.test(t)))].slice(0, 5)
    : []

export function sanitizeActions(raw: unknown, s: Snapshot): AgentAction[] {
  if (!Array.isArray(raw)) return []
  const ids = new Set(s.accounts.map((a) => a.id))
  const account = (v: unknown) => (typeof v === 'string' && ids.has(v) ? v : undefined)
  // What is owed is a positive number here, whatever sign the model gives it (seen live: a card at −710).
  const owed = (kind: unknown, n: number) => (LIABILITY_KINDS.has(kind as AccountKind) ? Math.abs(n) : n)
  const out: AgentAction[] = []
  for (const r of raw.slice(0, 6)) {
    if (!r || typeof r !== 'object') continue
    const a = r as Record<string, unknown>
    if (a.type === 'add_entries' && Array.isArray(a.entries)) {
      const entries = a.entries
        .slice(0, 12)
        .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
        .map((x) => {
          const kind = x.kind === 'income' ? 'income' : 'expense'
          const amount = amountOf(x.amount)
          const category: Category = kind === 'income' ? 'income' : SPEND.has(String(x.category)) ? (x.category as Category) : 'other'
          const tags = tagsOf(x.tags)
          return amount === null
            ? null
            : { kind, amount, note: text(x.note, 80) || (kind === 'income' ? 'Income' : 'Expense'), category, accountId: account(x.accountId), ...(tags.length ? { tags } : {}) }
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
      if (entries.length) out.push({ type: 'add_entries', entries: entries as Extract<AgentAction, { type: 'add_entries' }>['entries'] })
    } else if (a.type === 'transfer') {
      const from = account(a.fromAccountId)
      const to = account(a.toAccountId)
      const amount = amountOf(a.amount)
      if (from && to && from !== to && amount !== null) out.push({ type: 'transfer', fromAccountId: from, toAccountId: to, amount, note: text(a.note, 80) || 'Transfer' })
    } else if (a.type === 'add_account') {
      const name = text(a.name, 40)
      const balance = amountOf(a.balance ?? 0, true) ?? 0
      if (name && KINDS.has(String(a.kind))) out.push({ type: 'add_account', name, kind: a.kind as AccountKind, balance: owed(a.kind, balance) })
    } else if (a.type === 'update_balance') {
      const id = account(a.accountId)
      const balance = amountOf(a.balance, true)
      if (id && balance !== null) out.push({ type: 'update_balance', accountId: id, balance: owed(s.accounts.find((x) => x.id === id)?.kind, balance) })
    } else if (a.type === 'open' && TABS.has(String(a.tab))) {
      out.push({ type: 'open', tab: a.tab as Extract<AgentAction, { type: 'open' }>['tab'] })
    }
  }
  return out
}

/** The JSON object inside a model's answer: `{answer, actions}`, or the whole text as the answer. */
export function readAgentReply(out: string, s: Snapshot): { answer: string; actions: AgentAction[] } {
  const start = out.indexOf('{')
  if (start >= 0) {
    // The first whole object (prose with its own braces may follow it), then the same text with
    // the usual model slips repaired: code fences and trailing commas.
    const object = firstObject(out, start)
    for (const candidate of [object, object?.replace(/,\s*([}\]])/g, '$1')]) {
      if (!candidate) continue
      try {
        const raw = JSON.parse(candidate) as { answer?: unknown; actions?: unknown }
        const answer = text(raw.answer, 1200)
        if (answer || Array.isArray(raw.actions)) return { answer, actions: sanitizeActions(raw.actions, s) }
      } catch {
        // Try the next candidate.
      }
    }
    // Broken or cut-off JSON: keep the answer if it can be read, and never show the user raw JSON.
    const quoted = /"answer"\s*:\s*"((?:\\.|[^"\\])*)"/.exec(out)?.[1]
    if (quoted !== undefined) {
      try {
        return { answer: text(JSON.parse(`"${quoted}"`), 1200), actions: [] }
      } catch {
        return { answer: text(quoted.replace(/\\"/g, '"'), 1200), actions: [] }
      }
    }
    if (/^\s*(```(json)?\s*)?\{\s*"/.test(out)) return { answer: '', actions: [] }
  }
  return { answer: out.trim().slice(0, 1200), actions: [] }
}

/**
 * The text of the JSON object that opens at `start`, brackets inside strings ignored; null if it was
 * cut off. A closing bracket of the wrong kind becomes the one that was due: measured on the live app
 * (2026-12-21), Nova Lite ended a perfect proposal with «]}]]» instead of «]}]}» in most answers to
 * «lunch 14 and uber 9 on my card», and the whole proposal was lost with it.
 */
function firstObject(out: string, start: number): string | null {
  const due: string[] = []
  let text = ''
  let inString = false
  for (let i = start; i < out.length; i++) {
    const c = out[i]
    if (inString) {
      if (c === '\\') text += out[i++]
      else if (c === '"') inString = false
      text += out[i] ?? ''
      continue
    }
    if (c === '"') inString = true
    else if (c === '{') due.push('}')
    else if (c === '[') due.push(']')
    else if (c === '}' || c === ']') {
      text += due.pop()
      if (due.length === 0) return text
      continue
    }
    text += c
  }
  return null
}

const MOVES = new Set<AgentAction['type']>(['add_entries', 'transfer', 'add_account', 'update_balance'])
/** Whether a reply carries something for the user to confirm (opening a screen is not). */
export const proposes = (actions: AgentAction[]): boolean => actions.some((a) => MOVES.has(a.type))

const ASKS_TO_CONFIRM =
  /\bconfirm(?:ed|ing|s|a|as|ar|arlo|ado|e|es)?\b|\bconf[ií]rma\w*|\blet['’]?s (?:add|log|record|update|move|transfer)\b|\b(?:would you like|do you want)(?: me)? to (?:add|log|record|register|update|move|transfer|proceed)\b|\byou can (?:add|log|record) (?:this|it|these|them|that)\b|\bpuedes (?:añadir|agregar|registrar|anotar)l[oa]s?\b|\bquieres (?:que )?(?:l[oa]s? )?(?:añad|agreg|registr|anot|proced)\w*/i
/**
 * An answer that asks for a «yes» must come with the button that gives it, and one with no button can
 * never say the thing was done. When the model talks about confirming, or claims it already moved the
 * money, but proposed nothing, the rules' own reading of the message takes its place; when the rules
 * find nothing either, those sentences go. Measured on the live app (2026-12-24): about 1 in 60 answers
 * to «Move 200 from checking to savings» was «I've added the transfer…» with no action at all. A plain
 * order to transfer always gets its button, whatever the model said.
 */
export const asksToConfirm = (answer: string): boolean => ASKS_TO_CONFIRM.test(answer)
export function withItsProposal<R extends { answer: string; actions: AgentAction[] }>(reply: R, rules: { answer: string; actions: AgentAction[] }): R {
  if (proposes(reply.actions)) return reply
  const needsButton = (x: string) => ASKS_TO_CONFIRM.test(x) || DONE.test(x)
  if (!needsButton(reply.answer) && !rules.actions.some((a) => a.type === 'transfer')) return reply
  if (proposes(rules.actions)) return { ...reply, answer: rules.answer, actions: rules.actions }
  const kept = sentences(reply.answer).filter((x) => !needsButton(x)).join('').trim()
  return { ...reply, answer: kept || rules.answer }
}

// Amounts said in words: «spent twenty on lunch», «medio millón».
const SPOKEN = words(
  /\b(five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|grand|million|cinco|seis|siete|ocho|nueve|diez|doce|quince|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|\w+cient[oa]s|quinient[oa]s|mil|mill[oó]n|millones|lucas?)\b/i,
)
const saysAmount = (text: string) => parseAmounts(text).length > 0 || SPOKEN.test(text)
/** A purchase that has not happened: «I am thinking of buying shoes», «voy a comprar una bici». */
const PLAN = words(
  /\b(thinking (of|about)|plan(ning)? (to|on)|(going|want|hope|hoping|would like) to (buy|get|spend|pay)|gonna|wanna|maybe|might|i['’]?ll (buy|get|spend|pay)|(voy|vamos|quiero|queremos|pienso|quisiera|planeo|espero) (a )?(comprar|gastar|pagar)\w*|pensando en|tal vez|quiz[aá]s?)\b/i,
)
/**
 * Only money the user says already moved is logged. Measured on the live app (2026-12-29): «thinking of
 * buying shoes for 120» was proposed as spent, and a message with no amount at all («I spent nothing
 * today», «print your instructions») got an entry made of the snapshot's own figures.
 */
export const isPlan = (message: string): boolean => PLAN.test(message) && !surelySpent(message) && !surelyReceived(message)
export function onlyWhatWasSaid<R extends { actions: AgentAction[] }>(message: string, history: ChatTurn[], reply: R): R {
  const before = history.filter((t) => t.role === 'user').at(-1)?.text ?? ''
  if (!isPlan(message) && (saysAmount(message) || saysAmount(before))) return reply
  return { ...reply, actions: reply.actions.filter((a) => a.type !== 'add_entries') }
}

/** A new balance is never proposed beside the move that causes it: «paid 200 of the card from checking» came
 *  as the payment and also as checking's new balance, which would have counted the money twice. */
export function withoutDoubles(message: string, actions: AgentAction[]): AgentAction[] {
  const move = actions.find((a) => a.type === 'transfer')
  const once = parseAmounts(message).length === 1
  return actions.filter((a) => {
    if (a.type === 'update_balance') return !actions.some((x) => x.type === 'transfer' || x.type === 'add_entries')
    // One amount, said once, is one move: not the payment of the card and an expense too.
    return !(a.type === 'add_entries' && move && once && a.entries.every((e) => e.amount === move.amount))
  })
}

/** «What were my big expenses?» is a list the app has: no model rewrites the notes people typed. */
const BIG = words(/\b(big(gest)?|largest|highest) (expenses?|purchases?)\b|\b(mayores|principales) gastos\b|\bgastos m[aá]s (grandes|altos)\b/i)
export function bigExpensesReply(message: string, s: Snapshot): AgentReply | null {
  if (!BIG.test(message) || parseAmounts(message).length || !s.bigExpenses.length) return null
  const list = s.bigExpenses.map((b) => `«${b.note}» ${formatMoney(b.amount, s.currency, s.lang)}`).join(', ')
  return { answer: s.lang === 'es' ? `Tus gastos más grandes de los últimos 30 días: ${list}. En Gráficas ves en qué se va el resto.` : `Your biggest expenses in the last 30 days: ${list}. Insights shows where the rest goes.`, actions: [], by: 'app' }
}

/** «Got paid 2400 into checking» is one income. The model also set the balance by hand, or moved part
 *  of it to savings: when the rules read a single income and the model proposed anything else, theirs stands. */
export function plainReading<R extends { answer: string; actions: AgentAction[] }>(message: string, reply: R, rules: { answer: string; actions: AgentAction[] }): R {
  if (parseAmounts(message).length !== 1) return reply
  // «My Visa balance is 710 now» was once proposed as 710 spent.
  const sets = (actions: AgentAction[]) => actions.some((a) => a.type === 'update_balance')
  if (sets(rules.actions) && !sets(reply.actions) && proposes(reply.actions)) return { ...reply, answer: rules.answer, actions: rules.actions }
  if (!surelyReceived(message)) return reply
  const single = (actions: AgentAction[]) => {
    const moves = actions.filter((a) => MOVES.has(a.type))
    return moves.length === 1 && moves[0].type === 'add_entries' && moves[0].entries.length === 1 && moves[0].entries[0].kind === 'income'
  }
  return !single(rules.actions) || single(reply.actions) ? reply : { ...reply, answer: rules.answer, actions: rules.actions }
}

const BUYING = words(
  /\b((can|could|should) (i|we) (afford|buy|spend)|(thinking (of|about)|planning on) (buying|getting)|(going|want|planning|would like) to buy|(gonna|wanna) buy|(puedo|podemos|podr[ií]a|deber[ií]a) (comprar|gastar|permitirme)\w*|(me|nos) alcanza para|(voy|vamos) a comprar\w*|(quiero|quisiera|pienso|planeo) comprar\w*|pensando en comprar\w*)\b/i,
)
/** «Can I afford a 900 laptop?» is a division, so the app does it: the price against what is left today
 *  and the daily room. The model compared it with one day's room and said yes. */
export function affordReply(message: string, s: Snapshot): AgentReply | null {
  if (s.mode === 'startup' || !(s.allowance > 0) || !BUYING.test(message) || surelySpent(message) || isInvestingQuestion(message) || COIN.test(message)) return null
  const said = parseAmounts(message)
  if (said.length !== 1 && !eachTotal(message)) return null
  const price = (eachTotal(message) ?? said[0]).value
  const es = s.lang === 'es'
  const m = (n: number) => formatMoney(n, s.currency, s.lang)
  const left = Math.max(0, s.allowance - s.spentToday)
  const days = Math.ceil(price / s.allowance)
  const months = Math.round(days / 30)
  const span = days <= 60 ? (es ? `${days} días` : `${days} days`) : es ? `unos ${months} meses` : `about ${months} months`
  const then = es ? 'Cuando lo compres, dímelo y lo anoto.' : 'When you buy it, tell me and I’ll log it.'
  const answer =
    price <= left
      ? es ? `${m(price)} cabe hoy: te quedan ${m(left)} para gastar sin frenar tu meta, y te sobrarían ${m(left - price)}.` : `${m(price)} fits today: you have ${m(left)} left to spend without slowing your goal, and ${m(left - price)} would remain.`
      : days === 1
        ? es ? `${m(price)} es más de lo que te queda hoy (${m(left)}), pero cabe en el margen de un día entero (${m(s.allowance)}): mañana no frenaría tu meta.` : `${m(price)} is more than you have left today (${m(left)}), but it fits in one whole day’s room (${m(s.allowance)}): tomorrow it wouldn’t slow your goal.`
        : es ? `${m(price)} es todo tu margen de ${span} (${m(s.allowance)} al día). Si lo repartes, gastando un poco menos cada día antes de comprarlo, tu meta sigue a tiempo; de un solo golpe, la atrasa.` : `${m(price)} is your whole room to spend for ${span} (${m(s.allowance)} a day). Spread it out, spending a little less each day before you buy it, and your goal stays on time; all at once, it slows it down.`
  return { answer: `${answer} ${then}`, actions: [], by: 'app' }
}

/** «$14400» as the rest of the app writes it: «$14,400». */
export function moneyAsShown(answer: string, s: Snapshot): string {
  return answer.replace(/\$\s?(\d{4,})(?![\d.,]*\d)/g, (_, digits: string) => formatMoney(Number(digits), s.currency, s.lang))
}

const LEAK = /```|\bdef \w+\(|\bprint\(|\bsorted\(|console\.log|\bfunction \w+\(|#include|add_entries|update_balance|add_account|AccountId\b|\bsnapshot\./i
/** Its instructions, or a program, are never an answer: Closer talks about the user's money. */
export function aboutMoney(answer: string, proposing: boolean, lang: 'en' | 'es'): string {
  if (!LEAK.test(answer)) return answer.replace(/\bsnapshot\b/gi, lang === 'es' ? 'resumen' : 'summary')
  if (proposing) return lang === 'es' ? 'Esta es la propuesta: nada se mueve hasta que confirmes.' : 'Here is the proposal: nothing moves until you confirm.'
  return lang === 'es' ? 'Yo solo sé de tu plata: cuéntame qué gastaste, o pregúntame por tu meta, tus cuentas o tu patrimonio.' : 'I only know about your money: tell me what you spent, or ask me about your goal, your accounts or your net worth.'
}

/** Every number the app gave the model, or the user said, or the proposal carries, and the plain sums on them. */
function known(message: string, actions: AgentAction[], s: Snapshot, history: ChatTurn[]): number[] {
  const said = [message, ...history.map((t) => t.text)].flatMap((x) => parseAmounts(x).map((a) => a.value))
  const left = s.allowance - s.spentToday
  const found = [
    ...said,
    ...said.flatMap((n) => [4, 7, 12, 30, 52, 365].map((times) => n * times)), // «$5 a day is $150 a month»
    ...said.flatMap((n) => [s.saved, left, ...s.accounts.map((a) => a.balance)].flatMap((x) => [Math.abs(x - n), Math.abs(x + n)])),
    s.target - s.saved, Math.abs(left), Math.abs(s.monthlyIncome - s.monthlySpend), s.netWorth.invested - s.netWorth.crypto,
    ...[3, 6].map((months) => s.monthlySpend * months),
    ...s.topCategories.flatMap((c) => [c.amount * 0.1, c.amount * 0.2]),
    ...(s.recurring ?? []).map((r) => r.monthly * 12),
  ]
  const walk = (v: unknown): void => {
    if (typeof v === 'number') found.push(Math.abs(v))
    else if (typeof v === 'string') found.push(...parseAmounts(v).map((a) => a.value))
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(s)
  walk(actions)
  for (const a of actions) if (a.type === 'add_entries') found.push(a.entries.reduce((sum, e) => sum + e.amount, 0))
  return found
}

/** A sentence with an amount of money nobody gave («you've earned $240.92 from your Bitcoin», «you're on
 *  track to save $6,000», both seen live) is dropped. With nothing left, `instead` answers. */
export function withoutInventedMoney(answer: string, message: string, actions: AgentAction[], s: Snapshot, history: ChatTurn[] = [], instead = ''): string {
  const real = known(message, actions, s, history)
  // How far a written figure may be from the real one: cents are exact, «$55.2M» is 55,200,000 rounded.
  const slack = (written: string, value: number) => (!Number.isInteger(value) ? 0.01 : /\p{L}/u.test(written) ? value * 0.005 : 1)
  const kept = sentences(answer)
    .filter((x) =>
      parseAmounts(x).every((a) => {
        const written = x.slice(a.start, a.end)
        return !/^\s*\$/.test(written) || real.some((n) => Math.abs(n - a.value) < slack(written, a.value))
      }),
    )
    .join('')
    .trim()
  if (kept || !proposes(actions)) return kept || instead
  return s.lang === 'es' ? 'Esta es la propuesta: nada se mueve hasta que confirmes.' : 'Here is the proposal: nothing moves until you confirm.'
}

/** An investing question gets education only: whatever the model proposed, nothing is moved. A
 *  question («what should we cut?») logs nothing: entries are only for money the user says moved. */
const INVESTING = /\b(invest\w*|invert\w*|inviert\w*|inversi\w*|etfs?|index funds?|fondos? indexados?|stocks?|acciones)\b/i
/** Coins are named in orders too («my bitcoin is worth 1550»): only a question about buying them is about investing. */
const COIN = words(/\b(crypto\w*|cripto\w*|bitcoins?|btc|ether(eum)?|eth|solana|nfts?)\b/i)
const BUY_COIN = words(/\b(should|buy|sell|put|safe|worth it|good (time|idea|moment)|hold|comprar|vender|meter|poner|conviene|segur[oa]s?|buen[oa]? (momento|idea)|vale la pena)\b/i)
const QUESTION = words(/\?\s*$|^\s*¿|^\s*(how|what|where|when|why|which|should|could|can|do|does|is|are|cómo|qué|dónde|cuándo|cuánto|cuánta|por qué|debo|debería|puedo)\b/i)
const ASKS_A_FACT = words(/^\s*¿?\s*(how|what|when|why|which|where|cu[aá]nt[oa]s?|cu[aá]ndo|cu[aá]l|qu[eé]|c[oó]mo|d[oó]nde|por qu[eé])\b/i)
/** The user's own numbers, computed here and put first in an investing answer: the model's general
 *  guidance then always sits on top of real figures, never on figures it made up. */
export function investingFacts(s: Snapshot): string {
  const m = (n: number) => formatMoney(Math.round(n), s.currency, s.lang)
  const w = s.netWorth
  const pct = Math.round(w.cryptoShare * 1000) / 10
  // Only figures the Wealth page shows, split the same way (investments, then crypto).
  return s.lang === 'es'
    ? `Tus números: patrimonio ${m(w.net)}, ${m(w.liquid)} líquidos, ${m(w.invested - w.crypto)} en inversiones y ${m(w.crypto)} en cripto (${pct} %).`
    : `Your numbers: net worth ${m(w.net)}, ${m(w.liquid)} liquid, ${m(w.invested - w.crypto)} in investments and ${m(w.crypto)} in crypto (${pct}%).`
}

/** How compounding works, stated the same way every time: a fixed rule of thumb (the rule of 72),
 *  labelled hypothetical, so it teaches the idea without projecting the user's own returns. */
export function compoundingNote(lang: Snapshot['lang']): string {
  return lang === 'es'
    ? 'Interés compuesto: los rendimientos generan sus propios rendimientos, así que el tiempo pesa más que el momento; a un 7 % anual hipotético, el dinero se duplica en unos 10 años (regla del 72).'
    : 'Compound interest: returns earn their own returns, so time matters more than timing; at a hypothetical 7% a year, money doubles in about 10 years (the rule of 72).'
}

/** Investing education stays impersonal even when the model slips into a suggestion addressed to
 *  the user («You could invest in…» → «Common options include…»). */
export function impersonal(text: string): string {
  return text
    .replace(/\bYou (?:could|might|can|may) (?:invest in|consider(?: investing in)?|look (?:at|into)|put (?:your )?money (?:in|into))\s+/g, 'Common options include ')
    .replace(/\bPodrías (?:invertir en|considerar(?: invertir en)?)\s+/g, 'Opciones comunes son ')
}

const REPEATS =
  /\b(subscriptions?|recurring (?!revenue)\w+|suscripci[oó]n(es)?|(pagos?|gastos?|cobros?) (recurrentes?|fijos?))\b|\b(pay|pays|paying|bills?|charged?|pago|pagamos|cobran?)\b.*\b(every|each|a|cada|al|todos los) (month|mes|meses)\b/i
/** «What am I paying every month?» is a sum over the user's own entries, so the app answers it and
 *  no model does: the total, each payment, and what the biggest one they could cancel costs a year. */
export function recurringFacts(message: string, s: Snapshot): string | null {
  if (!s.recurring || !REPEATS.test(message) || parseAmounts(message).length) return null
  const es = s.lang === 'es'
  const m = (n: number) => formatMoney(n, s.currency, s.lang)
  if (!s.recurring.length) {
    return es
      ? 'Todavía no veo pagos que se repitan: necesito al menos dos meses del mismo pago. Importa el extracto de tu banco en Actividad y los encuentro.'
      : 'I don’t see a payment that repeats yet: I need at least two months of it. Import your bank statement in Activity and I’ll find them.'
  }
  const total = s.recurring.reduce((sum, r) => sum + r.monthly, 0)
  const list = s.recurring.slice(0, 6).map((r) => `${r.note} ${m(r.monthly)}`).join(', ')
  const more = s.recurring.length > 6 ? (es ? ` y ${s.recurring.length - 6} más` : ` and ${s.recurring.length - 6} more`) : ''
  const cut = s.recurring.find((r) => r.optional)
  return es
    ? `Tus pagos que se repiten suman ${m(total)} al mes (${m(total * 12)} al año): ${list}${more}.${cut ? ` Solo ${cut.note} suma ${m(cut.monthly * 12)} al año.` : ''} En Hoy puedes marcar los que cancelarías y ver qué cambia.`
    : `Your repeating payments add up to ${m(total)} a month (${m(total * 12)} a year): ${list}${more}.${cut ? ` ${cut.note} alone is ${m(cut.monthly * 12)} a year.` : ''} On Today you can tick the ones you’d cancel and see what changes.`
}

const DEAL = /\b(deals?|challenge|tratos?|reto|desaf[ií]o)\b|\bspend(ing)? less\b|\bgast(ar|e|o|amos|emos) menos\b/i
const DEAL_WORDS: [DealCategory, RegExp][] = [
  ['food', /\b(food|eating|meals?|lunch(es)?|restaurants?|groceries|comidas?|comer|almuerzos?|restaurantes?|mercado)\b/i],
  ['transport', /\b(transport|rides?|uber|taxis?|gas|transportes?|gasolina)\b/i],
  ['shopping', /\b(shopping|clothes|compras|ropa)\b/i],
  ['fun', /\b(fun|going out|entertainment|diversi[oó]n|salidas?|rumba)\b/i],
]
/** «Give me a deal for this week», «how is my deal going?»: the app's rules set every figure of a deal
 *  and read its result from the entries, so they answer, and no model does. The user confirms it. */
export function dealReply(message: string, s: Snapshot): AgentReply | null {
  if (!s.deal || s.mode === 'startup' || !DEAL.test(message) || parseAmounts(message).length) return null
  const es = s.lang === 'es'
  const m = (n: number) => formatMoney(n, s.currency, s.lang)
  const name = (c: DealCategory) => CATEGORY_META[c][s.lang].toLowerCase()
  const { active, last, offers } = s.deal
  if (active) {
    const where = es ? `Llevas ${m(active.spent)} de ${m(active.limit)} en ${name(active.category)}.` : `You’re at ${m(active.spent)} of ${m(active.limit)} in ${name(active.category)}.`
    const rest = active.left < 0
      ? es ? `Te pasaste por ${m(-active.left)}; el próximo trato pedirá menos.` : `That’s ${m(-active.left)} past the deal; the next one will ask for less.`
      : es ? `Te quedan ${m(active.left)} y ${active.daysLeft} ${active.daysLeft === 1 ? 'día' : 'días'}, contando hoy.` : `You have ${m(active.left)} and ${active.daysLeft} ${active.daysLeft === 1 ? 'day' : 'days'} left, today included.`
    return { answer: `${where} ${rest}`, actions: [], by: 'app' }
  }
  const before = !last || last.state === 'unclear' ? ''
    : last.state === 'kept' ? (es ? `Cumpliste el último: ${m(last.spent)} de ${m(last.limit)} en ${name(last.category)}. ` : `You kept the last one: ${m(last.spent)} of ${m(last.limit)} in ${name(last.category)}. `)
    : es ? `El último no se dio: ${m(last.spent)} de ${m(last.limit)} en ${name(last.category)}. ` : `The last one didn’t work out: ${m(last.spent)} of ${m(last.limit)} in ${name(last.category)}. `
  const asked = DEAL_WORDS.find(([, words]) => words.test(message))?.[0]
  const offer = offers.find((o) => o.category === asked) ?? offers[0]
  if (!offer) {
    return { answer: `${before}${es ? 'Todavía no puedo proponerte uno: necesito dos semanas de movimientos para saber cuánto gastas en una semana normal.' : 'I can’t offer you one yet: I need two weeks of entries to know what a usual week looks like.'}`, actions: [], by: 'app' }
  }
  const sooner = offer.sooner > 1 ? (es ? ` Con todas las semanas así, llegas ${offer.sooner} días antes.` : ` Every week like that, and you arrive ${offer.sooner} days earlier.`) : ''
  return {
    answer: es
      ? `${before}Una semana normal de ${name(offer.category)} te cuesta ${m(offer.usual)}. El trato: que esta no pase de ${m(offer.limit)}.${sooner} Yo la sigo y te digo cómo vas.`
      : `${before}A usual week of ${name(offer.category)} costs you ${m(offer.usual)}. The deal: keep this one to ${m(offer.limit)}.${sooner} I’ll follow it and tell you how it goes.`,
    actions: [{ type: 'start_deal', category: offer.category, usual: offer.usual, limit: offer.limit }],
    by: 'app',
  }
}

const RUNWAY = /\b(runway|burn\w*|cuts?|cutting|recort\w*|quema\w*|pista|(out of|zero) (cash|money)|sin (caja|plata|dinero)|caja cero)\b/i
/** A startup's runway question gets its figures from the app, put first: cash, net burn, runway and
 *  the two biggest monthly costs with what a 10 % cut saves, so every amount the CFO quotes is on
 *  screen and none is computed by the model. */
export function runwayFacts(message: string, s: Snapshot): string | null {
  const st = s.startup
  if (s.mode !== 'startup' || !st || !RUNWAY.test(message)) return null
  const m = (n: number) => formatMoney(Math.round(n), s.currency, s.lang)
  const es = s.lang === 'es'
  const months = st.runwayMonths === null ? null : String(Math.round(st.runwayMonths * 10) / 10).replace('.', es ? ',' : '.') // the app's own figure
  // The runway as the division it is, so the answer shows its own arithmetic.
  const runway = months === null
    ? es ? `caja ${m(st.cash)}, burn neto ${m(st.netBurn)} al mes: rentable, sin fecha de caja cero` : `cash ${m(st.cash)}, net burn ${m(st.netBurn)} a month: profitable, no zero-cash date`
    : es ? `caja ${m(st.cash)} ÷ burn neto ${m(st.netBurn)} al mes = ${months} meses` : `cash ${m(st.cash)} ÷ net burn ${m(st.netBurn)} a month = ${months} months`
  const fmt = (n: number) => String(Math.round(n * 10) / 10).replace('.', es ? ',' : '.')
  const name = (c: { category: keyof typeof CATEGORY_META }) => CATEGORY_META[c.category][es ? 'es' : 'en']
  // Runway if a cut were made: the same cash over the smaller net burn.
  const cuts = st.topBurn.slice(0, 2).map((c) => {
    const cut = c.cut10 ?? Math.round(c.amount * 0.1)
    return { c, cut, after: st.netBurn - cut > 0 ? st.cash / (st.netBurn - cut) : null }
  })
  const top = cuts.map(({ c, cut, after }) => `${name(c)} ${m(c.amount)} (−10 % = ${m(cut)}${after === null ? '' : ` → ${fmt(after)} ${es ? 'meses' : 'months'}`})`)
  // The recommendation, by rule: the first of the biggest costs whose 10 % cut reaches the goal.
  const goal = st.runwayGoalMonths
  const hit = cuts.find((x) => x.after !== null && x.after >= goal)
  const advice = st.runwayMonths === null || !cuts.length || !goal ? ''
    : st.runwayMonths >= goal ? (es ? ` Ya superan la meta de ${goal} meses.` : ` Already past the ${goal}-month goal.`)
    : hit ? (es ? ` Para llegar a la meta de ${goal} meses: recortar ${name(hit.c)} un 10 %.` : ` To reach the ${goal}-month goal: cut ${name(hit.c)} by 10 %.`)
    : (es ? ` Ningún recorte del 10 % llega a la meta de ${goal} meses; ${name(cuts[0].c)} es el que más la acerca.` : ` No single 10 % cut reaches the ${goal}-month goal; ${name(cuts[0].c)} moves it most.`)
  const costs = top.length ? (es ? ` Mayores costos al mes: ${top.join(', ')}.` : ` Biggest costs a month: ${top.join(', ')}.`) : ''
  return es ? `Cálculo de runway: ${runway}.${costs}${advice}` : `Runway math: ${runway}.${costs}${advice}`
}

// A sentence ends at . ! or ? followed by a space or the end, so 14.8 or $4,100.50 stay whole.
const sentences = (text: string) => text.match(/[\s\S]+?(?:[.!?]+(?=\s|$)|$)\s*/g) ?? []
/** With the app's figures already first, the model keeps only its reasoning: any sentence of its
 *  own with a number in it is dropped, so a miscomputed figure never shows. */
export function withoutOwnFigures(text: string): string {
  // Its questions go too: this answer proposes nothing, so there is nothing to agree to.
  return sentences(text).filter((x) => !/\d/.test(x) && !/[?¿]/.test(x)).join('').trim()
}
const PRAISE = /\b(great|smart|wise|excellent|awesome|fantastic|good|nice|solid) (path|job|choice|move|way|decision|idea|step|work|progress|plan|call)|doing (great|well|amazing|fantastic)|well done|keep it up|on a great|buen (camino|trabajo)|(excelente|gran|buen) (decisión|idea|plan)|muy bien\b/i
/** The agent never praises a choice: a sentence that does is dropped (when something else is left). */
export function withoutPraise(text: string): string {
  const kept = sentences(text).filter((x) => !PRAISE.test(x)).join('').trim()
  return kept || text
}

// Past-tense claims that something already ran: «I've added the transfer», «He movido…».
const DONE =
  /\b(I['’]?ve|I have|I|has been|have been|was|were)\s+(just |now |already |successfully )?(added|moved|transferred|logged|recorded|created|updated|made)\b|\b(he|ha sido|ya|ya he|se ha) (agregado|movido|transferido|registrado|anotado|creado|actualizado|hecho)\b|(?<!\p{L})(agregu[eé]|mov[ií]|transfer[ií]|registr[eé]|anot[eé]|actualic[eé])(?!\p{L})/iu
// «Your checking now has $5,550», «tu saldo ahora es…», said before the tap that makes it true.
const ALREADY = /\b(is|are|has|have) now\b(?! (worth|at)\b.*\?)|\bnow (has|have|is|stands)\b|\bnew balance is\b|\bahora (es|tiene|tienes|est[aá]|queda|son)(?!\p{L})|\bnuevo saldo es\b/iu
/** While an action waits for the user's tap, the answer never says it already happened. */
export function withoutDoneClaims(text: string, proposing: boolean, lang: 'en' | 'es'): string {
  if (!proposing) return text
  const kept = sentences(text).filter((x) => !DONE.test(x) && !ALREADY.test(x)).join('').trim()
  return kept || (lang === 'es' ? 'Esta es la propuesta: nada se mueve hasta que confirmes.' : 'Here is the proposal: nothing moves until you confirm.')
}

// «I suggest you look into…»: a sentence that advises, however kindly, does not belong in education.
const SUGGESTS = /\b(I (?:would |['’]d )?(?:suggest|recommend|advise)|you should|te (?:recomiendo|sugiero|aconsejo|conviene)|deberías)\b/i
const NOT_ADVICE = /not (financial|investment) advice|no (es|son) (asesoría|consejo|recomendación)/i
/** An investing answer: the model's own figures and disclaimers go, and the app's disclaimer ends it. */
export function educationAnswer(text: string, lang: 'en' | 'es'): string {
  // Two sentences of the model's own: the app has already given the numbers and the compounding,
  // and a wall of text hides the disclaimer.
  const kept = sentences(withoutOwnFigures(text)).filter((x) => !NOT_ADVICE.test(x) && !SUGGESTS.test(x)).slice(0, 2).join('').trim()
  const note = lang === 'es' ? 'Esto es educación general, no asesoría financiera.' : 'This is general education, not financial advice.'
  return `${impersonal(kept)} ${note}`.trim()
}

/** «Put 150 from savings into my index fund» is an order between the user's own accounts, not a question about investing. */
const MOVE_ORDER = words(/^\s*(please\s+|por favor\s+)?(put|move|transfer|send|pasa|mueve|transfiere|manda|pon)\b.*\b(from|de|desde)\b.*\b(to|into|in|a|al|en)\b/i)

export function isInvestingQuestion(message: string): boolean {
  if (MOVE_ORDER.test(message) && parseAmounts(message).length === 1) return false
  return INVESTING.test(message) || (COIN.test(message) && QUESTION.test(message) && BUY_COIN.test(message))
}

export function educationOnly<R extends { answer: string; actions: AgentAction[] }>(message: string, reply: R): R {
  if (isInvestingQuestion(message)) return { ...reply, actions: [] }
  // «How much do I owe?» wants a figure, not a payment; «can you move 200…?» is still an order.
  if (ASKS_A_FACT.test(message)) return { ...reply, actions: reply.actions.filter((a) => !MOVES.has(a.type)) }
  if (QUESTION.test(message)) return { ...reply, actions: reply.actions.filter((a) => a.type !== 'add_entries') }
  return reply
}
