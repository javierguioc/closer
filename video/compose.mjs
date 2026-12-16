// Assembles the final cut: each scene's recording, trimmed to its narration, with a camera that
// zooms to what is being clicked, word-by-word captions and a short fade; then the scenes in order,
// with synthesized music ducked under the voice and sound effects on cuts and clicks. Also writes
// the captions as one .srt for YouTube.
// Usage: node video/compose.mjs [--only=07-agent]   →   video/out/closer-demo.mp4 and .srt
// --only re-encodes just those scenes and reuses the other segments.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'

import { CAPTION_FIXES, SCENES } from './script.mjs'
import { writeMusic, writeSfx } from './audio.mjs'

const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',')

const DIR = new URL('./', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const BUILD = join(DIR, '.build')
const OUT = join(DIR, 'out')
const timing = JSON.parse(readFileSync(join(BUILD, 'timing.json'), 'utf8'))

const caption = (text) => CAPTION_FIXES.reduce((s, [from, to]) => s.replace(from, to), text)
const stamp = (s) => {
  const ms = Math.max(0, Math.round(s * 1000))
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`
}
const srt = (cues) => cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n')

/** Split a long caption into two lines of similar length, at a space. */
function wrap(text, max = 52) {
  if (text.length <= max) return text
  const mid = Math.floor(text.length / 2)
  let cut = text.lastIndexOf(' ', mid)
  const after = text.indexOf(' ', mid)
  if (cut < 0 || (after > 0 && after - mid < mid - cut)) cut = after
  return `${text.slice(0, cut)}\n${text.slice(cut + 1)}`
}

/** ASS time: h:mm:ss.cc */
const assTime = (s) => {
  const cs = Math.max(0, Math.round(s * 100))
  const p = (n) => String(n).padStart(2, '0')
  return `${Math.floor(cs / 360000)}:${p(Math.floor(cs / 6000) % 60)}:${p(Math.floor(cs / 100) % 60)}.${p(cs % 100)}`
}

/**
 * Word-by-word captions: each narration line is cut into short chunks (at most 5 words) shown
 * big in the lower third, and each word lights up in the brand green as it is spoken (ASS
 * karaoke). Polly's generative voice gives no word marks, so a line's time is shared among its
 * words by length, with a little extra after commas and full stops.
 */
function karaoke(lines) {
  const events = []
  for (const l of lines) {
    const words = caption(l.text).split(/\s+/).filter(Boolean)
    const weight = (w) => w.replace(/[^\p{L}\p{N}$%]/gu, '').length + 2 + (/[,:;]$/.test(w) ? 3 : 0) + (/[.!?]$/.test(w) ? 5 : 0)
    const total = words.reduce((n, w) => n + weight(w), 0)
    const span = l.end - l.start
    let t = l.start
    const timed = words.map((w) => {
      const d = (span * weight(w)) / total
      const item = { w, start: t, end: t + d }
      t += d
      return item
    })
    for (let i = 0; i < timed.length; ) {
      const chunk = [timed[i]]
      let chars = timed[i].w.length
      i++
      while (i < timed.length && chunk.length < 5 && chars + timed[i].w.length < 30 && !/[.,:;!?]$/.test(chunk[chunk.length - 1].w)) {
        chars += timed[i].w.length + 1
        chunk.push(timed[i++])
      }
      events.push({ start: chunk[0].start, end: chunk[chunk.length - 1].end, text: chunk.map((c) => `{\\kf${Math.max(1, Math.round((c.end - c.start) * 100))}}${c.w}`).join(' ') })
    }
  }
  // Hold each chunk until the next one starts (no flicker in short pauses).
  events.forEach((e, i) => { if (events[i + 1] && events[i + 1].start - e.end < 0.6) e.end = events[i + 1].start })
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Word,Segoe UI Black,62,&H0099D334,&H00FFFFFF,&H260A0B07,&H00000000,0,0,0,0,100,100,0,0,3,16,0,2,120,120,58,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`
  return head + events.map((e) => `Dialogue: 0,${assTime(e.start)},${assTime(e.end)},Word,,0,0,0,,${e.text}`).join('\n') + '\n'
}

/**
 * The camera, as ffmpeg expressions of t: zoom in while the cursor travels to a target, hold, ease
 * out; pan between targets. Shots closer than 0.8 s apart are one move. The input is upscaled 2×
 * first so the crop moves in half pixels (zoompan rounds to whole pixels, which looks jittery).
 */
function camera(shots) {
  if (!shots?.length) return ''
  const ease = (x) => `(${x})*(${x})*(3-2*(${x}))`
  const ramp = (from, len) => ease(`clip((it-${from.toFixed(2)})/${len},0,1)`)
  const groups = []
  for (const c of shots) {
    const end = c.t + c.hold
    const g = groups[groups.length - 1]
    if (g && c.t <= g.end + 0.8) {
      g.end = Math.max(g.end, end)
      g.zoom = Math.max(g.zoom, c.zoom)
    } else groups.push({ start: c.t, end, zoom: c.zoom })
  }
  const z = `1${groups.map((g) => `+${(g.zoom - 1).toFixed(2)}*${ramp(g.start, 0.7)}*${ease(`clip((${g.end.toFixed(2)}-it)/0.6,0,1)`)}`).join('')}`
  const axis = (k) => `${(shots[0][k] * 2).toFixed(1)}${shots.slice(1).map((c, i) => `+${((c[k] - shots[i][k]) * 2).toFixed(1)}*${ramp(c.t, 0.7)}`).join('')}`
  return `,scale=3840:2160:flags=lanczos,zoompan=z='${z}':x='clip(${axis('x')}-iw/zoom/2,0,iw-iw/zoom)':y='clip(${axis('y')}-ih/zoom/2,0,ih-ih/zoom)':d=1:s=1920x1080:fps=30`
}

/** How much of the groove plays under each scene (0 = pad only, 1 = full). */
const ENERGY = { '01-hook': 0.15, '02-problem': 0.4, '03-today': 0.7, '04-log': 0.75, '05-receipt': 0.75, '06-shortcut': 0.85, '07-agent': 0.85, '08-startup': 0.9, '09-wealth': 0.9, '10-architecture': 0.6, '11-speed': 1, '12-aha': 0.2, '13-close': 1 }

mkdirSync(OUT, { recursive: true })
const SEG = join(BUILD, 'segments')
mkdirSync(SEG, { recursive: true })

const all = []
let clock = 0
const list = []
const marks = { cuts: [], clicks: [], impacts: [], energy: [] }
for (const scene of SCENES) {
  const t = timing[scene.id]
  const { offset, camera: shots = [], clicks = [] } = JSON.parse(readFileSync(join(BUILD, 'video', `${scene.id}.json`), 'utf8'))
  if (clock > 0) marks.cuts.push(clock)
  marks.clicks.push(...clicks.map((c) => c + clock))
  marks.energy.push({ at: clock, value: ENERGY[scene.id] ?? 0.6 })
  if (scene.id === '12-aha') marks.energy.push({ at: clock + t.lines[1].start, value: 0.85 })
  if (scene.id === '02-problem') marks.impacts.push(clock + t.lines[1].start)
  if (scene.id === '12-aha') marks.impacts.push(clock + t.lines[0].start + 0.3)
  if (scene.id === '13-close') marks.impacts.push(clock + t.lines[t.lines.length - 1].start)
  const cues = t.lines.map((l) => ({ start: l.start, end: l.end + 0.15, text: wrap(caption(l.text)) }))
  writeFileSync(join(SEG, `${scene.id}.ass`), karaoke(t.lines))
  all.push(...cues.map((c) => ({ ...c, start: c.start + clock, end: c.end + clock })))
  const d = t.duration
  const video = `[0:v]fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#070b0a,tpad=stop_mode=clone:stop_duration=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS${camera(shots)},fade=t=in:st=0:d=0.25,fade=t=out:st=${(d - 0.25).toFixed(3)}:d=0.25,subtitles=${scene.id}.ass:fontsdir='C\\:/Windows/Fonts'[v]`
  const out = `${scene.id}.ts`
  if (!ONLY || ONLY.includes(scene.id)) execFileSync(
    ffmpeg,
    ['-y', '-hide_banner', '-loglevel', 'error', '-ss', offset.toFixed(3), '-i', join(BUILD, 'video', `${scene.id}.webm`), '-i', join(BUILD, 'audio', scene.id, 'scene.wav'),
      '-filter_complex', video, '-map', '[v]', '-map', '1:a', '-t', d.toFixed(3),
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-threads', '4', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', out],
    { cwd: SEG, stdio: ['ignore', 'inherit', 'inherit'] },
  )
  list.push(`file '${out}'`)
  clock += d
  console.log(`${scene.id.padEnd(18)} ${d.toFixed(1)} s`)
}
// Segments are MPEG-TS, which repeats the stream headers in-band, so they join by stream copy:
// no second encode and one file open at a time (decoding all 13 at once ran the PC out of memory).
writeFileSync(join(SEG, 'list.txt'), list.join('\n'))
execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-bsf:a', 'aac_adtstoasc', 'joined.mp4'], { cwd: SEG, stdio: 'inherit' })

// Sound: the music follows the scenes' energy (eased over a second), ducks under the voice, and
// the effects sit on top. Only the audio is re-encoded; the picture is copied.
const energy = (s) => {
  let v = marks.energy[0].value
  for (const e of marks.energy) if (s >= e.at) v += (e.value - v) * Math.min(1, (s - e.at) / 1)
  return v
}
writeMusic(join(SEG, 'music.wav'), clock, energy)
writeSfx(join(SEG, 'sfx.wav'), clock, marks)
// 1) The mix, plus the voice and the ducked music as stems (check.mjs measures how far apart they are).
const run = (args) => execFileSync(ffmpeg, ['-y', '-hide_banner', ...args], { cwd: SEG, stdio: ['ignore', 'pipe', 'pipe'] })
run(['-loglevel', 'error', '-i', 'joined.mp4', '-i', 'music.wav', '-i', 'sfx.wav',
  '-filter_complex', '[0:a]asplit=3[v][key][vs];[1:a]volume=0.19[m];[m][key]sidechaincompress=threshold=0.02:ratio=6:attack=30:release=450[d0];[d0]asplit[duck][ds];[2:a]volume=0.4[fx];[v][duck][fx]amix=inputs=3:normalize=0[a]',
  '-map', '[a]', 'mix.wav', '-map', '[vs]', 'stem-voice.wav', '-map', '[ds]', 'stem-music.wav'])
// 2) Loudness for YouTube, in two passes: measure, then normalize linearly to -14 LUFS, peak -2 dBTP.
const target = 'I=-14:TP=-2:LRA=11'
const probe = spawnSync(ffmpeg, ['-hide_banner', '-nostats', '-i', 'mix.wav', '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-'], { cwd: SEG, encoding: 'utf8' }).stderr
const ln = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1))
const norm = `loudnorm=${target}:measured_I=${ln.input_i}:measured_TP=${ln.input_tp}:measured_LRA=${ln.input_lra}:measured_thresh=${ln.input_thresh}:offset=${ln.target_offset}:linear=true`
run(['-loglevel', 'error', '-i', 'joined.mp4', '-i', 'mix.wav', '-af', norm, '-ar', '48000',
  '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', join(OUT, 'closer-demo.mp4')])
writeFileSync(join(BUILD, 'marks.json'), JSON.stringify(marks))

// The YouTube description: hashtag first, links, then chapters from the script.
const stamp0 = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const chapters = []
let at0 = 0
for (const scene of SCENES) {
  if (scene.chapter) chapters.push(`${stamp0(at0)} ${scene.chapter}`)
  at0 += timing[scene.id].duration
}
writeFileSync(join(OUT, 'youtube.txt'), [
  '#AWSAmplifyCompetition',
  'Closer: every day, closer to your goal. A personal-finance app that shows how close you are, not just what you spent. Built with AWS Amplify Gen 3 and Amazon Bedrock (Nova Lite, Titan Text Embeddings) for the Amplify Your Ideas competition, daily-life enhancement.',
  '',
  'Try the demo, no sign-up: https://closer.amplify.app/?demo',
  'How it is built: https://closer.amplify.app/architecture',
  'Code (MIT): https://github.com/javierguioc/closer',
  '',
  ...chapters,
  '',
  'This video is generated from code in the repo (video/): narration by Amazon Polly, the live app recorded with Playwright, music synthesized in code, edited with ffmpeg.',
].join('\n') + '\n')
writeFileSync(join(OUT, 'closer-demo.srt'), srt(all))
const m = Math.floor(clock / 60)
console.log(`video/out/closer-demo.mp4 · ${m}:${String(Math.round(clock % 60)).padStart(2, '0')} · captions in closer-demo.srt`)
