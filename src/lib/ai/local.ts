// The offline adapter: rules instead of models. It runs the tests, local development without an
// AWS account, and is the safety net when Bedrock is down. It never pretends to read a photo.
import { splitTags } from '../accounts'
import { CATEGORY_META, guessCategory } from '../categories'
import { formatMoney, parseAmounts } from '../money'
import { LIABILITY_KINDS, type AccountKind, type ParsedEntry } from '../types'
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
const TRANSFER = /\b(transfer|move|moved|send|sent|put|pay off|transfiere|transfer[ií]|mueve|mov[ií]|pasa|pas[eé]|manda|mand[eé]|abona|abon[eé]|paga la tarjeta|pagu[eé] la tarjeta)\b/i
const NEW_ACCOUNT = /\b(add|create|new|open|track|agrega|crea|abre|nueva?|registra)\b.*\b(account|cuenta|wallet|card|tarjeta|loan|pr[eé]stamo|cr[eé]dito|fund|fondo|crypto|cripto|bitcoin|savings|ahorro|property|casa|carro)\b/i
const VALUE_NOW = /\b(is (now )?worth|now (has|have|at|worth)|is at|balance (is|now)|update|set|vale|valen|ahora (tiene|tengo|est[aá]|vale)|qued[oó] en|actualiza|saldo (es|de))\b/i
const NET_WORTH = /\b(net worth|worth|patrimonio|assets?|activos?|how much (do i|i) (have|own)|cu[aá]nto tengo|total|crypto|cripto|accounts?|cuentas?|debts?|deudas?)\b/i
const INVEST = /\b(invest|investing|investment options?|inver(tir|sión|siones)|d[oó]nde (pongo|invierto|meto)|etf|stocks?|acciones|where should i put|grow my money|hacer crecer)\b/i
const ASKING = /\?\s*$|^(what|how|where|when|why|which|can|should|do|does|is|am|qu[eé]|c[oó]mo|cu[aá]nto|d[oó]nde|cu[aá]ndo|por qu[eé]|deber[ií]a|puedo)\b/i

const INCOME_WORDS = /\b(me pagaron|pago de|salario|sueldo|n[oó]mina|ingreso|gan[eé]|freelance|paid|salary|income|earned|bonus|prima)\b/i
// A comma splits «almuerzo 25 mil, uber 12k» but not «1,5 millones».
const SPLIT = /\s*(?:,(?!\d)|;|\n|\by\b|\band\b|\bplus\b|\+)\s*/i

export class LocalAi implements AiPort {
  readonly name = 'local'

  async parse(text: string, _lang: 'en' | 'es', examples: Example[]): Promise<ParsedEntry[]> {
    const out: ParsedEntry[] = []
    for (const piece of text.split(SPLIT).filter(Boolean)) {
      const amounts = parseAmounts(piece)
      if (amounts.length === 0) continue
      const amount = amounts[0].value
      const note = cleanNote(piece.slice(0, amounts[0].start) + ' ' + piece.slice(amounts[0].end))
      const income = INCOME_WORDS.test(piece)
      const learned = fromExamples(note, examples)
      const guess = learned ?? guessCategory(note || piece)
      out.push({
        amount,
        note: note || (income ? 'Income' : 'Expense'),
        kind: income ? 'income' : 'expense',
        category: income ? 'income' : guess.category,
        confidence: Math.min(0.85, guess.confidence),
      })
    }
    return out
  }

  async readReceipt(): Promise<ParsedEntry> {
    throw new AiUnavailable('Reading a receipt needs the AI on AWS (Bedrock).')
  }

  async categorize(notes: string[], examples: Example[]) {
    return notes.map((n) => fromExamples(n, examples) ?? guessCategory(n))
  }

  // The rules read one message at a time; the history is for the model.
  async agent(message: string, s: Snapshot, _history: ChatTurn[] = []): Promise<AgentReply> {
    void _history
    const msg = message.trim().slice(0, 400)
    const es = s.lang === 'es'
    const m = (n: number) => formatMoney(n, s.currency, s.lang)
    const amounts = parseAmounts(msg)
    const mentioned = findAccounts(msg, s.accounts)
    const asking = ASKING.test(msg)

    if (TRANSFER.test(msg) && amounts.length && !asking) {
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

    if (amounts.length && !asking) {
      const { text, tags } = splitTags(stripAccountWords(msg, mentioned))
      const parsed = await this.parse(text, s.lang, [])
      if (parsed.length) {
        const accountId = mentioned[0]?.id
        const entries = parsed.map((p) => ({ kind: p.kind === 'income' ? ('income' as const) : ('expense' as const), amount: p.amount, note: p.note, category: p.category, accountId, ...(tags.length ? { tags } : {}) }))
        const total = entries.reduce((sum, e) => sum + (e.kind === 'income' ? e.amount : -e.amount), 0)
        const where = mentioned[0] ? (es ? ` en ${mentioned[0].name}` : ` on ${mentioned[0].name}`) : ''
        return {
          answer: es ? `Anoto ${entries.length === 1 ? 'esto' : `estas ${entries.length} cosas`}${where} (${total >= 0 ? '+' : '−'}${m(Math.abs(total))}). Confírmalo:` : `Logging ${entries.length === 1 ? 'this' : `these ${entries.length}`}${where} (${total >= 0 ? '+' : '−'}${m(Math.abs(total))}). Confirm it:`,
          actions: [{ type: 'add_entries', entries }],
        }
      }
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
        `Vas en el ${(s.ratio * 100).toFixed(1)} % de «${s.goalTitle}»: ${m(s.saved)} de ${m(s.target)}.`,
        left >= 0 ? `Hoy te quedan ${m(left)} para gastar sin frenar la meta.` : `Hoy vas ${m(-left)} por encima de tu margen diario.`,
        eta ? `A este ritmo llegas el ${eta}.` : 'Todavía no hay fecha: hoy gastas más de lo que entra.',
        top ? `Tu mayor gasto del mes es ${top.category}: ${m(top.amount)}. Bajarlo un 20 % te acerca.` : '',
        s.streak > 0 ? `Llevas ${s.streak} días de racha 🔥: no la sueltes.` : 'Registra hoy y empieza tu racha.',
      ].filter(Boolean).join(' ')
    }
    return [
      `You're ${(s.ratio * 100).toFixed(1)}% of the way to “${s.goalTitle}”: ${m(s.saved)} of ${m(s.target)}.`,
      left >= 0 ? `You have ${m(left)} left to spend today without slowing the goal.` : `Today you're ${m(-left)} over your daily room.`,
      eta ? `At this pace you arrive on ${eta}.` : "No date yet: today you're spending more than comes in.",
      top ? `Your biggest spend this month is ${top.category}: ${m(top.amount)}. Cutting it by 20% gets you there sooner.` : '',
      s.streak > 0 ? `Streak: ${s.streak} days 🔥 — keep it alive.` : 'Log today and start your streak.',
    ].filter(Boolean).join(' ')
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
  const pct = (w.cryptoShare * 100).toFixed(1)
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
      ? es ? `${lines.length + 1}) Fondo de emergencia: tienes ${months.toFixed(1)} meses de gastos disponibles; la regla común es 3–6 (unos ${m(s.monthlySpend * 3)}–${m(s.monthlySpend * 6)}).` : `${lines.length + 1}) Emergency fund: you have ${months.toFixed(1)} months of spending in liquid money; the common rule is 3–6 (about ${m(s.monthlySpend * 3)}–${m(s.monthlySpend * 6)}).`
      : es ? `${lines.length + 1}) Tu fondo de emergencia ya cubre ${months.toFixed(1)} meses de gastos: buena base.` : `${lines.length + 1}) Your emergency fund already covers ${months.toFixed(1)} months of spending: a solid base.`,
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
    const pct = (s.netWorth.cryptoShare * 100).toFixed(1)
    lines.push(
      s.netWorth.cryptoShare > 0.1
        ? es ? `${lines.length + 1}) Cripto es el ${pct} % de tus activos: es volátil, y mucha gente la limita a un 5–10 %.` : `${lines.length + 1}) Crypto is ${pct}% of your assets: it's volatile, and many people cap it at 5–10%.`
        : es ? `${lines.length + 1}) Cripto es el ${pct} % de tus activos: una parte pequeña, como suele recomendarse para algo tan volátil.` : `${lines.length + 1}) Crypto is ${pct}% of your assets: a small slice, as is usually suggested for something this volatile.`,
    )
  }
  lines.push(es ? 'Esto es educación general, no asesoría financiera: para decidir, habla con un asesor certificado.' : 'This is general education, not financial advice: for decisions, talk to a licensed advisor.')
  return lines.join('\n')
}

function readableDay(iso: string, lang: 'en' | 'es'): string {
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
      return { category: ex.category, confidence: 0.8 }
    }
  }
  return null
}
