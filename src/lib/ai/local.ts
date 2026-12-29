// The offline adapter: rules instead of models. It runs the tests, local development without an
// AWS account, and is the safety net when Bedrock is down. It never pretends to read a photo.
import { splitTags, tagsByEntry } from '../accounts'
import { CATEGORY_META, guessCategory } from '../categories'
import { eachTotal, formatMoney, oneDecimal, parseAmounts, SPLIT } from '../money'
import { LIABILITY_KINDS, type AccountKind, type ParsedEntry } from '../types'
import { isYes, SETTLED, soundsLikeIncome, words } from '../words'
import { affordReply, asksToConfirm, bigExpensesReply, dealReply, isPlan, proposes, recurringFacts } from './agent'
import { ashamed, careReply, kindAnswer } from './care'
import { ownIdea, type IdeaRequest } from '../week'
import { AiUnavailable, type AgentAction, type AgentReply, type AiPort, type ChatTurn, type Example, type Snapshot } from './port'

type Acc = Snapshot['accounts'][number]

// What each kind of account is called in a sentence (English and Spanish).
const KIND_WORDS: [AccountKind, RegExp][] = [
  ['crypto', /\b(crypto|cripto|bitcoin|btc|ether|eth|ethereum|solana|usdt|stablecoin)\b/i],
  ['credit', /\b(credit card|card|tarjeta( de cr[eé]dito)?|visa|mastercard|amex)\b/i],
  ['loan', /\b(loan|pr[eé]stamo|cr[eé]dito( estudiantil| hipotecario)?|mortgage|hipoteca|debt|deuda)\b/i],
  ['savings', /\b(savings?|ahorros?|cdt|cd|high[- ]yield)\b/i],
  ['cash', /\b(cash|efectivo|wallet|billetera)\b/i],
  ['retirement', /\b(retirement|401k|ira|pensi[oó]n|jubilaci[oó]n|afp)\b/i],
  ['investment', /\b(index( fund)?|fund|fondo( indexado)?|etf|stocks?|acciones|brokerage|inversi[oó]n(es)?|investments?)\b/i],
  ['property', /\b(house|home|apartment|apartamento|casa|car|carro|auto|property|propiedad|land|lote)\b/i],
  ['checking', /\b(checking|bank( account)?|banco|cuenta corriente|nequi|daviplata|debit)\b/i],
]
const TRANSFER = words(/\b(transfer|move|moved|send|sent|put|pay off|transfiere|transfer[ií]|mueve|mov[ií]|pasa|pas[eé]|manda|mand[eé]|abona|abon[eé]|paga la tarjeta|pagu[eé] la tarjeta)\b/i)
const PAYS = words(/\b(pay|paid|paga|pagar|pagu[eé]|abona|abon[eé])\b/i)
const SENT = words(/\b(sen[dt]|manda|mand[eé]|env[ií]a|envi[eé])\b/i)
const NEW_ACCOUNT = words(/\b(add|create|new|open|track|agrega|crea|abre|nueva?|registra)\b.*\b(account|cuenta|wallet|card|tarjeta|loan|pr[eé]stamo|cr[eé]dito|fund|fondo|crypto|cripto|bitcoin|savings|ahorro|property|casa|carro)\b/i)
const VALUE_NOW = words(/\b(is (now )?worth|now (has|have|at|worth)|is at|balance (is|now)|update|set|vale|valen|ahora (tiene|tengo|est[aá]|vale)|qued[oó] en|actualiza|saldo (es|de))\b/i)
const NET_WORTH = /\b(net worth|worth|patrimonio|assets?|activos?|how much (do i|i) (have|own)|cu[aá]nto tengo|total|crypto|cripto|accounts?|cuentas?|debts?|deudas?)\b/i
const INVEST = /\b(invest|investing|investment options?|inver(tir|sión|siones)|d[oó]nde (pongo|invierto|meto)|etf|stocks?|acciones|where should i put|grow my money|hacer crecer)\b/i
const RUNWAY = /\b(runway|burn|quema|caja|cash|how long|cu[aá]nto (me )?dura|default alive|rentab|profitab)/i
const UNIT = /\b(cac|ltv|payback|arpu|unit economics|churn|econom[ií]a unitaria|adquisici[oó]n)\b/i
const EQUITY = /\b(equity|cap ?table|dilut|diluci|ownership|participaci[oó]n|socios|shares|acciones de la empresa)/i
const ASKING = words(/\?\s*$|^(what|how|where|when|why|which|can|should|do|does|is|am|qu[eé]|c[oó]mo|cu[aá]nto|d[oó]nde|cu[aá]ndo|por qu[eé]|deber[ií]a|puedo)\b/i)

export class LocalAi implements AiPort {
  readonly name = 'local'

  async idea(request: IdeaRequest, lang: 'en' | 'es'): Promise<string> {
    return ownIdea(request, lang)
  }

  async parse(text: string, _lang: 'en' | 'es', examples: Example[]): Promise<ParsedEntry[]> {
    const out: ParsedEntry[] = []
    for (const piece of text.split(SPLIT).filter(Boolean)) {
      const amounts = parseAmounts(piece)
      if (amounts.length === 0) continue
      const said = eachTotal(piece) ?? amounts[0]
      const amount = said.value
      const note = cleanNote(piece.slice(0, said.start) + ' ' + piece.slice(said.end))
      const income = soundsLikeIncome(piece)
      const learned = fromExamples(note, examples)
      const general = guessCategory(note || piece)
      const guess = learned ?? general
      out.push({
        amount,
        note: note || (income ? 'Income' : 'Expense'),
        kind: income ? 'income' : 'expense',
        category: income ? 'income' : guess.category,
        confidence: Math.min(0.85, guess.confidence),
        // Only when the user's history changed the answer the general rules give.
        ...(learned && !income && learned.category !== general.category ? { learnedFrom: learned.from } : {}),
      })
    }
    return out
  }

  async readReceipt(): Promise<ParsedEntry> {
    throw new AiUnavailable('Reading a receipt needs the AI on AWS (Bedrock).')
  }

  async categorize(notes: string[], examples: Example[]) {
    return notes.map((n) => {
      const learned = fromExamples(n, examples)
      return learned ? { category: learned.category, confidence: learned.confidence } : guessCategory(n)
    })
  }

  // The rules read one message at a time; the history is for the model.
  async agent(message: string, s: Snapshot, history: ChatTurn[] = []): Promise<AgentReply> {
    const own = (await yesReply(message, s, history)) ?? appReply(message, s)
    if (own) return own
    const msg = message.trim().slice(0, 400)
    const es = s.lang === 'es'
    const m = (n: number) => formatMoney(n, s.currency, s.lang)
    const amounts = parseAmounts(msg)
    const mentioned = findAccounts(msg, s.accounts)
    // «Qué pena, gasté 200 en ropa» starts like a question and is not one.
    const confessing = ashamed(msg) && !msg.includes('?')
    const asking = ASKING.test(msg) && !confessing

    // «Sent 50 to mom» names no account of the user's: that money left, it did not move.
    const sentAway = SENT.test(msg) && mentioned.length === 0
    // «Pay 300 of my Visa from checking»: two accounts and a payment, so the money goes to the one that owes.
    const paying = PAYS.test(msg) && mentioned.length === 2 && mentioned.filter((a) => LIABILITY_KINDS.has(a.kind)).length === 1
    if (paying) mentioned.sort((a, b) => Number(LIABILITY_KINDS.has(a.kind)) - Number(LIABILITY_KINDS.has(b.kind)))
    if ((TRANSFER.test(msg) || paying) && amounts.length && !asking && !sentAway) {
      const amount = amounts[0].value
      let from: Acc | undefined = mentioned[0]
      let to: Acc | undefined = mentioned[1]
      if (mentioned.length === 1) {
        // «move 200 to savings»: from the everyday account.
        const only = mentioned[0]
        to = only
        from = s.accounts.find((a) => a.kind === 'checking' && a.id !== only.id) ?? s.accounts.find((a) => a.kind === 'cash' && a.id !== only.id)
      }
      if (from && to && from.id !== to.id) {
        const action: AgentAction = { type: 'transfer', fromAccountId: from.id, toAccountId: to.id, amount, note: es ? 'Transferencia' : 'Transfer' }
        return { answer: es ? `Muevo ${m(amount)} de ${from.name} a ${to.name}. Confírmalo y tu patrimonio no cambia: sólo cambia dónde está.` : `Moving ${m(amount)} from ${from.name} to ${to.name}. Confirm it — your net worth stays the same, only where the money sits changes.`, actions: [action] }
      }
      return { answer: es ? 'Dime de qué cuenta a qué cuenta, por ejemplo: «mueve 200 de corriente a ahorro».' : 'Tell me from which account to which, e.g. “move 200 from checking to savings”.', actions: s.accounts.length < 2 ? [{ type: 'open', tab: 'wealth' }] : [] }
    }

    if (NEW_ACCOUNT.test(msg) && !asking) {
      const kind = kindOf(msg) ?? 'checking'
      const balance = amounts[0]?.value ?? 0
      const name = accountName(msg, kind, es)
      const owed = LIABILITY_KINDS.has(kind)
      return {
        answer: es ? `Creo la cuenta «${name}» con ${owed ? 'una deuda de ' : ''}${m(balance)}.` : `Adding the account “${name}” with ${owed ? 'a balance owed of ' : ''}${m(balance)}.`,
        actions: [{ type: 'add_account', name, kind, balance }],
      }
    }

    if (VALUE_NOW.test(msg) && amounts.length && mentioned.length && !asking) {
      const acc = mentioned[0]
      const value = amounts.at(-1)!.value
      return {
        answer: es ? `Actualizo ${acc.name} a ${m(value)}${LIABILITY_KINDS.has(acc.kind) ? ' (lo que debes)' : ''}. Queda como un cambio de valor: no cuenta como gasto.` : `Updating ${acc.name} to ${m(value)}${LIABILITY_KINDS.has(acc.kind) ? ' (what you owe)' : ''}. It's recorded as a change in value, not spending.`,
        actions: [{ type: 'update_balance', accountId: acc.id, balance: value }],
      }
    }

    if (amounts.length && !asking && !isPlan(msg)) {
      const said = stripAccountWords(msg, mentioned)
      const { text } = splitTags(said)
      const parsed = await this.parse(text, s.lang, [])
      if (parsed.length) {
        const accountId = mentioned[0]?.id
        const tags = tagsByEntry(said, parsed.map((p) => p.amount))
        const entries = parsed.map((p, i) => ({ kind: p.kind === 'income' ? ('income' as const) : ('expense' as const), amount: p.amount, note: p.note, category: p.category, accountId, ...(tags[i].length ? { tags: tags[i] } : {}) }))
        const total = entries.reduce((sum, e) => sum + (e.kind === 'income' ? e.amount : -e.amount), 0)
        if (confessing && entries.every((e) => e.kind === 'expense')) {
          const plain = entries.map((e) => ({ ...e, note: bought(e.note) }))
          return { answer: kindAnswer(msg, s.lang), actions: [{ type: 'add_entries', entries: plain }], by: 'app' }
        }
        const where = mentioned[0] ? (es ? ` en ${mentioned[0].name}` : ` on ${mentioned[0].name}`) : ''
        return {
          answer: es ? `Anoto ${entries.length === 1 ? 'esto' : `estas ${entries.length} cosas`}${where} (${total >= 0 ? '+' : '−'}${m(Math.abs(total))}). Confírmalo:` : `Logging ${entries.length === 1 ? 'this' : `these ${entries.length}`}${where} (${total >= 0 ? '+' : '−'}${m(Math.abs(total))}). Confirm it:`,
          actions: [{ type: 'add_entries', entries }],
        }
      }
    }

    if (s.mode === 'startup' && s.startup) {
      if (EQUITY.test(msg)) return { answer: equity(s), actions: [] }
      if (UNIT.test(msg)) return { answer: unitEconomics(s), actions: [] }
      if (INVEST.test(msg)) return { answer: treasury(s), actions: [] }
      if (RUNWAY.test(msg) || !NET_WORTH.test(msg)) return { answer: cfo(s), actions: [] }
    }
    if (INVEST.test(msg)) return { answer: investing(s), actions: [] }
    if (NET_WORTH.test(msg) && s.accounts.length) return { answer: worth(s), actions: [{ type: 'open', tab: 'wealth' }] }
    if (NET_WORTH.test(msg) && !s.accounts.length) {
      return { answer: es ? 'Aún no tienes cuentas. Agrega tu banco, ahorros, efectivo, inversiones o cripto y te digo tu patrimonio. Prueba: «agrega cuenta de ahorros 1200».' : 'You have no accounts yet. Add your bank, savings, cash, investments or crypto and I’ll tell you your net worth. Try: “add savings account 1200”.', actions: [{ type: 'open', tab: 'wealth' }] }
    }
    return { answer: this.coachText(s), actions: [] }
  }

  /** The default answer: where the goal stands, today's room to spend, the biggest lever. */
  coachText(s: Snapshot): string {
    const m = (n: number) => formatMoney(n, s.currency, s.lang)
    const topRaw = s.topCategories[0]
    const top = topRaw ? { ...topRaw, category: CATEGORY_META[topRaw.category][s.lang].toLowerCase() } : undefined
    const eta = s.etaDate ? readableDay(s.etaDate, s.lang) : null
    const left = s.allowance - s.spentToday
    if (s.lang === 'es') {
      return [
        `Vas en el ${oneDecimal(s.ratio * 100, s.lang)} % de «${s.goalTitle}»: ${m(s.saved)} de ${m(s.target)}.`,
        left >= 0 ? `Hoy te quedan ${m(left)} para gastar sin frenar la meta.` : `Hoy vas ${m(-left)} por encima de tu margen diario.`,
        eta ? `A este ritmo llegas el ${eta}.` : 'Todavía no hay fecha: hoy gastas más de lo que entra.',
        top ? `Tu mayor gasto del mes es ${top.category}: ${m(top.amount)}. Bajarlo un 20 % te acerca.` : '',
        s.streak > 0 ? `Llevas ${s.streak} días de racha 🔥: no la sueltes.` : 'Registra hoy y empieza tu racha.',
      ].filter(Boolean).join(' ')
    }
    return [
      `You're ${oneDecimal(s.ratio * 100, s.lang)}% of the way to “${s.goalTitle}”: ${m(s.saved)} of ${m(s.target)}.`,
      left >= 0 ? `You have ${m(left)} left to spend today without slowing the goal.` : `Today you're ${m(-left)} over your daily room.`,
      eta ? `At this pace you arrive on ${eta}.` : "No date yet: today you're spending more than comes in.",
      top ? `Your biggest spend this month is ${top.category}: ${m(top.amount)}. Cutting it by 20% gets you there sooner.` : '',
      s.streak > 0 ? `Streak: ${s.streak} days 🔥 — keep it alive.` : 'Log today and start your streak.',
    ].filter(Boolean).join(' ')
  }
}

/** «Yes» typed after a proposal whose button is no longer there (the app settles the open one itself):
 *  the same order is read again. The model said «your new balance is…» and had moved nothing. */
export async function yesReply(message: string, s: Snapshot, history: ChatTurn[]): Promise<AgentReply | null> {
  const last = history.at(-1)
  if (!isYes(message) || last?.role !== 'agent') return null
  if (last.text.startsWith(SETTLED)) {
    return { answer: s.lang === 'es' ? 'Eso ya quedó hecho: no hay nada pendiente por confirmar.' : 'That one is already done: nothing is waiting for you.', actions: [], by: 'app' }
  }
  const order = history.filter((t) => t.role === 'user').at(-1)?.text
  if (!order || isYes(order) || !asksToConfirm(last.text)) return null
  const again = await new LocalAi().agent(order, s)
  return proposes(again.actions) ? { ...again, by: 'app' } : null
}

/** What the app answers by itself, with a model or without one: a person in despair first, then the
 *  questions and orders whose answer is a rule or a sum. */
export function appReply(message: string, s: Snapshot): AgentReply | null {
  const care = careReply(message, s.lang)
  if (care) return care
  const repeats = recurringFacts(message, s)
  if (repeats) return { answer: repeats, actions: [], by: 'app' }
  // A ratio is a division: asked about LTV to CAC (7.2), the model once said 4.4.
  if (s.mode === 'startup' && s.startup && !parseAmounts(message).length) {
    if (EQUITY.test(message)) return { answer: equity(s), actions: [], by: 'app' }
    if (UNIT.test(message)) return { answer: unitEconomics(s), actions: [], by: 'app' }
  }
  return dealReply(message, s) ?? bigExpensesReply(message, s) ?? withdrawal(message, s) ?? affordReply(message, s)
}

/** What was bought, without «I spent» or «me gasté»: in a confession the verb is the part that hurts. */
function bought(note: string): string {
  const thing = note.replace(/^(?:.*\s)?(?:gast[eé]|compr[eé]|perd[ií]|apost[eé]|spent|bought|lost|bet)\s+(?:(?:at|on|the|en|el|la)\s+)*/iu, '').trim() || note
  return thing[0].toUpperCase() + thing.slice(1)
}

const WITHDREW = words(/\b(withdr[ae]w|took out|take out|saqu[eé]|sacamos|retir[eé]|retiramos)\b/i)
const FROM_BANK = words(/\b(atm|cash|bank|cajero|efectivo|banco)\b/i)
/** «Saqué 100 mil del cajero» moves money to the pocket: it is neither spent nor earned (the model said both). */
function withdrawal(message: string, s: Snapshot): AgentReply | null {
  const said = parseAmounts(message)
  if (said.length !== 1 || ASKING.test(message) || !WITHDREW.test(message) || !FROM_BANK.test(message)) return null
  const bank = (a: Acc) => a.kind === 'checking' || a.kind === 'savings'
  const to = s.accounts.find((a) => a.kind === 'cash')
  const from = findAccounts(message, s.accounts).find(bank) ?? s.accounts.find((a) => a.kind === 'checking') ?? s.accounts.find(bank)
  if (!to || !from) return null
  const amount = said[0].value
  const es = s.lang === 'es'
  const m = formatMoney(amount, s.currency, s.lang)
  return {
    answer: es ? `Paso ${m} de ${from.name} a ${to.name}: sacar plata no es gastarla. ¿Lo confirmas?` : `Moving ${m} from ${from.name} to ${to.name}: taking money out is not spending it. Do you confirm?`,
    actions: [{ type: 'transfer', fromAccountId: from.id, toAccountId: to.id, amount, note: es ? 'Retiro de efectivo' : 'Cash withdrawal' }],
    by: 'app',
  }
}

/** The user's accounts a sentence mentions, in the order they appear: by name, then by kind. */
export function findAccounts(text: string, accounts: Acc[]): Acc[] {
  const lower = ` ${text.toLowerCase()} `
  const hits: { acc: Acc; at: number }[] = []
  for (const acc of accounts) {
    let at = -1
    for (const word of acc.name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !STOP.has(w))) {
      const i = lower.search(new RegExp(`[^\\p{L}]${escapeRe(word)}[^\\p{L}]`, 'u'))
      if (i >= 0 && (at < 0 || i < at)) at = i
    }
    if (at < 0) {
      const kindRe = KIND_WORDS.find(([k]) => k === acc.kind)?.[1]
      const match = kindRe ? kindRe.exec(lower) : null
      if (match) at = match.index + 1000 // a match by kind ranks after any match by name
    }
    if (at >= 0) hits.push({ acc, at })
  }
  // One account per kind when matched only by kind word (the first one of that kind).
  const seen = new Set<string>()
  return hits
    .sort((a, b) => (a.at % 1000) - (b.at % 1000) || a.at - b.at)
    .filter(({ acc, at }) => {
      if (at < 1000) return true
      if (seen.has(acc.kind)) return false
      seen.add(acc.kind)
      return true
    })
    .map((h) => h.acc)
    .filter((acc, i, all) => all.indexOf(acc) === i)
}

const STOP = new Set(['account', 'cuenta', 'fund', 'fondo', 'para', 'from', 'with'])

function kindOf(text: string): AccountKind | null {
  return KIND_WORDS.find(([, re]) => re.test(text))?.[0] ?? null
}

function accountName(text: string, kind: AccountKind, es: boolean): string {
  const quoted = /[«“"']([^«»“”"']{2,40})[»”"']/.exec(text)?.[1]
  if (quoted) return quoted.trim()
  const named = /\b(?:called|named|llamada|que se llame)\s+([\p{L}\p{N} ]{2,30})/iu.exec(text)?.[1]
  if (named) return named.trim()
  const hit = KIND_WORDS.find(([k]) => k === kind)?.[1].exec(text)?.[0]
  const word = hit ? hit[0].toUpperCase() + hit.slice(1) : ''
  const defaults: Record<AccountKind, [string, string]> = {
    cash: ['Cash', 'Efectivo'],
    checking: ['Checking', 'Cuenta corriente'],
    savings: ['Savings', 'Ahorros'],
    investment: ['Investments', 'Inversiones'],
    crypto: ['Crypto', 'Cripto'],
    retirement: ['Retirement', 'Pensión'],
    property: ['Property', 'Propiedad'],
    credit: ['Credit card', 'Tarjeta de crédito'],
    loan: ['Loan', 'Préstamo'],
  }
  return word && word.length > 3 ? word : defaults[kind][es ? 1 : 0]
}

/** «lunch 12 on my card» → «lunch 12»: the account is attached, not part of the note. */
function stripAccountWords(text: string, mentioned: Acc[]): string {
  let out = text
  for (const acc of mentioned) {
    for (const word of acc.name.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4)) out = out.replace(new RegExp(escapeRe(word), 'giu'), ' ')
    const kindRe = KIND_WORDS.find(([k]) => k === acc.kind)?.[1]
    if (kindRe) out = out.replace(new RegExp(kindRe.source, 'gi'), ' ')
  }
  return out.replace(/\b(on|with|from|using|my|the|con|la|el|mi|desde|en|de)(\s+(on|with|from|using|my|the|con|la|el|mi|desde|en|de))*\s*$/i, ' ').replace(/\s+(on|with|using|con)\s+(my|the|mi|la|el)?\s*(?=$|\s)/gi, ' ').replace(/\s+/g, ' ').trim()
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function worth(s: Snapshot): string {
  const m = (n: number) => formatMoney(n, s.currency, s.lang)
  const w = s.netWorth
  const top = [...s.accounts].sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, 3)
  const pct = oneDecimal((w.cryptoShare * 100), s.lang)
  if (s.lang === 'es') {
    return [
      `Tu patrimonio neto es ${m(w.net)}: ${m(w.assets)} en activos y ${m(w.debts)} en deudas.`,
      `Disponible (efectivo, banco, ahorros): ${m(w.liquid)} · Invertido: ${m(w.invested)}, de eso ${m(w.crypto)} en cripto (${pct} % de tus activos).`,
      `Lo más grande: ${top.map((a) => `${a.name} ${m(a.balance)}`).join(', ')}.`,
    ].join(' ')
  }
  return [
    `Your net worth is ${m(w.net)}: ${m(w.assets)} in assets and ${m(w.debts)} in debts.`,
    `Liquid (cash, bank, savings): ${m(w.liquid)} · Invested: ${m(w.invested)}, of which ${m(w.crypto)} in crypto (${pct}% of your assets).`,
    `Biggest: ${top.map((a) => `${a.name} ${m(a.balance)}`).join(', ')}.`,
  ].join(' ')
}

/** General education, built from the user's own numbers. Never a product pick, never a promise. */
function investing(s: Snapshot): string {
  const m = (n: number) => formatMoney(n, s.currency, s.lang)
  const es = s.lang === 'es'
  const months = s.monthlySpend > 0 ? s.netWorth.liquid / s.monthlySpend : 0
  const cards = s.accounts.filter((a) => a.kind === 'credit' && a.balance < 0).reduce((sum, a) => sum - a.balance, 0)
  const lines: string[] = []
  if (cards > 0) lines.push(es ? `1) Primero la tarjeta: debes ${m(cards)}, y su interés casi siempre le gana a cualquier inversión.` : `1) Card first: you owe ${m(cards)}, and card interest usually beats any investment return.`)
  lines.push(
    months < 3
      ? es ? `${lines.length + 1}) Fondo de emergencia: tienes ${oneDecimal(months, s.lang)} meses de gastos disponibles; la regla común es 3–6 (unos ${m(s.monthlySpend * 3)}–${m(s.monthlySpend * 6)}).` : `${lines.length + 1}) Emergency fund: you have ${oneDecimal(months, s.lang)} months of spending in liquid money; the common rule is 3–6 (about ${m(s.monthlySpend * 3)}–${m(s.monthlySpend * 6)}).`
      : es ? `${lines.length + 1}) Tu fondo de emergencia ya cubre ${oneDecimal(months, s.lang)} meses de gastos: buena base.` : `${lines.length + 1}) Your emergency fund already covers ${oneDecimal(months, s.lang)} months of spending: a solid base.`,
  )
  lines.push(
    es
      ? `${lines.length + 1}) Para tu meta («${s.goalTitle}»): el dinero que necesitas en menos de ~3 años suele ir en ahorro de alto rendimiento o CDT, no en bolsa.`
      : `${lines.length + 1}) For your goal (“${s.goalTitle}”): money you need within ~3 years usually sits in high-yield savings or CDs, not the stock market.`,
  )
  lines.push(
    es
      ? `${lines.length + 1}) A largo plazo, lo más común son fondos indexados o ETF diversificados de bajo costo y cuentas de pensión con beneficio tributario.`
      : `${lines.length + 1}) For the long run, the most common choices are low-cost diversified index funds or ETFs, and tax-advantaged retirement accounts.`,
  )
  if (s.netWorth.crypto > 0) {
    const pct = oneDecimal((s.netWorth.cryptoShare * 100), s.lang)
    lines.push(
      s.netWorth.cryptoShare > 0.1
        ? es ? `${lines.length + 1}) Cripto es el ${pct} % de tus activos: es volátil, y mucha gente la limita a un 5–10 %.` : `${lines.length + 1}) Crypto is ${pct}% of your assets: it's volatile, and many people cap it at 5–10%.`
        : es ? `${lines.length + 1}) Cripto es el ${pct} % de tus activos: una parte pequeña, como suele recomendarse para algo tan volátil.` : `${lines.length + 1}) Crypto is ${pct}% of your assets: a small slice, as is usually suggested for something this volatile.`,
    )
  }
  lines.push(es ? 'Esto es educación general, no asesoría financiera: para decidir, habla con un asesor certificado.' : 'This is general education, not financial advice: for decisions, talk to a licensed advisor.')
  return lines.join('\n')
}

type StartupSnap = NonNullable<Snapshot['startup']>

/** The CFO's summary: runway against the goal, where the burn goes, the one thing to do. */
function cfo(s: Snapshot): string {
  const st = s.startup as StartupSnap
  const m = (n: number) => formatMoney(Math.round(n), s.currency, s.lang)
  const es = s.lang === 'es'
  const top = st.topBurn[0]
  const topName = top ? CATEGORY_META[top.category][s.lang].toLowerCase() : null
  if (st.runwayMonths === null) {
    return es
      ? `Default alive: ingresas ${m(st.revenue)} y gastas ${m(st.burn)} en 30 días. Cada mes suma caja (${m(st.cash)} hoy). ${topName ? `Tu mayor gasto es ${topName} (${m(top!.amount)}).` : ''}`
      : `Default alive: ${m(st.revenue)} in and ${m(st.burn)} out over 30 days. Every month adds cash (${m(st.cash)} today). ${topName ? `Your biggest cost is ${topName} (${m(top!.amount)}).` : ''}`
  }
  const cut = st.runwayGoalMonths > 0 ? st.netBurn - st.cash / st.runwayGoalMonths : 0
  const lines = es
    ? [
        `Tienes ${m(st.cash)} en caja y quemas ${m(st.netBurn)} netos al mes: ${oneDecimal(st.runwayMonths, s.lang)} meses de runway (hasta el ${st.zeroCashDate ? readableDay(st.zeroCashDate, 'es') : '—'}).`,
        topName ? `Lo que más pesa es ${topName}: ${m(top!.amount)} en 30 días.` : '',
        cut > 0 ? `Para llegar a tus ${st.runwayGoalMonths} meses, recorta ${m(cut)} al mes de burn o sube el MRR (${m(st.mrr)} hoy) en esa cifra.` : `Ya superas tu meta de ${st.runwayGoalMonths} meses de runway.`,
        st.runwayMonths < 9 ? 'Con menos de 9 meses, empieza ya la próxima ronda.' : '',
      ]
    : [
        `You have ${m(st.cash)} in cash and burn ${m(st.netBurn)} net a month: ${oneDecimal(st.runwayMonths, s.lang)} months of runway (cash runs out ${st.zeroCashDate ? readableDay(st.zeroCashDate, 'en') : '—'}).`,
        topName ? `Your biggest cost is ${topName}: ${m(top!.amount)} over 30 days.` : '',
        cut > 0 ? `To reach your ${st.runwayGoalMonths} months, cut ${m(cut)} a month of burn, or grow MRR (${m(st.mrr)} today) by that much.` : `You're already past your ${st.runwayGoalMonths}-month runway goal.`,
        st.runwayMonths < 9 ? 'Under 9 months: start your next round now.' : '',
      ]
  return lines.filter(Boolean).join(' ')
}

function unitEconomics(s: Snapshot): string {
  const st = s.startup as StartupSnap
  const m = (n: number) => formatMoney(Math.round(n), s.currency, s.lang)
  const es = s.lang === 'es'
  if (st.cac === null || st.ltv === null) {
    return es
      ? 'Para calcular CAC y LTV necesito tus clientes, los clientes nuevos de los últimos 30 días y el churn mensual. Agrégalos en la pestaña Meta.'
      : 'To work out CAC and LTV I need your customers, new customers in the last 30 days and monthly churn. Add them in the Goal tab.'
  }
  const ratio = st.ltvToCac ?? 0
  const verdict = es
    ? ratio >= 3 ? 'sano: cada dólar en adquisición vuelve varias veces.' : 'bajo: adquirir clientes cuesta demasiado para lo que dejan.'
    : ratio >= 3 ? 'healthy: every dollar on acquisition comes back several times.' : 'low: customers cost too much for what they bring.'
  return es
    ? `CAC ${m(st.cac)}, ARPU ${m(st.arpu ?? 0)} al mes, LTV ${m(st.ltv)}. LTV:CAC de ${oneDecimal(ratio, s.lang)} es ${verdict} Recuperas el CAC en ${oneDecimal(st.paybackMonths ?? 0, s.lang)} meses (lo sano es menos de 12).`
    : `CAC ${m(st.cac)}, ARPU ${m(st.arpu ?? 0)} a month, LTV ${m(st.ltv)}. An LTV:CAC of ${oneDecimal(ratio, s.lang)} is ${verdict} You pay back CAC in ${oneDecimal(st.paybackMonths ?? 0, s.lang)} months (under 12 is healthy).`
}

function equity(s: Snapshot): string {
  const st = s.startup as StartupSnap
  const es = s.lang === 'es'
  if (!st.capTable.length) return es ? 'Aún no tienes cap table. Agrégala en la pestaña Meta y te muestro la dilución de una ronda.' : 'No cap table yet. Add it in the Goal tab and I’ll show you how a round dilutes it.'
  const sum = (k: string) => st.capTable.filter((r) => r.kind === k).reduce((a, r) => a + r.pct, 0)
  const rows = [...st.capTable].sort((a, b) => b.pct - a.pct).map((r) => `${r.holder} ${r.pct}%`).join(', ')
  return es
    ? `Cap table: ${rows}. Fundadores ${sum('founder')} %, inversionistas ${sum('investor')} %, pool ${sum('pool')} %. Una ronda que venda el 20 % diluye a todos por igual (×0,8): los fundadores quedarían en ${oneDecimal((sum('founder') * 0.8), s.lang)} %. Simúlala en Patrimonio.`
    : `Cap table: ${rows}. Founders ${sum('founder')}%, investors ${sum('investor')}%, pool ${sum('pool')}%. A round that sells 20% dilutes everyone alike (×0.8): founders would hold ${oneDecimal((sum('founder') * 0.8), s.lang)}%. Try it in Wealth.`
}

/** A startup's spare cash protects runway first: general treasury education, never a product. */
function treasury(s: Snapshot): string {
  const st = s.startup as StartupSnap
  const m = (n: number) => formatMoney(Math.round(n), s.currency, s.lang)
  return s.lang === 'es'
    ? `Para una startup, la caja es runway: mantén al menos 12–18 meses de burn (${m(Math.max(0, st.netBurn) * 12)}–${m(Math.max(0, st.netBurn) * 18)}) en instrumentos líquidos y de bajo riesgo — cuentas de alto rendimiento, CDT o letras del Tesoro — repartidos entre bancos. Nada de acciones ni cripto con la caja operativa. Educación general, no asesoría financiera.`
    : `For a startup, cash is runway: keep at least 12–18 months of burn (${m(Math.max(0, st.netBurn) * 12)}–${m(Math.max(0, st.netBurn) * 18)}) in liquid, low-risk places — high-yield accounts, CDs or T-bills — spread across banks. No stocks or crypto with operating cash. General education, not financial advice.`
}

export function readableDay(iso: string, lang: 'en' | 'es'): string {
  const [y, mo, d] = iso.split('-').map(Number)
  return new Date(y, mo - 1, d).toLocaleDateString(lang === 'es' ? 'es-CO' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' })
}

function cleanNote(s: string): string {
  return s
    // Whole words only: «pagaron» keeps its «on», «comprendo» its «en».
    .replace(/\$|(?<![\p{L}])(?:cop|usd|pesos?|d[oó]lares?|dollars?|en|on|for|de|por)(?![\p{L}])/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

/** The user's own past choice for a note that shares a word with this one. */
function fromExamples(note: string, examples: Example[]) {
  const words = new Set(note.toLowerCase().split(/\W+/u).filter((w) => w.length > 2))
  for (const ex of examples) {
    if (ex.note.toLowerCase().split(/\W+/u).some((w) => words.has(w))) {
      return { category: ex.category, confidence: 0.8, from: ex.note }
    }
  }
  return null
}
