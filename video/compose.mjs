// Assembles the final cut: each scene's recording, trimmed to its narration, with a camera that
// zooms to what is being clicked, word-by-word captions and a push-in-and-blur at each join; then the scenes in order,
// with synthesized music ducked under the voice and sound effects on cuts and clicks. Also writes
// the captions as one .srt for YouTube.
// Usage: node video/compose.mjs [--only=07-agent]   →   video/out/closer-demo.mp4 and .srt
// --only re-encodes just those scenes and reuses the other segments.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'

import { CALLOUT, CAMERA, CAPTION_FIXES, SCENES } from './script.mjs'
import { writeMusic, writeSfx } from './audio.mjs'
import { PANELS } from './panels.mjs'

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

/** Where an app column sits: cropped from the recording, placed on the backdrop (see card.html). */
const COLUMN = { from: 536, width: 848, at: 130 }
/** Where a full-width app scene sits (see fullbg in card.html): the rest is the caption band. */
const FRAME = { x: 160, y: 16, width: 1600, height: 900 }
/** The app's own edges in the recording (512 CSS px wide at zoom 1.6, centred), a little outside. */
const APP_EDGE = { left: 960 - 410 - 6, right: 960 + 410 + 6 }
/** The text area beside the column. */
const SIDE_X = 1060

/**
 * The magnifier: beside the app column (which is never zoomed, so nothing in it is cropped), an
 * enlarged live view of what the camera looks at, in a lit rounded frame above the captions. Each
 * camera shot shows for its hold (at least 1.5 s, never past the next shot), crossfading; a shot of
 * the whole column (zoom ≤ 1.05) shows none. Returns the extra filter chain, from [m0] to [mc].
 */
function callouts(shots, d, maskIn, frameIn, panels = []) {
  const { x: X, y: Y, width: W, height: H, pad, mag: most } = CALLOUT
  const shown = []
  shots.forEach((c, i) => {
    if (c.zoom <= 1.05) return
    // A panel has the place while it is on (panels.mjs).
    if (panels.some((p) => c.t >= p.from - 0.6 && c.t < p.to)) return
    const panel = panels.find((p) => p.from >= c.t)
    // A shot that knows its box is framed whole, enlarged as far as it fits (never past `most`);
    // one too wide to be enlarged shows no magnifier rather than a cropped one.
    const mag = c.w ? Math.min(most, W / (c.w + 48), H / (c.h + 48)) : most
    if (mag < 1.12) return
    const cw = Math.round(W / mag), ch = Math.round(H / mag)
    const next = shots.slice(i + 1).find((n) => n.t > c.t + 0.3)
    const a = Math.max(0, c.t)
    // Held for the shot (plus a beat, at least 1.5 s), never past the next one: a region left up
    // goes stale, and two left up at once showed as a double image.
    const b = Math.min(d, next ? next.t : d, panel ? panel.from : d, Math.max(a + 1.5, a + c.hold + 0.8))
    if (b - a < 0.6) return
    // Aligned to the app's left edge (where its text starts), or its right edge for what sits on
    // the right: centring on a wide row cut its first words off.
    const cx = Math.round(c.w ? Math.min(Math.max(c.x - cw / 2, APP_EDGE.left), APP_EDGE.right - cw) : c.x <= 1000 ? APP_EDGE.left : APP_EDGE.right - cw)
    const cy = Math.round(Math.min(Math.max(c.y - ch / 2, 0), 1080 - ch))
    shown.push({ a, b, cx, cy, cw, ch })
  })
  if (!shown.length) return { chain: '[src]nullsink;[m0]copy[mc];', n: 0 }
  const n = shown.length
  let chain = `[src]split=${n}${shown.map((_, i) => `[s${i}]`).join('')};[${maskIn}:v]fps=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS,format=rgba,alphaextract,split=${n}${shown.map((_, i) => `[k${i}]`).join('')};[${frameIn}:v]fps=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS,format=rgba,split=${n}${shown.map((_, i) => `[f${i}]`).join('')};`
  let prev = 'm0'
  shown.forEach(({ a, b, cx, cy, cw, ch }, i) => {
    // Back to back with the next one: the next fades in on top in 0.15 s and this one leaves
    // underneath it, so the panel never empties and two crops never mix for long.
    const joined = i + 1 < n && shown[i + 1].a <= b + 0.05
    const into = i > 0 && a <= shown[i - 1].b + 0.05 ? 0.15 : 0.25
    const fadeOut = joined ? `fade=t=out:st=${(b + 0.15).toFixed(2)}:d=0.05:alpha=1` : `fade=t=out:st=${Math.max(a + 0.25, b - 0.25).toFixed(2)}:d=0.25:alpha=1`
    chain += `[s${i}]crop=${cw}:${ch}:${cx}:${cy},scale=${W}:${H}:flags=lanczos,format=rgba[c${i}];[c${i}][k${i}]alphamerge[r${i}];[f${i}][r${i}]overlay=${pad}:${pad},fade=t=in:st=${a.toFixed(2)}:d=${into}:alpha=1,${fadeOut}[o${i}];[${prev}][o${i}]overlay=${X - pad}:${Y - pad}[q${i}];`
    prev = `q${i}`
  })
  return { chain: `${chain}[${prev}]copy[mc];`, n }
}

/**
 * Word-by-word captions: each narration line is cut into chunks and each word lights up in the
 * brand green as it is spoken (ASS karaoke). Polly's generative voice gives no word marks, so a
 * line's time is shared among its words by length, with a little extra after punctuation.
 * `bottom`: short chunks (≤ 5 words) on a dark box in the lower third, for full-frame scenes.
 * `side`: bigger chunks (≤ 9 words) beside the app column, with a «live» label above; `low` moves
 * them down when a photo sits beside the app.
 */
function karaoke(lines, { mode = 'bottom', low = false, band = false, duration = 0 } = {}) {
  const side = mode === 'side'
  const maxWords = side ? 9 : 5
  const maxChars = side ? 46 : 30
  const events = []
  for (const l of lines) {
    const words = caption(l.text).split(/[ \n]+/).filter(Boolean) // a no-break space keeps a name whole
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
      while (i < timed.length && chunk.length < maxWords && chars + timed[i].w.length < maxChars && !/[.,:;!?]$/.test(chunk[chunk.length - 1].w)) {
        chars += timed[i].w.length + 1
        chunk.push(timed[i++])
      }
      events.push({ start: chunk[0].start, end: chunk[chunk.length - 1].end, text: chunk.map((c) => `{\\kf${Math.max(1, Math.round((c.end - c.start) * 100))}}${c.w}`).join(' ') })
    }
  }
  // Hold each chunk until the next one starts (no flicker in short pauses).
  events.forEach((e, i) => { if (events[i + 1] && events[i + 1].start - e.end < 0.6) e.end = events[i + 1].start })
  const style = side ? (low ? 'SideLow' : 'Side') : band ? 'Band' : 'Word'
  const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Word,Segoe UI Black,62,&H0099D334,&H00FFFFFF,&H260A0B07,&H00000000,0,0,0,0,100,100,0,0,3,16,0,2,120,120,58,1
Style: Band,Segoe UI Black,58,&H0099D334,&H00FFFFFF,&H260A0B07,&H00000000,0,0,0,0,100,100,0,0,3,14,0,2,120,120,34,1
Style: Side,Segoe UI Black,74,&H0099D334,&H00FFFFFF,&H00100B07,&H99000000,0,0,0,0,100,100,0,0,1,0,3,4,${SIDE_X},90,0,1
Style: SideLow,Segoe UI Black,64,&H0099D334,&H00FFFFFF,&H00100B07,&H99000000,0,0,0,0,100,100,0,0,1,0,3,1,${SIDE_X},90,120,1
Style: Label,Segoe UI Semibold,30,&H0051C4F5,&H0051C4F5,&H00100B07,&H00000000,0,0,0,0,100,100,3,0,1,0,0,7,${SIDE_X},90,90,1
\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`
  const label = side ? [`Dialogue: 1,${assTime(0)},${assTime(duration)},Label,,0,0,0,,● LIVE · closer.amplify.app`] : []
  return head + [...label, ...events.map((e) => `Dialogue: 0,${assTime(e.start)},${assTime(e.end)},${style},,0,0,0,,${e.text}`)].join('\n') + '\n'
}

/**
 * The camera, as ffmpeg expressions of t: zoom in while the cursor travels to a target, hold, ease
 * out; pan between targets. Shots closer than 0.8 s apart are one move. The input is upscaled 2×
 * first so the crop moves in half pixels (zoompan rounds to whole pixels, which looks jittery).
 */
function camera(shots, w = 1920, h = 1080, dx = 0, d = 10) {
  // A slow push-in under everything (5 % over the scene), so the picture is never still.
  shots = shots?.length ? shots : [{ t: 0, x: dx + w / 2, y: h / 2, zoom: 1, hold: 0 }]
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
  const z = `1+${(0.05 / d).toFixed(5)}*it${groups.map((g) => `+${(g.zoom - 1).toFixed(2)}*${ramp(g.start, 0.7)}*${ease(`clip((${g.end.toFixed(2)}-it)/0.6,0,1)`)}`).join('')}`
  const off = { x: dx, y: 0 }
  const axis = (k) => `${((shots[0][k] - off[k]) * 2).toFixed(1)}${shots.slice(1).map((c, i) => `+${((c[k] - shots[i][k]) * 2).toFixed(1)}*${ramp(c.t, 0.7)}`).join('')}`
  return `,scale=${w * 2}:${h * 2}:flags=lanczos,zoompan=z='${z}':x='clip(${axis('x')}-iw/zoom/2,0,iw-iw/zoom)':y='clip(${axis('y')}-ih/zoom/2,0,ih-ih/zoom)':d=1:s=${w}x${h}:fps=30`
}

/** The panels (panels.mjs) over the magnifier's place: each plays its frames, holds the last, fades. */
function panelChain(panels, first) {
  let chain = ''
  panels.forEach((p, i) => {
    const len = p.to - p.from
    chain += `${i ? '' : 'null'}[pb${i}];[${first + i}:v]format=rgba,tpad=stop_mode=clone:stop_duration=30,trim=duration=${len.toFixed(3)},fade=t=out:st=${(len - 0.2).toFixed(3)}:d=0.2:alpha=1,setpts=PTS-STARTPTS+${p.from.toFixed(3)}/TB[pn${i}];[pb${i}][pn${i}]overlay=${CALLOUT.x - CALLOUT.pad}:${CALLOUT.y - CALLOUT.pad}:eof_action=pass`
  })
  return chain && `${chain},`
}

/** How much of the groove plays under each scene (0 = pad only, 1 = full). */
const ENERGY = { '00-intro': 0.12, '01-hook': 0.45, '02-problem': 0.6, '03-today': 0.7, '04-log': 0.75, '05-receipt': 0.75, '06-shortcut': 0.85, '07-agent': 0.85, '08-family': 0.9, '08-startup': 0.9, '09-wealth': 0.9, '10-architecture': 0.6, '11-speed': 1, '12a-aha': 0.2, '12-aha': 0.85, '13-close': 0.8, '14-close': 0.35, '15-end': 1 }

mkdirSync(OUT, { recursive: true })
const SEG = join(BUILD, 'segments')
mkdirSync(SEG, { recursive: true })

const all = []
let clock = 0
const list = []
const voices = []
const marks = { cuts: [], clicks: [], impacts: [], energy: [] }
for (const scene of SCENES) {
  const t = timing[scene.id]
  const onCamera = scene.kind === 'camera'
  const { offset, camera: recorded = [], clicks: allClicks = [] } = onCamera ? { offset: 0 } : JSON.parse(readFileSync(join(BUILD, 'video', `${scene.id}.json`), 'utf8'))
  const clicks = allClicks.filter((c) => c < t.duration)
  // The app column is never zoomed (the app spans it, so any zoom crops its edges): its camera
  // shots drive the magnifier beside it instead. Full-frame scenes zoom.
  const shots = recorded
  if (clock > 0) marks.cuts.push(clock)
  marks.clicks.push(...clicks.map((c) => c + clock))
  marks.energy.push({ at: clock, value: ENERGY[scene.id] ?? 0.6 })
  if (scene.id === '02-problem') marks.impacts.push(clock + t.lines[0].start)
  if (scene.id === '12a-aha') marks.impacts.push(clock + t.lines[0].start + 0.1)
  if (scene.id === '15-end') marks.impacts.push(clock + 0.05)
  const cues = t.lines.map((l) => ({ start: l.start, end: l.end + 0.15, text: wrap(caption(l.text).replaceAll('\u00a0', ' ')) }))
  const side = scene.kind === 'app' && scene.layout !== 'full'
  const framed = scene.kind === 'app' && scene.layout === 'full'
  writeFileSync(join(SEG, `${scene.id}.ass`), karaoke(t.lines, { mode: side ? 'side' : 'bottom', low: side, band: framed, duration: t.duration }))
  all.push(...cues.map((c) => ({ ...c, start: c.start + clock, end: c.end + clock })))
  // Whole frames, so the joins between scenes keep a steady 1/30 s cadence.
  const d = Math.round(t.duration * 30) / 30
  const base = `[0:v]fps=30,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#070b0a,tpad=stop_mode=clone:stop_duration=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS`
  // Scene changes move instead of dipping to black: each scene ends pushing in, blurred, and the
  // next one starts the same way and settles. No fade at the joins (it showed as a black frame).
  const punch = `zoompan=z='1+0.14*pow(clip(1-it/0.32,0,1),2)+0.14*pow(clip((it-${(d - 0.32).toFixed(3)})/0.32,0,1),2)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=30,gblur=sigma=12:enable='lt(t,0.12)+gt(t,${(d - 0.12).toFixed(3)})'`
  const last = scene === SCENES[SCENES.length - 1]
  const out0 = 0.35 // only the film itself fades, at its end: the joins are the push-in and blur
  const finish = `${punch}${last ? `,fade=t=out:st=${(d - out0).toFixed(3)}:d=${out0}` : ''},subtitles=${scene.id}.ass:fontsdir='C\\:/Windows/Fonts'[v]`
  // Side layout: the app column (with its camera) on the backdrop, the captions beside it, and an
  // optional photo (the receipt) above them.
  // Full-width app scenes (a desktop page) sit in a frame, scaled to 1600×900, so the captions
  // get a band of their own below the page and never cover its text.
  const photoIn = scene.photo && clicks.length ? Math.min(d - 1, clicks[0] + 0.3) : 0
  const inputs = 3 + (scene.photo ? 1 : 0)
  const panels = side ? (PANELS[scene.id] ?? []).map((p, i) => ({ ...p, to: Math.min(p.to, d), dir: join(BUILD, 'panels', `${scene.id}-${i}`) })).filter((p) => existsSync(p.dir)) : []
  const magnifier = side && !scene.photo ? callouts(recorded, d, inputs, inputs + 1, panels) : { chain: '[src]nullsink;[m0]copy[mc];', n: 0 }
  const video = framed
    ? `${base}${camera(shots, 1920, 1080, 0, d)},scale=${FRAME.width}:${FRAME.height}:flags=lanczos[app];[2:v]fps=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS[bg];[bg][app]overlay=${FRAME.x}:${FRAME.y},${finish}`
    : !side
    ? // Javier on camera arrives framed and moving (camera.py): no camera of ours on top.
        onCamera ? `${base},${finish}` : `${base}${camera(shots, 1920, 1080, 0, d)},${finish}`
    : `${base},split=2[col][src];[col]crop=${COLUMN.width}:1080:${COLUMN.from}:0,scale=${COLUMN.width * 2}:2160:flags=lanczos,zoompan=z='1+${(0.035 / d).toFixed(5)}*it':x='iw/2-iw/zoom/2':y=0:d=1:s=${COLUMN.width}x1080:fps=30[app];[2:v]fps=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS[bg];[bg][app]overlay=${COLUMN.at}:0[m0];` +
      (scene.photo
        ? `[src]nullsink;[3:v]crop=520:540:0:0,scale=-1:600,fps=30,trim=duration=${d.toFixed(3)},setpts=PTS-STARTPTS,format=rgba,fade=t=in:st=${photoIn.toFixed(2)}:d=0.45:alpha=1,fade=t=out:st=${(d - 0.45).toFixed(3)}:d=0.45:alpha=1[ph];[m0][ph]overlay=${SIDE_X}:160[m1];[m1]`
        : `${magnifier.chain}[mc]${panelChain(panels, inputs + (magnifier.n ? 2 : 0))}`) + finish
  const loop = (f) => ['-loop', '1', '-framerate', '30', '-i', f]
  const extra = framed
    ? loop(join(BUILD, 'fullbg.png'))
    : side
    ? [...loop(join(BUILD, 'appbg.png')), ...(scene.photo ? loop(join(DIR, '..', scene.photo)) : []), ...(magnifier.n ? [...loop(join(BUILD, 'callout-mask.png')), ...loop(join(BUILD, 'callout-frame.png'))] : []), ...panels.flatMap((p) => ['-framerate', '30', '-i', join(p.dir, '%03d.png')])]
    : []
  const out = `${scene.id}.ts`
  if (!ONLY || ONLY.includes(scene.id)) execFileSync(
    ffmpeg,
    ['-y', '-hide_banner', '-loglevel', 'error', '-ss', offset.toFixed(3), '-i', onCamera ? join(CAMERA, `${scene.id}.mp4`) : join(BUILD, 'video', `${scene.id}.webm`), '-i', join(BUILD, 'audio', scene.id, 'scene.wav'), ...extra,
      '-filter_complex', video, '-map', '[v]', '-an', '-t', d.toFixed(3),
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-threads', '4', '-pix_fmt', 'yuv420p', '-r', '30', out],
    { cwd: SEG, stdio: ['ignore', 'inherit', 'inherit'] },
  )
  list.push(`file '${out}'`)
  voices.push({ file: join(BUILD, 'audio', scene.id, 'scene.wav'), d })
  clock += d
  console.log(`${scene.id.padEnd(18)} ${d.toFixed(1)} s`)
}
// Segments are MPEG-TS, which repeats the stream headers in-band, so they join by stream copy:
// no second encode and one file open at a time (decoding all 13 at once ran the PC out of memory).
writeFileSync(join(SEG, 'list.txt'), list.join('\n'))
execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-c', 'copy', 'joined.mp4'], { cwd: SEG, stdio: 'inherit' })
// The voice joins apart, as PCM, each scene cut or padded to its picture's exact length: AAC in
// each segment ran a few ms long, and those gaps added up to 29.95 fps over the film.
execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...voices.flatMap((v) => ['-i', v.file]),
  '-filter_complex', `${voices.map((v, i) => `[${i}:a]aresample=48000,apad,atrim=0:${v.d.toFixed(4)},asetpts=PTS-STARTPTS[a${i}]`).join(';')};${voices.map((_, i) => `[a${i}]`).join('')}concat=n=${voices.length}:v=0:a=1[a]`,
  '-map', '[a]', '-ac', '2', 'voice.wav'], { cwd: SEG, stdio: 'inherit' })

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
run(['-loglevel', 'error', '-i', 'voice.wav', '-i', 'music.wav', '-i', 'sfx.wav',
  '-filter_complex', '[0:a]asplit=3[v][key][vs];[1:a]volume=0.19[m];[m][key]sidechaincompress=threshold=0.02:ratio=6:attack=30:release=450[d0];[d0]asplit[duck][ds];[2:a]volume=0.4[fx];[v][duck][fx]amix=inputs=3:normalize=0[a]',
  '-map', '[a]', 'mix.wav', '-map', '[vs]', 'stem-voice.wav', '-map', '[ds]', 'stem-music.wav'])
// 2) Loudness for YouTube, in two passes: measure, then normalize linearly to -14 LUFS, peak -2 dBTP.
const target = 'I=-14:TP=-2:LRA=11'
const probe = spawnSync(ffmpeg, ['-hide_banner', '-nostats', '-i', 'mix.wav', '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-'], { cwd: SEG, encoding: 'utf8' }).stderr
const ln = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1))
const norm = `loudnorm=${target}:measured_I=${ln.input_i}:measured_TP=${ln.input_tp}:measured_LRA=${ln.input_lra}:measured_thresh=${ln.input_thresh}:offset=${ln.target_offset}:linear=true`
// A limiter at 4× the sample rate, a 16 kHz low-pass and a second limiter keep the AAC file under
// −1 dBTP (the native encoder overshot by up to 2 dB on the SFX transients).
run(['-loglevel', 'error', '-i', 'joined.mp4', '-i', 'mix.wav', '-af', `${norm},aresample=192000,alimiter=limit=0.75:attack=1:release=50:level=false,aresample=48000,lowpass=f=16000,alimiter=limit=0.7:level=false`, '-ar', '48000',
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
  'This video is generated from code in the repo (video/): my own voice and face where you see me, the rest narrated by an AI voice (Amazon Polly), the live app recorded with Playwright, music synthesized in code, edited with ffmpeg.',
].join('\n') + '\n')
writeFileSync(join(OUT, 'closer-demo.srt'), srt(all))
const m = Math.floor(clock / 60)
console.log(`video/out/closer-demo.mp4 · ${m}:${String(Math.round(clock % 60)).padStart(2, '0')} · captions in closer-demo.srt`)
