// Music and sound effects for the demo video, synthesized from code: no samples, no licences.
// writeMusic() renders an original 96 BPM bed (Am–F–C–G) whose energy follows the scenes;
// writeSfx() renders whooshes on scene cuts, soft pops on clicks and a low impact on big reveals.
// Both write 48 kHz 16-bit stereo WAV files that compose.mjs mixes under the voice.
import { writeFileSync } from 'node:fs'

const RATE = 48000
const TAU = Math.PI * 2

function wav(path, left, right) {
  const n = left.length
  const buf = Buffer.alloc(44 + n * 4)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 4, 4)
  buf.write('WAVEfmt ', 8)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(RATE, 24)
  buf.writeUInt32LE(RATE * 4, 28)
  buf.writeUInt16LE(4, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 4, 40)
  let peak = 1e-9
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
  const g = 0.89 / peak
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i] * g)) * 32767), 44 + i * 4)
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i] * g)) * 32767), 46 + i * 4)
  }
  writeFileSync(path, buf)
}

// A soft saw: the first eight harmonics, read from a table.
const TABLE = new Float32Array(4096)
for (let i = 0; i < TABLE.length; i++) {
  let s = 0
  for (let h = 1; h <= 8; h++) s += Math.sin((TAU * h * i) / TABLE.length) / (h * 1.3)
  TABLE[i] = s * 0.55
}
const saw = (phase) => TABLE[Math.floor((phase - Math.floor(phase)) * TABLE.length)]
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

// Am – F – C – G, one bar each (MIDI notes of the pad voicing, bass root).
const CHORDS = [
  { pad: [57, 60, 64, 69], bass: 33 },
  { pad: [57, 60, 65, 69], bass: 29 },
  { pad: [55, 60, 64, 67], bass: 36 },
  { pad: [55, 59, 62, 67], bass: 31 },
]
const BPM = 96
const BEAT = 60 / BPM
const BAR = BEAT * 4

/**
 * @param {string} path
 * @param {number} duration seconds
 * @param {(t: number) => number} energy 0 (pad only) … 1 (full groove), per second
 */
export function writeMusic(path, duration, energy) {
  const n = Math.ceil(duration * RATE)
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  const padPhase = new Float64Array(16)
  let lpL = 0
  let lpR = 0
  let bassPhase = 0
  let noise = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    const e = energy(t)
    const bar = Math.floor(t / BAR)
    const chord = CHORDS[bar % 4]
    const inBar = t - bar * BAR
    const beat = Math.floor(inBar / BEAT)
    const inBeat = inBar - beat * BEAT
    // Pad: two detuned voices per note, one per side, through a lowpass that opens with energy.
    let pl = 0
    let pr = 0
    chord.pad.forEach((m, k) => {
      const f = hz(m)
      padPhase[k * 2] += (f * 1.003) / RATE
      padPhase[k * 2 + 1] += (f * 0.997) / RATE
      pl += saw(padPhase[k * 2])
      pr += saw(padPhase[k * 2 + 1])
    })
    const swell = 0.75 + 0.25 * Math.sin((TAU * inBar) / BAR - Math.PI / 2)
    const cut = 0.035 + 0.06 * e
    lpL += cut * (pl - lpL)
    lpR += cut * (pr - lpR)
    let l = lpL * 0.16 * swell
    let r = lpR * 0.16 * swell
    // Bass: a sine on the root, pulsing on eighths, only once the groove is in.
    if (e > 0.25) {
      bassPhase += hz(chord.bass + 12) / RATE
      const eighth = inBeat % (BEAT / 2)
      const env = Math.exp(-eighth * 7) * smooth((e - 0.25) / 0.3)
      const b = Math.sin(TAU * bassPhase) * env * 0.42
      l += b
      r += b
    }
    // Kick on every beat, soft.
    if (e > 0.45) {
      const k = Math.sin(TAU * (45 * inBeat + 40 * (1 - Math.exp(-inBeat * 30)))) * Math.exp(-inBeat * 9) * 0.55 * smooth((e - 0.45) / 0.3)
      l += k
      r += k
    }
    // Off-beat hats: high-passed noise.
    if (e > 0.6) {
      const x = Math.random() * 2 - 1
      const hp = x - noise
      noise = x
      const off = (inBeat + BEAT / 2) % BEAT
      const h = hp * Math.exp(-off * 60) * 0.12 * smooth((e - 0.6) / 0.3)
      l += h * 0.8
      r += h
    }
    // Pluck arpeggio on sixteenths, chord tones up an octave.
    if (e > 0.35) {
      const step = Math.floor(inBar / (BEAT / 4))
      const inStep = inBar - step * (BEAT / 4)
      const note = chord.pad[[0, 2, 1, 3][step % 4]] + 12
      const p = Math.sin(TAU * hz(note) * inStep) * Math.exp(-inStep * 18) * 0.07 * smooth((e - 0.35) / 0.3)
      const pan = step % 2 ? 0.7 : 1
      l += p * pan
      r += p * (1.7 - pan)
    }
    L[i] = l
    R[i] = r
  }
  // Room: a short stereo feedback delay.
  const d1 = Math.round(0.137 * RATE)
  const d2 = Math.round(0.191 * RATE)
  for (let i = Math.max(d1, d2); i < n; i++) {
    L[i] += R[i - d2] * 0.22
    R[i] += L[i - d1] * 0.22
  }
  // Fade in and out.
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    const g = smooth(t / 1.5) * smooth((duration - t) / 3)
    L[i] *= g
    R[i] *= g
  }
  wav(path, L, R)
}

/**
 * @param {string} path
 * @param {number} duration seconds
 * @param {{ cuts: number[], clicks: number[], impacts: number[] }} at seconds
 */
export function writeSfx(path, duration, { cuts, clicks, impacts }) {
  const n = Math.ceil(duration * RATE)
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  // Whoosh: noise through a band-pass whose centre sweeps up then down, peaking on the cut.
  for (const c of cuts) {
    const from = Math.max(0, Math.floor((c - 0.45) * RATE))
    const to = Math.min(n, Math.floor((c + 0.35) * RATE))
    let lo = 0
    let bp = 0
    for (let i = from; i < to; i++) {
      const x = (i / RATE - (c - 0.45)) / 0.8
      const centre = 300 + 3200 * Math.sin(Math.PI * x)
      const f = 2 * Math.sin((Math.PI * centre) / RATE)
      const input = Math.random() * 2 - 1
      lo += f * bp
      const hi = input - lo - 0.5 * bp
      bp += f * hi
      const env = Math.sin(Math.PI * x) ** 2 * 0.5
      const pan = 0.5 + 0.5 * Math.cos(Math.PI * x)
      L[i] += bp * env * (1.2 - pan * 0.4)
      R[i] += bp * env * (0.8 + pan * 0.4)
    }
  }
  // Pop: a short falling sine.
  for (const c of clicks) {
    const from = Math.floor(c * RATE)
    for (let i = from; i < Math.min(n, from + RATE * 0.09); i++) {
      const s = (i - from) / RATE
      const v = Math.sin(TAU * (1100 * s - 2500 * s * s)) * Math.exp(-s * 55) * 0.35
      L[i] += v
      R[i] += v
    }
  }
  // Impact: a sub drop with a noise transient.
  for (const c of impacts) {
    const from = Math.floor(c * RATE)
    for (let i = from; i < Math.min(n, from + RATE * 1.4); i++) {
      const s = (i - from) / RATE
      const v = Math.sin(TAU * (38 * s + 50 * (1 - Math.exp(-s * 12)) / 12)) * Math.exp(-s * 3) * 0.9 + (Math.random() * 2 - 1) * Math.exp(-s * 40) * 0.25
      L[i] += v
      R[i] += v
    }
  }
  wav(path, L, R)
}
