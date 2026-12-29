// The simulated visitors. Each one is a program, not a person: it asks for what a browser asks for
// (the page, its files, the AI) and stops between steps for about as long as somebody reads or types.

const PURCHASES = {
  en: ['lunch 14 and uber 9.50 on my card', 'groceries 62', 'coffee 4 and a bagel 3.50', 'got paid 2400', 'gas 38'],
  es: ['almuerzo 18 mil y taxi 12 mil', 'mercado 95 mil', 'un tinto 3 mil', 'me pagaron 2 millones', 'cine 40 mil'],
}
const QUESTIONS = { en: ['How am I doing?', 'Where does my money go?', 'Move 200 from checking to savings'], es: ['¿cómo voy?', '¿en qué gasto más?', 'pasa 200 de corriente a ahorros'] }

/** The figures of an invented person, as the app would send them with a question. */
const figures = (lang) => ({
  lang, goalTitle: 'Down payment', currency: 'USD', target: 60_000, saved: 18_600, ratio: 0.31, allowance: 125.57, spentToday: 23, streak: 18,
  etaDate: '2027-11-06', today: new Date().toISOString().slice(0, 10), topCategories: [{ category: 'food', amount: 495 }], bigExpenses: [], monthlyIncome: 4_800, monthlySpend: 2_600, tags: [],
  accounts: [{ id: 'a1', name: lang === 'es' ? 'Cuenta corriente' : 'Everyday checking', kind: 'checking', balance: 3_150 }, { id: 'a2', name: lang === 'es' ? 'Ahorros' : 'Savings', kind: 'savings', balance: 14_200 }],
  netWorth: { assets: 17_350, debts: 0, net: 17_350, liquid: 17_350, invested: 0, crypto: 0, cryptoShare: 0 },
})

const pick = (list) => list[Math.floor(Math.random() * list.length)]

/** Who comes, and in what share. Every visit starts with nothing in the browser's cache: the worst case. */
export const PEOPLE = [
  { name: 'reads the landing and leaves', share: 0.35, visit: async (web) => (await web.open('/'), web.pause(5, 15)) },
  {
    name: 'tries the demo: logs a purchase and asks a question',
    share: 0.4,
    visit: async (web) => {
      const lang = pick(['en', 'es'])
      await web.open(`/?demo&lang=${lang}`)
      await web.pause(3, 7)
      await web.ask('/api/ai/parse', { text: pick(PURCHASES[lang]), lang, examples: [] }, (r) => r.entries?.length > 0)
      await web.pause(3, 7)
      await web.ask('/api/ai/agent', { message: pick(QUESTIONS[lang]), snapshot: figures(lang), history: [] }, (r) => r.answer?.length > 0)
    },
  },
  {
    name: 'a judge: the landing, then how it is built',
    share: 0.25,
    visit: async (web) => {
      await web.open('/')
      await web.pause(3, 7)
      await web.open('/architecture')
      await web.pause(2, 4)
      await web.open('/llms.txt')
    },
  },
]

export function someone(random = Math.random()) {
  let left = random
  for (const p of PEOPLE) if ((left -= p.share) < 0) return p
  return PEOPLE.at(-1)
}
