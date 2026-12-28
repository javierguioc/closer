// A brand new person, every time: creates an account through the screens, uses Closer the way that
// person would, comes back on another device and finds everything there. What the demo cannot prove.
//   npm run local                                  (in another terminal: Postgres and sign-in in Docker)
//   npm run e2e:account                            today's flow (they take turns by date)
//   npm run e2e:account -- --flow=family           one of: family, traveller, startup, saver, commuter, forgetful, lockedout, touch, curious, late, all
//   Late takes 12 minutes (--wait=N changes them), so it only runs when asked for by name.
//   The commuter loses the connection: that needs the built app, since `next dev` keeps nothing offline
//   (npm run build with the local backend's two variables, then npm start instead of the dev server:
//   the local backend only answers to port 3000).
//   The forgetful one gets a real notification through the browser's push service: the built app again,
//   started with CLOSER_PUSH_KEY and CLOSER_CLOCK_KEY (scripts/reminder-keys.mjs), and the same
//   CLOSER_CLOCK_KEY here.
//   npm run e2e:account -- http://localhost:3001 --shots dir --out docs/proof/e2e-account.md
// Local stack only: it creates accounts, so it refuses any other address. The password is random,
// never printed, and every account it made is deleted at the end. Exit code 1 if a check fails.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)
const base = (args.find((a) => /^https?:/.test(a)) ?? 'http://localhost:3000').replace(/\/$/, '')
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This creates accounts: it only runs against the local stack (npm run local).')
const out = option('out')
const shots = option('shots')

const COMPUTER = { viewport: { width: 1280, height: 900 } }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }

const password = randomBytes(18).toString('base64url')
const emails = []
const steps = []

function expect(ok, message) {
  if (!ok) throw new Error(message)
}
/** Money as it reads on screen, with every kind of space made plain. */
const plain = (s) => (s ?? '').replace(/\s+/g, ' ').trim()
const sees = async (page, text) => {
  await page.waitForFunction((t) => document.body.innerText.replace(/\s+/g, ' ').includes(t), text, { timeout: 8000 }).catch(() => {
    throw new Error(`«${text}» is not on screen`)
  })
  return text
}
/** Key by key, like a person: a field that rewrites itself while you type shows here, not with fill(). */
async function type(page, label, text) {
  const field = page.getByLabel(label, { exact: true }).last()
  await field.fill('')
  await field.pressSequentially(text)
}
const tab = (page, name) => page.getByRole('navigation').last().getByRole('button', { name, exact: true }).click()
const ring = async (page) => plain(await page.getByRole('img', { name: /of the way:|del camino:|months of runway|meses de runway/ }).first().getAttribute('aria-label'))

const WORDS = {
  en: { start: 'Start my journey', signUp: 'Create account', signIn: 'Sign in', signOut: 'Sign out', name: 'Name', email: 'Email', password: 'Password', next: 'Next', go: /Let's go/, target: 'How much?', saved: 'Already saved', income: 'Monthly income', today: 'Today', activity: 'Activity', insights: 'Insights', wealth: 'Wealth', netWorth: 'Net worth', goal: 'Goal', addAccount: 'Add account', balance: /Balance today|Owed today/, save: 'Save', log: 'What did you spend or earn?', add: /^(Add|Add all)$/, wrong: 'Wrong email or password.', taken: 'That email already has an account. Sign in.' },
  es: { start: 'Empezar mi camino', signUp: 'Crear cuenta', signIn: 'Entrar', signOut: 'Salir', name: 'Nombre', email: 'Correo', password: 'Contraseña', next: 'Siguiente', go: /Vamos/, target: '¿Cuánto?', saved: 'Ya ahorrado', income: 'Ingreso mensual', today: 'Hoy', activity: 'Actividad', insights: 'Gráficas', wealth: 'Patrimonio', netWorth: 'Patrimonio neto', goal: 'Meta', addAccount: 'Agregar cuenta', balance: /Saldo hoy|Deuda hoy/, save: 'Guardar', log: '¿Qué gastaste o recibiste?', add: /^(Agregar|Agregar todo|Agregar todos)$/, wrong: 'Correo o contraseña incorrectos.', taken: 'Ese correo ya tiene cuenta. Entra.' },
}

async function toSignIn(page, w, lang) {
  await page.goto(`${base}/?lang=${lang}`)
  await page.getByRole('button', { name: w.start }).first().click()
  await page.getByLabel(w.email, { exact: true }).waitFor()
}
const submit = (page, name) => page.locator('form').getByRole('button', { name, exact: true }).and(page.locator('[type=submit]')).click()

async function signUp(page, w, lang, who) {
  const email = `${who.toLowerCase()}-${Date.now()}@example.com`
  await toSignIn(page, w, lang)
  await type(page, w.name, who)
  await type(page, w.email, email)
  await type(page, w.password, password)
  emails.push(email)
  await submit(page, w.signUp)
  await page.getByRole('radiogroup').waitFor()
  return email
}
async function signIn(page, w, lang, email, secret) {
  await toSignIn(page, w, lang)
  await page.locator('form').getByRole('button', { name: w.signIn, exact: true }).click()
  await type(page, w.email, email)
  await type(page, w.password, secret)
  await submit(page, w.signIn)
}
async function log(page, w, words) {
  const box = page.getByRole('textbox', { name: w.log })
  await box.fill(words)
  await box.press('Enter')
  await page.locator('select[aria-label^="Category:"], select[aria-label^="Categoría:"]').first().waitFor({ timeout: 30_000 })
  await page.getByRole('button', { name: w.add }).last().click()
  await page.locator('select[aria-label^="Category:"], select[aria-label^="Categoría:"]').first().waitFor({ state: 'detached' })
}
async function addAccount(page, w, name, kind, balance) {
  await page.getByRole('button', { name: w.addAccount }).first().click()
  const form = page.getByRole('form', { name: w.addAccount })
  await form.getByLabel(w.name, { exact: true }).fill(name)
  await form.getByRole('combobox').selectOption(kind)
  const amount = form.getByLabel(w.balance)
  await amount.fill('')
  await amount.pressSequentially(balance)
  await form.getByRole('button', { name: w.save }).click()
  await form.waitFor({ state: 'detached' })
}
/** «Net worth» and the balance of every account, as the screen writes them. */
async function wealth(page, w) {
  await tab(page, w.wealth)
  await page.getByRole('region', { name: w.netWorth }).waitFor() // the previous tab has left the screen
  await page.locator('main li button').first().waitFor()
  const rows = await page.locator('main li button').evaluateAll((all) => all.map((b) => [b.children[1]?.children[0]?.textContent, b.children[2]?.textContent]))
  return Object.fromEntries(rows.map(([n, v]) => [n, plain(v)]))
}
const same = (seen, wanted) => {
  for (const [name, value] of Object.entries(wanted)) expect(seen[name] === value, `${name}: ${seen[name]} on screen, ${value} expected`)
  return Object.entries(wanted).map(([n, v]) => `${n} ${v}`).join(' · ')
}

/** Gives this device a fingerprint reader of its own, empty; the answer moves the finger. */
async function reader(page) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const options = { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true }
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options })
  return { finger: (mine) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: mine }) }
}

/** The newest email the local mail catcher holds for that address, once there are more than `seen`. */
async function mailTo(email, seen = 0) {
  const state = JSON.parse(readFileSync('amplify.local.json', 'utf8')).local?.mail_url
  if (!state || !['localhost', '127.0.0.1'].includes(new URL(state).hostname)) throw new Error('No local mail catcher: npm run local.')
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${state}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()
    if (messages.length > seen) {
      const { Subject, Text } = await (await fetch(`${state}/api/v1/message/${messages[0].ID}`)).json()
      return { subject: Subject, link: Text.match(/https?:\/\/[^\s)>\]]+/)[0] }
    }
    await new Promise((done) => setTimeout(done, 250))
  }
  throw new Error('no email arrived')
}

const FLOWS = {
  family: {
    who: 'Ana and Leo, in Spanish and pesos, writing amounts with dots',
    run: async ({ device, step }) => {
      const w = WORDS.es
      const page = await device(COMPUTER, 'es-CO')
      let email
      await step('Creates the account', async () => void (email = await signUp(page, w, 'es', 'Ana')))
      await step('Sets a family goal: «90.000.000», «12.500.000» saved, «6.000.000» a month', async () => {
        await page.getByRole('radio', { name: /familia/i }).click()
        await page.getByRole('button', { name: /casa/i }).click()
        await type(page, w.target, '90.000.000')
        await type(page, w.saved, '12.500.000')
        await type(page, w.income, '6.000.000')
        await page.getByLabel(/Quiénes son la familia/).fill('Ana, Leo')
        for (const amount of ['$ 90.000.000', '$ 12.500.000', '$ 6.000.000']) await sees(page, amount)
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        const seen = await ring(page)
        expect(seen.startsWith('14,1 %') && seen.includes('$ 200.000 más cerca hoy'), `the ring says «${seen}»`)
        return seen
      })
      await step('Logs what each one spent and today moves', async () => {
        await log(page, w, 'mercado 85 mil #ana y taxi 18 mil #leo')
        await tab(page, w.today)
        const seen = await ring(page)
        expect(seen.includes('$ 97.000 más cerca hoy'), `the ring says «${seen}»`)
        return seen
      })
      await step('Sees who spends what', async () => {
        await tab(page, w.insights)
        return `${await sees(page, '$ 85.000 · 83%')}, ${await sees(page, '$ 18.000 · 17%')}`
      })
      const balances = { Ahorros: '$ 2.500.000', Efectivo: '$ 120.000', Tarjeta: '−$ 800.000' }
      await step('Adds three accounts with dots in the amounts', async () => {
        await tab(page, w.wealth)
        await addAccount(page, w, 'Ahorros', 'savings', '2.500.000')
        await addAccount(page, w, 'Efectivo', 'cash', '120.000')
        await addAccount(page, w, 'Tarjeta', 'credit', '800.000')
        const seen = same(await wealth(page, w), balances)
        await sees(page, '$ 1.820.000')
        return `${seen}; net worth $ 1.820.000`
      })
      await step('Signs out; a wrong password is refused in Spanish', async () => {
        await tab(page, w.goal)
        await page.getByRole('button', { name: w.signOut, exact: true }).click()
        await signIn(page, w, 'es', email, `${password}x`)
        return sees(page, w.wrong)
      })
      await step('Leo opens the same account on a phone: everything is there', async () => {
        const phone = await device(PHONE, 'es-CO')
        await signIn(phone, w, 'es', email, password)
        const seen = await ring(phone)
        expect(seen.includes('$ 97.000 más cerca hoy'), `the ring says «${seen}»`)
        same(await wealth(phone, w), balances)
        return seen
      })
    },
  },
  traveller: {
    who: 'Maya, in English and dollars, writing amounts with commas and cents',
    run: async ({ device, step }) => {
      const w = WORDS.en
      const page = await device(PHONE, 'en-US')
      let email
      await step('Creates the account on a phone', async () => void (email = await signUp(page, w, 'en', 'Maya')))
      await step('Sets a trip: «5,000», «1,250.50» saved, «3,000» a month', async () => {
        await page.getByRole('button', { name: /trip of my life/i }).click()
        await type(page, w.target, '5,000')
        await type(page, w.saved, '1,250.50')
        await type(page, w.income, '3,000')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        const seen = await ring(page)
        // 1,250.50 saved + a day of income (100) over 5,000.
        expect(seen.startsWith('27.0%') && seen.includes('$100 closer today'), `the ring says «${seen}»`)
        return seen
      })
      await step('Marks a day without spending', async () => {
        await page.getByRole('button', { name: 'No spending today' }).click()
        return sees(page, 'Quiet day logged')
      })
      await step('Adds two accounts and moves «1,000.25» between them', async () => {
        await tab(page, w.wealth)
        await addAccount(page, w, 'Bank', 'checking', '2,500.75')
        await addAccount(page, w, 'Trip fund', 'savings', '1,000')
        await page.getByRole('button', { name: 'Transfer', exact: true }).click()
        const form = page.getByRole('form', { name: 'Transfer' })
        await form.getByLabel(/^Amount/).pressSequentially('1,000.25')
        await form.getByRole('button', { name: 'Transfer' }).click()
        await form.waitFor({ state: 'detached' })
        const seen = same(await wealth(page, w), { Bank: '$1,501', 'Trip fund': '$2,000' })
        await sees(page, '$3,501')
        return `${seen}; net worth still $3,501`
      })
      await step('Corrects an expense to «1,234.50»', async () => {
        await tab(page, w.activity)
        await log(page, w, 'hostel 20')
        await page.getByRole('button', { name: /^Edit: hostel/i }).first().click()
        const form = page.getByRole('form', { name: /^Edit: hostel/i })
        await form.getByLabel(/^Amount/).fill('')
        await form.getByLabel(/^Amount/).pressSequentially('1,234.50')
        await form.getByRole('button', { name: w.save }).click()
        await form.waitFor({ state: 'detached' })
        await tab(page, w.today)
        const seen = await ring(page)
        expect(seen.includes('$1,135 further today') || seen.includes('$1,134 further today'), `the ring says «${seen}»`)
        return seen
      })
      await step('Reloads: still signed in, nothing lost', async () => {
        const before = await ring(page)
        await page.reload()
        const after = await ring(page)
        expect(before === after, `«${before}» became «${after}»`)
        return after
      })
      await step('Signs out; the same email cannot open a second account', async () => {
        await tab(page, w.goal)
        await page.getByRole('button', { name: w.signOut, exact: true }).click()
        await toSignIn(page, w, 'en')
        await type(page, w.email, email)
        await type(page, w.password, password)
        await submit(page, w.signUp)
        return sees(page, w.taken)
      })
    },
  },
  startup: {
    who: 'Sam, founder, in English, asking how long the cash lasts',
    run: async ({ device, step }) => {
      const w = WORDS.en
      const page = await device(COMPUTER, 'en-US')
      let email
      await step('Creates the account', async () => void (email = await signUp(page, w, 'en', 'Sam')))
      await step('Sets 18 months of runway with «250,000» in the bank and «12,500» of MRR', async () => {
        await page.getByRole('radio', { name: /startup/i }).click()
        await page.getByRole('button', { name: /18 months of runway/i }).click()
        await type(page, 'Cash in the bank', '250,000')
        await type(page, 'Monthly recurring revenue (MRR)', '12,500')
        await sees(page, '$250,000')
        await sees(page, '$12,500')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        await page.getByRole('navigation').last().waitFor()
        return ring(page).catch(() => sees(page, 'Runway'))
      })
      await step('Logs salaries and servers: the runway answers', async () => {
        await log(page, w, 'salaries 32,000 and servers 900')
        await tab(page, w.today)
        return ring(page)
      })
      await step('Comes back on a phone: the company is there', async () => {
        const before = await ring(page)
        const phone = await device(PHONE, 'en-US')
        await signIn(phone, w, 'en', email, password)
        const after = await ring(phone)
        expect(before === after, `«${before}» on the computer, «${after}» on the phone`)
        return after
      })
    },
  },
  commuter: {
    who: 'Nora, in English, who logs her day in the subway, with no signal',
    run: async ({ device, step }) => {
      const w = WORDS.en
      const page = await device(PHONE, 'en-US')
      const network = (on) => page.context().setOffline(!on)
      let email
      await step('Creates the account, a goal and an account to pay from', async () => {
        email = await signUp(page, w, 'en', 'Nora')
        await page.getByRole('button', { name: /trip of my life/i }).click()
        await type(page, w.target, '5,000')
        await type(page, w.saved, '1,000')
        await type(page, w.income, '3,000')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        await tab(page, w.wealth)
        await addAccount(page, w, 'Bank', 'checking', '500')
        await tab(page, w.today)
        const kept = () => page.evaluate(async () => Boolean(navigator.serviceWorker?.controller) && Boolean(await caches.match('/', { cacheName: 'closer-pages-v1' })))
        for (let i = 0; !(await kept()); i++) {
          expect(i < 60, 'nothing was kept for offline use: is this the built app?')
          await page.waitForTimeout(500)
        }
        return ring(page)
      })
      await step('Loses the signal and logs «lunch 14» and «taxi 9»', async () => {
        await network(false)
        await log(page, w, 'lunch 14')
        await sees(page, '1 change is safe here')
        await log(page, w, 'taxi 9')
        await sees(page, '2 changes are safe here')
        const seen = await ring(page)
        expect(seen.includes('$77 closer today'), `the ring says «${seen}»`)
        return seen
      })
      await step('Closes the page and opens it again, still with no signal', async () => {
        await page.reload()
        const seen = await ring(page)
        expect(seen.includes('$77 closer today'), `the ring says «${seen}»`)
        await sees(page, '2 changes are safe here')
        const bank = same(await wealth(page, w), { Bank: '$477' })
        return `${seen} ${bank}`
      })
      await step('Cannot sign out without a connection, so nothing is lost', async () => {
        await tab(page, w.goal)
        await page.getByRole('button', { name: w.signOut, exact: true }).click()
        return sees(page, 'Signing out needs a connection.')
      })
      const computer = await device(COMPUTER, 'en-US')
      await step('Meanwhile her computer knows nothing of it', async () => {
        await signIn(computer, w, 'en', email, password)
        const seen = await ring(computer)
        expect(seen.includes('$100 closer today'), `the ring says «${seen}»`)
        return seen
      })
      await step('The signal is back: it saves both by itself', async () => {
        await network(true)
        return sees(page, 'You are back online: 2 changes saved.')
      })
      await step('Her computer shows them, once each', async () => {
        await computer.reload()
        const seen = await ring(computer)
        expect(seen.includes('$77 closer today'), `the ring says «${seen}»`)
        await tab(computer, w.activity)
        const lunches = await computer.getByRole('button', { name: /^Edit: lunch/i }).count()
        expect(lunches === 1, `${lunches} lunches`)
        return `${seen} One lunch, one taxi.`
      })
      await step('Signs out: this phone keeps nothing of hers', async () => {
        await page.getByRole('button', { name: w.signOut, exact: true }).click()
        await page.getByRole('button', { name: w.start }).first().waitFor()
        const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('closer.cloud')))
        expect(left.length === 0, left.join(', '))
        return 'no copy and no queue left in the browser'
      })
    },
  },
  saver: {
    who: 'Rosa, in English, who brings her bank statement and accepts a deal of the week',
    run: async ({ device, step }) => {
      const w = WORDS.en
      const page = await device(COMPUTER, 'en-US')
      const card = (p) => p.getByRole('region', { name: 'The deal of the week' })
      let email
      await step('Creates the account and a goal of «8,000»', async () => {
        email = await signUp(page, w, 'en', 'Rosa')
        await page.getByRole('button', { name: /trip of my life/i }).click()
        await type(page, w.target, '8,000')
        await type(page, w.saved, '500')
        await type(page, w.income, '2,400')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        return ring(page)
      })
      await step('With no history there is no deal to offer', async () => {
        expect((await card(page).count()) === 0, 'a deal is on screen')
        return 'the card stays away'
      })
      await step('Imports four weeks of her bank: a usual week of food is $140', async () => {
        const rows = Array.from({ length: 28 }, (_, i) => {
          const d = new Date(Date.now() - (i + 1) * 86_400_000)
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')},LUNCH PLACE ${i + 1},-20.00`
        })
        await tab(page, w.activity)
        await page.getByRole('button', { name: 'Import statement' }).click()
        await page.locator('input[type=file][accept*=csv]').setInputFiles({ name: 'bank.csv', mimeType: 'text/csv', buffer: Buffer.from(`Date,Description,Amount\n${rows.join('\n')}\n`) })
        await page.getByRole('button', { name: 'Add 28' }).click()
        await page.getByRole('status').filter({ hasText: 'Added 28.' }).waitFor()
        await tab(page, w.today)
        return `${await sees(page, 'A usual week of food costs you $140.')} ${await sees(page, 'Keep this one to $110.')}`
      })
      await step('Accepts it and logs a lunch', async () => {
        await card(page).getByRole('button', { name: 'It’s a deal' }).click()
        await sees(page, 'Day 1 of 7')
        await log(page, w, 'lunch 14')
        return sees(page, '$14 of $110 in food')
      })
      const phone = await device(PHONE, 'en-US')
      await step('Opens her phone: the same deal is running', async () => {
        await signIn(phone, w, 'en', email, password)
        await sees(phone, 'Day 1 of 7')
        return `${await sees(phone, '$14 of $110 in food')}; ${await sees(phone, '$96 left for 7 days.')}`
      })
      await step('Drops it on the phone; on the computer it is gone too', async () => {
        await card(phone).getByRole('button', { name: 'Drop this deal' }).click()
        await sees(phone, 'It’s a deal')
        await page.reload()
        await sees(page, 'It’s a deal')
        expect(!plain(await card(page).innerText()).includes('Day 1 of 7'), 'the deal came back')
        return 'the next offer is on both screens'
      })
    },
  },
  forgetful: {
    who: 'Marta, in Spanish, who asks to be reminded and gets one real notification',
    run: async ({ device, step }) => {
      const w = WORDS.es
      const page = await device(PHONE, 'es-CO', { push: true })
      const card = page.getByRole('region', { name: 'Recordatorio diario' })
      const table = everybody()
      const clock = async (key = process.env.CLOSER_CLOCK_KEY) => {
        const res = await fetch(`${base}/api/reminders/run`, { method: 'POST', headers: { 'x-closer-clock': key ?? '' } })
        return { status: res.status, ...(await res.json()) }
      }
      /** The rows of this device, and as if their hour had come a minute ago. */
      const rows = async () => (await table.from('reminders').select('id,endpoint,hour,zone,next_at').eq('endpoint', address)).data ?? []
      const strike = async () => {
        const r = await table.from('reminders').update({ next_at: new Date(Date.now() - 60_000).toISOString() }).eq('endpoint', address).select('id')
        expect(r.data?.length === 1, `could not move the hour: ${r.error?.message ?? 'no row'}`)
      }
      const shown = (close = false) =>
        page.evaluate(async (c) => {
          const all = await (await navigator.serviceWorker.ready).getNotifications()
          const seen = all.map((n) => `${n.title} ${n.body}`)
          if (c) all.forEach((n) => n.close())
          return seen
        }, close)
      let address = ''
      await step('Creates the account and a goal', async () => {
        await signUp(page, w, 'es', 'Marta')
        await page.getByRole('button', { name: /viaje de mi vida/i }).click()
        await type(page, w.target, '5.000')
        await type(page, w.income, '3.000')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        return ring(page)
      })
      await step('Asks to be reminded around 9 p.m.', async () => {
        await tab(page, w.goal)
        await card.getByRole('combobox').selectOption('21')
        await card.getByRole('button', { name: 'Recuérdame' }).click()
        await card.getByText('Activo: hacia las 9').waitFor()
        address = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.endpoint)
        const [row] = await rows()
        expect(row?.hour === 21 && new Date(row.next_at) > new Date(), 'the cloud did not keep it')
        const [note] = await shown(true)
        expect(note?.startsWith('Listo Closer te avisará hacia las 9'), `the phone showed «${note}»`)
        return `${plain(note)} (${new URL(address).hostname})`
      })
      await step('Nobody without the clock’s key can set it off', async () => {
        // The push service takes a moment to know a new device: asked within a second, it may say
        // «gone». Nobody asks to be reminded one second before the hour.
        await page.waitForTimeout(5000)
        await strike()
        const r = await clock('x'.repeat(40))
        expect(r.status === 404, `it answered ${r.status}`)
        return 'the route answers 404'
      })
      await step('The hour comes with nothing logged: one notification, through the real push service', async () => {
        const r = await clock()
        expect(r.sent === 1, JSON.stringify(r))
        let seen = []
        for (let i = 0; i < 60 && seen.length === 0; i++) {
          await page.waitForTimeout(500)
          seen = await shown()
        }
        expect(seen.length === 1 && seen[0].startsWith('¿Cómo te fue hoy?'), `the phone shows ${JSON.stringify(seen)}`)
        expect(!/\d/.test(seen[0]), 'it shows a figure')
        const again = await clock()
        expect(again.due === 0, `asked again, the clock says ${JSON.stringify(again)}`)
        await shown(true)
        return `«${plain(seen[0])}», once`
      })
      await step('Logs her lunch: the next time the hour comes, silence', async () => {
        await tab(page, w.today)
        await log(page, w, 'almuerzo 14')
        await strike()
        const r = await clock()
        expect(r.logged === 1 && r.sent === 0, JSON.stringify(r))
        await page.waitForTimeout(3000)
        expect((await shown()).length === 0, 'it reminded her anyway')
        return 'already logged today: no notification'
      })
      await step('Moves it to 7 a.m. and reloads: it stays', async () => {
        await tab(page, w.goal)
        await card.getByRole('combobox').selectOption('7')
        await card.getByText('Activo: hacia las 7').waitFor()
        await page.reload()
        await tab(page, w.goal)
        await card.getByText('Activo: hacia las 7').waitFor()
        const all = await rows()
        expect(all.length === 1 && all[0].hour === 7, `${all.length} rows, at ${all[0]?.hour}`)
        return 'one reminder, at 7 a.m.'
      })
      await step('Signs out: the next person on this phone gets nothing of hers', async () => {
        await page.getByRole('button', { name: w.signOut, exact: true }).click()
        await page.getByRole('button', { name: w.start }).first().waitFor()
        const left = await page.evaluate(async () => Boolean(await (await navigator.serviceWorker.ready).pushManager.getSubscription()))
        expect(!left && (await rows()).length === 0, 'the reminder is still there')
        return 'no subscription in the browser, no row in the cloud'
      })
    },
  },
  lockedout: {
    who: 'Nora, in Spanish, who forgets the password, and Sam, who never wants one',
    run: async ({ device, step }) => {
      const w = WORDS.es
      const page = await device(COMPUTER, 'es-CO')
      const renewed = randomBytes(18).toString('base64url')
      const form = (p) => p.locator('form[data-step]')
      const at = async (p, name) => (await p.locator(`form[data-step="${name}"]`).waitFor(), name)
      let email, before, letter, asked
      await step('Creates the account and a goal', async () => {
        email = await signUp(page, w, 'es', 'Nora')
        await page.getByRole('button', { name: /viaje de mi vida/i }).click()
        await type(page, w.target, '12.000.000')
        await type(page, w.saved, '3.000.000')
        await type(page, w.income, '6.000.000')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        return (before = await ring(page))
      })
      const phone = await device(PHONE, 'es-CO')
      await step('On the phone the password does not come back to mind: asks for a new one', async () => {
        await signIn(phone, w, 'es', email, `${password}x`)
        await sees(phone, w.wrong)
        await form(phone).getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click()
        await submit(phone, 'Envíame el enlace')
        const said = await sees(phone, 'Si ese correo tiene cuenta, el enlace va en camino.')
        asked = Date.now()
        letter = await mailTo(email)
        expect(/contraseña/i.test(letter.subject), `the email says «${letter.subject}»`)
        return `«${said}»; the email: «${letter.subject}»`
      })
      let used
      await step('The link opens the new password screen, and leaves the address clean', async () => {
        phone.on('framenavigated', (f) => (used = f.url().includes('token=') ? f.url() : used))
        await phone.goto(letter.link)
        await at(phone, 'renew')
        await phone.waitForFunction(() => !location.href.includes('token') && !location.href.includes('reset'))
        return new URL(phone.url()).search || '/'
      })
      await step('Saves it and signs in: the goal is there', async () => {
        await type(phone, 'Contraseña nueva', renewed)
        await submit(phone, 'Guardar la contraseña')
        await sees(phone, 'Contraseña cambiada. Entra con la nueva.')
        await type(phone, w.email, email)
        await type(phone, w.password, renewed)
        await submit(phone, w.signIn)
        const seen = await ring(phone)
        expect(seen === before, `«${before}» became «${seen}»`)
        return seen
      })
      await step('The computer that was signed in is out, and the old password is refused', async () => {
        await page.reload()
        await sees(page, 'Tu sesión terminó.').catch(() => page.getByRole('button', { name: w.start }).first().waitFor())
        const other = await device(COMPUTER, 'es-CO')
        await signIn(other, w, 'es', email, password)
        return sees(other, w.wrong)
      })
      await step('The same link again offers another one', async () => {
        const other = await device(PHONE, 'es-CO')
        await other.goto(used)
        await at(other, 'renew')
        await type(other, 'Contraseña nueva', renewed)
        await submit(other, 'Guardar la contraseña')
        await at(other, 'forgot')
        return sees(other, 'Ese enlace ya no sirve. Pide uno nuevo.')
      })
      await step('An email with no account gets the same answer', async () => {
        const other = await device(PHONE, 'es-CO')
        await toSignIn(other, w, 'es')
        await form(other).getByRole('button', { name: w.signIn, exact: true }).click()
        await form(other).getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click()
        await type(other, w.email, `nobody-${Date.now()}@example.com`)
        await submit(other, 'Envíame el enlace')
        return sees(other, 'Si ese correo tiene cuenta, el enlace va en camino.')
      })
      await step('Signs in with a link instead, on another phone: the goal is there', async () => {
        const other = await device(PHONE, 'es-CO')
        await toSignIn(other, w, 'es')
        await form(other).getByRole('button', { name: 'Mejor envíame un enlace' }).click()
        await type(other, w.email, email)
        await submit(other, 'Envíame el enlace')
        await sees(other, 'Revisa tu correo.')
        letter = await mailTo(email, 1)
        const reader = await device(PHONE, 'es-CO')
        await reader.goto(letter.link)
        const seen = await ring(reader)
        expect(seen === before, `«${before}» became «${seen}»`)
        await reader.waitForFunction(() => !/signin|amplifygen3/.test(location.href))
        await reader.reload()
        expect((await ring(reader)) === before, 'a reload lost the session')
        return `«${letter.subject}», opened in another browser: ${seen}`
      })
      await step('The link took the password’s place, as the screen said; creating one again works', async () => {
        const other = await device(PHONE, 'es-CO')
        await signIn(other, w, 'es', email, renewed)
        await sees(other, w.wrong)
        await form(other).getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click()
        // The backend sends one a minute to the same address, and skips the rest without saying so.
        await other.waitForTimeout(Math.max(0, asked + 62_000 - Date.now()))
        await submit(other, 'Envíame el enlace')
        await sees(other, 'el enlace va en camino')
        letter = await mailTo(email, 2)
        await other.goto(letter.link)
        await at(other, 'renew')
        await type(other, 'Contraseña nueva', password)
        await submit(other, 'Guardar la contraseña')
        await sees(other, 'Contraseña cambiada.')
        await type(other, w.email, email)
        await type(other, w.password, password)
        await submit(other, w.signIn)
        return ring(other)
      })
      await step('Sam, new, comes in with a link and no password, in English', async () => {
        const e = WORDS.en
        const sam = await device(PHONE, 'en-US')
        const his = `sam-${Date.now()}@example.com`
        await toSignIn(sam, e, 'en')
        await form(sam).getByRole('button', { name: 'Email me a link instead' }).click()
        await type(sam, e.email, his)
        emails.push(his)
        await submit(sam, 'Email me the link')
        await sees(sam, 'Check your email.')
        letter = await mailTo(his)
        await sam.goto(letter.link)
        await sam.getByRole('button', { name: /trip of my life/i }).waitFor()
        return `«${letter.subject}» opens the first question: the goal`
      })
      await step('A link that signs nobody in says so', async () => {
        const other = await device(COMPUTER, 'en-US')
        await other.goto(`${base}/?signin=link&lang=en`)
        await at(other, 'link')
        return sees(other, 'That link did not sign you in')
      })
    },
  },
  touch: {
    who: 'Leo, in Spanish, who opens Closer with a fingerprint',
    run: async ({ device, step }) => {
      const w = WORDS.es
      const page = await device(COMPUTER, 'es-CO')
      const sensor = await reader(page)
      const renewed = randomBytes(18).toString('base64url')
      const card = (p) => p.getByRole('region', { name: 'Huella o rostro' })
      const touch = (p) => p.locator('form[data-step]').getByRole('button', { name: 'Usar huella o rostro' }).click()
      const leave = async (p) => {
        await tab(p, w.goal)
        await p.getByRole('button', { name: w.signOut, exact: true }).click()
        await p.getByRole('button', { name: w.start }).first().waitFor()
      }
      let email, before
      await step('Creates the account and a goal', async () => {
        email = await signUp(page, w, 'es', 'Leo')
        await page.getByRole('button', { name: /viaje de mi vida/i }).click()
        await type(page, w.target, '12.000.000')
        await type(page, w.saved, '3.000.000')
        await type(page, w.income, '6.000.000')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        return (before = await ring(page))
      })
      await step('Closer asks first whether the email is really theirs', async () => {
        await tab(page, w.goal)
        await card(page).getByRole('button', { name: 'Confirmar mi correo' }).click()
        await sees(page, `Enviamos un enlace a ${email}.`)
        const letter = await mailTo(email)
        await page.goto(letter.link)
        await card(page).getByRole('button', { name: 'Activarlo aquí' }).waitFor()
        return `«${letter.subject}», and back on the same card`
      })
      await step('Turns it on: the device is on the list', async () => {
        await card(page).getByRole('button', { name: 'Activarlo aquí' }).click()
        return plain(await card(page).getByRole('list').innerText())
      })
      await step('Turning it on twice changes nothing', async () => {
        await card(page).getByRole('button', { name: 'Agregar este dispositivo' }).click()
        const said = await sees(page, 'Este dispositivo ya está activado.')
        expect((await card(page).getByRole('listitem').count()) === 1, 'the device is listed twice')
        return said
      })
      await step('Signs out and comes back with the finger, typing nothing: the goal is there', async () => {
        await leave(page)
        await toSignIn(page, w, 'es')
        await touch(page)
        const seen = await ring(page)
        expect(seen === before, `«${before}» became «${seen}»`)
        await page.reload()
        expect((await ring(page)) === before, 'a reload lost the session')
        return seen
      })
      await step('Another finger does not open it', async () => {
        await leave(page)
        await toSignIn(page, w, 'es')
        await sensor.finger(false)
        await touch(page)
        const said = await sees(page, 'No se completó.')
        await sensor.finger(true)
        return said
      })
      const phone = await device(PHONE, 'es-CO')
      await reader(phone)
      await step('A phone that never turned it on does not open it either', async () => {
        await toSignIn(phone, w, 'es')
        await phone.locator('form[data-step]').getByRole('button', { name: w.signIn, exact: true }).click()
        await touch(phone)
        return sees(phone, 'No se completó.')
      })
      await step('Chooses a new password on the phone: the list is empty there', async () => {
        await phone.locator('form[data-step]').getByRole('button', { name: '¿Olvidaste tu contraseña?' }).click()
        await type(phone, w.email, email)
        await submit(phone, 'Envíame el enlace')
        await sees(phone, 'Si ese correo tiene cuenta')
        await phone.goto((await mailTo(email, 1)).link)
        await type(phone, 'Contraseña nueva', renewed)
        await submit(phone, 'Guardar la contraseña')
        await sees(phone, 'Contraseña cambiada.')
        await type(phone, w.email, email)
        await type(phone, w.password, renewed)
        await submit(phone, w.signIn)
        expect((await ring(phone)) === before, 'the goal is not there')
        await tab(phone, w.goal)
        await card(phone).getByRole('button', { name: 'Activarlo aquí' }).and(phone.locator(':enabled')).waitFor()
        expect((await card(phone).getByRole('listitem').count()) === 0, 'a device is still listed')
        return 'no devices'
      })
      await step('The computer’s fingerprint is closed too, and the screen says what to do', async () => {
        await touch(page)
        return sees(page, 'Este dispositivo ya no puede abrir una cuenta.')
      })
      await step('Turns it on in the phone and takes it away: the finger stops working', async () => {
        await card(phone).getByRole('button', { name: 'Activarlo aquí' }).click()
        await card(phone).getByRole('button', { name: /^Quitar / }).click()
        await card(phone).getByRole('list').waitFor({ state: 'detached' })
        await leave(phone)
        await toSignIn(phone, w, 'es')
        await touch(phone)
        return sees(phone, 'Este dispositivo ya no puede abrir una cuenta.')
      })
    },
  },
  curious: {
    who: 'Eli, in English, who tries the demo first and then wants their own',
    run: async ({ device, step }) => {
      const w = WORDS.en
      const page = await device(PHONE, 'en-US')
      const mine = (p) => p.getByRole('button', { name: 'Start mine' })
      const yours = (p, email) => sees(p, `Your account: ${email}`)
      let email, before
      await step('In the family demo, «Start mine» opens the account screen', async () => {
        await page.goto(`${base}/?demo=family`)
        await ring(page)
        await mine(page).click()
        await page.locator('form[data-step="up"]').waitFor()
        return new URL(page.url()).search || 'the address no longer opens the demo'
      })
      await step('Creates it: the app says whose it is, and starts with a family', async () => {
        email = `eli-${Date.now()}@example.com`
        await type(page, w.name, 'Eli')
        await type(page, w.email, email)
        await type(page, w.password, password)
        emails.push(email)
        await submit(page, w.signUp)
        await page.getByRole('radio', { name: /family/i, checked: true }).waitFor()
        await yours(page, email)
        return 'Your account: Eli’s email; «For my family» already picked'
      })
      await step('Sets the goal; the demo is nowhere, not even after a reload', async () => {
        await page.getByRole('button', { name: /home/i }).first().click()
        await type(page, w.target, '60,000')
        await type(page, w.saved, '6,000')
        await type(page, w.income, '3,000')
        await page.getByRole('button', { name: w.next }).click()
        await page.getByRole('button', { name: w.go }).click()
        before = await ring(page)
        await page.reload()
        const after = await ring(page)
        expect(before === after, `«${before}» became «${after}»`)
        expect((await mine(page).count()) === 0, 'the demo bar is on screen')
        return after
      })
      await step('Looks at the demo again: «Start mine» goes back to their own, with nothing to type', async () => {
        await page.goto(`${base}/?demo`)
        const demo = await ring(page)
        expect(demo !== before, 'the demo did not open')
        await mine(page).click()
        await mine(page).waitFor({ state: 'detached' })
        const seen = await ring(page)
        expect(seen === before, `«${before}» became «${seen}»`)
        return seen
      })
      await step('The Goal tab says whose account it is; signing out works', async () => {
        await tab(page, w.goal)
        await yours(page, email)
        await page.getByRole('button', { name: w.signOut, exact: true }).click()
        await page.getByRole('button', { name: w.start }).first().waitFor()
        return 'back on the landing'
      })
      await step('Taps «Sign out» and reloads before the server answers: out all the same', async () => {
        await signIn(page, w, 'en', email, password)
        await ring(page)
        let slow = true
        await page.route(/sign-out/, async (r) => {
          if (slow) await new Promise((done) => setTimeout(done, 1500))
          await r.continue().catch(() => {})
        })
        await tab(page, w.goal)
        await page.getByRole('button', { name: w.signOut, exact: true }).click()
        await page.waitForTimeout(100)
        slow = false
        await page.goto(base)
        await page.getByRole('button', { name: w.start }).first().click()
        await page.locator('form[data-step="up"]').waitFor()
        await page.waitForTimeout(1000)
        await page.reload()
        await page.getByRole('button', { name: w.start }).first().click()
        await page.waitForTimeout(1000)
        await page.locator('form[data-step="up"]').waitFor()
        return 'the account screen, twice'
      })
      await step('From the reminder card in the demo there is a way in too', async () => {
        await page.goto(`${base}/?demo&tab=goal`)
        await page.getByRole('button', { name: w.signUp, exact: true }).click()
        await page.locator('form[data-step="up"]').waitFor()
        return 'the account screen'
      })
    },
  },
  late: {
    who: 'Iris, in Spanish, who reads the email later than she meant to',
    run: async ({ device, step }) => {
      const w = WORDS.es
      const page = await device(COMPUTER, 'es-CO')
      const email = `iris-${Date.now()}@example.com`
      const minutes = Number(option('wait') ?? 12)
      let letter
      await step('Asks for a link, and the screen says how long it lasts', async () => {
        await toSignIn(page, w, 'es')
        await page.locator('form[data-step]').getByRole('button', { name: 'Mejor envíame un enlace' }).click()
        await type(page, w.email, email)
        emails.push(email)
        await submit(page, 'Envíame el enlace')
        const said = await sees(page, 'El enlace sirve una vez, por una hora.')
        letter = await mailTo(email)
        return said
      })
      await step(`Opens it ${minutes} minutes later on the phone, and is in`, async () => {
        await new Promise((done) => setTimeout(done, minutes * 60_000))
        const phone = await device(PHONE, 'es-CO')
        await phone.goto(letter.link)
        await phone.getByRole('button', { name: /viaje de mi vida/i }).waitFor()
        return 'the first question: the goal'
      })
    },
  },
}

/** Reads the local backend's reminders as the app's server does. Local stack only. */
function everybody() {
  if (!process.env.CLOSER_CLOCK_KEY) throw new Error('Set CLOSER_CLOCK_KEY to the key the app was started with.')
  const state = existsSync('amplify.local.json') ? JSON.parse(readFileSync('amplify.local.json', 'utf8')) : {}
  const url = state.local?.endpoint ?? state.endpoint ?? 'http://localhost:3001'
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname)) throw new Error('Only against the local backend.')
  return createClient(url, { awsCredentialsProvider: async () => ({ accessKeyId: 'local', secretAccessKey: 'local' }) })
}

const names = Object.keys(FLOWS).filter((f) => f !== 'late')
const wanted = option('flow') ?? names[Math.floor(Date.now() / 86_400_000) % names.length]
const flows = wanted === 'all' ? names : [wanted]
for (const f of flows) if (!FLOWS[f]) throw new Error(`No flow «${f}»: ${Object.keys(FLOWS).join(', ')} or all.`)

if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const started = Date.now()
try {
  for (const flow of flows) {
    const contexts = []
    const profiles = []
    const errors = []
    let current
    const device = async (kind, locale, { push = false } = {}) => {
      const look = { ...kind, locale, colorScheme: 'dark', reducedMotion: 'reduce' }
      let context
      if (push) {
        // Private windows have no push: this device gets a profile of its own, deleted at the end.
        const profile = mkdtempSync(join(tmpdir(), 'closer-e2e-'))
        profiles.push(profile)
        context = await chromium.launchPersistentContext(profile, { channel: 'chrome', ...look })
        await context.grantPermissions(['notifications'], { origin: base })
      } else context = await browser.newContext(look)
      context.setDefaultTimeout(20_000)
      contexts.push(context)
      current = await context.newPage()
      current.on('pageerror', (e) => errors.push(e.message))
      return current
    }
    const step = async (title, fn) => {
      const s = { flow, title, ok: true, detail: '' }
      steps.push(s)
      try {
        s.detail = (await fn()) ?? ''
      } catch (e) {
        s.ok = false
        s.detail = String(e.message ?? e).split('\n').slice(0, 3).join(' ').slice(0, 300)
        if (shots) await current?.screenshot({ path: join(shots, `${flow}-${steps.length}.png`) }).catch(() => {})
      }
      console.log(`${s.ok ? 'OK  ' : 'FAIL'} ${flow} · ${title}${s.detail ? ` — ${s.detail}` : ''}`)
      // Without an account or a goal there is nothing left to check.
      if (!s.ok && steps.filter((x) => x.flow === flow).length < 3) throw new Error('stop')
    }
    console.log(`\n${flow}: ${FLOWS[flow].who}`)
    try {
      await FLOWS[flow].run({ device, step })
    } catch (e) {
      if (e.message !== 'stop') throw e
    }
    await step('No script errors', async () => expect(errors.length === 0, errors.join(' | '))).catch(() => {})
    for (const c of contexts) await c.close()
    for (const p of profiles) rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  }
} finally {
  await browser.close()
  for (const email of emails) {
    try {
      execFileSync('aws', ['amplifygen3', 'local', 'backend', 'user', 'delete', '--email', email, '--yes'], { stdio: 'ignore' })
    } catch {
      console.log('delete it by hand:', email)
    }
  }
}

const passed = steps.filter((s) => s.ok).length
const seconds = ((Date.now() - started) / 1000).toFixed(0)
console.log(`\n${passed}/${steps.length} checks with ${flows.length} new ${flows.length === 1 ? 'person' : 'people'}, ${seconds} s`)
if (out) {
  writeFileSync(out, `# A new person's first day (${new Date().toISOString().slice(0, 10)})

\`npm run e2e:account -- --flow=${wanted}\` created ${flows.length} new account${flows.length === 1 ? '' : 's'} through the screens, on the Amplify local
stack (the same Postgres, sign-in and row-level security that \`deploy\` ships), used Closer as each person
would, and deleted them at the end. Amounts are typed key by key, the way each one writes them.

**${passed} of ${steps.length} checks passed**, in ${seconds} s.

${flows.map((f) => `## ${FLOWS[f].who}

| Check | Result | What was seen |
|---|---|---|
${steps.filter((s) => s.flow === f).map((s) => `| ${s.title} | ${s.ok ? '✅' : '❌'} | ${plain(s.detail).replace(/\|/g, '\\|')} |`).join('\n')}
`).join('\n')}`)
  console.log('wrote', out)
}
process.exitCode = passed === steps.length ? 0 : 1
