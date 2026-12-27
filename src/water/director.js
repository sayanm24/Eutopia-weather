// The show director: it decides what the water does, and when. Pure numbers, no graphics (tests/water.test.js).
// Water needs time to rise, so nothing is launched on the beat: a jet leaves early enough for its top, or its landing,
// to fall on the beat. The song is planned in phrases of 4, 8 and 16 beats, and big moments always follow a calm one.

import { strokes } from '../music/taal.js'
import { FALLS, LOOKS, RAINS } from './looks.js'
import { FLOW, FLOWS, GENTLE, hash, push, SHOT, SHOTS, swing } from './moves.js'

export const G = 5 // a little slower than real, so jets a few units tall feel as tall as buildings
export const JETS = 48
export const STRIDE = 8 // x z · vx vy vz · flow radius spare
export const VALVES = 128
export const TINTS = 8 // colours across the lip of the waterfall
export const BEAMS = 8 // stage lights over the speakers
/* The waterfall: half its width, and the shelves of rock it meets [x, half width, height]. The rendered cliff has the same. */
export const FALL = 3.4
export const LEDGE = [[-0.95, 0.62, 2.42], [0.95, 0.78, 1.62], [-2.55, 0.42, 1.25], [2.75, 0.42, 2.15], [0.05, 0.35, 2.95]]
export const riseTime = (h) => Math.sqrt((2 * h) / G)
export const speedFor = (h) => Math.sqrt(2 * G * Math.max(0, h))
export const airTime = (h) => 2 * riseTime(h)

const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t

/* Where the nozzles stand, -1..1 across and in depth. i = 0..1 along the row, j = number. */
export const FORMATIONS = {
  line: (i) => [i * 2 - 1, 0],
  arc: (i) => [i * 2 - 1, 0.7 - 1.3 * (1 - (i * 2 - 1) ** 2)],
  circle: (i) => [Math.cos(i * 6.2832) * 0.72, Math.sin(i * 6.2832) * 0.8],
  spiral: (i) => { const a = i * 12.566; const r = 0.14 + 0.72 * i; return [Math.cos(a) * r, Math.sin(a) * r] },
  fan: (i) => [(i * 2 - 1) * 0.5, -0.1 + 0.3 * Math.abs(i * 2 - 1)],
  wave: (i) => [i * 2 - 1, Math.sin(i * 9.42) * 0.55],
  swords: (i, j) => [(j % 2 ? 1 : -1) * (0.95 - Math.floor(j / 2) / 24 * 0.75), (j % 4) * 0.22 - 0.33],
  lotus: (i) => { const a = i * 6.2832; const r = 0.34 + 0.5 * Math.abs(Math.cos(a * 4)); return [Math.cos(a) * r, Math.sin(a) * r] },
  diamond: (i) => { const p = i * 4; const q = Math.floor(p) % 4; const t = p - Math.floor(p); const C = [[-0.85, 0], [0, 0.8], [0.85, 0], [0, -0.8]]; const a = C[q]; const b = C[(q + 1) % 4]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)] },
  star: (i) => { const a = i * 6.2832 - 1.5708; const r = 0.42 + 0.44 * (1 - Math.abs(((i * 5) % 1) * 2 - 1)); return [Math.cos(a) * r, Math.sin(a) * r] },
  heart: (i) => { const a = i * 6.2832; return [Math.sin(a) ** 3 * 0.86, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * 0.85] },
  infinity: (i) => { const a = i * 6.2832; const d = 1 + Math.sin(a) ** 2; return [Math.cos(a) / d * 0.96, Math.sin(a) * Math.cos(a) / d * 1.9] },
  rows: (i, j) => [(Math.floor(j / 3) / 15) * 2 - 1, ((j % 3) - 1) * 0.6],
  chevron: (i) => [i * 2 - 1, 0.7 - 1.3 * Math.abs(i * 2 - 1)],
  curtain: (i, j) => [i * 2 - 1, j % 2 ? -0.32 : -0.5],
  centre: (i, j) => { const ring = j < 6 ? 0.05 : j < 18 ? 0.24 : 0.62; const n = j < 6 ? 6 : j < 18 ? 12 : 30; const a = ((j < 6 ? j : j < 18 ? j - 6 : j - 18) / n) * 6.2832; return [Math.cos(a) * ring, Math.sin(a) * ring] },
}

/* What each part of a song asks for: where the nozzles stand, which kinds of movement (moves.js), how high, how many of them. */
const PLANS = {
  intro: { forms: ['centre', 'circle', 'arc', 'heart', 'lotus'], feel: ['soft'], h: 1.1, some: 0.4 },
  quiet: { forms: ['centre', 'arc', 'spiral', 'circle', 'wave', 'heart', 'infinity', 'lotus'], feel: ['soft'], h: 1.55, some: 0.7 },
  verse: { forms: ['line', 'arc', 'circle', 'spiral', 'wave', 'fan', 'swords', 'centre', 'diamond', 'infinity', 'rows', 'chevron'], feel: ['low'], h: 2.3, some: 1 },
  lift: { forms: ['arc', 'line', 'circle', 'fan', 'swords', 'wave', 'star', 'chevron', 'lotus'], feel: ['low', 'high'], h: 2.9, some: 1 },
  build: { forms: ['line', 'arc', 'wave', 'circle', 'rows'], feel: ['low'], h: 2.3, some: 1 },
  drop: { forms: ['line', 'curtain', 'circle', 'centre', 'swords', 'arc', 'wave', 'spiral', 'star', 'diamond', 'rows', 'chevron'], feel: ['burst'], h: 3.2, some: 0.95 },
  end: { forms: ['centre'], feel: ['soft'], h: 0.9, some: 0.3 },
}
/* An Indian song stands in its own figures and comes back most often to its own movements. */
const DESI = {
  bhajani: { forms: ['lotus', 'circle', 'centre', 'arc', 'star'], own: ['aarti', 'breathe', 'bow', 'prayer', 'halo', 'lanterns', 'candle'], feel: ['soft', 'low'] },
  dhol: { forms: ['swords', 'line', 'arc', 'wave', 'rows', 'chevron'], own: ['dholak', 'bhangra', 'thumka', 'pistons', 'dhamaal', 'latkan'] },
  tasha: { forms: ['swords', 'line', 'circle', 'centre', 'chevron', 'star'], own: ['nagada', 'dholak', 'cannon', 'hammer', 'tornado', 'quake'] },
  alaap: { forms: ['arc', 'wave', 'centre', 'lotus', 'heart', 'infinity'], own: ['meend', 'breathe', 'sigh', 'willow', 'tanpura', 'memory', 'tide'], feel: ['soft'] },
  keherwa: { forms: ['arc', 'line', 'lotus', 'wave', 'fan', 'diamond', 'infinity'], own: ['sway', 'dholak', 'jhoola', 'meend', 'thumka', 'chakri'] },
  dadra: { forms: ['arc', 'circle', 'lotus', 'wave', 'heart'], own: ['whirl', 'chakri', 'jhoola', 'pendulum', 'helix', 'compass'] },
}

const hsl = (h, s, l) => { const f = (n) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return [f(0), f(8), f(4)].map((v) => v ** 2.2) }
// Lamp hues for each mood, chosen so neighbours blend into a third clean colour and never into grey.
const LAMPS = {
  chill: [0.49, 0.58, 0.75], sad: [0.6, 0.53, 0.69], romantic: [0.925, 0.8, 0.07], happy: [0.095, 0.01, 0.9, 0.47], party: [0.88, 0.53, 0.74, 0.05],
  rage: [0.995, 0.045, 0.965], epic: [0.1, 0.58, 0.035], devotional: [0.075, 0.12, 0.93], dreamy: [0.74, 0.61, 0.88],
}
/** 2–4 lamp colours for the song. The song turns them a little, so two of a kind differ. */
export function lampColours(mode, seed = 0) {
  const turn = (hash(seed + 3) - 0.5) * (mode === 'rage' ? 0.012 : 0.04)
  return (LAMPS[mode] || LAMPS.chill).map((h, i) => hsl((h + turn + 1) % 1, mode === 'sad' ? 0.66 : 0.88, i === 0 ? 0.58 : 0.55))
}

/** Which part of the song this is. Tuned songs say it themselves; otherwise the usual 32-beat shape is followed. */
export function sectionAt(song, beat) {
  const pos = song.timeOf(beat)
  const unit = Math.floor(beat / 8)
  if (song.dur > 50 && pos > song.dur - 10) return { name: 'end', k: clamp((pos - song.dur + 10) / 10), start: 0 }
  if (beat < 8 && !(song.drops?.some((d) => Math.abs(d - pos) < 1))) return { name: 'intro', k: clamp(beat / 8), start: 0 }
  if (song.drops?.length || song.builds?.length) {
    const spb = 60 / song.bpm
    const last = Math.max(-1, ...song.drops.filter((d) => d <= pos + 0.06))
    if (last >= 0 && pos - last < 24 * spb) return { name: 'drop', k: clamp((pos - last) / (24 * spb)), start: song.indexAt(last) }
    const next = Math.min(1e9, ...song.drops.filter((d) => d > pos + 0.06))
    const build = Math.max(-1, ...song.builds.filter((b) => b <= pos + 0.06))
    if (build > last && next < 1e9) return { name: 'build', k: clamp((pos - build) / Math.max(1, next - build)), start: song.indexAt(build) }
    return { name: last >= 0 && pos - last < 32 * spb ? 'quiet' : unit % 4 === 3 ? 'lift' : 'verse', k: (beat % 8) / 8, start: unit * 8 }
  }
  const desi = song.taal // mukhda, antara and back; a banger returns to its hook at once, a bhajan climbs slowly
  if (desi) { const S = song.energy >= 0.75 ? ['build', 'drop', 'verse', 'build', 'drop', 'drop', 'quiet'] : desi.id === 'bhajani' ? ['verse', 'lift', 'build', 'drop', 'verse', 'quiet'] : desi.id === 'alaap' ? ['quiet', 'verse', 'lift', 'build', 'drop'] : ['verse', 'build', 'drop', 'verse', 'lift', 'build', 'drop', 'quiet']; return { name: S[(unit - 1) % S.length], k: (beat % 8) / 8, start: unit * 8 } }
  // Every song gathers and bursts again and again; how strongly is its energy's to say.
  const shape = song.energy < 0.45 ? ['verse', 'lift', 'build', 'drop', 'quiet']
    : song.energy < 0.75 ? ['verse', 'build', 'drop', 'verse', 'lift', 'build', 'drop', 'quiet']
      : ['build', 'drop', 'verse', 'build', 'drop', 'drop', 'quiet']
  return { name: shape[(unit - 1) % shape.length], k: (beat % 8) / 8, start: unit * 8 }
}

export class Director {
  constructor(seed = 1) {
    this.seed = seed
    this.jets = new Float32Array(JETS * STRIDE)
    this.now = Array.from({ length: JETS }, (_, j) => ({ x: 0, z: 0, h: 0, lx: 0, lz: 0, on: 0, gate: hash(j * 3.7) }))
    this.lamps = Array.from({ length: 8 }, () => ({ x: 0, z: 0, r: 2, i: 0, c: [0, 0, 0] }))
    this.valves = new Uint8Array(VALVES)
    this.queue = [] // things already decided, by the song time at which they leave
    this.seen = new Map() // how often each movement and figure has been used
    this.tint = new Uint8Array(TINTS * 4); this.hue = new Float32Array(TINTS * 3); this.fell = [] // colour of the water at the lip, and what has reached the foot
    this.beams = Array.from({ length: BEAMS }, (_, i) => ({ s: [(i - 3.5) * 1.5, 8.3, -6.8], i: 0 })) // stage lights: where they hang
    this.feel = 'soft'; this.count = 0
    this.events = [] // for the engine, emptied by it every step
    this.span = 4; this.depth = 1.7; this.top = 4.6
    this.power = 0; this.scene = 'grand'; this.clockTime = 0; this.beatsSeen = 0
    this.reset()
  }

  /** A seek, a new song or a long wait: forget the plan, never the water already in the air. */
  reset() { this.queue.length = 0; this.planned = null; this.phrase = null; this.pos = null; this.lastHit = null }

  /** Better beats arrived while the song plays: the show goes on, and everything planned by beat number moves to the new count. */
  recount(song) {
    const here = song.indexAt(song.pos); const k = song.bpm / (this.pace || song.bpm); const to = (b) => here + (b - this.here) * k
    this.planned = Math.max(Math.floor(to(this.planned)), Math.floor(here))
    for (const ph of new Set([this.phrase, this.next, ...this.plan.map((p) => p.ph)])) if (ph) { ph.start = Math.round(to(ph.start)); ph.end = Math.max(ph.start + 1, Math.round(to(ph.end))) }
    if (this.lastHit != null) this.lastHit = Math.floor(here)
  }

  /** Which kind of beat this is: soft (emotional), low (ordinary), high (strong) or burst (the beat has just gone up). */
  feelOf(song, name) {
    const calm = song.energy < 0.45 || song.taal?.id === 'alaap'
    if (name === 'intro' || name === 'quiet' || name === 'end') return 'soft'
    if (name === 'drop') return calm ? 'low' : 'high' // the first bar of it is a burst: see pickPhrase and burst()
    if (name === 'lift') return calm ? 'soft' : song.energy > 0.6 ? 'high' : 'low'
    return calm ? 'soft' : 'low'
  }

  /** The movement of this list that has rested longest, so a song walks through the whole vocabulary before it repeats one. */
  rest(list, salt) {
    let best = list[0]; let least = Infinity
    for (let n = 0; n < list.length; n++) { const v = (this.seen.get(list[n]) || 0) + hash(salt + n * 7.7) * 0.9; if (v < least) { least = v; best = list[n] } }
    this.seen.set(best, (this.seen.get(best) || 0) + 1); return best
  }

  pickPhrase(name, song, beat, len) {
    const D = song.taal && name !== 'end' ? DESI[song.taal.id] : null; const plan = { ...PLANS[name], ...(D && { forms: D.forms }) }; const salt = this.seed * 0.37 + beat * 1.93
    const feel = this.feelOf(song, name); const kinds = new Set(name === 'lift' || name === 'build' ? [feel, 'low'] : [feel])
    let pool = [...kinds].flatMap((k) => Object.keys(FLOWS[k]))
    if (name === 'drop' && feel === 'high') pool = Object.keys(FLOWS.burst).concat(hash(salt * 2.1) > 0.6 ? pool : [])
    else if (!song.sharp && !D) pool = GENTLE
    else if (D && hash(salt * 3.3) > 0.55) pool = D.own
    if (this.scene !== 'grand') return { form: 'line', look: this.rest(LOOKS[this.scene][feel], salt), move: 'breathe', feel, name, plan, start: beat, end: beat + len, turn: Math.floor(hash(beat + this.seed) * 4), flip: 1 }
    const forms = plan.forms.filter((f) => f !== this.next?.form); const form = this.rest(forms.length ? forms : plan.forms, salt); const move = this.rest(pool, salt * 1.7)
    return { form, move, feel, name, plan, start: beat, end: beat + len, turn: Math.floor(hash(beat + this.seed) * 4), flip: hash(beat * 3.1 + this.seed) > 0.5 ? 1 : -1 }
  }

  /** A figure thrown over one bar. */
  shoot(song, k, feel, ph, power = 1) {
    const name = this.rest(Object.keys(SHOTS[feel]), this.seed + k * 0.71); const H = this.top * power * lerp(0.84, 1, song.energy)
    for (const [b, j, h, how] of SHOT[name](ph.flip, hash(k * 1.3 + this.seed))) this.throwAt(song.timeOf(k + b), j, H * h, { form: ph.form, ...how })
  }

  /** A jet that is thrown: its top (or its landing) meets song time `at`. */
  throwAt(at, j, h, { lean = 0, leanZ = 0, land = false, out = false, r = 1, dur = 0.42, spread = 0.05, form = null } = {}) {
    const lead = out ? 0 : land ? airTime(h) : riseTime(h) // out: it bursts from the pool on the beat itself
    dur *= 0.88 + 0.3 * hash(j * 5.3 + at) // no two jets stop together
    this.queue.push({ go: at - lead, at, j, h, lean, leanZ, r, dur, spread, form })
  }

  /** One bar of the rise: the water gathers. Higher, closer and quicker as k goes 0 → 1; its last beat holds its breath. */
  rise(song, k, ph, s) {
    const far = clamp(s.k + 0.12); const name = this.rest(Object.keys(SHOTS.rise), this.seed + k * 0.83); const P = lerp(0.72, 1, song.energy) * this.top
    const last = sectionAt(song, k + 4).name === 'drop' ? 3 : 4
    for (const [b, j, h, how] of SHOT[name](ph.flip, hash(k * 1.1 + this.seed), far)) if (b < last) this.throwAt(song.timeOf(k + b), j, P * h, { form: ph.form, ...how })
  }

  /** The beat goes up: the water bursts out of the pool on it, wide spray first, and the towers climb behind. */
  burst(song, k, ph, power = 1) {
    const name = this.rest(Object.keys(SHOTS.burst), this.seed + k * 0.57); const P = power * lerp(0.7, 1, song.energy)
    for (const [b, j, h, how] of SHOT[name](ph.flip, hash(k * 1.7 + this.seed))) this.throwAt(song.timeOf(k + b), j, this.top * h * P, { ...how, r: how.r * lerp(0.85, 1.1, P) })
    this.boom(song.timeOf(k), P)
  }
  boom(at, power) { this.queue.push({ go: at, at, boom: power }) }

  place(form, j) { const p = FORMATIONS[form](j / (JETS - 1), j); return [p[0] * this.span, p[1] * this.depth] }

  planBeat(song, k) {
    const s = sectionAt(song, k); const at = song.timeOf(k)
    const len = s.name === 'drop' ? 4 : s.name === 'end' ? 16 : 8
    if (!this.next || k >= this.next.end || this.next.name !== s.name || k < this.next.start) this.next = this.pickPhrase(s.name, song, k, len - (((k - s.start) % len) + len) % len)
    const ph = this.next; const T = this.top; const e = song.energy
    this.plan.push({ k, at, ph, s })
    const opens = s.name === 'drop' && k === s.start
    if (this.scene !== 'grand') { if (opens) this.boom(at, lerp(0.6, 1, e)); return }
    if (opens) { this.burst(song, k, ph); return }
    if (s.name === 'build' && (k - s.start) % 4 === 0 && !(song.taal && s.k > 0.4 && e > 0.4)) this.rise(song, k, ph, s)
    if (song.taal && s.name !== 'end') { this.taalBeat(song, k, at, ph, s); return }
    if (s.name === 'build') return
    if (!song.sharp && s.name !== 'end') { // the beat is a guess: bursts keep to the start of a bar, nothing small pretends to hit
      if (s.name === 'drop' && (k - s.start) % 4 === 0) this.burst(song, k, ph, 0.8)
      else if (s.name === 'lift' && k % 4 === 0) for (const j of [6, 18, 29, 41]) this.throwAt(at, j, T * 0.55, { lean: ((j / 47) * 2 - 1) * -0.24, r: 0.8, dur: 0.5, form: ph.form })
      return
    }
    if (s.name === 'end') { if (k === Math.ceil(song.indexAt(song.dur - 5.2))) for (let j = 0; j < 6; j++) this.throwAt(at, j, T * 1.12, { r: 1.6, dur: 1.3, spread: 0.06, form: 'centre' }); return }
    // Every bar has a figure of its own; strong songs answer it with short jets on the beats between.
    if ((((k - s.start) % 4) + 4) % 4 === 0) { if (s.name === 'drop' && ((k - s.start) / 4) % 2 === 0) this.burst(song, k, ph, 0.9); else if (s.name !== 'intro') this.shoot(song, k, ph.feel, ph, s.name === 'drop' ? 1 : s.name === 'lift' ? 0.95 : 0.85) } else if (ph.feel === 'high' && e > 0.7) for (const j of [8, 16, 31, 39]) this.throwAt(at, j, 1.4, { r: 0.5, dur: 0.12, land: true, form: ph.form })
  }

  /** One beat of a taal. Deep strokes are tall thick jets from the left hand and the middle, ringing ones thin quick jets from the right. */
  taalBeat(song, k, at, ph, s) {
    const T = this.top; const e = song.energy; const B = song.taal; const spb = song.timeOf(k + 1) - at; const p = ((k % B.n) + B.n) % B.n
    const part = { intro: 0, quiet: 0.35, verse: 0.62, lift: 0.8, build: 0.55 + 0.4 * s.k, drop: 1 }[s.name] ?? 0.5
    if (s.name === 'intro' && p) return
    // Tihai: the phrase that is played three times and ends exactly on sam. It leads into every big part.
    const next = sectionAt(song, k + 4 - (k % 4)); const tihai = e > 0.4 && k % 8 >= 4 && next.name === 'drop' && s.name !== 'drop'
    if (tihai) { const q = k % 4; for (let i = 0; i < 9; i++) { const when = (Math.floor(i / 3) * 1.5 + (i % 3) * 0.5); if (Math.floor(when) !== q) continue; const u = (i % 3) - 1; for (const j of [23 + u * 9 - Math.floor(i / 3) * 3, 24 + u * 9 + Math.floor(i / 3) * 3]) this.throwAt(at + (when - q) * spb, j, T * (0.34 + 0.055 * i), { r: 0.85, dur: 0.2, form: ph.form }) } return }
    if (s.name === 'drop' && k % 4 === 0 && k !== s.start) { this.burst(song, k, ph, 0.88); return }
    // On sam everyone meets; every other bar a figure of the song's own temper is thrown from it.
    if (part > 0.5 && s.name !== 'build' && k % 4 === 0 && (p !== B.sam || (k / 4) % 2)) this.shoot(song, k, ph.feel, ph, lerp(0.6, 1, part))
    if (p === B.sam && part > 0.5) { // sam, the first beat: everyone meets here
      const H = T * lerp(0.55, 1, part) * lerp(0.75, 1, e)
      if (B.id === 'bhajani' || B.id === 'alaap') { for (let j = 0; j < 6; j++) this.throwAt(at, j, H, { r: 1.25, dur: 0.95, spread: 0.06, form: 'centre' }); if (part > 0.7) for (let j = 0; j < JETS; j += 6) { const a = (j / 48) * 6.2832; this.throwAt(at + spb, j, H * 0.5, { lean: Math.cos(a) * 0.34, leanZ: Math.sin(a) * 0.3, r: 0.8, form: 'lotus' }) } } else for (const j of [15, 20, 27, 32]) this.throwAt(at, j, H * 0.8, { r: 1.1, dur: 0.5, form: ph.form })
      return
    }
    const quiet = p === B.khali ? 0.6 : 1 // khali, the empty beat: the left hand rests
    for (const [off, pow, hand] of strokes(B, k)) {
      const P = pow * part * quiet; if (P < (e > 0.7 ? 0.3 : 0.36)) continue
      const when = at + off * spb; const turn = Math.floor(hash(k * 1.7 + off * 9) * 3)
      if (!hand) for (const j of [5 + turn, 11 + turn, 36 - turn, 42 - turn]) this.throwAt(when, j, T * lerp(0.4, 0.9, P) * lerp(0.7, 1, e), { lean: (j < 24 ? 1 : -1) * 0.12, r: 1.15, dur: 0.34, form: ph.form })
      else for (const j of [17 + turn * 2, 30 - turn * 2]) this.throwAt(when, j, lerp(1.1, 2.6, P) * lerp(0.75, 1.1, e), { lean: (j < 24 ? -1 : 1) * 0.22, r: 0.55, dur: 0.13, land: false, form: ph.form })
    }
  }

  /**
   * One fixed step. song: { pos, bpm, sharp, running, dur, energy, timeOf(beat), indexAt(sec), builds, drops }.
   * Fills jets, lamps and valves, and adds events: { t: 'shot' | 'land' | 'beat' | 'boom', … }.
   */
  step(dt, song) {
    this.clockTime += dt
    this.events.length = 0; this.booming = 0
    const playing = song.running && song.bpm > 0
    if (playing) {
      const last = this.pos
      if (last == null || song.pos < last - 0.3 || song.pos > last + 0.6) { this.reset(); this.plan = []; this.next = null; this.planned = Math.floor(song.indexAt(song.pos)) } else if (song.rev !== this.rev) this.recount(song)
      this.pos = song.pos; this.rev = song.rev; this.here = song.indexAt(song.pos); this.pace = song.bpm
      const ahead = airTime(this.top) + 0.3
      while (song.timeOf(this.planned + 1) < song.pos + ahead) { this.planned++; if (this.planned >= 0) this.planBeat(song, this.planned) }
      while (this.plan.length > 1 && this.plan[1].at <= song.pos + riseTime(this.plan[1].ph.plan.h)) this.plan.shift()
      this.phrase = this.plan[0]?.ph || this.phrase
      this.part = this.plan[0]?.s.name || this.part || 'intro'
    }
    this.power += ((playing ? 1 : 0) - this.power) * Math.min(1, dt * (playing ? 1.4 : 2.4))
    this.flow(dt, song, playing)
    if (playing) this.launch(song)
    this.light(dt, song, playing)
    if (this.scene === 'curtain') this.waterfall(dt, song, playing)
    if (playing) this.hits(song)
  }

  flow(dt, song, playing) {
    const ph = this.phrase; const grand = this.scene === 'grand'
    const here = playing ? song.indexAt(song.pos) : 0
    const from = ph ? here - ph.start : 0
    for (let j = 0; j < JETS; j++) {
      const n = this.now[j]; const o = j * STRIDE
      let h = 0; let lx = 0; let lz = 0
      if (playing && ph && grand) {
        const i = j / (JETS - 1); const base = ph.plan.h * (this.lift || 1) * lerp(0.75, 1.2, song.energy) * (this.part === 'build' ? lerp(0.6, 1.25, this.plan[0].s.k) : 1)
        const b = song.indexAt(song.pos + riseTime(base))
        const wanted = n.gate < ph.plan.some
        const breath = this.part === 'build' && this.plan[0].s.k > 0.9 // silence before the drop
        const leaving = here > ph.end - 0.45 && this.next && this.next.form !== ph.form
        if (wanted && !breath && !leaving && from > -0.6) { const m = FLOW[ph.move](song.taal?.n % 3 === 0 ? b * 4 / 3 : b, i, i * 2 - 1, j); h = base * m[0]; lx = m[1] * ph.flip; lz = m[2] }
      }
      // A nozzle moves only once it's dry; water that has left keeps its own way.
      const form = playing && ph ? this.place(ph.form, j) : null
      if (form && !(n.busy > this.clockTime) && n.on < 0.03 && (n.x !== form[0] || n.z !== form[1])) { n.x = form[0]; n.z = form[1]; n.h = 0 }
      const same = form && n.x === form[0] && n.z === form[1]
      const goal = h > 0.05 && same ? 1 : 0
      n.h += ((goal ? h : n.h) - n.h) * Math.min(1, dt * 9)
      if (!goal) n.h *= 1 - Math.min(1, dt * 4)
      n.on += (goal - n.on) * Math.min(1, dt * (goal ? 6 : 9))
      n.lx += (lx - n.lx) * Math.min(1, dt * 7); n.lz += (lz - n.lz) * Math.min(1, dt * 7)
      const v = speedFor(n.h)
      this.jets[o] = n.x; this.jets[o + 1] = n.z
      this.jets[o + 2] = v * n.lx; this.jets[o + 3] = v; this.jets[o + 4] = v * n.lz
      this.jets[o + 5] = n.on > 0.03 ? n.on : 0; this.jets[o + 6] = 0.62; this.jets[o + 7] = 0
    }
    // Jets being thrown use the same nozzle: solid for as long as they last, and a little slower towards the end.
    if (this.throwing) this.throwing = this.throwing.filter((s) => {
      const q = (this.clockTime - s.t0) / s.dur
      if (q >= 1) return false
      const o = s.j * STRIDE; const k = 1 - 0.3 * q * q
      this.jets[o] = s.x; this.jets[o + 1] = s.z; this.jets[o + 2] = s.vx * k; this.jets[o + 3] = s.vy * k; this.jets[o + 4] = s.vz * k; this.jets[o + 5] = Math.min(1, 0.06 + q * 5, (1 - q) * 3.2); this.jets[o + 6] = s.r
      return true
    })
  }

  launch(song) {
    for (let q = this.queue.length - 1; q >= 0; q--) {
      const e = this.queue[q]
      if (song.pos < e.go) continue
      this.queue.splice(q, 1)
      if (song.pos > e.go + 0.035) continue // too late to land on the beat: leave it out
      if (e.boom) { this.events.push({ t: 'boom', power: e.boom }); this.kickUp = this.booming = e.boom; continue }
      const [x, z] = this.place(e.form || this.phrase?.form || 'line', e.j); const v = speedFor(e.h)
      const s = { t: 'shot', j: e.j, x, z, vx: v * e.lean, vy: v, vz: v * e.leanZ, dur: e.dur, r: e.r, spread: e.spread, t0: this.clockTime, h: e.h, at: e.at }
      this.events.push(s); (this.throwing ||= []).push(s)
      this.now[e.j].busy = this.clockTime + e.dur; this.now[e.j].on = 0
      const T = airTime(e.h); (this.falling ||= []).push({ t: 'land', at: this.clockTime + T + e.dur * 0.35, x: x + s.vx * T, z: z + s.vz * T, power: e.r * Math.sqrt(e.h) })
    }
  }

  light(dt, song, playing) {
    if (this.falling?.length) this.falling = this.falling.filter((f) => { if (f.at > this.clockTime) return true; this.events.push(f); return false })
    const c = this.colours || (this.colours = lampColours('chill', 1))
    const part = this.part || 'intro'; const k = this.plan?.[0]?.s.k || 0
    const want = !playing ? 0.3 : { intro: 0.42, quiet: 0.5, verse: 0.78, lift: 0.92, build: lerp(0.6, 1, k), drop: 1.12, end: lerp(0.8, 0.35, k) }[part]
    this.glow = Math.max((this.glow || 0) * (1 - dt * 1.5), this.kickUp || 0); this.kickUp = 0 // the lamps open with a burst and close slowly
    const turn = this.phrase ? this.phrase.turn : 0; const t = this.clockTime
    const beat = playing ? song.indexAt(song.pos) : 0
    if (this.scene === 'rain') { this.stage(dt, song, playing, c, beat); return }
    if (this.scene === 'curtain') this.colour(dt, song, playing, c, beat)
    const jump = part === 'drop' && song.sharp ? Math.floor(beat / 4) : 0 // strong parts change colour every bar
    for (let i = 0; i < 8; i++) {
      const L = this.lamps[i]; const col = this.scene === 'curtain' ? this.foot(i) : c[(i + turn + jump) % c.length]
      const u = (i % 4) / 3 * 2 - 1; const back = i > 3
      const x = this.span * (u * (back ? 0.72 : 0.98) + 0.1 * Math.sin(t * 0.21 + i * 1.7)); const z = this.depth * (back ? -0.95 : 0.35) + 0.2 * Math.sin(t * 0.17 + i * 2.3)
      const s = Math.min(1, dt * 1.6)
      L.x += (x - L.x) * s; L.z += (z - L.z) * s; L.r = this.span * 0.36 + 0.7
      // The lamps breathe with every second beat, never as a flash.
      const pulse = (playing && song.sharp ? 1 + 0.14 * push(beat / 2) : 1) * (1 + 0.42 * this.glow)
      L.i += (want * pulse * (part === 'build' && back ? 0.8 : 1) - L.i) * Math.min(1, dt * 4)
      for (let q = 0; q < 3; q++) L.c[q] += (col[q] - L.c[q]) * Math.min(1, dt * (this.scene === 'curtain' ? 8 : jump ? 4 : 1.5))
    }
  }

  /**
   * The waterfall's colour is given to the water at the lip and falls with it. Soft parts: two pale colours drift into each other.
   * Low beats: the colours change sides. High beats: the whole lip jumps to the next colour, brighter where the surge is.
   */
  colour(dt, song, playing, c, beat) {
    const f = playing ? this.feelOf(song, this.part || 'intro') : 'soft'; const n = this.count; const T = this.clockTime; this.flash = (this.flash || 0) * (1 - dt * 3.2)
    // How deep the colour is: pale and milky in slow, soft parts, dense and pure in fast, strong ones, and a little deeper on every beat.
    const quick = clamp(((song.bpm || 90) - 70) / 80); const want = !playing ? 0.1 : clamp({ soft: 0.14, low: 0.42, high: 0.7 }[f] + 0.22 * quick + 0.24 * push(beat) * (f === 'soft' ? 0.3 : 1) + 0.3 * (this.glow || 0))
    this.deep = (this.deep || 0) + (want - (this.deep || 0)) * Math.min(1, dt * 9)
    for (let i = 0; i < TINTS; i++) {
      const u = i / (TINTS - 1); let a; let g
      if (f === 'soft') { const k = 0.5 + 0.5 * Math.sin(T * 0.45 + u * 4.2 + this.seed); a = mix3(c[0], c[1 % c.length], k); const m = (a[0] + a[1] + a[2]) / 3; a = a.map((v) => lerp(m, v, 0.72)); g = playing ? 0.62 : 0.34 } else if (f === 'low') { a = c[(Math.floor(u * 2.99) + n) % c.length]; g = 0.72 } else { a = c[(n + (Math.abs(u - 0.5) > 0.3 ? 1 : 0)) % c.length]; g = 0.74 + 0.5 * this.flash }
      const top = Math.max(a[0], a[1], a[2], 1e-4); a = a.map((v) => lerp(lerp(top, v, 0.55), top * (v / top) ** 1.7, this.deep)); g *= lerp(0.92, 1.16, this.deep)
      const s = Math.min(1, dt * (f === 'soft' ? 1.4 : f === 'low' ? 7 : 16)); const o = i * 3
      for (let q = 0; q < 3; q++) { this.hue[o + q] += (a[q] * g - this.hue[o + q]) * s; this.tint[i * 4 + q] = Math.sqrt(clamp(this.hue[o + q] / 1.3)) * 255 }
    }
    this.fell.push(Float32Array.from(this.hue)); if (this.fell.length > 72) this.fell.shift()
  }

  /** The colour of the water that is arriving at the foot now, a good second after it left. */
  foot(i) { const h = this.fell[0] || this.hue; const o = Math.round(((i % 4) / 3) * (TINTS - 1)) * 3; return [h[o] * 1.35, h[o + 1] * 1.35, h[o + 2] * 1.35] }

  /**
   * The stage lights: eight moving heads under the roof. Where a beam meets the water is a lamp of the pool, so the light on the
   * water, in the drops and in the splashes always comes from the head you see. High beats: quick chases; soft parts: one slow wash.
   */
  stage(dt, song, playing, c, beat) {
    const f = playing ? this.feelOf(song, this.part || 'intro') : 'off'; const T = this.clockTime; const bar = Math.floor(beat / (f === 'high' ? 4 : 8)); const look = f === 'high' ? Math.floor(hash(bar + this.seed) * 5) : Math.floor(hash(bar * 1.7 + this.seed) * 3); const b2 = Math.floor(beat)
    this.hit = Math.max((this.hit || 0) * (1 - dt * 4.5), this.kick || 0); this.kick = 0
    for (let i = 0; i < BEAMS; i++) {
      const L = this.lamps[i]; const B = this.beams[i]; const u = (i - 3.5) / 3.5; let x; let z; let col; let on = 1
      if (f === 'high') {
        [x, z] = [[u * 0.9, -1.2 + 1.8 * swing(beat / 2 + i * 0.125)], [-u * 0.8, -0.6 + 1.6 * Math.abs(u)], [u * 0.5 + 0.5 * swing(beat / 4 + i / 8), -1], [Math.cos(beat * 0.785 + i * 0.785) * 0.8, -0.8 + Math.sin(beat * 0.785 + i * 0.785) * 1.6], [(i % 2 ? 0.7 : -0.7) * swing(beat / 4) + u * 0.3, i % 2 ? 0.8 : -2]][look]
        col = c[(i + b2) % c.length]; on = look === 3 || (i + b2) % 4 !== 3 ? 1 : 0.25
      } else if (f === 'low') {
        [x, z] = [[u * 0.95 + 0.12 * swing(beat / 4), -1.4 + 1.1 * swing(beat / 8 + (i % 2) * 0.5)], [u * 0.7 + 0.24 * swing(beat / 8), -0.6], [u * (0.55 + 0.4 * swing(beat / 8)), -1.8 + 1.6 * Math.abs(u)]][look]
        col = c[((i % 2) + Math.floor(beat / 2)) % c.length]; on = (i + Math.floor(beat / 4)) % 4 === 3 ? 0.45 : 1
      } else { x = u * 0.9 + 0.1 * Math.sin(T * 0.23 + i); z = -1.4 + 0.9 * Math.sin(T * 0.17 + i * 1.3); col = mix3(c[0], c[1 % c.length], 0.5 + 0.5 * Math.sin(T * 0.3 + i * 0.5)); on = f === 'off' ? 0.12 : i % 2 ? 0.3 : 0.72 }
      const s = Math.min(1, dt * (f === 'high' ? 7 : f === 'low' ? 3 : 1.2)); const w = Math.max(2.4, this.span * 1.05)
      L.x += (x * w - L.x) * s; L.z += (z + 1.5 - L.z) * s; L.r = 1.15
      const want = on * (f === 'high' ? 0.95 + 0.55 * this.hit : f === 'low' ? 0.72 + 0.3 * this.hit : 0.6)
      B.i += (want - B.i) * Math.min(1, dt * (want > B.i ? 9 : 5)); L.i = B.i; B.s[0] = u * Math.max(3.2, Math.min(6, this.span * 1.25))
      for (let q = 0; q < 3; q++) L.c[q] += (col[q] - L.c[q]) * Math.min(1, dt * (f === 'high' ? 14 : f === 'low' ? 6 : 1.2))
    }
  }

  /** The rain of this phrase (looks.js), eased from the one before: amount, speed, size and, for each place across, thickness, slant and bend. */
  rain(dt, song, playing) {
    const N = 16; const W = (this.wet ||= { amount: 0, speed: 4, size: 0.5, dens: new Float32Array(N), slant: new Float32Array(N), bend: new Float32Array(N), other: 0 })
    const look = RAINS[this.phrase?.look]; const e = song.energy; const b = playing ? song.indexAt(song.pos + 0.4) : 0; const quick = clamp((song.bpm || 90) / 105, 0.8, 1.3)
    const to = playing && look; const ease = (v, goal, r) => v + (goal - v) * Math.min(1, dt * r)
    W.amount = ease(W.amount, to ? clamp(look.amount * lerp(0.75, 1.05, e) + 0.35 * (this.glow || 0)) : 0, playing ? 2.2 : 6)
    if (!to) return W
    W.speed = ease(W.speed, look.speed * (look.feel === 'soft' ? 1 : quick) + 3 * (this.glow || 0), 2.4); W.size = ease(W.size, look.size, 2)
    for (let i = 0; i < N; i++) { const u = (i / (N - 1)) * 2 - 1; const [s, c, o] = look.way(b, u); W.dens[i] = ease(W.dens[i], look.at(b, u), 14); W.slant[i] = ease(W.slant[i], s, 3); W.bend[i] = ease(W.bend[i], c, 3); if (!i) W.other = ease(W.other, o, 3) }
    return W
  }

  /** What other scenes answer to: every beat as it arrives. */
  hits(song) {
    const b = Math.floor(song.indexAt(song.pos))
    if (this.lastHit != null && b !== this.lastHit && b > this.lastHit) { const s = sectionAt(song, Math.max(0, b)); this.events.push({ t: 'beat', n: b, strong: b % (song.taal?.n === 6 ? 3 : 4) === 0, part: s.name, sharp: song.sharp, energy: song.energy }) }
    this.lastHit = b
  }


  /**
   * How much water leaves the lip, for each place along it, and how that changes with the beat. Soft: thin silk ribbons that wander.
   * Which of the 100 falls (looks.js) is drawn is decided for every phrase. Low beats: a surge down one bed, left hand and right hand in turn. High beats: the whole lip opens and the surge runs along it,
   * so the falling water draws arrows, diagonals and gates. All of it is written early, to reach the rocks on the beat.
   */
  waterfall(dt, song, playing) {
    const V = this.valves; const p = this.part || 'intro'; const T = this.clockTime; const f = playing ? this.feelOf(song, p) : 'soft'
    const M = (this.blend ||= { soft: 1, low: 0, high: 0 }); for (const k in M) M[k] += ((k === f ? 1 : 0) - M[k]) * Math.min(1, dt * 1.8)
    const want = !playing ? (this.trickle ? 0.4 : 0) : lerp(0.5, 0.8, song.energy) * { intro: 0.72, quiet: 0.72, verse: 0.9, lift: 0.95, build: 0.85, drop: 0.95, end: 0.7 }[p]
    this.river = (this.river ?? 0) + (want - (this.river ?? 0)) * Math.min(1, dt * (playing ? 1.8 : 5)) // the music stops: the lip closes and the last water falls away
    this.surges = (this.surges || []).filter((s) => { s.x += s.v * dt; return (s.a *= 1 - dt * s.d) > 0.03 && Math.abs(s.x) < FALL + 1 })
    const look = FALLS[this.phrase?.look] || null; if (look !== this.look) { this.wasLook = this.look; this.look = look; this.mixLook = 0 }
    this.mixLook = Math.min(1, (this.mixLook ?? 1) + dt * 2.6); if (this.booming) this.surges.push({ x: 0, a: 1.2, w: 3.6, v: 0, d: 2.2 })
    const at = playing ? song.indexAt(song.pos + 0.62) : 0
    if (playing) {
      const b = at; const step = Math.floor(b * 4)
      if (this.lastStep != null && step > this.lastStep && step - this.lastStep < 8) {
        const k = Math.floor(step / 4); const q = (step % 4) / 4; const L = song.taal ? strokes(song.taal, k).filter((h) => Math.abs(h[0] - q) < 0.13) : q === 0 ? [[0, k % 4 === 0 ? 1 : k % 2 === 0 ? 0.75 : 0.5, k % 2]] : []
        const add = (x, a, w, v = 0, d = 5.5) => this.surges.push({ x, a: a * lerp(0.5, 1, song.energy) * (song.taal ? 0.55 : 0.32), w, v, d }) // the look draws the figure, the strokes only stir it
        for (const [, pow, hand] of L) {
          const r = hash(step * 1.3 + this.seed)
          if (f === 'soft') { if (pow > 0.6) { add(-1.2 + 2.4 * r, 0.22 * pow, 0.5, (r - 0.5) * 1.2, 1.6); this.count++ } } else if (f === 'high' && pow > 0.7) {
            this.count++; this.flash = pow; const way = Math.floor(hash(Math.floor(k / 4) * 2.9 + this.seed) * 6)
            if (way === 0) add(0, 1, 3.4, 0, 6) // the whole lip
            else if (way === 1) { add(0, 1, 0.4, 5.5, 1.6); add(0, 1, 0.4, -5.5, 1.6) } // an arrow
            else if (way === 2) add(k % 2 ? -FALL : FALL, 1, 0.6, k % 2 ? 9 : -9, 0.8) // a diagonal
            else if (way === 3) { add(-FALL, 1, 0.5, 6, 1); add(FALL, 1, 0.5, -6, 1) } // from both sides to the middle
            else if (way === 4) for (const x of [-2.55, -0.8, 0.8, 2.75]) add(x, 1, 0.3, 0, 5) // four columns
            else for (const x of [-1.5, 0, 1.5]) add(x + (k % 2 ? 0.5 : -0.5), 0.95, 0.24, k % 2 ? 1.5 : -1.5, 3.4) // braids
          } else { if (pow > 0.6 && !hand) this.count++; add(pow > 0.9 ? 0 : hand ? (r < 0.4 ? 2.75 : 0.5 + r * 1.1) : (r < 0.4 ? -2.55 : -0.3 - r * 1.1), pow * 0.7, pow > 0.9 ? 1.1 : 0.42) }
        }
      }
      this.lastStep = step
    } else this.lastStep = null
    for (let i = 0; i < VALVES; i++) {
      const x = ((i / (VALVES - 1)) * 2 - 1) * FALL
      const sides = Math.exp(-(((x + 2.55) / 0.3) ** 4)) * 0.8 + Math.exp(-(((x - 2.75) / 0.3) ** 4)) * 0.8
      const bed = Math.max(clamp((1.66 - Math.abs(x + 0.02)) * 2.4) * (0.72 + 0.28 * Math.sin(x * 5.1 + 0.8) * Math.sin(x * 2.3)), sides)
      let silk = 0; for (let r = 0; r < 5; r++) silk = Math.max(silk, Math.exp(-(((x - (r - 2) * 0.62 - 0.26 * Math.sin(T * 0.5 + r * 2.1)) / (0.17 + 0.05 * Math.sin(T * 0.7 + r))) ** 2)))
      const open = clamp((2.9 - Math.abs(x)) * 2.2)
      let a = this.river * (0.86 + 0.14 * Math.sin(T * 2.1 + x * 3.7) + 0.1 * Math.sin(T * 5.3 - x * 9.1)) * (M.soft * Math.max(silk * 0.16, 0.05 * bed) + M.low * 0.07 * bed + M.high * 0.05 * bed + (this.trickle && !playing ? 0.8 * bed : 0)) // trickle: movement is switched off in the settings, so the fall just runs quietly
      const way = Math.max(bed, M.high * open); const X = x / 2.9; const k = this.mixLook
      if (playing) a += this.river * 1.5 * open * ((look ? look.at(at, X) * k : 0) + (this.wasLook ? this.wasLook.at(at, X) * (1 - k) : 0))
      for (const g of this.surges) a += g.a * Math.exp(-(((x - g.x) / g.w) ** 2)) * way
      V[i] = a < 0.03 ? 0 : clamp(a) * 255
    }
  }
}
