// Narration with Amazon Polly (generative voice): one clip per caption line, so the captions are
// timed exactly. Lines whose text did not change are not synthesized again.
// Usage: VIDEO_AWS_PROFILE=<profile> node video/voice.mjs
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'

import { GAP, SCENES, TAIL, VOICE, presenterClip } from './script.mjs'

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

/**
 * A presenter's line from his own recording: the speech between the first and last moment above
 * −40 dB (so the pauses he leaves at the ends do not count), levelled to the narration. Returns the
 * audio file and where his speech starts in the clip, so compose.mjs shows his face in sync.
 */
function fromClip(clip, file) {
  const log = spawnSync(ffmpeg, ['-hide_banner', '-i', clip, '-vn', '-af', 'silencedetect=n=-40dB:d=0.25', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  const total = duration(clip)
  const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]))
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]))
  const from = starts[0] !== undefined && starts[0] < 0.05 && ends[0] !== undefined ? Math.max(0, ends[0] - 0.1) : 0
  const lastStart = starts.length > ends.length || (starts.length && starts[starts.length - 1] > (ends[ends.length - 1] ?? 0)) ? starts[starts.length - 1] : total
  const to = Math.min(total, lastStart + 0.15)
  execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', clip, '-vn', '-af', `atrim=${from.toFixed(3)}:${to.toFixed(3)},asetpts=PTS-STARTPTS,highpass=f=80,loudnorm=I=-19:TP=-2:LRA=7`, '-ar', '24000', '-ac', '1', file])
  return { from }
}

const timing = {}
let chars = 0
for (const scene of SCENES) {
  const dir = join(BUILD, 'audio', scene.id)
  mkdirSync(dir, { recursive: true })
  const parts = []
  const lines = []
  let t = 0
  scene.lines.forEach((line, i) => {
    // Javier's own recording where he has made it (PRESENTER in script.mjs), else Polly.
    const clip = presenterClip(scene.id, i)
    const text = clip ? clip.say : line
    let file
    let cut = null
    if (clip) {
      file = join(dir, `${i}-presenter.wav`)
      cut = fromClip(clip.file, file)
    } else {
      const hash = createHash('sha1').update(`${VOICE.engine}|${VOICE.voiceId}|${VOICE.rate ?? ''}|${text}`).digest('hex').slice(0, 10)
      file = join(dir, `${i}-${hash}.mp3`)
      if (!existsSync(file)) {
        synthesize(text, file)
        chars += text.length
      }
    }
    const d = duration(file)
    lines.push({ text, start: t, end: t + d, ...(clip ? { clip: clip.file, from: cut.from } : {}) })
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
