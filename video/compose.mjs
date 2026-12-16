// Assembles the final cut: each scene's recording, trimmed to its narration, with the captions
// burned in and a short fade; then the scenes in order. Also writes the captions as one .srt for
// YouTube.
// Usage: node video/compose.mjs   →   video/out/closer-demo.mp4 and closer-demo.srt
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'

import { CAPTION_FIXES, SCENES } from './script.mjs'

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
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Word,Segoe UI Black,66,&H0099D334,&H00FFFFFF,&H00100B07,&H8C000000,0,0,0,0,100,100,0,0,1,5,3,2,120,120,64,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`
  return head + events.map((e) => `Dialogue: 0,${assTime(e.start)},${assTime(e.end)},Word,,0,0,0,,${e.text}`).join('\n') + '\n'
}

mkdirSync(OUT, { recursive: true })
const SEG = join(BUILD, 'segments')
mkdirSync(SEG, { recursive: true })

const all = []
let clock = 0
const list = []
for (const scene of SCENES) {
  const t = timing[scene.id]
  const { offset } = JSON.parse(readFileSync(join(BUILD, 'video', `${scene.id}.json`), 'utf8'))
  const cues = t.lines.map((l) => ({ start: l.start, end: l.end + 0.15, text: wrap(caption(l.text)) }))
  writeFileSync(join(SEG, `${scene.id}.ass`), karaoke(t.lines))
  all.push(...cues.map((c) => ({ ...c, start: c.start + clock, end: c.end + clock })))
  const d = t.duration
  const video = `[0:v]fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#070b0a,tpad=stop_mode=clone:stop_duration=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.25,fade=t=out:st=${(d - 0.25).toFixed(3)}:d=0.25,subtitles=${scene.id}.ass:fontsdir='C\\:/Windows/Fonts'[v]`
  const out = `${scene.id}.ts`
  execFileSync(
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
execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', '-bsf:a', 'aac_adtstoasc', '-movflags', '+faststart', join(OUT, 'closer-demo.mp4')], { cwd: SEG, stdio: 'inherit' })
writeFileSync(join(OUT, 'closer-demo.srt'), srt(all))
const m = Math.floor(clock / 60)
console.log(`video/out/closer-demo.mp4 · ${m}:${String(Math.round(clock % 60)).padStart(2, '0')} · captions in closer-demo.srt`)
