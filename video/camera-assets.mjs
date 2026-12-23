// What camera.py puts into the on-camera shots: the TV's animation as frames (backdrop.html, stepped
// frame by frame so it is exact), and the graphics that slide in beside the builder.
// Usage: node video/camera-assets.mjs   →   video/.build/camera/tv/*.jpg and chip-*.png
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const DIR = new URL('./', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const OUT = join(DIR, '.build', 'camera')
mkdirSync(join(OUT, 'tv'), { recursive: true })
const SECONDS = 24 // one loop of the ring
const browser = await chromium.launch({ channel: 'chrome' })

async function tv(part, parts) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.addInitScript(() => {
    let next = null
    window.requestAnimationFrame = (f) => ((next = f), 1)
    performance.now = () => 0
    let seed = 7 // the same sparks in every run
    Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    window.step = (ms) => {
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms }
      const f = next
      f?.(ms)
    }
  })
  await page.goto(pathToFileURL(join(DIR, 'backdrop.html')).href)
  await page.addStyleTag({ content: '#hint{display:none!important}' })
  const total = SECONDS * 30
  for (let i = 0; i < total; i++) {
    await page.evaluate((ms) => window.step(ms), (i * 1000) / 30)
    if (i % parts === part) await page.screenshot({ path: join(OUT, 'tv', `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 })
  }
  await page.close()
}

async function chips() {
  const page = await browser.newPage({ viewport: { width: 1000, height: 300 } })
  const style = `<style>body{margin:0;background:transparent;font-family:"Segoe UI Variable Display","Segoe UI",sans-serif}
    .chip{display:inline-flex;align-items:center;gap:16px;margin:30px;padding:18px 30px 20px 24px;border-radius:26px;font-size:42px;font-weight:800;letter-spacing:-1px;color:#eef4f1;
      background:rgba(7,14,12,.86);border:2px solid rgba(52,211,153,.55);box-shadow:0 10px 26px rgba(0,0,0,.35)}
    .name{display:inline-block;margin:30px;padding:16px 30px 20px;border-left:7px solid #10b981;border-radius:6px 20px 20px 6px;background:rgba(7,14,12,.86);color:#eef4f1;box-shadow:0 10px 26px rgba(0,0,0,.35)}
    .hook{display:inline-block;margin:30px;font-size:96px;font-weight:900;letter-spacing:-4px;line-height:1.1;white-space:nowrap;color:#fff;padding:8px 34px 18px;border-radius:24px;background:rgba(7,14,12,.86);box-shadow:0 10px 26px rgba(0,0,0,.35)}.hook b{color:#34d399}
    .name b{display:block;font-size:46px;letter-spacing:-1px;line-height:1.1}.name span{font-size:27px;color:#6ee7b7;font-weight:600}</style>`
  const all = {
    'chip-1': '<div class="chip" id="x"><span>✈️</span>Travel?</div>',
    'chip-2': '<div class="chip" id="x"><span>🏠</span>Buy?</div>',
    'chip-3': '<div class="chip" id="x"><span>📈</span>Invest?</div>',
    hook: '<div class="hook" id="x">How close <b>are you?</b></div>',
    name: '<div class="name" id="x"><b>Javier</b><span>Software engineer · builder of Closer</span></div>',
  }
  for (const [name, html] of Object.entries(all)) {
    await page.setContent(style + html)
    const b = await page.locator('#x').boundingBox()
    await page.screenshot({ path: join(OUT, `${name}.png`), omitBackground: true, clip: { x: b.x - 28, y: b.y - 20, width: b.width + 56, height: b.height + 56 } })
  }
}
// --chips: only the graphics, not the TV's 720 frames again.
await Promise.all(process.argv.includes('--chips') ? [chips()] : [tv(0, 4), tv(1, 4), tv(2, 4), tv(3, 4), chips()])
await browser.close()
