// Records 9 s of the bare card background (drift and grain, no content) to calibrate the A6 still-picture
// test in check.mjs: freezedetect must call this clip still. Usage: node video/calibrate.mjs, then
// ffmpeg -ss 2 -i video/.build/control.webm -vf scale=96:54:flags=area,freezedetect=n=-50dB:d=3 -f null -
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { renameSync } from 'node:fs'
const dir = join(process.cwd(), 'video')
const b = await chromium.launch({ channel: 'chrome' })
const c = await b.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: join(dir, '.build', 'ctl'), size: { width: 1920, height: 1080 } } })
const p = await c.newPage()
await p.goto(`${pathToFileURL(join(dir, 'scenes', 'card.html')).href}?s=none&t=0`)
await p.waitForTimeout(9000)
const v = p.video(); await c.close(); renameSync(await v.path(), join(dir, '.build', 'control.webm')); await b.close()
