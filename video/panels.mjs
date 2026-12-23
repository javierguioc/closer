// The panels beside the app column: what is being said, in one picture, where there is nothing to
// magnify. Every figure is one the app shows in that same scene. Each panel is drawn frame by frame
// (its items slide in at their own second) with a clear background; compose.mjs lays it over.
// Usage: node video/panels.mjs   →   video/.build/panels/<scene>-<n>/*.png
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { CALLOUT } from './script.mjs'

const OUT = new URL('./.build/panels/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
// it(seconds, html): an item that enters that long after its panel does.
const it = (s, html, cls = '') => `<div class="it ${cls}" style="--d:${s}s">${html}</div>`
const row = (s, a, b, cls = '') => it(s, `<span>${a}</span><b>${b}</b>`, `row ${cls}`)
const step = (s, n, a, b) => it(s, `<i>${n}</i><div><b>${a}</b><span>${b}</span></div>`, 'step')
const bar = (s, name, value, pct, colour) => it(s, `<div class="row"><span>${name}</span><b>${value}</b></div><div class="track"><u style="--w:${pct}%;background:${colour};--d:${s}s"></u></div>`)

/** By scene: from and to (seconds in the scene), and what the panel says. */
export const PANELS = {
  '03-today': [
    { from: 0.1, to: 2.35, html: `<h3>Alex · down payment</h3>${row(0.15, 'saved', '$19k', 'big')}${row(0.45, 'to go', '$41k', 'big')}` },
    { from: 7.1, to: 8.8, html: `<h3>Daily streak</h3>${it(0.05, '🔥 18 days', 'huge')}${it(0.35, 'best so far: 41', 'sub')}` },
    { from: 8.95, to: 12.2, html: `<h3>At this pace</h3>${it(0.02, 'June 2028', 'huge')}${it(0.25, '90% range: Mar 2028 – Dec 2028', 'sub')}` },
  ],
  '04-log': [
    { from: 3.7, to: 8.05, html: `<h3>One line in, two expenses out</h3>${it(0.05, '«almuerzo 14 y uber 9.50 con la tarjeta»', 'quote')}${row(1.7, '🍽️ Food · Lunch', '−$14')}${row(2.1, '🚕 Transport · Uber ride', '−$9.50')}` },
    { from: 8.2, to: 11.8, html: `<h3>Today, after $23.50 spent</h3>${row(0.1, 'closer today', '$125.57 → $102.07')}${row(0.7, 'left to spend', '$85.57 → $62.07')}` },
  ],
  '06-shortcut': [
    { from: 0.1, to: 2.75, html: `<h3>The shortcut simulator</h3>${it(0.1, 'What if Alex spent', 'huge small')}${it(1.25, '$18 less a day?', 'huge small green')}` },
    { from: 2.9, to: 6.5, html: `<h3>$18 less a day</h3>${it(0.05, '111 days earlier', 'huge small')}${row(0.5, 'was', 'July 2028')}${row(0.9, 'now', 'March 2028', 'big mid')}` },
  ],
  '07-agent': [
    { from: 0.1, to: 3.65, html: `<h3>It reads your own numbers</h3>${row(0.5, 'of the way', '31.0%')}${row(1.0, 'left to spend today', '$62.07')}${row(1.5, 'net worth', '$23,228')}` },
    { from: 3.85, to: 10.2, html: `<h3>Nothing moves until you tap</h3>${step(0.1, 1, 'You ask', '«Move 200 from checking to savings»')}${step(2.6, 2, 'It proposes', 'checking → savings · $200')}${step(3.7, 3, 'You confirm', 'then, and only then, it moves')}` },
    { from: 10.4, to: 13.6, html: `<h3>Compounding · the rule of 72</h3>${it(0.05, `<svg viewBox="0 0 640 230"><path class="area" d="M0 212 C240 200 440 150 640 14 L640 230 L0 230Z"/><path class="line" pathLength="1" d="M0 212 C240 200 440 150 640 14"/></svg>`)}${it(1.8, 'At a hypothetical 7% a year, money doubles in about 10 years', 'sub')}` },
    { from: 13.8, to: 20.8, html: `<h3>Where could I invest?</h3>${step(0.6, '✓', 'Starts from Alex’s numbers', 'net worth, cash, investments, crypto')}${step(2.6, '✓', 'Explains compounding', 'and the rule of 72')}${step(4.2, '✓', 'Says what it is', 'general education, not financial advice')}` },
  ],
  '09-wealth': [
    { from: 0.1, to: 2.7, html: `<h3>One net worth</h3>${row(0.1, 'assets', '$32,371')}${row(0.45, 'debts', '−$9,143', 'red')}${row(0.9, 'net worth', '$23,228', 'big')}` },
    { from: 2.8, to: 5, html: `<h3>Where the money goes</h3>${it(0.02, 'Spending by month', 'huge small')}${it(0.3, 'filter it by account or by label', 'sub')}` },
  ],
  '08-family': [
    { from: 0.1, to: 2.7, html: `<h3>Ana + Leo · our first home</h3>${it(0.05, '75.7%', 'huge')}${it(0.35, 'of the way, together', 'sub')}` },
    { from: 2.8, to: 5.1, html: `<h3>Who spends what</h3>${bar(0.02, 'Leo', '$517.08', 50.3, '#34d399')}${bar(0.2, 'Ana', '$511.06', 49.7, '#f5c451')}` },
  ],
  '08-startup': [
    { from: 0.1, to: 3.5, html: `<h3>Nova Labs · runway</h3>${it(0.05, '14.8 months', 'huge')}${it(0.5, 'goal: 18', 'sub')}` },
    { from: 7.45, to: 11.6, html: `<h3>Closer AI, as a CFO</h3>${row(0.1, 'runway', '14.8 months')}${it(1.8, '«How long is our runway and what should we cut?»', 'quote')}${row(3.6, 'cash ÷ burn', '$338,900 ÷ $22,889')}` },
    { from: 11.75, to: 14.74, html: `<h3>Payroll −10% ($4,100 a month)</h3>${bar(0.05, 'today', '14.8 months', 82, 'rgba(255,255,255,.35)')}${bar(0.9, 'after', '18 months', 100, '#34d399')}` },
  ],
}

const { width: W, height: H, pad } = CALLOUT
const CSS = `*{box-sizing:border-box;margin:0}body{background:transparent;font-family:"Segoe UI Variable Display","Segoe UI",sans-serif;color:#eef4f1}
.p{position:absolute;left:${pad}px;top:${pad}px;width:${W}px;height:${H}px;border-radius:30px;border:3px solid rgba(52,211,153,.55);background:linear-gradient(150deg,rgba(18,42,34,.97),rgba(8,15,13,.97) 65%);box-shadow:0 0 36px rgba(16,185,129,.32);
 padding:44px 52px;display:flex;flex-direction:column;justify-content:center;gap:26px;animation:in .35s cubic-bezier(.2,.9,.3,1) both}
h3{font-size:31px;letter-spacing:.5px;color:#6ee7b7;font-weight:700}
.it{font-size:38px;animation:up .45s cubic-bezier(.2,1.2,.35,1) both;animation-delay:var(--d)}
.row{display:flex;justify-content:space-between;align-items:baseline;gap:20px}.row span{color:#b9c7c1;font-size:36px}.row b{font-size:46px;font-weight:900;letter-spacing:-1px;white-space:nowrap}
.it.row{padding-bottom:16px;border-bottom:2px solid rgba(255,255,255,.08)}.it.row:last-child{border:0}.big b{font-size:78px;color:#6ee7b7}.mid b{font-size:62px}.red b{color:#fb7185}
.huge{font-size:106px;font-weight:900;letter-spacing:-3px;line-height:1.05}.small{font-size:62px;letter-spacing:-1.5px}.green{color:#34d399}.sub{font-size:36px;color:#b9c7c1;line-height:1.3}
.quote{font-size:37px;font-weight:700;line-height:1.3}
.step{display:flex;gap:26px;align-items:center}.step i{flex:none;width:68px;height:68px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:900;font-size:36px;background:#10b981;color:#04130d}.step b{display:block;font-size:40px;letter-spacing:-.5px}.step span{font-size:29px;color:#b9c7c1}
.track{height:26px;border-radius:13px;background:rgba(255,255,255,.08);margin-top:14px;overflow:hidden}.track u{display:block;height:100%;border-radius:13px;width:var(--w);animation:grow .8s cubic-bezier(.2,.8,.2,1) both;animation-delay:var(--d)}
svg{width:100%;display:block}.line{fill:none;stroke:#34d399;stroke-width:9;stroke-linecap:round;stroke-dasharray:1;animation:draw 1.7s cubic-bezier(.5,0,.6,1) both .1s}.area{fill:rgba(52,211,153,.14);animation:fade .8s both 1.2s}
@keyframes in{from{opacity:0;transform:translateY(26px) scale(.97)}}@keyframes up{from{opacity:0;transform:translateY(26px)}}@keyframes grow{from{width:0}}@keyframes draw{from{stroke-dashoffset:1}}@keyframes fade{from{opacity:0}}`

if (process.argv[1]?.endsWith('panels.mjs')) {
  const browser = await chromium.launch({ channel: 'chrome' })
  const jobs = Object.entries(PANELS).flatMap(([id, list]) => list.map((p, i) => ({ dir: join(OUT, `${id}-${i}`), ...p })))
  const work = async () => {
    const page = await browser.newPage({ viewport: { width: W + 2 * pad, height: H + 2 * pad } })
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      rmSync(j.dir, { recursive: true, force: true })
      mkdirSync(j.dir, { recursive: true })
      await page.setContent(`<style>${CSS}</style><div class="p">${j.html}</div>`)
      const end = await page.evaluate(() => {
        const all = document.getAnimations()
        all.forEach((a) => a.pause())
        const p = document.querySelector('.p')
        if (p.scrollHeight > p.clientHeight + 1 || [...p.querySelectorAll('*')].some((e) => e.scrollWidth > p.clientWidth)) throw new Error('the panel overflows')
        return Math.max(...all.map((a) => a.effect.getComputedTiming().endTime))
      })
      const n = Math.ceil((end / 1000) * 30) + 1
      for (let f = 0; f < n; f++) {
        await page.evaluate((ms) => document.getAnimations().forEach((a) => (a.currentTime = ms)), (f * 1000) / 30)
        await page.screenshot({ path: join(j.dir, `${String(f).padStart(3, '0')}.png`), omitBackground: true })
      }
    }
  }
  await Promise.all(Array.from({ length: 5 }, work))
  await browser.close()
  console.log('panels            video/.build/panels')
}
