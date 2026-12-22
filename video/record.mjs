// Records every scene of the video with Playwright and the installed Chrome: motion cards from
// scenes/card.html, and the live app driven by scripted clicks, paced by the narration's timing
// (run voice.mjs first). Usage: node video/record.mjs [--only=07-agent] [--base=https://…]
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

import { CALLOUT, SCENES } from './script.mjs'
import { ownerHeaders } from '../scripts/owner-key.mjs'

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
    await begin()
    await at(line(1) - 0.2)
    await look(page, page.getByText(/of the way/).first(), { zoom: 1.35, hold: 3.2 })
    await at(line(1) + 3.9)
    const streak = page.getByText('day streak').first()
    await easeScroll(page, streak, 'center', 1400)
    await look(page, streak, { zoom: 1.3, hold: 2.0 })
    await at(line(2) - 0.3)
    await easeScroll(page, page.getByText('At your pace you arrive').first(), 'center', 900)
  },
  '04-log': async ({ page, at, line, begin, start0 }) => {
    await page.goto(`${BASE}/?demo`)
    const box = page.getByRole('textbox', { name: 'What did you spend or earn?' })
    await box.waitFor()
    await box.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    await begin()
    await at(0.2)
    await glide(page, box, { steps: 20 })
    await box.click()
    await away(page) // the pointer never sits on what is typed
    await box.pressSequentially('almuerzo 14 y uber 9.50 con la tarjeta', { delay: 30 })
    await box.press('Enter')
    const addAll = page.getByRole('button', { name: /Add all/ })
    await addAll.waitFor({ timeout: 25000 })
    await page.waitForTimeout(300)
    // The two categorized lines stay in frame while they are described; then they are added, and
    // the box says what that did to today (each scene is a fresh demo, so later ones are unchanged).
    const rows = await addAll.locator('xpath=..').boundingBox()
    if (rows) shot(960, rows.y + rows.height / 2, 1.4, Math.max(1, line(2) - 0.9 - (Date.now() - start0()) / 1000), rows)
    await at(line(2) - 0.7)
    await glide(page, addAll, { steps: 14, zoom: 1.4, hold: 0.8 })
    await addAll.click()
    await away(page)
    const moved = page.getByRole('status').filter({ hasText: /Now/ }).first()
    await moved.waitFor({ timeout: 10000 })
    const words = [await moved.locator('span').first().boundingBox(), await moved.locator('span').last().boundingBox()].filter(Boolean)
    const mb = await moved.boundingBox()
    if (mb && words.length) frame({ x: mb.x, y: mb.y, width: Math.max(...words.map((w) => w.x + w.width)) - mb.x + 16, height: mb.height }, 1.4, 4)
    await spot(page, moved, 3.5)
  },
  '05-receipt': async ({ page, at, begin }) => {
    await page.goto(`${BASE}/?demo`)
    await carryOn(page)
    const box = page.getByRole('textbox', { name: 'What did you spend or earn?' })
    await box.waitFor()
    await box.evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    await begin()
    const camera = page.getByRole('button', { name: 'Log a receipt photo' })
    await glide(page, camera, { steps: 16, hold: 1.4 })
    await at(0.5)
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), camera.click()])
    await chooser.setFiles(RECEIPT)
    await away(page)
    await page.getByText(/17[.,]50/).first().waitFor({ timeout: 25000 })
  },
  '06-shortcut': async ({ page, at, begin }) => {
    await page.goto(`${BASE}/?demo`)
    await carryOn(page)
    const slider = page.getByRole('slider')
    await slider.waitFor()
    await slider.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    await begin()
    await at(0.8)
    const b = await slider.boundingBox()
    if (b) {
      shot(b.x + b.width / 2, b.y + b.height / 2 - 40, 1, 1.5)
      await page.mouse.move(b.x + b.width * 0.16, b.y + b.height / 2, { steps: 30 })
      await page.mouse.down()
      await page.mouse.up()
      await away(page)
      const sooner = page.getByText(/days earlier/).first()
      await sooner.waitFor({ timeout: 5000 }).catch(() => {})
      frame(await boxUp(page, sooner, 30), 1.4, 3.5)
      await spot(page, sooner, 3)
    }
  },
  '07-agent': async ({ page, at, line, begin }) => {
    await page.goto(`${BASE}/?demo`)
    await carryOn(page)
    const open = page.getByRole('button', { name: 'Ask Closer AI' })
    await open.waitFor()
    await glide(page, open)
    await open.click()
    await away(page)
    const input = page.getByRole('textbox', { name: /Tell me what you spent/ })
    await input.waitFor()
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    await begin()
    await at(line(1) - 1.4)
    // The chat panel is wider than the app: a light zoom keeps its text whole.
    await look(page, input, { zoom: 1.04, hold: 4 })
    await input.pressSequentially('Move 200 from checking to savings', { delay: 35 })
    await input.press('Enter')
    await away(page)
    const confirm = page.getByRole('button', { name: 'Confirm' }).last()
    await confirm.waitFor({ timeout: 25000 })
    // Centred on the column, so the proposal's text stays in frame; then the pointer goes to Confirm.
    const card = await boxUp(page, confirm, 150) // the proposal: what moves, how much, Confirm
    frame(card, 1.35, 2.6)
    await at(line(1) + 5.6)
    frame(card, 1.35, 1.6) // the camera is on Confirm when it is tapped
    // Tapped at its right end, so the pointer (it points up-left) does not cover the label.
    const at2 = await confirm.boundingBox()
    if (at2) {
      await page.mouse.move(at2.x + at2.width + 60, at2.y + at2.height + 30, { steps: 4 })
      await page.mouse.move(at2.x + at2.width * 0.88, at2.y + at2.height * 0.6, { steps: 8 })
      await page.mouse.down()
      await page.mouse.up()
    } else await confirm.click()
    await away(page)
    // Asked right after the tap: Bedrock may take a few seconds, and the answer must be there by
    // the time its numbers are named.
    await page.waitForTimeout(500)
    await input.pressSequentially('Where could I invest?', { delay: 35 })
    await input.press('Enter')
    // The answer's closing disclaimer is lit as it is described (a paragraph spans the column, so
    // the magnifier would cut its lines: zoom 1 shows none).
    const advice = page.getByText(/financial advice/i).last()
    await advice.waitFor({ timeout: 25000 }).catch(() => {})
    const ab = (await advice.count()) ? await advice.boundingBox() : null
    if (ab) {
      shot(960, ab.y - 120, 1, 3)
      await at(line(3) + 4.6)
      shot(960, ab.y + ab.height / 2, 1, 3)
      await spot(page, advice, 2.8)
    }
  },
  '08-family': async ({ page, at, line, begin }) => {
    await page.goto(`${BASE}/?demo=family`)
    await page.getByRole('button', { name: 'Ask Closer AI' }).waitFor()
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    await begin()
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
    shot(960, card.y, 1.3, 2.6)
    await spot(page, who, 2.4, 'section,article,div[aria-label]')
  },
  '08-startup': async ({ page, at, line, begin }) => {
    await page.goto(`${BASE}/?demo=startup`)
    await page.getByRole('button', { name: 'Ask Closer AI' }).waitFor()
    await page.waitForTimeout(2400) // the rings count up on load: start once they settle
    await begin()
    shot(960, 540, 1, 1.4) // the whole column: the «invented» banner is read whole
    await at(1.5)
    shot(960, 420, 1, 1.8) // then the runway ring and its goal, whole
    // Then what is said: the vital signs (burn, MRR), unit economics (LTV:CAC), then the CFO.
    await at(line(1) - 0.6)
    await easeScroll(page, page.getByText('Vital signs').first(), 'start', 600)
    // Measured on the narration (Transcribe): «Net burn» 0.0–0.9 s into the line, «MRR» 1.0–1.6,
    // «LTV to CAC» 2.1–3.6. Each figure stays lit until its word is said, then the next one.
    const burn = page.getByText('Net burn', { exact: true }).first()
    await at(line(1) - 0.05)
    frame(await boxUp(page, burn, 90), 1.4, 0.9)
    await spot(page, burn, 0.9, 'div')
    await at(line(1) + 0.9)
    const mrr = page.getByText('MRR', { exact: true }).first()
    frame(await boxUp(page, mrr, 90), 1.4, 0.9)
    await spot(page, mrr, 0.9, 'div')
    await at(line(1) + 1.75)
    await easeScroll(page, page.getByText('Unit economics').first(), 'start', 400)
    const ltv = page.getByText('LTV:CAC', { exact: true }).first()
    frame(await boxUp(page, ltv, 90), 1.4, 1.6)
    await spot(page, ltv, 1.6, 'div')
    await at(line(1) + 3.8)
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
    // The payroll cut and its result, lit as they are said (no magnifier on a paragraph).
    const cut = page.getByText(/18 months/).last()
    const c = (await cut.count()) ? await cut.boundingBox() : null
    if (c) {
      await at(line(2) - 0.6)
      shot(960, c.y + c.height / 2, 1, 3)
      await spot(page, cut, 2.6)
    }
  },
  '09-wealth': async ({ page, at, scene, begin }) => {
    // Opens on Wealth, so the net worth has finished counting before it is said.
    await page.goto(`${BASE}/?demo`)
    await carryOn(page)
    const tabs = page.getByRole('navigation', { name: 'Sections' })
    await tabs.getByRole('button', { name: 'Wealth' }).click()
    await away(page)
    await page.getByText('Net worth').first().waitFor()
    await page.waitForTimeout(2400)
    await begin()
    {
      frame(await boxUp(page, page.getByText('Net worth').first(), 120), 1.3, 2.2)
    }
    await at(scene.lines[0].end * 0.44)
    {
      const ib = await tabs.getByRole('button', { name: 'Insights' }).boundingBox()
      if (ib) {
        shot(ib.x + ib.width / 2, ib.y, 1, 0.8)
        await page.mouse.move(ib.x + ib.width * 0.3, ib.y + ib.height * 0.3, { steps: 16 })
      }
    }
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
      const z = f ? Math.max(1, Math.min(zoom, 1920 / (f.width + 80), 1080 / (f.height + 80))) : zoom
      shot(f ? f.x + f.width / 2 : (x0 + x1) / 2, (y0 + y1) / 2, z, hold)
    }
    const scrollTo = (locator, block) => easeScroll(page, locator, block, 1500)
    await page.goto(`${BASE}/architecture`)
    await page.locator('figure').waitFor()
    await page.waitForTimeout(2400) // the stats count up on load: start once they settle
    await begin()
    // The headline stats, read close while the opening line is said.
    await at(0.6)
    const stats = page.locator('section[aria-labelledby="arch-title"] dl').first()
    if (await stats.count()) {
      await lookAll([stats], 1.35, Math.max(1.5, line(1) - 1.4), page.locator('section[aria-labelledby="arch-title"]').first())
      await spot(page, stats, Math.max(1.5, line(1) - 1.4))
    }
    await at(line(1) - 0.3)
    await scrollTo(page.locator('figure'), 'center')
    const node = (name) => page.locator('figure svg text', { hasText: name }).first()
    // Hosting, sign-in and Postgres share one shot, so each is in frame as it is named.
    // The camera drifts from hosting and sign-in to Postgres as they are named.
    await at(line(1) + 0.4)
    const fig = page.locator('figure svg').first()
    // Each box lights up as it is named; the camera keeps the whole figure, title included.
    const figure = page.locator('figure').first()
    // «hosting» 2.1 s into the line, «Postgres» 2.8, «sign-in» 3.7, «row-level security» 4.7.
    await lookAll([node('Amplify Hosting'), node('Amplify Auth')], 1, 2.8, figure)
    await at(line(1) + 1.9)
    await spot(page, node('Amplify Hosting'), 0.9)
    await at(line(1) + 2.7)
    await spot(page, node('Amplify Data'), 1.0)
    await at(line(1) + 3.4)
    await lookAll([node('Amplify Auth'), node('Amplify Data')], 1, 3.4, figure)
    await at(line(1) + 3.6)
    await spot(page, node('Amplify Auth'), 1.0)
    await at(line(1) + 4.6)
    await spot(page, node('Amplify Data'), 2.2) // row-level security lives in the database
    await at(line(2) + 0.9)
    await lookAll([node('Nova Lite'), node('Titan v2')], 1, 6, figure)
    await spot(page, node('Nova Lite'), 3.2)
    await at(line(2) + 4.3)
    await spot(page, node('Titan v2'), 2.6)
    // Then the why of each Bedrock model, in words, held long enough to read.
    await at(line(2) + 7.0)
    await easeScroll(page, page.locator('#services-title'), 'start', 1900)
    const service = (name) => page.locator('#services-title ~ ul li', { hasText: name }).first()
    await lookAll([page.locator('#services-title'), service('Nova Lite'), service('Titan Text Embeddings')], 1, 3)
    await spot(page, service('Nova Lite'), 1.4)
    await page.waitForTimeout(1400)
    await spot(page, service('Titan Text Embeddings'), 1.4)
    await at(line(3) - 0.1)
    await scrollTo(page.locator('#layers-title'), 'start')
    const layer = (name) => page.locator('#layers-title ~ ol li', { has: page.locator('h3', { hasText: name }) }).first()
    await lookAll([page.locator('#layers-title'), layer('Ports')], 1, 2.2)
    await spot(page, layer('Ports'), 2.2)
    await page.waitForTimeout(2300)
    await lookAll([page.locator('#layers-title'), layer('Adapters')], 1, 2.6)
    await spot(page, layer('Adapters'), 2.4)
  },
}

/** Logs 04's two expenses before a later Alex scene starts (off camera, the same words and the
 *  same live parse), so its balances continue from 04 instead of resetting: the demo lives in
 *  memory, one page at a time. */
async function carryOn(page) {
  const box = page.getByRole('textbox', { name: 'What did you spend or earn?' })
  await box.waitFor()
  await box.fill('almuerzo 14 y uber 9.50 con la tarjeta')
  await box.press('Enter')
  const addAll = page.getByRole('button', { name: /Add all/ })
  await addAll.waitFor({ timeout: 25000 })
  await addAll.click()
  await page.getByRole('status').filter({ hasText: /Now/ }).first().waitFor({ timeout: 10000 })
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
}

/** Move the mouse to the middle of an element in a smooth, human-looking arc of small steps. */
async function glide(page, locator, { steps = 40, zoom = 1.45, hold = 2.6 } = {}) {
  const b = await locator.boundingBox()
  if (!b) return
  const x = b.x + b.width / 2
  const y = b.y + b.height / 2
  shot(x, y, zoom, hold, b)
  await page.mouse.move(x, y, { steps })
}

/** Camera moves and clicks, in wall-clock ms; compose.mjs turns them into zooms and sounds. */
let CAMERA = []
let CLICKS = []
let SPOTS = []

/** Lights up what the narration names for `hold` seconds: a glowing outline on an element, or
 *  the box of a diagram node (an SVG text lights its group's rect). */
async function spot(page, locator, hold = 2, up = null) {
  SPOTS.push(Date.now())
  await locator.evaluate((el0, [ms, up]) => {
    const el = (up && el0.closest(up)) || el0
    const rect = el instanceof SVGElement ? el.closest('g')?.querySelector('rect') : null
    if (rect) {
      const was = rect.getAttribute('style') ?? ''
      rect.style.stroke = '#34d399'
      rect.style.strokeWidth = '4'
      rect.style.filter = 'drop-shadow(0 0 10px rgba(52,211,153,.9))'
      rect.style.transition = 'all .25s'
      setTimeout(() => rect.setAttribute('style', was), ms)
      return
    }
    el.classList.add('__spot')
    setTimeout(() => el.classList.remove('__spot'), ms)
  }, [hold * 1000, up], { timeout: 3000 }).catch(() => {})
}
const shot = (x, y, zoom = 1.45, hold = 2.6, box = null) => CAMERA.push({ ms: Date.now(), x, y, zoom, hold, ...(box ? { w: Math.round(box.width), h: Math.round(box.height) } : {}) })
/** A shot framing a box: its centre, and its size for the magnifier. */
const frame = (b, zoom = 1.4, hold = 2.6) => b && shot(b.x + b.width / 2, b.y + b.height / 2, zoom, hold, b)

/** The box of the nearest ancestor (or the element itself) at least `minH` px tall: a figure's tile
 *  or card, found from its text. */
async function boxUp(page, locator, minH = 60) {
  if (!(await locator.count())) return null
  await locator.first().evaluate((el, h) => {
    let e = el
    while (e.parentElement && e.getBoundingClientRect().height * 1.6 < h) e = e.parentElement
    e.setAttribute('data-vbox', '1')
  }, minH)
  const box = await page.locator('[data-vbox]').first().boundingBox()
  await page.locator('[data-vbox]').first().evaluate((e) => e.removeAttribute('data-vbox'))
  return box
}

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
@keyframes __rip{from{transform:scale(.2);opacity:1}to{transform:scale(1.25);opacity:0}}
.__spot{outline:${px(4)} solid #34d399!important;outline-offset:${px(6)};box-shadow:0 0 ${px(30)} rgba(52,211,153,.55)!important;transition:outline-color .25s,box-shadow .25s}`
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
  if (b) shot(b.x + b.width / 2, b.y + b.height / 2, zoom, hold, b)
  await away(page)
}

/**
 * Chrome's recording starts a variable moment after the page opens (sometimes with a second or two
 * of grey), so a card's clock cannot be mapped onto the video by wall time alone. Before a card
 * starts, a strip in the bottom-right corner shows the milliseconds since `born` in binary (two
 * marker blocks, then 16 bits, each block 24 px), repainted every frame; it is removed as the card
 * starts. readStamp() reads the last frame that shows it, which pins video time to wall time.
 */
function stampStrip(born, unit = 24) {
  const strip = document.createElement('div')
  strip.id = '__stamp'
  strip.style.cssText = 'position:fixed;right:0;bottom:0;display:flex;z-index:2147483647'
  const cells = Array.from({ length: 18 }, () => {
    const c = document.createElement('i')
    c.style.cssText = `display:block;width:${unit}px;height:${unit}px`
    strip.append(c)
    return c
  })
  document.body.append(strip)
  const paint = () => {
    if (!strip.isConnected) return
    const ms = Math.min(65535, Date.now() - born)
    cells.forEach((c, i) => (c.style.background = (i === 0 ? 1 : i === 1 ? 0 : (ms >> (17 - i)) & 1) ? '#fff' : '#000'))
    requestAnimationFrame(paint)
  }
  paint()
}

function readStamp(file) {
  const run = spawnSync(ffmpeg, ['-hide_banner', '-i', file, '-t', '15', '-vf', 'crop=432:24:1488:1056,scale=18:1:flags=area,showinfo', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 26 })
  const pts = [...run.stderr.toString().matchAll(/pts_time:\s*([\d.]+)/g)].map((m) => Number(m[1]))
  const raw = run.stdout
  let found = null
  for (let k = 0; k < pts.length && (k + 1) * 18 <= raw.length; k++) {
    const bits = [...raw.subarray(k * 18, k * 18 + 18)].map((v) => (v > 128 ? 1 : 0))
    if (bits[0] !== 1 || bits[1] !== 0) continue
    found = { pts: pts[k], ms: bits.slice(2).reduce((n, b) => n * 2 + b, 0) }
  }
  return found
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
  if (scene.kind === 'camera' || (ONLY && !ONLY.includes(scene.id))) continue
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
  const born = Date.now()
  if (!isCard) {
    await context.addInitScript(cursorScript)
    // The time stamp (see stampStrip) until the scene's clock starts; 15 CSS px is 24 px at zoom 1.6.
    await context.addInitScript({ content: `document.addEventListener('DOMContentLoaded', () => (${stampStrip.toString()})(${born}, 15))` })
    await context.exposeBinding('__click', () => CLICKS.push(Date.now()))
  }
  CAMERA = []
  CLICKS = []
  SPOTS = []
  context.setDefaultTimeout(30000)
  // The owner's key on the app's own AI calls only, so recording never spends the visitors' caps.
  const owner = ownerHeaders(BASE)
  if (owner['x-closer-owner']) await context.route(`${BASE}/api/ai/**`, (route) => route.continue({ headers: { ...route.request().headers(), ...owner } }))
  const page = await context.newPage()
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
      // The clock starts once the card has painted: a fresh page can take a second or two to show
      // in the recording, and the first beat is on screen from the clock's first frame.
      await page.evaluate(() => document.fonts.ready)
      await page.evaluate(stampStrip, born)
      await page.waitForTimeout(1500)
      // The strip goes and the card starts in one task, so `start` is that frame's moment.
      start = await page.evaluate(() => {
        document.getElementById('__stamp')?.remove()
        window.__start()
        return Date.now()
      })
    } else {
      // The clock starts when the scene calls begin(), once its first element is on screen.
      start = Date.now()
      // begin() takes the stamp off in the same task, so `start` is that frame's moment.
      const begin = async () => {
        start = await page.evaluate(() => {
          document.getElementById('__stamp')?.remove()
          return Date.now()
        })
      }
      await APP[scene.id]({ page, at, line, scene: t, begin, start0: () => start })
    }
  } catch (error) {
    console.error(`${scene.id}: ${error.message.split('\n')[0]}`)
  }
  await at(t.duration + 0.4)
  let offset = (start - born) / 1000
  const video = page.video()
  await context.close()
  const path = await video.path()
  renameSync(path, join(OUT, `${scene.id}.webm`))
  {
    const sync = readStamp(join(OUT, `${scene.id}.webm`))
    if (sync) offset = sync.pts + (start - born - sync.ms) / 1000
    else console.error(`${scene.id}: no time stamp found in the recording, offset from the clock`)
  }
  rmSync(tmp, { recursive: true, force: true })
  const rel = (ms) => Math.round((ms - start) / 10) / 100
  const camera = CAMERA.map(({ ms, ...c }) => ({ t: rel(ms), ...c })).filter((c) => c.t >= 0)
  const clicks = CLICKS.map(rel).filter((c) => c >= 0)
  const spots = SPOTS.map(rel).filter((c) => c >= 0)
  writeFileSync(join(OUT, `${scene.id}.json`), JSON.stringify({ offset, camera, clicks, spots }))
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

// The magnifier beside the app column: a rounded mask for the picture and a lit frame around it.
if (!ONLY || ONLY.includes('callout')) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await context.newPage()
  const { width: w, height: h, pad } = CALLOUT
  await page.setContent(`<body style="margin:0;background:transparent"><div id="m" style="width:${w}px;height:${h}px;border-radius:30px;background:#fff"></div>
    <div id="f" style="padding:${pad}px;width:${w}px;height:${h}px;box-sizing:content-box"><div style="width:${w}px;height:${h}px;border-radius:30px;box-sizing:border-box;border:3px solid rgba(52,211,153,.75);box-shadow:0 0 50px rgba(16,185,129,.45),0 30px 80px rgba(0,0,0,.55)"></div></div></body>`)
  await page.locator('#m').screenshot({ path: join(BUILD, 'callout-mask.png'), omitBackground: true })
  await page.locator('#f').screenshot({ path: join(BUILD, 'callout-frame.png'), omitBackground: true })
  await context.close()
  console.log('callout           video/.build/callout-*.png')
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
