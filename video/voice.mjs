// Narration with Amazon Polly (generative voice): one clip per caption line, so the captions are
// timed exactly. Lines whose text did not change are not synthesized again.
// Usage: VIDEO_AWS_PROFILE=<profile> node video/voice.mjs
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'

import { CAMERA, GAP, SCENES, TAIL, VOICE } from './script.mjs'

const BUILD = new URL('./.build/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const profile = process.env.VIDEO_AWS_PROFILE ? ['--profile', process.env.VIDEO_AWS_PROFILE] : []

/** Duration in seconds of a media file, read from ffmpeg's banner. */
export function duration(file) {
  let out = ''
  try {
    execFileSync(ffmpeg, ['-hide_banner', '-i', file], { stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (error) {
    out = String(error.stderr)
  }
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(out)
  if (!m) throw new Error(`No duration for ${file}`)
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

function synthesize(text, file) {
  // An optional slower rate, as SSML (the generative engine supports prosody rate).
  const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const input = VOICE.rate ? ['--text-type', 'ssml', '--text', `<speak><prosody rate="${VOICE.rate}">${xml(text)}</prosody></speak>`] : ['--text', text]
  execFileSync('aws', ['polly', 'synthesize-speech', '--engine', VOICE.engine, '--voice-id', VOICE.voiceId, '--output-format', 'mp3', '--sample-rate', '24000', ...input, file, '--region', VOICE.region, ...profile, '--output', 'text'], { stdio: ['ignore', 'ignore', 'inherit'] })
}

const timing = {}
let chars = 0
for (const scene of SCENES) {
  const dir = join(BUILD, 'audio', scene.id)
  mkdirSync(dir, { recursive: true })
  // Javier on camera: the sound and its times come with the clip.
  if (scene.kind === 'camera') {
    execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', join(CAMERA, `${scene.id}.wav`), '-ac', '2', join(dir, 'scene.wav')])
    timing[scene.id] = JSON.parse(readFileSync(join(CAMERA, `${scene.id}.json`), 'utf8'))
    console.log(`${scene.id.padEnd(18)} ${timing[scene.id].duration.toFixed(1)} s (on camera)`)
    continue
  }
  const parts = []
  const lines = []
  let t = 0
  scene.lines.forEach((line, i) => {
    // Javier's own voice where he has recorded the line, else Polly.
    const text = line
    let file = scene.own && join(CAMERA, scene.own)
    if (!file || !existsSync(file)) {
      const hash = createHash('sha1').update(`${VOICE.engine}|${VOICE.voiceId}|${VOICE.rate ?? ''}|${text}`).digest('hex').slice(0, 10)
      file = join(dir, `${i}-${hash}.mp3`)
      if (!existsSync(file)) {
        synthesize(text, file)
        chars += text.length
      }
    }
    const d = duration(file)
    lines.push({ text, start: t, end: t + d })
    parts.push(file)
    t += d + (i === scene.lines.length - 1 ? TAIL : GAP)
  })
  // One audio track per scene: the clips with silence between them.
  const out = join(dir, 'scene.wav')
  const inputs = parts.flatMap((p) => ['-i', p])
  const pads = parts.map((_, i) => `[${i}:a]aresample=48000,apad=pad_dur=${i === parts.length - 1 ? TAIL : GAP}[a${i}]`).join(';')
  const concat = `${parts.map((_, i) => `[a${i}]`).join('')}concat=n=${parts.length}:v=0:a=1[out]`
  execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...inputs, '-filter_complex', `${pads};${concat}`, '-map', '[out]', '-ac', '2', out])
  timing[scene.id] = { duration: duration(out), lines }
  console.log(`${scene.id.padEnd(18)} ${timing[scene.id].duration.toFixed(1)} s`)
}
writeFileSync(join(BUILD, 'timing.json'), JSON.stringify(timing, null, 2))
const total = Object.values(timing).reduce((s, x) => s + x.duration, 0)
console.log(`total ${total.toFixed(1)} s · ${chars} new characters sent to Polly`)
