// Records every scene of the video with Playwright and the installed Chrome: motion cards from
// scenes/card.html, and the live app driven by scripted clicks, paced by the narration's timing
// (run voice.mjs first). Usage: node video/record.mjs [--only=07-agent] [--base=https://…]
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

import { SCENES } from './script.mjs'

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1]
const BASE = arg('base') ?? 'https://closer.amplify.app'
const ONLY = arg('only')?.split(',')
const DIR = new URL('./', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const BUILD = join(DIR, '.build')
const OUT = join(BUILD, 'video')
const RECEIPT = join(DIR, '..', 'tests', 'fixtures', 'receipt.jpg')
const timing = JSON.parse(readFileSync(join(BUILD, 'timing.json'), 'utf8'))

/** What happens on screen in each app scene. `at(s)` waits until s seconds into the narration. */
const APP = {
  '03-today': async ({ page, at, line, begin }) => {
    await page.goto(`${BASE}/?demo`)
    await page.getByRole('slider').waitFor()
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    begin()
    await at(line(1) - 0.2)
    await look(page, page.getByText(/of the way/).first(), { zoom: 1.35, hold: 3.2 })
    await at(line(1) + 3.9)
    const streak = page.getByText('day streak').first()
    await easeScroll(page, streak, 'center', 900)
    await look(page, streak, { zoom: 1.3, hold: 2.0 })
    await at(line(2) - 0.3)
    await easeScroll(page, page.getByText('At your pace you arrive').first(), 'center', 900)
  },
  '04-log': async ({ page, at, begin }) => {
    await page.goto(`${BASE}/?demo`)
    const box = page.getByRole('textbox', { name: 'What did you spend or earn?' })
    await box.waitFor()
    await box.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    begin()
    await at(0.2)
    await glide(page, box, { steps: 20 })
    await box.click()
    // The pointer rests on the send button, beside the box, never on what is typed.
    const send = await page.getByRole('button', { name: 'Add', exact: true }).first().boundingBox().catch(() => null)
    const b = await box.boundingBox()
    if (send) await page.mouse.move(send.x + send.width * 0.7, send.y + send.height * 0.75, { steps: 8 })
    else if (b) await page.mouse.move(b.x + b.width + 30, b.y + b.height / 2, { steps: 8 })
    await box.pressSequentially('almuerzo 14 y uber 9.50 con la tarjeta', { delay: 30 })
    await box.press('Enter')
    const addAll = page.getByRole('button', { name: /Add all/ })
    await addAll.waitFor({ timeout: 25000 })
    await page.waitForTimeout(300)
    // The two categorized lines stay in frame to the end of the line. They are not added: the
    // later scenes start from the same balances, and nothing is saved until you add it.
    const rows = await addAll.locator('xpath=..').boundingBox()
    if (rows) shot(960, rows.y + rows.height / 2, 1.15, 8)
  },
  '05-receipt': async ({ page, at, begin }) => {
    await page.goto(`${BASE}/?demo`)
    const box = page.getByRole('textbox', { name: 'What did you spend or earn?' })
    await box.waitFor()
    await box.evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    begin()
    await glide(page, page.getByRole('button', { name: 'Log a receipt photo' }), { hold: 1.2 })
    await at(0.15)
    await away(page)
    await page.locator('input[type=file]').first().setInputFiles(RECEIPT)
    await page.getByText(/17[.,]50/).first().waitFor({ timeout: 25000 })
  },
  '06-shortcut': async ({ page, at, begin }) => {
    await page.goto(`${BASE}/?demo`)
    const slider = page.getByRole('slider')
    await slider.waitFor()
    await slider.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    begin()
    await at(0.8)
    const b = await slider.boundingBox()
    if (b) {
      shot(b.x + b.width / 2, b.y + b.height / 2 - 40, 1.2, 4.5)
      await page.mouse.move(b.x + 6, b.y + b.height / 2, { steps: 30 })
      await page.mouse.down()
      await page.mouse.move(b.x + b.width * 0.16, b.y + b.height / 2, { steps: 60 })
      await page.mouse.up()
    }
  },
  '07-agent': async ({ page, at, line, begin }) => {
    await page.goto(`${BASE}/?demo`)
    const open = page.getByRole('button', { name: 'Ask Closer AI' })
    await open.waitFor()
    await glide(page, open)
    await open.click()
    await away(page)
    const input = page.getByRole('textbox', { name: /Tell me what you spent/ })
    await input.waitFor()
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    begin()
    await at(line(1) - 1.4)
    // The chat panel is wider than the app: a light zoom keeps its text whole.
    await look(page, input, { zoom: 1.04, hold: 4 })
    await input.pressSequentially('Move 200 from checking to savings', { delay: 35 })
    await input.press('Enter')
    await away(page)
    const confirm = page.getByRole('button', { name: 'Confirm' }).last()
    await confirm.waitFor({ timeout: 25000 })
    // Centred on the column, so the proposal's text stays in frame; then the pointer goes to Confirm.
    const cb = await confirm.boundingBox()
    if (cb) shot(960, cb.y, 1.04, 2.6)
    await at(line(1) + 5.6)
    if (cb) shot(960, cb.y, 1.04, 1.2) // the camera is on Confirm when it is tapped
    // Tapped at its right end, so the pointer (it points up-left) does not cover the label.
    const at2 = await confirm.boundingBox()
    if (at2) {
      await page.mouse.move(at2.x + at2.width + 60, at2.y + at2.height + 30, { steps: 4 })
      await page.mouse.move(at2.x + at2.width - 5, at2.y + at2.height - 5, { steps: 8 })
      await page.mouse.down()
      await page.mouse.up()
    } else await confirm.click()
    await away(page)
    // Asked right after the tap: Bedrock may take a few seconds, and the answer must be there by
    // the time its numbers are named.
    await page.waitForTimeout(500)
    await input.pressSequentially('Where could I invest?', { delay: 35 })
    await input.press('Enter')
  },
  '08-family': async ({ page, at, line, begin }) => {
    await page.goto(`${BASE}/?demo=family`)
    await page.getByRole('button', { name: 'Ask Closer AI' }).waitFor()
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    begin()
    // The banner names the family, the ring is their shared home; then who spends what, names in frame.
    shot(960, 540, 1, 1.6) // the whole column: the «invented» banner is read whole
    await at(line(0) + 1.7)
    const nav = page.getByRole('navigation', { name: 'Sections' })
    await glide(page, nav.getByRole('button', { name: 'Insights' }), { steps: 14, zoom: 1.05, hold: 0.4 })
    await nav.getByRole('button', { name: 'Insights' }).click()
    await away(page)
    const who = page.getByText('Who spends what').first()
    await who.waitFor()
    const card = await who.evaluate((el) => { const r = el.closest('section,article,div[aria-label]')?.getBoundingClientRect() ?? el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
    shot(960, card.y, 1.05, 2.6) // centred on the app column, so the names stay in frame
  },
  '08-startup': async ({ page, at, line, begin }) => {
    await page.goto(`${BASE}/?demo=startup`)
    await page.getByRole('button', { name: 'Ask Closer AI' }).waitFor()
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    begin()
    shot(960, 540, 1, 1.4) // the whole column: the «invented» banner is read whole
    await at(1.5)
    shot(960, 420, 1.18, 1.8) // then the runway ring and its goal
    // Then what is said: the vital signs (burn, MRR), unit economics (LTV:CAC), then the CFO.
    await at(line(1) - 0.2)
    await easeScroll(page, page.getByText('Vital signs').first(), 'start', 700)
    await at(line(1) + 1.2)
    await easeScroll(page, page.getByText('Unit economics').first(), 'start', 700)
    await at(line(1) + 2.2)
    await easeScroll(page, 0, 'start', 800)
    const ask = page.getByRole('button', { name: 'Ask Closer AI' })
    await glide(page, ask, { steps: 12, zoom: 1.15, hold: 1.0 })
    await ask.click()
    await away(page)
    const input = page.getByRole('textbox', { name: /Tell me what you spent/ })
    await input.pressSequentially('How long is our runway and what should we cut?', { delay: 12 })
    await input.press('Enter')
    await away(page)
    // Hold the whole answer on screen while its result is said.
    const answer = page.getByText(/To reach the/).last()
    await answer.waitFor({ timeout: 25000 })
    const a = await answer.boundingBox()
    if (a) shot(960, 540, 1, 4) // unzoomed: the bubble spans the column, any zoom crops its edges
  },
  '09-wealth': async ({ page, at, scene, begin }) => {
    // Opens on Wealth, so the net worth has finished counting before it is said.
    await page.goto(`${BASE}/?demo&tab=wealth`)
    const tabs = page.getByRole('navigation', { name: 'Sections' })
    await tabs.waitFor()
    await page.getByText('Net worth').first().waitFor()
    await page.waitForTimeout(2400)
    begin()
    {
      const b = await page.getByText('Net worth').first().boundingBox()
      if (b) shot(b.x + 250, b.y + 60, 1.3, 2.2)
    }
    await at(scene.lines[0].end * 0.44)
    await glide(page, tabs.getByRole('button', { name: 'Insights' }), { steps: 16, zoom: 1.15, hold: 0.6 })
    await tabs.getByRole('button', { name: 'Insights' }).click()
    await away(page)
    await at(scene.lines[0].end * 0.44 + 1.0)
    await easeScroll(page, 420, 'start', 900)
  },
  '10-architecture': async ({ page, at, line, begin }) => {
    // The middle of several elements, so a pair (two services, two layers) shares one shot.
    // `fit`: never zoom in so far that this box (the whole diagram) is cut at its sides.
    const lookAll = async (locators, zoom, hold, fit) => {
      const boxes = (await Promise.all(locators.map((l) => l.boundingBox()))).filter(Boolean)
      if (!boxes.length) return
      const x0 = Math.min(...boxes.map((b) => b.x)), x1 = Math.max(...boxes.map((b) => b.x + b.width))
      const y0 = Math.min(...boxes.map((b) => b.y)), y1 = Math.max(...boxes.map((b) => b.y + b.height))
      const f = fit ? await fit.boundingBox() : null
      const z = f ? Math.max(1, Math.min(zoom, 1920 / (f.width + 80))) : zoom
      shot(f ? f.x + f.width / 2 : (x0 + x1) / 2, (y0 + y1) / 2, z, hold)
    }
    const scrollTo = (locator, block) => easeScroll(page, locator, block, 1100)
    await page.goto(`${BASE}/architecture`)
    await page.locator('figure').waitFor()
    await page.waitForTimeout(2400) // the stats count up on load: start once they settle
    begin()
    // The headline stats, read close while the opening line is said.
    await at(0.6)
    const stats = page.locator('section[aria-labelledby="arch-title"] dl').first()
    if (await stats.count()) await lookAll([stats], 1.35, Math.max(1.5, line(1) - 1.4))
    await at(line(1) - 0.3)
    await scrollTo(page.locator('figure'), 'center')
    const node = (name) => page.locator('figure svg text', { hasText: name }).first()
    // Hosting, sign-in and Postgres share one shot, so each is in frame as it is named.
    // The camera drifts from hosting and sign-in to Postgres as they are named.
    await at(line(1) + 0.4)
    const fig = page.locator('figure svg').first()
    await lookAll([node('Amplify Hosting'), node('Amplify Auth')], 1.3, 2.8, fig)
    await at(line(1) + 3.4)
    await lookAll([node('Amplify Auth'), node('Amplify Data')], 1.3, 3.4, fig)
    await at(line(2) + 0.2)
    await lookAll([node('Nova Lite'), node('Titan v2')], 1.3, 2.2, fig)
    // Then the why of each Bedrock model, in words, held long enough to read.
    await at(line(2) + 3.0)
    await scrollTo(page.locator('#services-title'), 'start')
    const service = (name) => page.locator('#services-title ~ ul li', { hasText: name }).first()
    await lookAll([page.locator('#services-title'), service('Nova Lite'), service('Titan Text Embeddings')], 1.1, 5.6)
    await at(line(3) - 0.1)
    await scrollTo(page.locator('#layers-title'), 'start')
    const layer = (name) => page.locator('#layers-title ~ ol li', { has: page.locator('h3', { hasText: name }) }).first()
    await lookAll([page.locator('#layers-title'), layer('Ports')], 1.1, 2.2)
    await page.waitForTimeout(2300)
    await lookAll([page.locator('#layers-title'), layer('Adapters')], 1.1, 2.6)
  },
}

/** Move the mouse to the middle of an element in a smooth, human-looking arc of small steps. */
async function glide(page, locator, { steps = 40, zoom = 1.45, hold = 2.6 } = {}) {
  const b = await locator.boundingBox()
  if (!b) return
  const x = b.x + b.width / 2
  const y = b.y + b.height / 2
  shot(x, y, zoom, hold)
  await page.mouse.move(x, y, { steps })
}

/** Camera moves and clicks, in wall-clock ms; compose.mjs turns them into zooms and sounds. */
let CAMERA = []
let CLICKS = []
const shot = (x, y, zoom = 1.45, hold = 2.6) => CAMERA.push({ ms: Date.now(), x, y, zoom, hold })

/** A visible cursor and a ripple on every click: headless Chrome draws no pointer. The app is
 *  zoomed, so positions and sizes are divided by the zoom. */
function cursorScript() {
  const ZOOM = 1.6
  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.style.zoom = String(ZOOM)
    const px = (n) => `${n / ZOOM}px`
    const style = document.createElement('style')
    style.textContent = `#__cur{position:fixed;left:0;top:0;width:${px(34)};height:${px(34)};margin:${px(-4)} 0 0 ${px(-6)};pointer-events:none;z-index:2147483647;opacity:0;transition:transform 40ms linear,opacity .3s;filter:drop-shadow(0 ${px(4)} ${px(10)} rgba(0,0,0,.55))}
#__cur.on{opacity:1}.__rip{position:fixed;width:${px(70)};height:${px(70)};margin:${px(-35)} 0 0 ${px(-35)};border-radius:50%;border:${px(4)} solid #34d399;background:rgba(52,211,153,.18);pointer-events:none;z-index:2147483646;animation:__rip .6s ease-out forwards}
@keyframes __rip{from{transform:scale(.2);opacity:1}to{transform:scale(1.25);opacity:0}}`
    document.head.appendChild(style)
    const cur = document.createElement('div')
    cur.id = '__cur'
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path d="M4 2l15 11.5-6.6 1.1 3.9 7.2-3 1.6-3.9-7.3L4 21z" fill="#fff" stroke="#0b1210" stroke-width="1.4" stroke-linejoin="round"/></svg>'
    document.body.appendChild(cur)
    document.addEventListener('mousemove', (e) => {
      cur.classList.add('on')
      cur.style.transform = `translate(${e.clientX / ZOOM}px, ${e.clientY / ZOOM}px)`
    }, true)
    document.addEventListener('mousedown', (e) => {
      window.__click?.()
      const r = document.createElement('div')
      r.className = '__rip'
      r.style.left = `${e.clientX / ZOOM}px`
      r.style.top = `${e.clientY / ZOOM}px`
      document.body.appendChild(r)
      setTimeout(() => r.remove(), 700)
    }, true)
  })
}

/** The camera looks at an element the narration names, with the pointer out of the way. */
async function look(page, locator, { zoom = 1.3, hold = 2.6 } = {}) {
  const b = await locator.boundingBox()
  if (b) shot(b.x + b.width / 2, b.y + b.height / 2, zoom, hold)
  await away(page)
}

/** The pointer leaves the app column (it is cropped out), so it never sits on an answer. */
async function away(page) {
  await page.mouse.move(1560, 980, { steps: 10 })
}

/** Wait until a smooth scroll has stopped, so what is measured next is where it will stay. */
async function settle(page) {
  let last = -1
  for (let i = 0; i < 40; i++) {
    const y = await page.evaluate(() => window.scrollY)
    if (y === last) return
    last = y
    await page.waitForTimeout(60)
  }
}

/** A slow, eased scroll to an element or a y: the page's CSS smooth scroll whips past the text in
 *  a fifth of a second, so each frame jumps instantly to its eased position. 'start' leaves the
 *  element 110 px below the top, so its heading stays in frame under any zoom. */
async function easeScroll(page, target, block = 'start', ms = 1000) {
  const go = async (el, [y, block, ms]) => {
    const from = window.scrollY
    let to = y
    if (el) {
      const r = el.getBoundingClientRect()
      to = from + r.top - (block === 'center' ? (window.innerHeight - r.height) / 2 : 110 / 1.6)
    }
    to = Math.max(0, Math.min(to, document.documentElement.scrollHeight - window.innerHeight))
    const t0 = performance.now()
    await new Promise((done) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms)
        window.scrollTo({ top: from + (to - from) * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), behavior: 'instant' })
        if (k < 1) requestAnimationFrame(step)
        else done()
      }
      requestAnimationFrame(step)
    })
  }
  if (typeof target === 'number') await page.evaluate(([y, , m]) => (async () => {
    const from = window.scrollY
    const to = Math.max(0, Math.min(y, document.documentElement.scrollHeight - window.innerHeight))
    const t0 = performance.now()
    await new Promise((done) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / m)
        window.scrollTo({ top: from + (to - from) * (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), behavior: 'instant' })
        if (k < 1) requestAnimationFrame(step)
        else done()
      }
      requestAnimationFrame(step)
    })
  })(), [target, block, ms])
  else await target.evaluate(go, [0, block, ms])
  await settle(page)
}

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
// Warm-up: the first recorded page of a fresh browser sometimes comes out black, so load the app
// once, unrecorded, before the first scene.
{
  const warm = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await warm.newPage()
  await page.goto(`${BASE}/?demo`).catch(() => {})
  await page.waitForTimeout(2000)
  await warm.close()
}
for (const scene of SCENES) {
  if (ONLY && !ONLY.includes(scene.id)) continue
  const t = timing[scene.id]
  const isCard = scene.kind === 'card'
  // Everything renders at 1920×1080 (Playwright records CSS pixels, so a 2× device scale would only
  // fill a corner). The app is zoomed so its mobile-first UI fills the frame.
  const viewport = { width: 1920, height: 1080 }
  const tmp = join(OUT, `tmp-${scene.id}`)
  rmSync(tmp, { recursive: true, force: true })
  const context = await browser.newContext({
    viewport,
    locale: 'en-US',
    colorScheme: 'dark',
    recordVideo: { dir: tmp, size: { width: 1920, height: 1080 } },
  })
  if (!isCard) {
    await context.addInitScript(cursorScript)
    await context.exposeBinding('__click', () => CLICKS.push(Date.now()))
  }
  CAMERA = []
  CLICKS = []
  context.setDefaultTimeout(30000)
  const page = await context.newPage()
  const born = Date.now()
  let start = 0
  const at = async (s) => {
    const ms = start + s * 1000 - Date.now()
    if (ms > 0) await page.waitForTimeout(ms)
  }
  const line = (i) => t.lines[Math.min(i, t.lines.length - 1)].start
  try {
    if (isCard) {
      const url = `${pathToFileURL(join(DIR, 'scenes', 'card.html')).href}?s=${scene.id}&t=${t.lines.map((l) => l.start.toFixed(2)).join(',')}&e=${t.lines.map((l) => l.end.toFixed(2)).join(',')}`
      await page.goto(url)
      await page.waitForTimeout(300)
      start = Date.now()
      await page.evaluate(() => window.__start())
    } else {
      // The clock starts when the scene calls begin(), once its first element is on screen.
      start = Date.now()
      await APP[scene.id]({ page, at, line, scene: t, begin: () => (start = Date.now()) })
    }
  } catch (error) {
    console.error(`${scene.id}: ${error.message.split('\n')[0]}`)
  }
  await at(t.duration + 0.4)
  const offset = (start - born) / 1000
  const video = page.video()
  await context.close()
  const path = await video.path()
  renameSync(path, join(OUT, `${scene.id}.webm`))
  rmSync(tmp, { recursive: true, force: true })
  const rel = (ms) => Math.round((ms - start) / 10) / 100
  const camera = CAMERA.map(({ ms, ...c }) => ({ t: rel(ms), ...c })).filter((c) => c.t >= 0)
  const clicks = CLICKS.map(rel).filter((c) => c >= 0)
  writeFileSync(join(OUT, `${scene.id}.json`), JSON.stringify({ offset, camera, clicks }))
  console.log(`${scene.id.padEnd(18)} recorded (starts at ${offset.toFixed(1)} s)`)
}
// The backdrop for app scenes: the card background with a frame where the app column sits.
if (!ONLY || ONLY.includes('appbg')) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await context.newPage()
  await page.goto(`${pathToFileURL(join(DIR, 'scenes', 'card.html')).href}?s=appbg&t=0&e=1`)
  await page.evaluate(() => window.__start())
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(BUILD, 'appbg.png') })
  await context.close()
  console.log('appbg             video/.build/appbg.png')
}

// The backdrop for full-width app scenes: the page sits in a lit frame above a caption band.
if (!ONLY || ONLY.includes('fullbg')) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await context.newPage()
  await page.goto(`${pathToFileURL(join(DIR, 'scenes', 'card.html')).href}?s=fullbg&t=0&e=1`)
  await page.evaluate(() => window.__start())
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(BUILD, 'fullbg.png') })
  await context.close()
  console.log('fullbg            video/.build/fullbg.png')
}

// The thumbnail: the thumb card once its animations settle, scaled to YouTube's 1280×720.
if (!ONLY || ONLY.includes('thumbnail')) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await context.newPage()
  await page.goto(`${pathToFileURL(join(DIR, 'scenes', 'card.html')).href}?s=thumb&t=0&e=1`)
  await page.evaluate(() => window.__start())
  await page.waitForTimeout(3500)
  const full = join(BUILD, 'thumbnail-1080.png')
  await page.screenshot({ path: full })
  await context.close()
  mkdirSync(join(DIR, 'out'), { recursive: true })
  execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', full, '-vf', 'scale=1280:720:flags=lanczos', join(DIR, 'out', 'thumbnail.png')])
  console.log('thumbnail         video/out/thumbnail.png')
}
await browser.close()
