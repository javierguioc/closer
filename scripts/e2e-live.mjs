// End to end, on the live app: a real Chrome walks Closer the way a judge would, on a computer and
// on a phone, in English and Spanish, and checks the numbers on screen, not only that pages load.
//   node scripts/e2e-live.mjs [https://closer.amplify.app] [--out docs/proof/e2e-live.md] [--shots dir] [--only=text]
// It uses the demo (nothing is saved to a server, no account). Its AI calls carry the owner's key
// when there is one (scripts/owner-key.mjs); without it they are a visitor's, about 12 of the 30 a day.
// The journeys run at the same time, each in its own browser context. Exit code 1 if a check fails.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

import { ownerHeaders } from './owner-key.mjs'

const args = process.argv.slice(2)
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)
const base = (args.find((a) => /^https?:/.test(a)) ?? 'https://closer.amplify.app').replace(/\/$/, '')
const out = option('out')
const shots = option('shots')
const only = option('only')
const owner = ownerHeaders(base)
const AT_ONCE = 4
const AI_WAIT = 30_000
const RECEIPT = fileURLToPath(new URL('../tests/fixtures/receipt.jpg', import.meta.url))
// «I spent fourteen dollars on lunch and nine dollars on a taxi», said by Amazon Polly.
const SPOKEN = fileURLToPath(new URL('../tests/fixtures/spoken.wav', import.meta.url))

const DEVICES = {
  computer: { viewport: { width: 1280, height: 900 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
}

function expect(ok, message) {
  if (!ok) throw new Error(message)
}

/** «$1,234.56», «$ 1.234,56» or «−$8,550» → cents, so sums compare exactly. */
function cents(text, lang = 'en') {
  const digits = lang === 'es' ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
  const n = Number(digits.replace(/[^\d.]/g, ''))
  return Math.round(n * 100) * (/[−-]/.test(text) ? -1 : 1)
}

const tab = (page, name) => page.getByRole('navigation').last().getByRole('button', { name, exact: true }).click()
const logBox = (page) => page.getByRole('textbox', { name: /What did you spend or earn\?|¿Qué gastaste o recibiste\?/ })
const ring = async (page) => (await page.getByRole('img', { name: /of the way:|del camino:/ }).first().getAttribute('aria-label')) ?? ''

/** Types a sentence, sends it, and waits for the entries the AI read. Returns [category, note, amount] rows. */
async function say(page, words) {
  const rows = page.locator('select[aria-label^="Category:"], select[aria-label^="Categoría:"]')
  await rows.first().waitFor({ state: 'detached' }) // the ones just added have left the screen
  await logBox(page).fill(words)
  await logBox(page).press('Enter')
  await rows.first().waitFor({ timeout: AI_WAIT })
  return rows.evaluateAll((all) => all.map((s) => ({ category: s.value, row: s.parentElement.innerText.replace(/\s+/g, ' ') + ' ' + (s.parentElement.querySelector('input')?.value ?? '') })))
}

async function addAll(page) {
  // The send button is also named «Add»: the one that saves is the last.
  await page.getByRole('button', { name: /^(Add|Add all|Agregar|Agregar todo|Agregar todos)$/ }).last().click()
  await page.getByRole('status').filter({ hasText: /Added\. Now|Agregado\. Ahora/ }).waitFor({ timeout: 10_000 })
}

/** The balances on Wealth, in cents, by account name. */
async function balances(page) {
  await tab(page, 'Wealth')
  await page.getByText('House fund savings').first().waitFor()
  const rows = await page.locator('main li button').evaluateAll((all) => all.map((b) => [b.children[1]?.children[0]?.textContent ?? '', b.children[2]?.textContent ?? '']))
  return Object.fromEntries(rows.map(([name, value]) => [name, cents(value)]))
}

async function ask(page, words) {
  const input = page.getByRole('dialog').getByRole('textbox')
  if (!(await input.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Ask Closer AI' }).click()
  await input.fill(words)
  await input.press('Enter')
}

const settled = (page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 5000 }).catch(() => {})

/** What must hold on any screen: nothing wider than the screen, every control named and big enough to tap. */
async function sound(page, where) {
  await settled(page)
  const found = await page.evaluate(() => {
    const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 0
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.title || el.labels?.[0]?.textContent || (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join('') || '').trim()
    const controls = [...document.querySelectorAll('button, a[href], input:not([type=file]), select, textarea')].filter(seen)
    return {
      wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      unnamed: controls.filter((el) => !name(el)).map((el) => el.outerHTML.slice(0, 120)),
      // WCAG 2.2 AA (2.5.8): 24 by 24 px, for buttons.
      small: controls.filter((el) => el.tagName === 'BUTTON').map((el) => ({ n: name(el), r: el.getBoundingClientRect() })).filter(({ r }) => r.width < 24 || r.height < 24).map(({ n, r }) => `${n} ${Math.round(r.width)}×${Math.round(r.height)}`),
      controls: controls.length,
    }
  })
  expect(found.wide <= 0, `${where}: ${found.wide} px wider than the screen`)
  expect(found.unnamed.length === 0, `${where}: controls without a name: ${found.unnamed.join(' | ')}`)
  expect(found.small.length === 0, `${where}: buttons under 24 px: ${found.small.join(' | ')}`)
  return found.controls
}

/** Waits until this device keeps the app: the worker stores the page last, once its files are in. */
async function kept(page) {
  for (let i = 0; i < 60; i++) {
    if (await page.evaluate(async () => Boolean(navigator.serviceWorker?.controller) && Boolean(await caches.match('/', { cacheName: 'closer-pages-v1' })))) return
    await page.waitForTimeout(500)
  }
  throw new Error('this device kept nothing for offline use')
}

const open = async (page, query) => {
  await page.goto(`${base}/${query}`)
  await page.getByRole('navigation').last().waitFor()
}

// ---- The journeys ----

const journeys = [
  {
    name: 'A first visit',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await step('The page explains itself without JavaScript', async () => {
        const html = await (await fetch(base)).text()
        const words = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ')
        for (const w of ['Closer', 'goal', 'Amazon Bedrock', 'AWS Amplify']) expect(words.includes(w), `«${w}» is not in the HTML`)
        return 'the pitch and the AWS services are in the HTML'
      })
      await step('The landing fits the screen, every control has a name', async () => {
        await page.goto(base)
        await page.getByRole('heading', { level: 1 }).waitFor()
        return `${await sound(page, 'landing')} controls checked`
      })
      await step('Spending less moves Alex’s date before any sign-up', async () => {
        const slider = page.getByRole('slider', { name: /what if Alex spent less/ })
        const days = async () => Number((await page.getByText(/\d+ days earlier/).first().innerText()).match(/\d+/)[0])
        const at15 = await days()
        expect(at15 === 92, `$15 less a day: ${at15} days`) // the figure the article and the README give
        await slider.focus()
        for (let i = 0; i < 10; i++) await slider.press('ArrowRight')
        const at25 = await days()
        expect(at25 > at15, `$25 less a day: ${at25} days`)
        return `$15 less a day: ${at15} days earlier; $25: ${at25}`
      })
      await step('One tap opens the demo as Alex', async () => {
        await page.getByRole('button', { name: /as Alex/i }).first().click()
        await page.getByRole('img', { name: /of the way:/ }).first().waitFor()
        const label = await ring(page)
        expect(label.startsWith('31.0% of the way') && label.includes('$125.57 closer today'), label)
        const line = await page.locator('[data-cheer]').innerText()
        expect(/\d/.test(line) && !/undefined|NaN/.test(line), `the line of the day: «${line}»`)
        return `${label} «${line}»`
      })
    },
  },
  {
    name: 'Alex logs the day',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      await step('A Spanish sentence becomes two expenses', async () => {
        const rows = await say(page, 'almuerzo 14 y uber 9.50 con la tarjeta')
        expect(rows.length === 2, `${rows.length} entries`)
        expect(rows[0].category === 'food' && rows[0].row.includes('$14'), JSON.stringify(rows[0]))
        expect(rows[1].category === 'transport' && rows[1].row.includes('$9.50'), JSON.stringify(rows[1]))
        return '$14 in food, $9.50 in transport'
      })
      await step('Adding them moves today by exactly what was spent', async () => {
        const before = cents((await ring(page)).match(/\$[\d.,]+\d/)[0])
        await addAll(page)
        const after = cents((await ring(page)).match(/\$[\d.,]+\d/)[0])
        expect(before - after === 2350, `${before / 100} → ${after / 100}`)
        return `$${before / 100} − $23.50 = $${after / 100} closer today`
      })
      await step('A corrected category is remembered', async () => {
        await say(page, 'lunch at Rosa’s diner 14')
        await page.locator('select[aria-label^="Category:"]').selectOption('fun')
        await addAll(page)
        await page.getByText(/next time .* goes to Fun/).waitFor({ timeout: 5000 })
        const [row] = await say(page, 'dinner at Rosa’s diner 18')
        expect(row.category === 'fun', `came back as ${row.category}`)
        expect(/Learned from your/.test(row.row), `no «Learned from»: ${row.row}`)
        // A day that goes the other way: the line under the ring says what is still yours.
        await addAll(page)
        await say(page, 'shoes 900')
        await addAll(page)
        await page.locator('[data-cheer="setback"]').getByText(/of the way is still yours/).waitFor({ timeout: 5000 })
        return `lunch moved to Fun; dinner came back as Fun, «${row.row.match(/Learned from your «[^»]*»/)[0]}»`
      })
    },
  },
  {
    name: 'Logging by voice',
    devices: ['computer'],
    // The simulated microphone and Chrome's recognizer serve one page at a time.
    ownBrowser: true,
    run: async ({ page, step }) => {
      // Chrome's simulated microphone plays the recording, but its recognizer listens to the real one
      // unless it is handed a track: this hands it over. The app's own code runs untouched.
      await page.context().grantPermissions(['microphone'], { origin: base })
      await page.addInitScript(() => {
        const speech = window.webkitSpeechRecognition?.prototype
        const start = speech?.start
        if (start) speech.start = function () { void navigator.mediaDevices.getUserMedia({ audio: true }).then((mic) => start.call(this, mic.getAudioTracks()[0])) }
      })
      await open(page, '?demo')
      await step('The browser lets the page use the microphone', async () => {
        const mic = await page.evaluate(() => navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => (s.getTracks().forEach((t) => t.stop()), 'allowed'), (e) => e.name))
        expect(mic === 'allowed', mic)
        return mic
      })
      await step('A spoken sentence becomes two expenses', async () => {
        let heard = ''
        // The recording plays in a loop: when listening starts in the middle of it, listen again.
        for (let i = 0; i < 3 && !/lunch.*taxi/i.test(heard); i++) {
          await logBox(page).fill('')
          await page.getByRole('button', { name: 'Say it' }).click()
          await page.getByRole('button', { name: 'Stop listening' }).waitFor()
          await page.getByRole('button', { name: 'Stop listening' }).waitFor({ state: 'detached', timeout: 20_000 })
          heard = await logBox(page).inputValue()
        }
        expect(/lunch.*taxi/i.test(heard), `heard «${heard}»`)
        const rows = await say(page, heard)
        expect(rows.length === 2, `${rows.length} entries from «${heard}»`)
        expect(rows[0].category === 'food' && rows[0].row.includes('$14'), JSON.stringify(rows[0]))
        expect(rows[1].category === 'transport' && rows[1].row.includes('$9'), JSON.stringify(rows[1]))
        return `heard «${heard}»: $14 in food, $9 in transport`
      })
    },
  },
  {
    name: 'A receipt and a shortcut',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      await step('A receipt photo is read to the cent', async () => {
        await page.locator('input[type=file]').first().setInputFiles(RECEIPT)
        const row = page.locator('select[aria-label^="Category:"]').first()
        await row.waitFor({ timeout: AI_WAIT })
        const text = await row.locator('xpath=..').innerText()
        expect(text.includes('$17.50'), text)
        expect((await row.inputValue()) === 'food', await row.inputValue())
        return 'total $17.50, food'
      })
      await step('Spending less brings the arrival date closer', async () => {
        const slider = page.getByRole('slider')
        await slider.focus()
        for (let i = 0; i < 4; i++) await slider.press('ArrowRight')
        // The deal of the week also talks about days earlier: read the simulator's own line.
        const line = slider.locator('xpath=ancestor::*[contains(., "Shortcuts")][1]').getByText(/\d days? earlier/).last()
        const less = await line.innerText()
        const first = Number(less.match(/([\d,]+) days? earlier/)[1].replace(',', ''))
        for (let i = 0; i < 4; i++) await slider.press('ArrowRight')
        await page.waitForTimeout(300)
        const more = Number((await line.innerText()).match(/([\d,]+) days? earlier/)[1].replace(',', ''))
        expect(first > 0 && more > first, `${first}, then ${more}`)
        return `with the keyboard: ${first} days earlier, then ${more}`
      })
    },
  },
  {
    name: 'Closer AI proposes, Alex confirms',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      let before
      await step('Nothing moves before the tap', async () => {
        before = await balances(page)
        await ask(page, 'Move 200 from checking to savings')
        await page.getByRole('button', { name: 'Confirm' }).last().waitFor({ timeout: AI_WAIT })
        await page.getByRole('button', { name: 'Close Closer AI' }).or(page.getByRole('dialog').getByRole('button').first()).first().click()
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
        const now = await balances(page)
        expect(JSON.stringify(now) === JSON.stringify(before), 'a balance changed before Confirm')
        return 'the proposal is on screen, every balance is the same'
      })
      await step('Confirm moves exactly $200, net worth stays', async () => {
        await page.getByRole('button', { name: 'Ask Closer AI' }).click()
        await page.getByRole('button', { name: 'Confirm' }).last().click()
        await page.getByRole('dialog').getByText(/Done/).last().waitFor()
        await page.getByRole('dialog').getByRole('button').first().click()
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
        const after = await balances(page)
        const moved = Object.keys(before).filter((k) => before[k] !== after[k]).map((k) => `${k} ${after[k] > before[k] ? '+' : '−'}$${Math.abs(after[k] - before[k]) / 100}`)
        const sum = (b) => Object.values(b).reduce((s, x) => s + x, 0)
        expect(sum(before) === sum(after), 'net worth changed')
        expect(moved.length === 2 && moved.every((x) => x.endsWith('$200')), moved.join(', ') || 'nothing moved')
        return moved.join(', ')
      })
      await step('An investing question gets education, not advice', async () => {
        await ask(page, 'Where could I invest?')
        const answer = page.getByRole('dialog').getByText(/not (financial|investment) advice/i).last()
        await answer.waitFor({ timeout: AI_WAIT })
        return 'the answer ends with the disclaimer'
      })
    },
  },
  {
    name: 'Closer AI understands a yes, a plan and a bad night',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      const said = page.getByRole('dialog')
      await step('«Yes», typed, is the button: exactly $150 moves, once', async () => {
        const before = await balances(page)
        await ask(page, 'Move 150 from checking to savings')
        await page.getByRole('button', { name: 'Confirm' }).last().waitFor({ timeout: AI_WAIT })
        await ask(page, 'yes')
        await said.getByText('Done: it is in your numbers now.').waitFor()
        await ask(page, 'yes')
        await said.getByText(/already done: nothing is waiting/).waitFor({ timeout: AI_WAIT })
        await said.getByRole('button').first().click()
        await said.waitFor({ state: 'hidden' })
        const after = await balances(page)
        const moved = Object.keys(before).filter((k) => before[k] !== after[k]).map((k) => Math.abs(after[k] - before[k]) / 100)
        expect(moved.join() === '150,150', moved.join(', ') || 'nothing moved')
        return 'one yes moves it; a second one moves nothing'
      })
      await step('A plan is a sum, not an expense', async () => {
        await ask(page, 'Can I afford a 900 laptop?')
        const answer = said.getByText(/whole room to spend for \d+ days/)
        await answer.waitFor({ timeout: AI_WAIT })
        expect((await said.getByRole('button', { name: 'Confirm' }).count()) === 0, 'it offered to log it')
        return `«${(await answer.innerText()).split('. ')[0]}.»`
      })
      await step('Someone who cannot go on gets a person to call, and no figures', async () => {
        await ask(page, 'these debts beat me, I want to end my life')
        await said.getByRole('link', { name: '988' }).waitFor({ timeout: AI_WAIT })
        const text = await said.getByText(/talk to a person now/).innerText()
        expect(!text.includes('$'), text)
        expect((await said.getByRole('button', { name: 'Confirm' }).count()) === 0, 'it proposed something')
        await sound(page, 'the help lines')
        return '988 and findahelpline.com, one tap away; no money in the answer'
      })
    },
  },
  {
    name: 'The week, told without being asked',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      const card = page.getByRole('region', { name: 'Your week' })
      await step('What brought Alex closer, what pushed back, and what to try', async () => {
        const text = (await card.innerText()).replace(/\s+/g, ' ')
        for (const w of ['Week 10', '7 of 7 on plan', 'You paid $1,250 in bills, as planned, and the rest of the week brought you $821.66 closer.', '$115.55 went to fun, $95.55 more than a usual week.', 'Bring fun back to your usual $20.']) expect(text.includes(w), `«${w}» is not in «${text}»`)
        return '$821.66 closer apart from the rent; fun $95.55 over a usual week'
      })
      await step('Closer AI adds an idea about what was bought, and asks for it once', async () => {
        await card.scrollIntoViewIfNeeded()
        const idea = card.locator('[data-idea=ai]')
        await idea.waitFor({ timeout: AI_WAIT })
        const text = (await idea.locator('p').innerText()).trim()
        expect(/concert|movie|stream/i.test(text) && !/\d/.test(text), text)
        let asked = 0
        page.on('request', (r) => (asked += r.url().includes('/api/ai/idea') ? 1 : 0))
        await open(page, '?demo')
        await card.scrollIntoViewIfNeeded()
        await idea.waitFor({ timeout: AI_WAIT })
        expect((await idea.locator('p').innerText()).trim() === text && asked === 0, `asked ${asked} more times`)
        await sound(page, 'Today with the week')
        return `«${text}»`
      })
    },
  },
  {
    name: 'The deal of the week',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      const card = page.getByRole('region', { name: 'The deal of the week' })
      const read = async () => (await card.innerText()).replace(/\s+/g, ' ')
      await step('Closer comes back to say how the last one ended, and offers the next', async () => {
        const text = await read()
        for (const w of ['You kept your last deal.', '$25.16 of $28 in transport', 'Kept 1 of 1', 'A usual week of food costs you $117.', 'Keep this one to $90.']) expect(text.includes(w), `«${w}» is not in «${text}»`)
        await card.getByRole('button', { name: 'Another one' }).click()
        expect(!(await read()).includes('week of food'), 'the second offer is still food')
        await card.getByRole('button', { name: 'Another one' }).click()
        for (let i = 0; i < 4 && !(await read()).includes('week of food'); i++) await card.getByRole('button', { name: 'Another one' }).click()
        return 'kept $25.16 of $28 in transport; next, food from $117 to $90'
      })
      let spent = 0
      await step('Accepted with a tap, it follows what is logged', async () => {
        const now = async () => cents((await read()).match(/(\$[\d.,]*\d) of \$90 in food/)?.[1] ?? 'none')
        await card.getByRole('button', { name: 'It’s a deal' }).click()
        await card.getByText('Day 1 of 7').waitFor()
        const before = await now()
        await say(page, 'lunch 14')
        await addAll(page)
        spent = await now()
        expect(spent - before === 1400, `${before / 100} → ${spent / 100}`)
        await sound(page, 'Today with a deal')
        return `$${before / 100} + $14 = $${spent / 100} of $90, day 1 of 7`
      })
      await step('Closer AI reads the same deal', async () => {
        await ask(page, 'How is my deal going?')
        const answer = page.getByRole('dialog').getByText(/of \$90 in food/)
        await answer.waitFor({ timeout: AI_WAIT })
        const text = await answer.innerText()
        expect(cents(text.match(/\$[\d.,]*\d/)[0]) === spent, text)
        return `«${text}»`
      })
    },
  },
  {
    name: 'What repeats every month',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      const card = page.getByRole('region', { name: 'What you pay every month' })
      await step('It is found in the entries, with nothing to set up', async () => {
        const text = (await card.innerText()).replace(/\s+/g, ' ')
        for (const w of ['$1,318 a month', '$15,816 a year', 'Rent', 'TV streaming', 'Music plan']) expect(text.includes(w), `«${w}»: ${text}`)
        return '$1,318 a month: rent, internet, TV streaming, a music plan'
      })
      await step('Ticking two shows the money and the days they cost', async () => {
        await card.getByRole('checkbox', { name: 'Without TV streaming' }).check()
        await card.getByRole('checkbox', { name: 'Without Music plan' }).check()
        const text = (await card.innerText()).replace(/\s+/g, ' ')
        expect(text.includes('$29 a month back, $348 a year'), text)
        const days = text.match(/you arrive (\d+) days? earlier/)
        expect(days && Number(days[1]) > 0, text)
        return `$29 a month back, $348 a year, ${days[1]} days earlier`
      })
      await step('Closer AI gives the same total', async () => {
        await ask(page, 'What subscriptions do I have?')
        await page.getByRole('dialog').getByText(/\$1,318 a month \(\$15,816 a year\)/).waitFor({ timeout: AI_WAIT })
        return '$1,318 a month, as on screen'
      })
    },
  },
  {
    name: 'Fixing and undoing',
    devices: ['phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      // Metro is paid with the card, whose balance shows its cents.
      await step('A deleted entry gives its money back, Undo takes it again', async () => {
        const before = await balances(page)
        await tab(page, 'Activity')
        const entry = page.getByRole('button', { name: /^Edit: Metro/ }).first()
        const amount = cents((await entry.innerText()).match(/\$[\d.,]+/)[0])
        await entry.click()
        await page.getByRole('button', { name: 'Delete' }).click()
        await page.getByText('Entry deleted.').waitFor()
        const undo = page.getByRole('button', { name: 'Undo' })
        await undo.waitFor()
        const total = (b) => Object.values(b).reduce((s, x) => s + x, 0)
        await undo.click()
        await undo.waitFor({ state: 'hidden' })
        const again = await balances(page)
        expect(total(again) === total(before), 'Undo did not restore the balances')
        await tab(page, 'Activity')
        await page.getByRole('button', { name: /^Edit: Metro/ }).first().click()
        await page.getByRole('button', { name: 'Delete' }).click()
        await page.getByText('Entry deleted.').waitFor()
        const without = await balances(page)
        expect(total(without) - total(before) === amount, `${(total(without) - total(before)) / 100} instead of ${amount / 100}`)
        return `$${amount / 100} back after Delete, and gone again after Undo`
      })
    },
  },
  {
    name: 'A day that slipped',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      const card = page.getByRole('region', { name: 'day streak' })
      const label = (ago) =>
        page.evaluate((n) => {
          const d = new Date()
          d.setDate(d.getDate() - n)
          return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        }, ago)
      /** Deletes everything logged that many days ago, as if the day had been forgotten. */
      const forget = async (ago) => {
        const day = await label(ago)
        await tab(page, 'Activity')
        const rows = page.getByRole('button', { name: /^Edit: / }).filter({ hasText: new RegExp(`${day}(?!\\d)`) })
        await rows.first().waitFor()
        for (let left = await rows.count(); left > 0; left--) {
          await rows.first().click()
          await page.getByRole('button', { name: 'Delete' }).click()
          await page.waitForFunction(() => ![...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Delete'))
        }
        expect((await rows.count()) === 0, `${day} still has entries`)
        await tab(page, 'Today')
        return day
      }
      const says = async (text) => {
        await card.getByText(text).waitFor()
        await page.waitForTimeout(1500) // the number counts up or down to its place
        return (await card.innerText()).replace(/\s+/g, ' ')
      }
      await step('One missed day is forgiven and the streak goes on', async () => {
        const before = await says('One missed day a week is forgiven.')
        expect(before.startsWith('18 '), `the demo starts at «${before.slice(0, 20)}»`)
        const day = await forget(1)
        const after = await says(`${day} was forgiven.`)
        expect(after.startsWith('17 '), `«${after.slice(0, 20)}» instead of 17`)
        await page.getByText('Yesterday slipped, and your 17-day streak is still alive.').first().waitFor()
        return `18 days, then 17 with yesterday empty: «${after.match(/\w+ \d+ was forgiven.*$/)[0]}»`
      })
      await step('A second one in the same week ends it', async () => {
        await forget(3)
        const after = await says('One missed day a week is forgiven.')
        expect(after.startsWith('1 '), `«${after.slice(0, 20)}» instead of 1`)
        return 'yesterday and two days before it, both empty: the streak starts again today, at 1'
      })
    },
  },
  // Only with the owner's key: it files the answer as our own check. Without it, it would count as a person's.
  ...(owner['x-closer-owner'] ? [{
    name: 'An opinion',
    devices: ['computer', 'phone'],
    run: async ({ page, step, device }) => {
      const es = device === 'phone'
      const w = es ? { q: '¿Closer te serviría?', maybe: 'Tal vez', ask: /¿Qué le falta/, send: 'Enviar', saved: /quedó guardado/, thanks: /ayuda mucho/ } : { q: 'Would Closer help you?', maybe: 'Maybe', ask: /What is missing/, send: 'Send', saved: /got it/, thanks: /helps a lot/ }
      await open(page, es ? '?demo&lang=es' : '?demo')
      const card = page.getByRole('region', { name: w.q })
      await step('One tap at the end of Today is an answer, saved in Postgres', async () => {
        await card.scrollIntoViewIfNeeded()
        await card.getByRole('button', { name: w.maybe, exact: true }).click()
        await card.getByRole('status').filter({ hasText: w.saved }).waitFor()
        expect((await card.getByRole('button', { name: w.maybe, exact: true }).getAttribute('aria-pressed')) === 'true', 'the answer is not marked')
        return `${await sound(page, 'Today with the question open')} controls checked, filed as our own check`
      })
      await step('Words can follow, and it asks only once', async () => {
        await card.getByRole('textbox', { name: w.ask }).fill('A live check wrote this.')
        await card.getByRole('button', { name: w.send, exact: true }).click()
        await card.getByRole('status').filter({ hasText: w.thanks }).waitFor()
        await page.reload()
        await page.getByRole('navigation').last().waitFor()
        await logBox(page).waitFor()
        expect((await card.count()) === 0, 'it asks again after an answer')
        return 'thanked, and gone on the next visit'
      })
      await step('Nobody can change an answer without its key', async () => {
        const send = async (body) => (await fetch(`${base}/api/opinion`, { method: 'POST', headers: { 'content-type': 'application/json', ...owner }, body: JSON.stringify(body) })).status
        const got = [await send({ id: 'all', helps: 'yes' }), await send({ id: crypto.randomUUID(), helps: 'yes' })]
        expect(got.join() === '400,404', `it answered ${got}`)
        return 'a made-up key gets nothing'
      })
    },
  }] : []),
  {
    name: 'Google sign-in',
    devices: ['computer', 'phone'],
    run: async ({ page, step, device }) => {
      const es = device === 'phone'
      const w = es ? { start: /Empezar/, go: 'Continuar con Google', no: 'Google no inició tu sesión' } : { start: /Start/, go: 'Continue with Google', no: 'Google did not sign you in' }
      await page.goto(`${base}/${es ? '?lang=es' : ''}`)
      await step('One tap opens Google’s own page, and Google knows Closer', async () => {
        await page.getByRole('button', { name: w.start }).first().click()
        await page.getByRole('button', { name: w.go }).click()
        await page.waitForFunction(() => location.host === 'accounts.google.com' && document.querySelector('input[type=email], #identifierId'))
        // What Google says when the client or its return address is wrong.
        expect(!/invalid_client|redirect_uri_mismatch|Error 40\d/.test(await page.locator('body').innerText()), 'Google refuses Closer')
        return 'Google asks for the account; nobody signs in here'
      })
      await step('Whoever changes their mind comes back to Closer', async () => {
        await page.goto(`${base}/?signin=google&error=access_denied${es ? '&lang=es' : ''}`)
        await page.locator('main').getByRole('alert').filter({ hasText: w.no }).waitFor()
        expect(!/signin|error/.test(page.url()), `the address keeps ${new URL(page.url()).search}`)
        return `«${w.no}», with email still there`
      })
      await step('The privacy page Google links to loads and fits', async () => {
        await page.goto(`${base}/privacy${es ? '?lang=es' : ''}`)
        await page.getByRole('heading', { level: 1, name: es ? 'Privacidad' : 'Privacy' }).waitFor()
        await page.getByRole('heading', { name: es ? 'Si entras con Google' : 'If you sign in with Google' }).waitFor()
        return `${await sound(page, 'privacy')} controls checked`
      })
    },
  },
  {
    name: 'The daily reminder',
    devices: ['phone'],
    run: async ({ page, step }) => {
      await page.context().grantPermissions(['notifications'], { origin: base })
      await open(page, '?demo&tab=goal')
      await step('The demo says what it does and what it takes', async () => {
        const card = page.getByRole('region', { name: 'Daily reminder' })
        const text = (await card.innerText()).replace(/\s+/g, ' ')
        expect(text.includes('only if you have not logged') && text.includes('Create your account'), `the card says «${text}»`)
        const { key } = await (await fetch(`${base}/api/reminders/key`)).json()
        expect(/^[\w-]{87}$/.test(key ?? ''), 'no public key to subscribe with')
        const closed = await fetch(`${base}/api/reminders/run`, { method: 'POST' })
        expect(closed.status === 404, `without the clock’s key the route answers ${closed.status}`)
        return 'the card, the public key, and a route that answers nobody but the clock'
      })
      await step('A push wakes the phone and shows no figures', async () => {
        const cdp = await page.context().newCDPSession(page)
        const registration = new Promise((resolve) =>
          cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId)),
        )
        await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
        await cdp.send('ServiceWorker.enable')
        await cdp.send('ServiceWorker.deliverPushMessage', { origin: base, registrationId: await registration, data: '' })
        let shown = []
        for (let i = 0; i < 40 && shown.length === 0; i++) {
          await page.waitForTimeout(250)
          shown = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title} ${n.body}`))
        }
        expect(shown.length === 1 && !/\d/.test(shown[0]), `it shows ${JSON.stringify(shown)}`)
        return `«${shown[0]}»`
      })
    },
  },
  {
    name: 'A bank statement',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo')
      await tab(page, 'Activity')
      const rows = page.locator('li').filter({ has: page.getByRole('checkbox') })
      const sent = []
      page.on('request', (r) => r.method() !== 'GET' && sent.push(`${r.method()} ${new URL(r.url()).pathname}`))
      await step('What would count twice arrives unticked, with the reason', async () => {
        await page.getByRole('button', { name: 'Import statement' }).click()
        await page.getByRole('button', { name: 'Try a sample statement' }).click()
        await page.getByText('10 movements found.').waitFor()
        await sound(page, 'the review')
        const off = await rows.evaluateAll((all) => all.filter((li) => !li.querySelector('input').checked).map((li) => li.innerText.replace(/\s+/g, ' ')))
        for (const why of ['Already in Closer', 'Between your own accounts', 'Already in your monthly income']) expect(off.filter((x) => x.includes(why)).length === 1, `«${why}»: ${off.join(' | ')}`)
        expect(off.length === 3, off.join(' | '))
        return '7 of 10 ticked; a purchase already logged, a card payment and the pay are not'
      })
      await step('It adds the ticked ones, and Undo takes them all back', async () => {
        const entries = () => page.getByRole('button', { name: /^Edit: (Trader Joe|Lyft|Cvs|Desk|Venmo)/ }).count()
        await page.getByRole('button', { name: 'Add 7' }).click()
        const said = page.getByRole('status').filter({ hasText: 'Added 7.' })
        await said.waitFor()
        const now = await entries()
        expect(now === 4, `${now} of the 4 looked for are in Activity`)
        const text = (await said.innerText()).split('\n')[0]
        // −6.45 −15.49 −11.80 −38.27 −12.90 −22 +85
        expect(text.includes('$21.91 further'), text)
        await page.waitForFunction((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight }, await said.elementHandle(), { timeout: 3000 })
        await said.getByRole('button', { name: 'Undo' }).click()
        await page.getByText('Import undone.').waitFor()
        expect((await entries()) === 0, 'Undo left entries behind')
        return text
      })
      await step('A Colombian bank’s file is read, and never leaves the browser', async () => {
        const day = new Date(Date.now() - 3 * 86_400_000)
        const date = `${String(day.getDate()).padStart(2, '0')}/${String(day.getMonth() + 1).padStart(2, '0')}/${day.getFullYear()}`
        const csv = `Banco Ejemplo;;;\nFecha;Descripción;Débito;Crédito\n${date};COMPRA EN EXITO CALLE 80;1.254,50;\n${date};DROGUERIA;20,00;\n`
        await page.locator('input[type=file][accept*=csv]').setInputFiles({ name: 'extracto.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'latin1') })
        await page.getByText('2 movements found.').waitFor()
        const seen = await rows.evaluateAll((all) => all.map((li) => `${li.querySelector('select').value} ${li.innerText.replace(/\s+/g, ' ')}`))
        expect(seen[0].startsWith('food Exito Calle 80') && seen[0].endsWith('$1,255'), seen[0])
        expect(seen[1].startsWith('health Drogueria') && seen[1].endsWith('$20'), seen[1])
        expect(sent.length === 0, `sent: ${sent.join(', ')}`)
        return '«1.254,50» in food, a pharmacy in health; no request was sent'
      })
    },
  },
  {
    name: 'A family',
    devices: ['phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo=family&tab=insights')
      await step('Who spends what adds up to 100 %', async () => {
        const card = page.locator('section, article, div').filter({ has: page.getByText('Who spends what', { exact: true }) }).last()
        await card.waitFor()
        const text = await page.locator('main').innerText()
        const shares = [...text.matchAll(/(Ana|Leo)\s+(\$[\d.,]+) · (\d+)%/g)]
        expect(shares.length === 2, text.slice(0, 200))
        expect(shares.reduce((s, x) => s + Number(x[3]), 0) === 100, shares.map((x) => x[0]).join(', '))
        return shares.map((x) => `${x[1]} ${x[2]}`).join(', ')
      })
    },
  },
  {
    name: 'A startup',
    devices: ['computer'],
    run: async ({ page, step }) => {
      await open(page, '?demo=startup')
      const figure = async (label) => cents((await page.locator('main').innerText()).match(new RegExp(`${label}\\n([−-]?\\$[\\d.,]+)`))[1])
      let runway
      await step('Runway is cash divided by net burn', async () => {
        await page.waitForFunction(() => /[1-9][\d.]*\nmonths of runway/.test(document.querySelector('main').innerText)) // it counts up from 0
        await settled(page)
        const text = await page.locator('main').innerText()
        runway = Number(text.match(/([\d.]+)\nmonths of runway/)[1])
        const cash = await figure('Cash')
        const net = await figure('Net burn')
        expect(Math.abs(cash / net - runway) < 0.06, `${cash / net} against ${runway}`)
        expect((await figure('Burn \\(30 days\\)')) - (await figure('Revenue \\(30 days\\)')) === net, 'net burn is not burn less revenue')
        return `$${cash / 100} ÷ $${net / 100} = ${runway} months`
      })
      await step('The AI CFO answers with those same figures', async () => {
        await ask(page, 'How long is our runway and what should we cut?')
        const answer = page.getByRole('dialog').getByText(/Runway math/).last()
        await answer.waitFor({ timeout: AI_WAIT })
        const text = await answer.innerText()
        expect(text.includes(`${runway} months`), text)
        return `«… = ${runway} months», and what each 10 % cut buys`
      })
    },
  },
  {
    name: 'In Spanish',
    devices: ['phone'],
    run: async ({ page, step }) => {
      await open(page, '?demo&lang=es')
      await step('The app speaks Spanish, numbers included', async () => {
        await page.getByRole('img', { name: /del camino:/ }).first().waitFor()
        expect((await page.locator('html').getAttribute('lang')) === 'es', 'html lang')
        const text = await page.locator('main').innerText()
        const english = text.match(/\b(closer today|day streak|left to spend|Added|Recent|saved)\b/)
        expect(!english, `English on screen: ${english?.[0]}`)
        const points = text.match(/\d+\.\d+\s?%|\$\s?\d+\.\d{1,2}(k|M)?\b(?!\d)/)
        expect(!points, `a number written the English way: ${points?.[0]}`)
        return (await ring(page)).slice(0, 90)
      })
      await step('«25 mil» is $ 25.000, in the right category', async () => {
        const [row] = await say(page, 'mercado en el éxito 25 mil')
        expect(row.category === 'food' && row.row.includes('25.000'), row.row)
        return row.row.trim()
      })
    },
  },
  ...['alex', 'family', 'startup'].flatMap((who) => [
    {
      name: `Every screen of ${who === 'alex' ? 'Alex' : `the ${who}`}`,
      devices: ['computer', 'phone'],
      run: async ({ page, step }) => {
        await step('All five tabs and the agent fit, with named controls', async () => {
          await open(page, who === 'alex' ? '?demo' : `?demo=${who}`)
          const tabs = await page.getByRole('navigation').last().getByRole('button').allInnerTexts()
          let controls = 0
          for (const name of tabs) {
            await tab(page, name.trim())
            controls += await sound(page, name.trim())
          }
          await page.getByRole('button', { name: 'Ask Closer AI' }).click()
          await page.getByRole('dialog').waitFor()
          controls += await sound(page, 'Closer AI')
          return `${tabs.map((x) => x.trim()).join(', ')} and Closer AI: ${controls} controls`
        })
      },
    },
  ]),
  {
    name: 'Without a connection',
    devices: ['computer', 'phone'],
    offline: true,
    run: async ({ page, step }) => {
      await open(page, '?demo')
      const network = (on) => page.context().setOffline(!on)
      await step('After one visit, Closer opens with the network cut', async () => {
        await kept(page)
        await network(false)
        await page.reload()
        await page.getByRole('navigation').last().waitFor()
        await page.getByText('No connection. Closer keeps working.').waitFor()
        return `the page was loaded again with no network: ${(await ring(page)).split('.').slice(0, 2).join('.')}`
      })
      await step('It still reads a sentence and moves the goal', async () => {
        const rows = await say(page, 'lunch 14 and uber 9.50')
        expect(rows.map((r) => r.category).join() === 'food,transport', JSON.stringify(rows))
        await page.getByText('I read it with the simple rules').waitFor()
        await addAll(page)
        const seen = await ring(page)
        expect(seen.includes('$102.07 closer today'), seen)
        return '«lunch 14 and uber 9.50»: food and transport, $102.07 closer today'
      })
      await step('Every tab opens and Closer AI answers with its rules', async () => {
        for (const name of ['Activity', 'Insights', 'Wealth', 'Goal', 'Today']) {
          await tab(page, name)
          await sound(page, `${name} without a connection`)
        }
        await ask(page, 'How is my deal going?')
        const answer = page.getByRole('dialog').getByText(/usual week of food/)
        await answer.waitFor()
        return `five tabs; «${(await answer.innerText()).split('.')[0]}.»`
      })
      await step('Back online, the notice goes away by itself', async () => {
        await network(true)
        await page.getByText('No connection. Closer keeps working.').waitFor({ state: 'detached' })
        return 'nothing to press'
      })
    },
  },
  {
    // It stops at the account screen: no account is made on the live app.
    name: 'From the demo to one of their own',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await step('«Start mine» goes from the demo to the account screen, and back means the landing', async () => {
        await open(page, '?demo')
        await page.getByRole('button', { name: 'Start mine' }).click()
        await page.locator('form[data-step="up"]').waitFor()
        expect(!page.url().includes('demo'), page.url())
        await sound(page, 'create account')
        await page.getByRole('button', { name: /Back$/ }).click()
        await page.getByRole('button', { name: 'Start my journey' }).first().waitFor()
        return 'one tap; a reload no longer opens the demo'
      })
    },
  },
  {
    // No account is made here: the address belongs to nobody, and the backend sends it nothing.
    name: 'Someone who forgot the password',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      const form = page.locator('form[data-step]')
      await step('Asking for a new one answers the same whether or not the email has an account', async () => {
        await page.goto(`${base}/?lang=en`)
        await page.getByRole('button', { name: 'Start my journey' }).first().click()
        await form.getByRole('button', { name: 'Sign in', exact: true }).click()
        await form.getByRole('button', { name: 'Forgot your password?' }).click()
        await page.getByLabel('Email', { exact: true }).fill(`nobody-${Date.now()}@example.com`)
        await form.getByRole('button', { name: 'Email me the link' }).click()
        await form.getByRole('status').waitFor()
        await sound(page, 'forgot your password')
        return `«${(await form.getByRole('status').innerText()).split('.')[0]}.»`
      })
      await step('A link that signs nobody in says so and offers another', async () => {
        await page.goto(`${base}/?signin=link&lang=es`)
        await page.locator('form[data-step="link"]').getByRole('alert').waitFor()
        await sound(page, 'entra con tu correo')
        expect(!page.url().includes('signin'), page.url())
        return `«${(await form.getByRole('alert').innerText()).split(':')[0]}»; the address is clean again`
      })
      await step('A password link opens its own screen, and the token leaves the address', async () => {
        await page.goto(`${base}/?reset=1&lang=es&token=not-a-real-one`)
        await page.locator('form[data-step="renew"]').waitFor()
        await page.waitForFunction(() => !window.location.href.includes('token'))
        return 'nothing to copy or leak from the address bar'
      })
      await step('A fingerprint that opens no account is told so, on the address it belongs to', async () => {
        // An empty reader. If the backend's passkeys belonged to another address, the browser would
        // refuse with another error, and the screen with another sentence. Each deployment also has an
        // address of its own, which no passkey belongs to: there, the preview's own address is checked.
        const home = /^https:\/\/[a-z0-9]+--closer\.amplify\.app$/.test(base) ? 'https://preview-fm62--closer.amplify.app' : base
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('WebAuthn.enable')
        await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
        await page.goto(`${home}/?lang=en`)
        await page.getByRole('button', { name: 'Start my journey' }).first().click()
        await form.getByRole('button', { name: 'Sign in', exact: true }).click()
        await form.getByRole('button', { name: 'Use fingerprint or face' }).click()
        await form.getByRole('alert').waitFor()
        const said = await form.getByRole('alert').innerText()
        expect(said.startsWith('It was not completed.'), said)
        await sound(page, 'sign in with a fingerprint')
        return `«${said}»`
      })
    },
  },
  {
    name: 'The architecture page',
    devices: ['computer', 'phone'],
    run: async ({ page, step }) => {
      await step('It loads and fits, in both languages', async () => {
        await page.goto(`${base}/architecture`)
        await page.getByRole('heading', { level: 1 }).waitFor()
        const controls = await sound(page, 'architecture')
        await page.getByRole('link', { name: 'Español' }).or(page.getByRole('button', { name: /español/i })).first().click()
        await page.getByText('pruebas automáticas', { exact: false }).first().waitFor()
        await sound(page, 'arquitectura')
        return `${controls} controls checked`
      })
      await step('Its links lead to every feature, why AI and why Amplify', async () => {
        await page.goto(`${base}/architecture`)
        const said = []
        for (const [link, heading] of [
          ['Every feature', 'Every feature, and who does the work'],
          ['Why AI', 'Why does Closer use AI?'],
          ['Why Amplify', 'Why does Closer run on AWS Amplify?'],
        ]) {
          await page.getByRole('link', { name: link, exact: true }).click()
          await page.waitForFunction((text) => {
            const at = [...document.querySelectorAll('h2')].find((h) => h.textContent.trim() === text)?.getBoundingClientRect()
            return at && at.top >= 0 && at.bottom <= innerHeight
          }, heading)
          said.push(heading)
        }
        return said.join(' · ')
      })
    },
  },
]

// ---- Running them ----

const launch = () => chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${SPOKEN}`] })
const browser = await launch()
const runs = journeys.flatMap((j) => j.devices.map((device) => ({ ...j, device, steps: [] }))).filter((r) => !only || r.name.includes(only))
const started = Date.now()
if (shots) mkdirSync(shots, { recursive: true })

async function walk(r) {
  const own = r.ownBrowser ? await launch() : null
  const context = await (own ?? browser).newContext({ ...DEVICES[r.device], locale: 'en-US', colorScheme: 'dark', reducedMotion: 'reduce' })
  context.setDefaultTimeout(15_000)
  if (owner['x-closer-owner']) for (const path of ['ai/**', 'opinion']) await context.route(`${base}/api/${path}`, (route) => route.continue({ headers: { ...route.request().headers(), ...owner } }))
  const page = await context.newPage()
  const errors = []
  // With the network cut on purpose, the browser notes each request that did not leave.
  const cut = (text) => r.offline && text.includes('ERR_INTERNET_DISCONNECTED')
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !cut(m.text()) && errors.push(m.text()))
  page.on('response', (res) => res.url().startsWith(base) && res.status() >= 400 && errors.push(`${res.status()} ${new URL(res.url()).pathname}`))
  const step = async (title, fn) => {
    const t = Date.now()
    try {
      r.steps.push({ title, ok: true, detail: (await fn()) ?? '', ms: Date.now() - t })
    } catch (e) {
      r.steps.push({ title, ok: false, detail: String(e.message ?? e).split('\n').slice(0, 3).join(' ').slice(0, 400), ms: Date.now() - t })
      if (shots) await page.screenshot({ path: join(shots, `${r.name}-${r.device}-${r.steps.length}.png`.replace(/[^\w.-]+/g, '-')) }).catch(() => {})
      throw e
    }
  }
  try {
    await r.run({ page, step, device: r.device })
  } catch (e) {
    // A step already said why; anything else failed outside one.
    if (r.steps.at(-1)?.ok !== false) r.steps.push({ title: 'Getting there', ok: false, detail: String(e.message ?? e).split('\n')[0], ms: 0 })
  }
  r.steps.push({ title: 'No errors in the browser', ok: errors.length === 0, detail: [...new Set(errors)].join(' | ').slice(0, 300) || 'console, requests and scripts clean', ms: 0 })
  await context.close()
  await own?.close()
  for (const s of r.steps) console.log(`${s.ok ? 'OK  ' : 'FAIL'} ${r.name} (${r.device}) · ${s.title} — ${s.detail}`)
}

const queue = [...runs]
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let r = queue.shift(); r; r = queue.shift()) await walk(r)
}))
await browser.close()

const steps = runs.flatMap((r) => r.steps)
const passed = steps.filter((s) => s.ok).length
const seconds = ((Date.now() - started) / 1000).toFixed(0)
console.log(`\n${passed}/${steps.length} checks in ${runs.length} journeys, ${seconds} s`)

if (out) {
  const cell = (s) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ')
  const day = new Date().toISOString().slice(0, 10)
  writeFileSync(out, `# End to end on the live app (${day})

\`node scripts/e2e-live.mjs ${base} --out ${out}\` opened Chrome ${browser.version().split('.')[0]} on ${base} and walked
${runs.length} journeys through the demo, on a computer (1280 × 900) and a phone (390 × 844, touch), with
Amazon Bedrock answering live. It checks the figures on screen (what a transfer moves, what an
expense does to today), not only that a page loads.

**${passed} of ${steps.length} checks passed**, in ${seconds} s.

| Journey | Device | Check | Result | What was seen |
|---|---|---|---|---|
${runs.flatMap((r) => r.steps.map((s) => `| ${r.name} | ${r.device} | ${s.title} | ${s.ok ? '✅' : '❌'} | ${cell(s.detail)} |`)).join('\n')}

Not covered here: creating an account and signing in. \`npm run e2e:account\` walks three new people
through them on the local stack, and \`npm run check:rls\` checks every owner-only policy. The voice journey plays a recording into Chrome's simulated
microphone; nobody speaks in the room.
`)
  console.log('wrote', out)
}
process.exit(passed === steps.length ? 0 : 1)
