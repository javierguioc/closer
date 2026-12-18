// Scores the built video against RUBRIC.md. Measures what a machine can (format, length, black and
// frozen frames, loudness, captions, pacing, delivery files, the speech-to-text check) and merges
// the reviewed items from review.json. Writes per-scene contact sheets to .build/review/.
// Usage: node video/check.mjs   (after npm run video, and video/transcribe.mjs for D1)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'

import { SCENES } from './script.mjs'

const DIR = new URL('./', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const BUILD = join(DIR, '.build')
const SEG = join(BUILD, 'segments')
const OUT = join(DIR, 'out')
const MP4 = join(OUT, 'closer-demo.mp4')
const timing = JSON.parse(readFileSync(join(BUILD, 'timing.json'), 'utf8'))
const review = JSON.parse(readFileSync(join(DIR, 'review.json'), 'utf8'))

const run = (args) => spawnSync(ffmpeg, ['-hide_banner', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr
const lufs = (file) => {
  const s = run(['-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'])
  const tail = s.slice(s.lastIndexOf('Summary:'))
  return { i: Number(/I:\s+(-?[\d.]+) LUFS/.exec(tail)?.[1]), peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(tail)?.[1]) }
}

const results = []
const add = (id, pts, pass, evidence) => results.push({ id, pts, pass: Boolean(pass), evidence })

if (!existsSync(MP4)) throw new Error('Build the video first: npm run video')

// One decode pass for the picture: errors, black and frozen stretches.
const banner = run(['-i', MP4])
const duration = (() => {
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(banner)
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
})()
const decode = run(['-v', 'info', '-i', MP4, '-vf', 'blackdetect=d=0.4:pix_th=0.10', '-an', '-f', 'null', '-'])
const frames = Number([...decode.matchAll(/frame=\s*(\d+)/g)].pop()?.[1] ?? 0)
const still = run(['-v', 'info', '-nostats', '-i', MP4, '-vf', 'scale=96:54:flags=area,freezedetect=n=-50dB:d=3', '-an', '-f', 'null', '-'])
const errors = decode.split('\n').filter((l) => /error|corrupt|invalid/i.test(l) && !/blackdetect|freezedetect/.test(l))
const blacks = [...decode.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => `${m[1]}–${m[2]}`)
const freezes = [...still.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => Number(m[1]))
const freezeEnds = [...still.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => Number(m[1]))
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const lines = SCENES.flatMap((s) => timing[s.id].lines.map((l) => ({ scene: s.id, ...l })))
const text = lines.map((l) => l.text).join(' ')

// A. Hook and story
const hook = timing['01-hook'].lines[0].start
add('A1', 5, hook <= 0.5 && review.A1?.pass, `first line at ${hook.toFixed(2)} s; ${review.A1?.evidence ?? 'not reviewed'}`)
add('A2', 5, review.A2?.pass, review.A2?.evidence)
add('A3', 3, /stay to the end/i.test(text) && /remember that bug/i.test(text), 'promise in 02-problem, payoff in 12-aha')
add('A4', 4, review.A4?.pass, review.A4?.evidence)
const close = timing['13-close']
const urlBeat = close.lines[2].start - close.lines[1].start
const tagBeat = close.duration - close.lines[2].start
add('A5', 3, urlBeat >= 3 && tagBeat >= 3, `URL on screen ${urlBeat.toFixed(1)} s, hashtag ${tagBeat.toFixed(1)} s`)
add('A6', 5, freezes.length === 0, freezes.length ? `frozen from ${freezes.map((f, i) => `${clock(f)}–${clock(freezeEnds[i] ?? duration)}`).join(', ')}` : 'no frozen stretch of 3 s')

// B. Judging fit
const named = ['Amplify', 'Bedrock', 'Nova', 'Titan'].filter((w) => text.includes(w))
add('B1', 5, review.B1?.pass, review.B1?.evidence)
add('B2', 5, named.length === 4 && review.B2?.pass, `named: ${named.join(', ')}; ${review.B2?.evidence ?? ''}`)
const archShots = JSON.parse(readFileSync(join(BUILD, 'video', '10-architecture.json'), 'utf8')).camera ?? []
add('B3', 4, timing['10-architecture'].duration >= 8 && archShots.length >= 3, `architecture scene ${timing['10-architecture'].duration.toFixed(1)} s, ${archShots.length} camera moves onto diagram boxes`)
add('B4', 4, review.B4?.pass, review.B4?.evidence)
add('B5', 4, review.B5?.pass, review.B5?.evidence)
add('B6', 3, review.B6?.pass, review.B6?.evidence)

// C. Production
const fps = frames / duration
const fmt = /1920x1080/.test(banner) && /h264/.test(banner) && /aac/.test(banner) && Math.abs(fps - 30) <= 0.1
add('C1', 4, fmt && errors.length === 0 && blacks.length === 0, `${frames} frames in ${duration.toFixed(2)} s = ${fps.toFixed(2)} fps, ${fmt ? '1080p H.264/AAC' : 'wrong format'}; decode errors ${errors.length}; black ${blacks.join(', ') || 'none'}`)
add('C2', 3, duration >= 150 && duration <= 179.5, `length ${clock(duration)} (${duration.toFixed(1)} s)`)
const loud = lufs(MP4)
add('C3', 4, loud.i >= -15 && loud.i <= -13 && loud.peak <= -1, `${loud.i} LUFS integrated, true peak ${loud.peak} dBTP`)
const voiceStem = join(SEG, 'stem-voice.wav')
const musicStem = join(SEG, 'stem-music.wav')
if (existsSync(voiceStem) && existsSync(musicStem)) {
  const v = lufs(voiceStem).i
  const m = lufs(musicStem).i
  add('C4', 3, v - m >= 12, `voice ${v} LUFS, ducked music ${m} LUFS: ${(v - m).toFixed(1)} LU apart`)
} else add('C4', 3, false, 'no stems written by compose.mjs')
const chunks = SCENES.flatMap((s) => {
  const f = join(SEG, `${s.id}.ass`)
  return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('Dialogue:') && !l.includes(',Label,')).map((l) => ({ style: l.split(',')[3], text: l.split(',,').pop().replace(/\{[^}]*\}/g, '') })) : []
})
const over = chunks.filter((c) => c.text.length > (c.style === 'Word' ? 32 : 48))
const longest = Math.max(...chunks.map((c) => c.text.length))
const srt = existsSync(join(OUT, 'closer-demo.srt')) ? readFileSync(join(OUT, 'closer-demo.srt'), 'utf8').split(/\n\n/).filter((c) => c.trim()).length : 0
add('C5', 4, chunks.length > 0 && over.length === 0 && srt === lines.length, `${chunks.length} caption chunks (≤ 32 characters at the bottom, ≤ 48 beside the app), longest ${longest}${over.length ? `, ${over.length} too long` : ''}; ${srt}/${lines.length} .srt cues`)
const apps = SCENES.filter((s) => s.kind === 'app').map((s) => ({ id: s.id, ...JSON.parse(readFileSync(join(BUILD, 'video', `${s.id}.json`), 'utf8')) }))
const noCamera = apps.filter((a) => !a.camera?.length).map((a) => a.id)
const clicks = apps.reduce((n, a) => n + (a.clicks?.length ?? 0), 0)
const unframed = apps.flatMap((a) => (a.clicks ?? []).filter((c) => !(a.camera ?? []).some((s) => s.t <= c && c - s.t <= 1.5 + s.hold)).map((c) => `${a.id}@${c}`))
add('C6', 4, noCamera.length === 0 && clicks >= 6 && unframed.length === 0, `${apps.length - noCamera.length}/${apps.length} app scenes with camera moves${noCamera.length ? ` (none in ${noCamera.join(', ')})` : ''}; ${clicks} clicks, ${clicks - unframed.length} framed by a zoom or the magnifier${unframed.length ? ` (not: ${unframed.join(', ')})` : ''}`)
add('C7', 3, review.C7?.pass, review.C7?.evidence)
const marks = existsSync(join(BUILD, 'marks.json')) ? JSON.parse(readFileSync(join(BUILD, 'marks.json'), 'utf8')) : null
const pcm = (f) => {
  const b = readFileSync(f)
  const n = (b.length - 44) / 4
  const mono = new Float32Array(n)
  for (let i = 0; i < n; i++) mono[i] = (b.readInt16LE(44 + i * 4) + b.readInt16LE(46 + i * 4)) / 65536
  return mono
}
const rms = (x, from, to) => {
  let sum = 0
  const a = Math.max(0, Math.floor(from * 48000))
  const z = Math.min(x.length, Math.floor(to * 48000))
  for (let i = a; i < z; i++) sum += x[i] * x[i]
  return Math.sqrt(sum / Math.max(1, z - a))
}
let c8 = 'no marks.json or stems'
let c8pass = false
if (marks && existsSync(join(SEG, 'sfx.wav')) && existsSync(join(SEG, 'music.wav'))) {
  const fx = pcm(join(SEG, 'sfx.wav'))
  const music = pcm(join(SEG, 'music.wav'))
  const heard = (t, w) => rms(fx, t - w, t + w) > 0.02
  const deaf = [...marks.cuts.filter((t) => !heard(t, 0.25)), ...marks.clicks.filter((t) => !heard(t + 0.03, 0.05)), ...marks.impacts.filter((t) => !heard(t + 0.2, 0.2))]
  const hook = rms(music, 0, 10)
  const finale = rms(music, duration - 16, duration - 4)
  c8pass = marks.cuts.length === SCENES.length - 1 && marks.clicks.length === clicks && marks.impacts.length >= 2 && deaf.length === 0 && finale > hook * 1.5
  c8 = `${marks.cuts.length} whooshes, ${marks.clicks.length} pops, ${marks.impacts.length} impacts, ${deaf.length} silent in the effects stem; music RMS ${hook.toFixed(3)} in the hook, ${finale.toFixed(3)} at the finale`
}
add('C8', 3, c8pass, c8)
add('C9', 2, review.C9?.pass, review.C9?.evidence)

// D. Voice and copy
const asr = existsSync(join(BUILD, 'asr.json')) ? JSON.parse(readFileSync(join(BUILD, 'asr.json'), 'utf8')) : null
add('D1', 4, asr && asr.wer <= 0.08, asr ? `Amazon Transcribe word error rate ${(asr.wer * 100).toFixed(1)} % over ${asr.words} words` : 'not transcribed yet (node video/transcribe.mjs)')
const words = text.split(/\s+/).filter(Boolean).length
const spoken = lines.reduce((s, l) => s + (l.end - l.start), 0)
const wpm = (words / spoken) * 60
add('D2', 3, wpm >= 140 && wpm <= 175, `${words} words in ${spoken.toFixed(0)} s spoken: ${wpm.toFixed(0)} wpm`)
add('D3', 3, review.D3?.pass, review.D3?.evidence)

// E. Delivery
const thumb = join(OUT, 'thumbnail.png')
const thumbOk = existsSync(thumb) && /1280x720/.test(run(['-i', thumb]))
add('E1', 3, thumbOk, thumbOk ? 'thumbnail.png 1280×720' : 'no 1280×720 thumbnail')
const yt = existsSync(join(OUT, 'youtube.txt')) ? readFileSync(join(OUT, 'youtube.txt'), 'utf8') : ''
const chapters = [...yt.matchAll(/^(\d+):(\d\d) /gm)].map((m) => Number(m[1]) * 60 + Number(m[2]))
const gaps = chapters.slice(1).map((c, i) => c - chapters[i])
const ytOk = yt.startsWith('#AWSAmplifyCompetition') && chapters[0] === 0 && chapters.length >= 3 && gaps.every((g) => g >= 10) && duration - chapters[chapters.length - 1] >= 10 && /closer\.amplify\.app/.test(yt) && /github\.com/.test(yt)
add('E2', 3, ytOk, yt ? `${chapters.length} chapters, shortest ${Math.min(...gaps, duration - (chapters.at(-1) ?? 0)).toFixed(0)} s` : 'no youtube.txt')
add('E3', 2, chunks.length > 0 && srt > 0, 'karaoke burned in; closer-demo.srt')
const pkg = JSON.parse(readFileSync(join(DIR, '..', 'package.json'), 'utf8'))
add('E4', 2, ['voice', 'record', 'compose', 'transcribe', 'check'].every((s) => pkg.scripts?.video?.includes(`video:${s}`)), `npm run video → ${pkg.scripts?.video ?? 'missing'}`)

// Contact sheets for the reviewed items.
const REV = join(BUILD, 'review')
mkdirSync(REV, { recursive: true })
let t0 = 0
for (const s of SCENES) {
  const d = timing[s.id].duration
  run(['-y', '-loglevel', 'error', '-ss', t0.toFixed(2), '-t', d.toFixed(2), '-i', MP4, '-vf', `fps=${(12 / d).toFixed(3)},scale=480:-1,tile=4x3`, '-frames:v', '1', join(REV, `${s.id}.png`)])
  t0 += d
}

const score = results.reduce((n, r) => n + (r.pass ? r.pts : 0), 0)
for (const r of results) console.log(`${r.pass ? '✔' : '✘'} ${r.id.padEnd(3)} ${String(r.pass ? r.pts : 0).padStart(2)}/${r.pts}  ${r.evidence ?? ''}`)
console.log(`\nSCORE ${score}/100`)
writeFileSync(join(BUILD, 'score.json'), JSON.stringify({ score, duration, results }, null, 2))
