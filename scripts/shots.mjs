// The screenshots on the landing, the README and the article, taken from the demo so they always
// show the app as it is:  node scripts/shots.mjs [https://closer.amplify.app]
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const base = (process.argv[2] ?? 'https://closer.amplify.app').replace(/\/$/, '')
const root = fileURLToPath(new URL('..', import.meta.url))
const LANDING = join(root, 'public', 'shots')
const DOCS = join(root, 'docs', 'screenshots')
for (const dir of [LANDING, DOCS]) mkdirSync(dir, { recursive: true })

const PHONE = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
const COMPUTER = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 }

const SHOTS = [
  { file: join(LANDING, 'insights.webp'), device: PHONE, path: '/?demo&tab=insights' },
  {
    file: join(LANDING, 'recurring.webp'),
    device: PHONE,
    path: '/?demo',
    before: async (page) => {
      const card = page.getByRole('region', { name: 'What you pay every month' })
      for (const name of ['Without TV streaming', 'Without Music plan']) await card.getByRole('checkbox', { name }).check()
      await card.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }))
    },
  },
  { file: join(DOCS, 'landing.jpg'), device: COMPUTER, path: '/' },
  { file: join(DOCS, 'today.jpg'), device: COMPUTER, path: '/?demo' },
  { file: join(DOCS, 'insights.jpg'), device: COMPUTER, path: '/?demo&tab=insights' },
  { file: join(DOCS, 'wealth.jpg'), device: COMPUTER, path: '/?demo&tab=wealth' },
  {
    file: join(DOCS, 'agent.jpg'),
    device: COMPUTER,
    path: '/?demo&agent',
    before: async (page) => {
      const box = page.getByRole('dialog').getByRole('textbox')
      await box.fill('Move 200 from checking to savings')
      await box.press('Enter')
      await page.getByRole('button', { name: 'Confirm' }).waitFor({ timeout: 30_000 })
    },
  },
]

const browser = await chromium.launch({ channel: 'chrome' })
for (const s of SHOTS) {
  const context = await browser.newContext({ ...s.device, colorScheme: 'dark', reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(base + s.path)
  await page.getByRole('heading', { level: 1 }).first().waitFor({ state: 'attached' })
  if (s.path !== '/') await page.getByRole('navigation').last().waitFor()
  await page.waitForLoadState('networkidle')
  await s.before?.(page)
  await page.waitForTimeout(600)
  if (s.file.endsWith('.webp')) {
    // Chrome itself turns the capture into WebP: no image library needed.
    const { data } = await (await context.newCDPSession(page)).send('Page.captureScreenshot', { format: 'webp', quality: 82 })
    writeFileSync(s.file, Buffer.from(data, 'base64'))
  } else await page.screenshot({ path: s.file, type: 'jpeg', quality: 84 })
  console.log(s.file.replace(root, ''))
  await context.close()
}
await browser.close()
