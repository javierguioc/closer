import { describe, expect, it } from 'vitest'

import { compoundingNote, educationAnswer, educationOnly, impersonal, withoutDoneClaims, runwayFacts, withItsProposal, withoutOwnFigures, withoutPraise, investingFacts, readAgentReply, sanitizeActions } from '@/lib/ai/agent'
import { findAccounts, LocalAi } from '@/lib/ai/local'
import type { Snapshot } from '@/lib/ai/port'

const base: Snapshot = {
  lang: 'en',
  goalTitle: 'Down payment',
  currency: 'USD',
  target: 60_000,
  saved: 20_000,
  ratio: 0.333,
  allowance: 120,
  spentToday: 20,
  streak: 5,
  etaDate: '2027-11-06',
  topCategories: [{ category: 'food', amount: 495 }],
  bigExpenses: [],
  today: '2026-12-14',
  monthlyIncome: 4_800,
  monthlySpend: 1_000,
  accounts: [
    { id: 'chk', name: 'Everyday checking', kind: 'checking', balance: 2_000 },
    { id: 'sav', name: 'House fund savings', kind: 'savings', balance: 16_000 },
    { id: 'btc', name: 'Bitcoin + Ether', kind: 'crypto', balance: 2_100 },
    { id: 'card', name: 'Credit card', kind: 'credit', balance: -320 },
  ],
  netWorth: { assets: 20_100, debts: 320, net: 19_780, liquid: 18_000, invested: 2_100, crypto: 2_100, cryptoShare: 0.104 },
  tags: ['work'],
}
const es: Snapshot = { ...base, lang: 'es' }
const ai = new LocalAi()
const ask = (msg: string, s: Snapshot = base) => ai.agent(msg, s, [])

describe('the agent, offline (rules)', () => {
  it('logs spending on the account it names, with #labels', async () => {
    const r = await ask('lunch 14 and uber 9 on my card #work')
    expect(r.actions).toEqual([
      {
        type: 'add_entries',
        entries: [
          { kind: 'expense', amount: 14, note: 'lunch', category: 'food', accountId: 'card', tags: ['work'] },
          { kind: 'expense', amount: 9, note: 'uber', category: 'transport', accountId: 'card', tags: ['work'] },
        ],
      },
    ])
    expect(r.answer).toMatch(/on Credit card/)
  })

  it('understands Spanish money words and accounts', async () => {
    const r = await ask('almuerzo 25 mil con la tarjeta', es)
    expect(r.actions[0]).toMatchObject({ type: 'add_entries', entries: [{ amount: 25_000, category: 'food', accountId: 'card' }] })
    const t = await ask('mueve 200 de corriente a ahorro', es)
    expect(t.actions).toEqual([{ type: 'transfer', fromAccountId: 'chk', toAccountId: 'sav', amount: 200, note: 'Transferencia' }])
  })

  it('moves money between two accounts, in the order they are named', async () => {
    expect((await ask('Move 200 from checking to savings')).actions).toEqual([{ type: 'transfer', fromAccountId: 'chk', toAccountId: 'sav', amount: 200, note: 'Transfer' }])
    expect((await ask('transfer 50 from savings to checking')).actions[0]).toMatchObject({ fromAccountId: 'sav', toAccountId: 'chk' })
    // One account named: from the everyday account.
    expect((await ask('put 300 in savings')).actions[0]).toMatchObject({ fromAccountId: 'chk', toAccountId: 'sav', amount: 300 })
    expect((await ask('pay off the card 320')).actions[0]).toMatchObject({ type: 'transfer', fromAccountId: 'chk', toAccountId: 'card', amount: 320 })
  })

  it('money sent to a person is spent, money sent to an account is moved, accents included', async () => {
    expect((await ask('mandé 50 a mi mamá', es)).actions).toMatchObject([{ type: 'add_entries', entries: [{ kind: 'expense', amount: 50 }] }])
    expect((await ask('sent 50 to mom')).actions).toMatchObject([{ type: 'add_entries', entries: [{ kind: 'expense', amount: 50 }] }])
    expect((await ask('pasé 200 de corriente a ahorro', es)).actions).toMatchObject([{ type: 'transfer', fromAccountId: 'chk', toAccountId: 'sav', amount: 200 }])
    expect((await ask('mandé 200 a ahorro', es)).actions).toMatchObject([{ type: 'transfer', toAccountId: 'sav', amount: 200 }])
  })

  it('updates what an investment is worth now', async () => {
    expect((await ask('My bitcoin is worth 2,400 now')).actions).toEqual([{ type: 'update_balance', accountId: 'btc', balance: 2_400 }])
    expect((await ask('mi bitcoin ahora vale 2.400', es)).actions).toEqual([{ type: 'update_balance', accountId: 'btc', balance: 2_400 }])
  })

  it('adds a new account of the right kind', async () => {
    expect((await ask('add savings account 1,200')).actions).toEqual([{ type: 'add_account', name: 'Savings', kind: 'savings', balance: 1_200 }])
    expect((await ask('add a loan called Car loan 9000')).actions).toEqual([{ type: 'add_account', name: 'Car loan 9000', kind: 'loan', balance: 9_000 }])
    expect((await ask('agrega una cuenta de cripto con 500', es)).actions[0]).toMatchObject({ kind: 'crypto', balance: 500 })
  })

  it('answers net worth from the accounts and offers to open Wealth', async () => {
    const r = await ask('What’s my net worth?')
    expect(r.answer).toContain('$19,780')
    expect(r.answer).toContain('10.4%')
    expect(r.actions).toEqual([{ type: 'open', tab: 'wealth' }])
    expect((await ask('¿Cuál es mi patrimonio?', es)).answer).toContain('patrimonio neto')
  })

  it('teaches investing basics from the user’s numbers, never a product, always the disclaimer', async () => {
    const r = await ask('Where could I invest?')
    expect(r.answer).toMatch(/Card first: you owe \$320/)
    expect(r.answer).toMatch(/18\.0 months/)
    expect(r.answer).toMatch(/Crypto is 10\.4%/)
    expect(r.answer).toMatch(/not financial advice/)
    expect(r.actions).toEqual([])
    expect((await ask('¿Dónde podría invertir?', es)).answer).toMatch(/no asesoría financiera/)
  })

  it('a question with a number is a question, not a log', async () => {
    expect((await ask('How do I save 200 more a month?')).actions).toEqual([])
  })

  it('finds accounts by name before kind', () => {
    expect(findAccounts('from house fund to checking', base.accounts).map((a) => a.id)).toEqual(['sav', 'chk'])
  })
})

describe('checking what a model proposes', () => {
  it('drops anything outside the list, unknown accounts and bad numbers', () => {
    const out = sanitizeActions(
      [
        { type: 'transfer', fromAccountId: 'chk', toAccountId: 'chk', amount: 5 },
        { type: 'add_entries', entries: [{ amount: 'NaN' }, { amount: 12, category: 'rocket', note: ' x  y ', tags: ['#Work', 'bad tag!', 'work'] }] },
        { type: 'add_account', name: '', kind: 'cash' },
        { type: 'update_balance', accountId: 'btc', balance: -50 },
        { type: 'open', tab: 'insights' },
        { type: 'open', tab: 'admin' },
        // Past the first six, nothing is read, even a valid action.
        { type: 'open', tab: 'goal' },
      ],
      base,
    )
    expect(out).toEqual([
      { type: 'add_entries', entries: [{ kind: 'expense', amount: 12, note: 'x y', category: 'other', accountId: undefined, tags: ['work'] }] },
      { type: 'update_balance', accountId: 'btc', balance: -50 },
      { type: 'open', tab: 'insights' },
    ])
    expect(sanitizeActions('nope', base)).toEqual([])
    expect(
      sanitizeActions(
        [
          { type: 'transfer', fromAccountId: 'chk', toAccountId: 'sav', amount: -5 },
          { type: 'add_account', name: 'Gold', kind: 'metal' },
          { type: 'transfer', fromAccountId: 'chk', toAccountId: 'stranger', amount: 5 },
          'rm -rf',
        ],
        base,
      ),
    ).toEqual([])
  })

  it('reads the JSON reply out of prose, or keeps the prose', () => {
    expect(readAgentReply('ok {"answer":"Done.","actions":[{"type":"open","tab":"wealth"}]} bye', base)).toEqual({ answer: 'Done.', actions: [{ type: 'open', tab: 'wealth' }] })
    expect(readAgentReply('Just words {not json}', base)).toEqual({ answer: 'Just words {not json}', actions: [] })
  })

  it('never shows the user raw JSON: fences, trailing commas, prose with braces, a cut-off reply', () => {
    // Seen live (2026-12-16): the CFO answer showed as {"answer":…,"actions":[…]} on screen.
    expect(readAgentReply('```json\n{"answer":"Runway is 14.8 months.","actions":[],}\n```', base)).toEqual({ answer: 'Runway is 14.8 months.', actions: [] })
    expect(readAgentReply('{"answer":"Cut {marketing} 10%.","actions":[]} Note: {see below}', base)).toEqual({ answer: 'Cut {marketing} 10%.', actions: [] })
    expect(readAgentReply('{"answer":"Your runway is 14.8 months, \\"tight\\".","actions":[{"type":"add_entries","entries":[{"kind":"exp', base)).toEqual({ answer: 'Your runway is 14.8 months, "tight".', actions: [] })
    expect(readAgentReply('{"actions":[{"type":"open","tab":"wea', base)).toEqual({ answer: '', actions: [] })
    // Word for word what Nova Lite sent on the live app: the last «}» typed as «]».
    const live = '{"answer":"Would you like to confirm?","actions":[{"type":"add_entries","entries":[{"kind":"expense","amount":14,"note":"Lunch {today]","category":"food"},{"kind":"expense","amount":9,"note":"Uber \\"X\\"","category":"transport"}]}]]'
    expect(readAgentReply(live, base).actions).toMatchObject([{ type: 'add_entries', entries: [{ amount: 14, note: 'Lunch {today]', category: 'food' }, { amount: 9, note: 'Uber "X"', category: 'transport' }] }])
  })
})

describe('the agent as a startup CFO', () => {
  const st: Snapshot = {
    ...base,
    mode: 'startup',
    goalTitle: '18 months of runway',
    startup: {
      cash: 362_900, burn: 63_689, revenue: 40_800, mrr: 26_400, netBurn: 22_889, runwayMonths: 15.9, runwayGoalMonths: 18,
      zeroCashDate: '2028-04-10', cac: 570, arpu: 120, ltv: 3_429, ltvToCac: 6, paybackMonths: 4.8,
      topBurn: [{ category: 'payroll', amount: 41_000 }, { category: 'marketing', amount: 10_252 }],
      capTable: [{ holder: 'Maya', kind: 'founder', pct: 38 }, { holder: 'Tomás', kind: 'founder', pct: 32 }, { holder: 'Seed fund', kind: 'investor', pct: 20 }, { holder: 'Pool', kind: 'pool', pct: 10 }],
    },
  }

  it('answers runway with the cut that reaches the goal', async () => {
    const r = await ask('What’s our runway?', st)
    expect(r.answer).toMatch(/15\.9 months of runway/)
    expect(r.answer).toMatch(/payroll/)
    expect(r.answer).toMatch(/cut \$2,728 a month/)
  })

  it('explains unit economics and the cap table, in Spanish too', async () => {
    expect((await ask('How are our unit economics? CAC and LTV', st)).answer).toMatch(/LTV:CAC of 6\.0 is healthy/)
    expect((await ask('show me the cap table', st)).answer).toMatch(/Founders 70%.*56\.0%/)
    expect((await ask('¿cómo va nuestro runway?', { ...st, lang: 'es' })).answer).toMatch(/meses de runway/)
  })

  it('treats a startup’s cash as runway, not something to invest', async () => {
    expect((await ask('Where could we invest our cash?', st)).answer).toMatch(/cash is runway.*No stocks or crypto/)
  })

  it('still logs startup spending as business categories', async () => {
    const r = await ask('google ads 1200 and aws 3000', st)
    expect(r.actions[0]).toMatchObject({ type: 'add_entries', entries: [{ category: 'marketing', amount: 1_200 }, { category: 'software', amount: 3_000 }] })
  })
})

describe('investing questions get education, never a move', () => {
  const move = { answer: 'Index funds are…', actions: [{ type: 'transfer' as const, fromAccountId: 'chk', toAccountId: 'inv', amount: 200, note: 'index fund' }] }
  it('drops every proposed action for an investing question, in English and Spanish', () => {
    expect(educationOnly('Where could I invest?', move).actions).toEqual([])
    expect(educationOnly('¿Dónde podría invertir?', move).actions).toEqual([])
    expect(educationOnly('should I buy an ETF', move).actions).toEqual([])
  })
  it('keeps actions for everything else', () => {
    expect(educationOnly('Move 200 from checking to savings', move).actions).toHaveLength(1)
  })
})

describe('a question never logs money', () => {
  const cuts = { answer: 'Cut marketing by 10%.', actions: [{ type: 'add_entries' as const, entries: [{ kind: 'expense' as const, amount: 10252, note: 'Marketing cut', category: 'other' as const }] }, { type: 'open' as const, tab: 'insights' as const }] }
  it('drops proposed entries for a question (seen live: «what should we cut?» filed the cuts as expenses)', () => {
    expect(educationOnly('How long is our runway and what should we cut?', cuts).actions).toEqual([{ type: 'open', tab: 'insights' }])
    expect(educationOnly('¿Qué deberíamos recortar?', cuts).actions).toEqual([{ type: 'open', tab: 'insights' }])
  })
  it('keeps entries when the user says what they spent', () => {
    expect(educationOnly('lunch 14 and uber 9', cuts).actions).toHaveLength(2)
  })
})

describe('an investing answer starts from the user\'s own numbers', () => {
  it('states net worth, liquid, investments and the crypto share, computed, in both languages', () => {
    const s = { lang: 'en', currency: 'USD', monthlySpend: 2367, netWorth: { assets: 32418, debts: 9124, net: 23293.75, liquid: 23007.37, invested: 9410.54, crypto: 2112.31, cryptoShare: 0.065 } } as unknown as Parameters<typeof investingFacts>[0]
    expect(investingFacts(s)).toBe('Your numbers: net worth $23,294, $23,007 liquid, $7,298 in investments and $2,112 in crypto (6.5%).')
    expect(investingFacts({ ...s, lang: 'es' })).toContain('en cripto (6.5 %)')
  })
})

describe('an investing answer explains compound interest the same way every time', () => {
  it('uses the rule of 72 at a hypothetical rate, never the user\'s own projected returns', () => {
    expect(compoundingNote('en')).toContain('hypothetical 7% a year, money doubles in about 10 years')
    expect(compoundingNote('es')).toContain('7 % anual hipotético')
    expect(compoundingNote('en')).not.toMatch(/your/i)
  })
})

describe('investing education never addresses the user with a suggestion', () => {
  it('rewrites «you could invest in» impersonally, in both languages', () => {
    expect(impersonal('You could invest in low-cost index funds for the long term.')).toBe('Common options include low-cost index funds for the long term.')
    expect(impersonal('Podrías invertir en fondos indexados.')).toBe('Opciones comunes son fondos indexados.')
    expect(impersonal('Index funds are diversified.')).toBe('Index funds are diversified.')
  })
})

describe('a startup runway question starts from the app\'s own figures', () => {
  const s = { mode: 'startup', lang: 'en', currency: 'USD', startup: { cash: 338900, netBurn: 22889, runwayMonths: 14.806, runwayGoalMonths: 18, topBurn: [{ category: 'payroll', amount: 41000, cut10: 4100, cut20: 8200 }, { category: 'marketing', amount: 10252, cut10: 1025, cut20: 2050 }, { category: 'software', amount: 3000, cut10: 300, cut20: 600 }] } } as unknown as Parameters<typeof runwayFacts>[1]
  it('states cash, net burn, runway and the two biggest costs with their 10 % cut', () => {
    expect(runwayFacts('How long is our runway and what should we cut?', s)).toBe('Runway math: cash $338,900 ÷ net burn $22,889 a month = 14.8 months. Biggest costs a month: Payroll $41,000 (−10 % = $4,100 → 18 months), Marketing $10,252 (−10 % = $1,025 → 15.5 months). To reach the 18-month goal: cut Payroll by 10 %.')
    expect(runwayFacts('¿Qué recortamos?', { ...s, lang: 'es' })).toContain('al mes = 14,8 meses')
  })
  it('stays out of other questions and other modes', () => {
    expect(runwayFacts('What is our MRR?', s)).toBeNull()
    expect(runwayFacts('What should we cut?', { ...s, mode: 'personal' })).toBeNull()
  })
})

describe('the model never shows a figure of its own next to the app\'s, nor praises a choice', () => {
  it('drops its sentences with amounts or months, keeping the reasoning', () => {
    const a = 'Your runway is 14.8 months. The top costs are payroll and marketing. Cutting payroll by 10% saves $4,100 and extends your runway by 1.5 months. Payroll is the biggest lever.'
    expect(withoutOwnFigures(a)).toBe('The top costs are payroll and marketing. Payroll is the biggest lever.')
    expect(withoutOwnFigures('Are you okay with cutting payroll by 20%? It is the biggest cost. Would you like to proceed?')).toBe('It is the biggest cost.')
  })
  it('drops praise but never empties an answer', () => {
    expect(withoutPraise('Here is the move. You\'re on a great path towards your home goal!')).toBe('Here is the move.')
    expect(withoutPraise('Great choice!')).toBe('Great choice!')
  })
})

describe('a proposal is never told as done', () => {
  it('drops a sentence that says the action already ran, only while it waits for a tap', () => {
    const text = "I've added the transfer from your checking to your savings. Confirm to move $200 to House fund."
    expect(withoutDoneClaims(text, true, 'en')).toBe('Confirm to move $200 to House fund.')
    expect(withoutDoneClaims(text, false, 'en')).toBe(text)
  })
  it('falls back to a plain proposal line when nothing else is left', () => {
    expect(withoutDoneClaims('He movido $200 a tus ahorros.', true, 'es')).toBe('Esta es la propuesta: nada se mueve hasta que confirmes.')
  })
  it('drops "you are doing great" and "great plan" as praise', () => {
    expect(withoutPraise('Great plan! Once you confirm, 200 will be transferred.')).toBe('Once you confirm, 200 will be transferred.')
    expect(withoutPraise("You're doing great with your savings! Confirm to move it.")).toBe('Confirm to move it.')
  })
})

describe('an answer never says the money moved when nothing was proposed', () => {
  // The model's own words, seen live on 2026-12-24.
  const claim = { answer: "I've added the transfer from your checking to your savings account. Let's keep building that fund!", actions: [] }
  it('puts the button back when the message is an order', async () => {
    const rules = await ask('Move 200 from checking to savings')
    const r = withItsProposal(claim, rules)
    expect(r.actions).toEqual([{ type: 'transfer', fromAccountId: 'chk', toAccountId: 'sav', amount: 200, note: 'Transfer' }])
    expect(r.answer).toBe(rules.answer)
    expect(withItsProposal({ answer: 'Saving is a habit.', actions: [] }, rules).actions).toHaveLength(1)
  })
  it('drops the claim when there is nothing to propose, in both languages', () => {
    const nothing = { answer: 'Tell me the amount.', actions: [] }
    expect(withItsProposal(claim, nothing)).toEqual({ answer: "Let's keep building that fund!", actions: [] })
    for (const answer of ['Listo, transferí $200 a tus ahorros.', 'Ya he movido el dinero.', 'Your transfer was already made.', 'I’ve moved it.']) expect(withItsProposal({ answer, actions: [] }, nothing).answer).toBe('Tell me the amount.')
  })
  it('leaves an ordinary answer alone', () => {
    const plain = { answer: 'You spent $495 on food. Your goal is 33% done.', actions: [] }
    expect(withItsProposal(plain, { answer: 'x', actions: [] })).toBe(plain)
  })
})

describe('an investing answer is education that ends with the disclaimer', () => {
  it('keeps the model\'s words without its figures, and the app\'s disclaimer comes last', () => {
    const text = "It's not financial advice, but a common rule is to diversify. You have $9,425.96 invested. Index funds spread risk."
    expect(educationAnswer(text, 'en')).toBe('Index funds spread risk. This is general education, not financial advice.')
    // Two of the model's sentences at most, so the disclaimer is never buried.
    expect(educationAnswer('Diversify. Index funds are cheap. Bonds are steadier. Rebalance yearly.', 'en')).toBe('Diversify. Index funds are cheap. This is general education, not financial advice.')
  })
  it('in Spanish too', () => {
    expect(educationAnswer('Los fondos indexados reparten el riesgo. No es asesoría financiera.', 'es')).toBe('Los fondos indexados reparten el riesgo. Esto es educación general, no asesoría financiera.')
  })
})
