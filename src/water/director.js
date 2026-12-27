// The show director: it decides what the water does, and when. Pure numbers, no graphics (tests/water.test.js).
// Water needs time to rise, so nothing is launched on the beat: a jet leaves early enough for its top, or its landing,
// to fall on the beat. The song is planned in phrases of 4, 8 and 16 beats, and big moments always follow a calm one.

import { strokes } from '../music/taal.js'

export const G = 5 // a little slower than real, so jets a few units tall feel as tall as buildings
export const JETS = 48
export const STRIDE = 8 // x z · vx vy vz · flow radius spare
export const VALVES = 128
/* The waterfall: half its width, and the shelves of rock it meets [x, half width, height]. The rendered cliff has the same. */
export const FALL = 3.4
export const LEDGE = [[-0.95, 0.62, 2.42], [0.95, 0.78, 1.62], [-2.55, 0.42, 1.25], [2.75, 0.42, 2.15], [0.05, 0.35, 2.95]]
export const riseTime = (h) => Math.sqrt((2 * h) / G)
export const speedFor = (h) => Math.sqrt(2 * G * Math.max(0, h))
export const airTime = (h) => 2 * riseTime(h)

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => t * t * (3 - 2 * t)
/** Swings to and fro like something with weight: it leans into each end and passes the middle quickly. */
const swing = (b) => { const p = b - Math.floor(b); return (p < 0.5 ? ease(ease(p * 2)) : 1 - ease(ease(p * 2 - 1))) * 2 - 1 }
/** One push per beat: up at once, falling away. */
const push = (b) => { const p = b - Math.floor(b); return Math.exp(-p * 3.2) }
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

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
  curtain: (i, j) => [i * 2 - 1, j % 2 ? -0.32 : -0.5],
  centre: (i, j) => { const ring = j < 6 ? 0.05 : j < 18 ? 0.24 : 0.62; const n = j < 6 ? 6 : j < 18 ? 12 : 30; const a = ((j < 6 ? j : j < 18 ? j - 6 : j - 18) / n) * 6.2832; return [Math.cos(a) * ring, Math.sin(a) * ring] },
}

/* What flowing jets do. b = beats, seen early by the time the water needs to rise. Returns [height, lean x, lean z]. */
const MOVES = {
  sway: (c) => [c.h * (0.78 + 0.22 * push(c.b / 2)), swing(c.b / 4) * 0.34, 0],
  breathe: (c) => [c.h * (0.5 + 0.5 * ease(0.5 + 0.5 * swing(c.b / 8 + Math.abs(c.u) * 0.35))), 0, 0],
  travel: (c) => [c.h * (0.32 + 0.68 * push(c.b / 2 - c.i * 1.5)), 0.06, 0],
  fanout: (c) => [c.h * (0.9 - 0.25 * Math.abs(c.u)), c.u * (0.42 + 0.2 * swing(c.b / 8)), 0],
  cross: (c) => [c.h, (c.j % 2 ? -1 : 1) * (0.3 + 0.16 * swing(c.b / 8)), 0],
  bow: (c) => [c.h * (0.62 + 0.38 * (1 - c.u * c.u)), -c.u * 0.4 * ease(0.5 + 0.5 * swing(c.b / 8)), 0],
  whirl: (c) => { const a = c.i * 6.2832 + c.b * 0.785; return [c.h * (0.75 + 0.25 * push(c.b / 2 - c.i)), Math.cos(a) * 0.3, Math.sin(a) * 0.3] },
  pairs: (c) => [c.h * (Math.floor(c.b / 2) % 2 === c.j % 2 ? 1 : 0.34), swing(c.b / 4) * 0.12, 0],
}
/* Indian songs have movements of their own: the lamp carried round in an aarti, the two hands of a dhol, a long glide of the voice. */
Object.assign(MOVES, {
  aarti: (c) => { const d = Math.cos((c.i - c.b / 8) * 6.2832); return [c.h * (0.42 + 0.58 * Math.max(0, d) ** 3), Math.cos(c.i * 6.2832) * 0.12, Math.sin(c.i * 6.2832) * 0.12] },
  dholak: (c) => { const left = c.u < 0; const p = c.b / 2 + (left ? 0 : 0.5); return [c.h * ((left ? 0.5 : 0.36) + (left ? 0.55 : 0.4) * push(p)), (left ? 1 : -1) * 0.1 * push(p), 0] },
  meend: (c) => [c.h * (0.45 + 0.55 * ease(0.5 + 0.5 * Math.sin(c.b * 0.39 - c.u * 2.4))), 0.22 * Math.sin(c.b * 0.196 + c.u), 0],
})
/* Which pairs suit which part of a song, and the jets shot on its strong beats. */
const PLANS = {
  intro: { forms: ['centre', 'circle', 'arc'], moves: ['breathe'], h: 0.5, some: 0.2, shots: null },
  quiet: { forms: ['centre', 'arc', 'spiral', 'circle', 'wave'], moves: ['breathe', 'sway'], h: 0.75, some: 0.34, shots: null },
  verse: { forms: ['line', 'arc', 'circle', 'spiral', 'wave', 'fan', 'swords', 'centre'], moves: ['sway', 'travel', 'fanout', 'cross', 'bow', 'whirl', 'pairs'], h: 1.7, some: 1, shots: 'small' },
  lift: { forms: ['arc', 'line', 'circle', 'fan', 'swords', 'wave'], moves: ['sway', 'bow', 'fanout', 'whirl'], h: 2.6, some: 1, shots: 'arcs' },
  build: { forms: ['line', 'arc', 'wave', 'circle'], moves: ['pairs', 'travel', 'sway'], h: 2.0, some: 1, shots: 'steps' },
  drop: { forms: ['line', 'curtain', 'circle', 'centre', 'swords', 'arc', 'wave', 'spiral'], moves: ['cross', 'fanout', 'whirl', 'travel', 'bow'], h: 1.9, some: 0.75, shots: 'big' },
  end: { forms: ['centre'], moves: ['breathe'], h: 0.9, some: 0.3, shots: null },
}
/* The same parts for an Indian song, by its cycle. */
const DESI = {
  bhajani: { verse: { forms: ['lotus', 'circle', 'centre', 'arc'], moves: ['aarti', 'breathe', 'bow'], h: 1.7 }, lift: { forms: ['lotus', 'circle', 'arc'], moves: ['aarti', 'bow', 'fanout'], h: 2.5 }, drop: { forms: ['lotus', 'circle', 'centre'], moves: ['aarti', 'whirl'], h: 2.4 } },
  dhol: { verse: { forms: ['swords', 'line', 'arc', 'wave'], moves: ['dholak', 'pairs', 'travel'], h: 1.8 }, lift: { forms: ['line', 'fan', 'arc'], moves: ['dholak', 'cross', 'fanout'], h: 2.6 }, drop: { forms: ['swords', 'line', 'circle', 'wave'], moves: ['dholak', 'cross', 'whirl', 'pairs'], h: 2.1 } },
  tasha: { verse: { forms: ['swords', 'line', 'centre'], moves: ['dholak', 'pairs'], h: 1.9 }, lift: { forms: ['swords', 'fan', 'line'], moves: ['cross', 'dholak'], h: 2.8 }, drop: { forms: ['swords', 'line', 'circle', 'centre'], moves: ['cross', 'dholak', 'whirl'], h: 2.3 } },
  alaap: { verse: { forms: ['arc', 'wave', 'centre'], moves: ['meend', 'breathe'], h: 1.5 }, lift: { forms: ['arc', 'line', 'lotus'], moves: ['meend', 'bow'], h: 2.7 }, drop: { forms: ['arc', 'lotus', 'wave'], moves: ['meend', 'sway'], h: 2.5 } },
  keherwa: { verse: { forms: ['arc', 'line', 'lotus', 'wave', 'fan'], moves: ['sway', 'dholak', 'bow', 'meend'], h: 1.7 }, lift: { forms: ['arc', 'lotus', 'fan', 'circle'], moves: ['sway', 'bow', 'fanout', 'whirl'], h: 2.6 } },
  dadra: { verse: { forms: ['arc', 'circle', 'lotus', 'wave'], moves: ['sway', 'whirl', 'bow'], h: 1.7 }, lift: { forms: ['circle', 'lotus', 'arc'], moves: ['whirl', 'sway', 'fanout'], h: 2.6 } },
}
const BIG = ['wall', 'ring', 'chase', 'crossfire', 'crown', 'inout']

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
  if (desi) { const S = song.energy >= 0.75 ? ['verse', 'build', 'drop', 'verse', 'build', 'drop', 'drop', 'quiet'] : desi.id === 'bhajani' ? ['verse', 'verse', 'lift', 'quiet', 'verse', 'lift', 'drop'] : desi.id === 'alaap' ? ['quiet', 'verse', 'lift', 'quiet', 'verse', 'lift', 'drop'] : ['verse', 'lift', 'verse', 'quiet', 'verse', 'lift', 'drop']; return { name: S[(unit - 1) % S.length], k: (beat % 8) / 8, start: unit * 8 } }
  const shape = !song.sharp ? ['verse', 'lift', 'verse', 'quiet'] // a guessed beat: only flowing movements
    : song.energy < 0.45 ? ['verse', 'lift', 'quiet', 'verse', 'lift', 'lift', 'quiet']
      : song.energy < 0.75 ? ['verse', 'build', 'drop', 'verse', 'lift', 'build', 'drop', 'quiet']
        : ['verse', 'build', 'drop', 'quiet', 'verse', 'build', 'drop', 'drop', 'quiet']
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
    this.used = [] // [name, song time], so the same sequence doesn't come back within a minute
    this.events = [] // for the engine, emptied by it every step
    this.span = 4; this.depth = 1.7; this.top = 4.6
    this.power = 0; this.scene = 'grand'; this.clockTime = 0; this.beatsSeen = 0
    this.reset()
  }

  /** A seek, a new song or a long wait: forget the plan, never the water already in the air. */
  reset() { this.queue.length = 0; this.planned = null; this.phrase = null; this.pos = null; this.lastHit = null }

  pickPhrase(name, song, beat, len) {
    const plan = song.taal ? { ...PLANS[name], ...DESI[song.taal.id]?.[name] } : PLANS[name]; const t = song.timeOf(beat)
    this.used = this.used.filter((u) => t - u[1] < 60 && t >= u[1])
    let best = null
    for (let n = 0; n < 40; n++) {
      const r = hash(this.seed * 0.37 + beat * 1.93 + n * 7.7)
      const form = plan.forms[Math.floor(r * plan.forms.length)]; const move = plan.moves[Math.floor(hash(r * 991) * plan.moves.length)]
      const big = plan.shots === 'big' ? BIG[Math.floor(hash(r * 313) * BIG.length)] : plan.shots || '-'
      const key = `${name[0]}${form}.${move}.${big}`
      if (!best) best = { form, move, big, key }
      if (form !== this.phrase?.form && !this.used.some((u) => u[0] === key)) { best = { form, move, big, key }; break }
    }
    this.used.push([best.key, t])
    return { ...best, name, plan, start: beat, end: beat + len, turn: Math.floor(hash(beat + this.seed) * 4), flip: hash(beat * 3.1 + this.seed) > 0.5 ? 1 : -1 }
  }

  /** A jet that is thrown: its top (or its landing) meets song time `at`. */
  throwAt(at, j, h, { lean = 0, leanZ = 0, land = false, r = 1, dur = 0.42, spread = 0.05, form = null } = {}) {
    const lead = land ? airTime(h) : riseTime(h)
    dur *= 0.88 + 0.3 * hash(j * 5.3 + at) // no two jets stop together
    this.queue.push({ go: at - lead, at, j, h, lean, leanZ, r, dur, spread, form })
  }

  place(form, j) { const p = FORMATIONS[form](j / (JETS - 1), j); return [p[0] * this.span, p[1] * this.depth] }

  planBeat(song, k) {
    const s = sectionAt(song, k); const at = song.timeOf(k)
    const len = s.name === 'drop' ? 4 : s.name === 'verse' || s.name === 'build' ? 8 : 16
    if (!this.next || k >= this.next.end || this.next.name !== s.name || k < this.next.start) this.next = this.pickPhrase(s.name, song, k, len - (((k - s.start) % len) + len) % len)
    const ph = this.next; const f = ph.form; const T = this.top; const e = song.energy
    this.plan.push({ k, at, ph, s })
    if (this.scene === 'grand' && song.taal && s.name !== 'end') { this.taalBeat(song, k, at, ph, s); return }
    if (this.scene !== 'grand' || !song.sharp) {
      if (this.scene === 'grand' && s.name === 'lift' && k % 4 === 0) for (const j of [6, 18, 29, 41]) this.throwAt(at, j, T * 0.55, { lean: ((j / 47) * 2 - 1) * -0.24, r: 0.8, dur: 0.5, form: f })
      return
    }
    const kick = k % 2 === 0
    if (s.name === 'end') { if (k === Math.ceil(song.indexAt(song.dur - 5.2))) for (let j = 0; j < 6; j++) this.throwAt(at, j, T * 1.12, { r: 1.6, dur: 1.3, spread: 0.06, form: 'centre' }) } else if (ph.big === 'small') {
      // Light beats: a few short jets. The first beat of a phrase opens it.
      if (k % 4 === 0) for (const j of ph.flip > 0 ? [4, 14, 33, 43] : [9, 23, 24, 38]) this.throwAt(at, j, 2.1 + e * 0.7, { r: 0.75, form: f })
      else if (!kick && e > 0.5) for (const j of [12, 35]) this.throwAt(at, j, 1.5, { r: 0.5, dur: 0.12, land: true, form: f })
    } else if (ph.big === 'arcs') {
      if (k % 4 === 0) for (let j = 3; j < JETS; j += 7) this.throwAt(at, j, T * 0.7, { lean: ((j / 47) * 2 - 1) * -0.3 * ph.flip, r: 0.95, dur: 0.42, form: f })
    } else if (ph.big === 'steps') {
      // Each beat one step higher and one step closer together; the last beat holds its breath.
      if (s.k < 0.93) { const n = 3 + Math.floor(s.k * 5); const w = lerp(1, 0.34, s.k); for (let q = 0; q < n * 2; q++) { const u = ((q + 0.5) / (n * 2)) * 2 - 1; this.throwAt(at, Math.round((u * w * 0.5 + 0.5) * 47), lerp(1.3, T * 0.86, s.k), { r: lerp(0.6, 1, s.k), form: f }) } }
    } else if (kick || e > 0.85) this.bigBeat(at, k, k === s.start || (k - s.start) % 8 === 0 ? 1 : 0.76, ph, song, s)
    else for (const j of [8, 16, 31, 39]) this.throwAt(at, j, 1.4, { r: 0.5, dur: 0.12, land: true, form: f })
  }

  /** One beat of a taal. Deep strokes are tall thick jets from the left hand and the middle, ringing ones thin quick jets from the right. */
  taalBeat(song, k, at, ph, s) {
    const T = this.top; const e = song.energy; const B = song.taal; const spb = song.timeOf(k + 1) - at; const p = ((k % B.n) + B.n) % B.n
    const part = { intro: 0, quiet: 0.35, verse: 0.62, lift: 0.8, build: 0.55 + 0.4 * s.k, drop: 1 }[s.name] ?? 0.5
    if (s.name === 'intro' && p) return
    // Tihai: the phrase that is played three times and ends exactly on sam. It leads into every big part.
    const next = sectionAt(song, k + 4 - (k % 4)); const tihai = e > 0.4 && k % 8 >= 4 && next.name === 'drop' && s.name !== 'drop'
    if (tihai) { const q = k % 4; for (let i = 0; i < 9; i++) { const when = (Math.floor(i / 3) * 1.5 + (i % 3) * 0.5); if (Math.floor(when) !== q) continue; const u = (i % 3) - 1; for (const j of [23 + u * 9 - Math.floor(i / 3) * 3, 24 + u * 9 + Math.floor(i / 3) * 3]) this.throwAt(at + (when - q) * spb, j, T * (0.34 + 0.055 * i), { r: 0.85, dur: 0.2, form: ph.form }) } return }
    if (p === B.sam && k === s.start && s.name === 'drop') { this.bigBeat(at, k, 1, ph, song, s); return }
    if (p === B.sam && part > 0.5) { // sam, the first beat: everyone meets here
      const H = T * lerp(0.55, 1, part) * lerp(0.75, 1, e)
      if (B.id === 'bhajani' || B.id === 'alaap') { for (let j = 0; j < 6; j++) this.throwAt(at, j, H, { r: 1.25, dur: 0.95, spread: 0.06, form: 'centre' }); if (part > 0.7) for (let j = 0; j < JETS; j += 6) { const a = (j / 48) * 6.2832; this.throwAt(at + spb, j, H * 0.5, { lean: Math.cos(a) * 0.34, leanZ: Math.sin(a) * 0.3, r: 0.8, form: 'lotus' }) } } else if (part > 0.9) this.bigBeat(at, k, 0.9, ph, song, { start: -1 })
      else for (const j of [15, 20, 27, 32]) this.throwAt(at, j, H * 0.8, { r: 1.1, dur: 0.5, form: ph.form })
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

  bigBeat(at, k, power, ph, song, s) {
    const T = this.top; const spb = 60 / song.bpm; const H = T * power * lerp(0.86, 1, song.energy)
    const f = ph.form
    if (k === s.start) { // the drop itself: the wall
      for (let j = 0; j < JETS; j += 2) this.throwAt(at, j, T * (1.02 - 0.1 * Math.abs(j / 47 - 0.5)), { r: 1.4, dur: 1.5, spread: 0.055, form: 'line' })
      return
    }
    if (ph.big === 'wall') for (let j = 1; j < JETS; j += 3) this.throwAt(at, j, H * 0.94, { r: 1.15, dur: 0.7, form: 'line' })
    else if (ph.big === 'ring') for (let j = 0; j < JETS; j += 3) { const a = (j / 48) * 6.2832; this.throwAt(at, j, H * 0.72, { lean: Math.cos(a) * 0.32, leanZ: Math.sin(a) * 0.3, r: 1.05, form: 'circle' }) } else if (ph.big === 'chase') for (let q = 0; q < 12; q++) { const j = ph.flip > 0 ? q * 4 : 47 - q * 4; this.throwAt(at + (q / 12) * spb * (song.energy > 0.7 ? 1 : 2), j, H * (0.55 + 0.4 * Math.sin((q / 11) * 3.14)), { r: 1, dur: 0.36, form: f }) } else if (ph.big === 'crossfire') for (let j = 0; j < 20; j++) this.throwAt(at, j, H * 0.72, { lean: (j % 2 ? -1 : 1) * 0.5, r: 1, dur: 0.5, form: 'swords' })
    else if (ph.big === 'crown') { for (let j = 0; j < 6; j++) this.throwAt(at, j, H * 1.08, { r: 1.4, dur: 0.75, form: 'centre' }); for (let j = 18; j < JETS; j += 2) { const a = ((j - 18) / 30) * 6.2832; this.throwAt(at + spb, j, H * 0.5, { lean: Math.cos(a) * 0.4, leanZ: Math.sin(a) * 0.35, r: 0.8, form: 'centre' }) } } else for (let q = 0; q < 8; q++) for (const j of [23 - q * 3, 24 + q * 3]) this.throwAt(at + q * spb * 0.125, j, H * (1 - q * 0.07), { r: 1.1, dur: 0.4, form: f })
  }

  /**
   * One fixed step. song: { pos, bpm, sharp, running, dur, energy, timeOf(beat), indexAt(sec), builds, drops }.
   * Fills jets, lamps and valves, and adds events: { t: 'shot' | 'land' | 'beat' | 'drop', … }.
   */
  step(dt, song) {
    this.clockTime += dt
    this.events.length = 0
    const playing = song.running && song.bpm > 0
    if (playing) {
      const last = this.pos
      if (last == null || song.pos < last - 0.3 || song.pos > last + 0.6) { this.reset(); this.plan = []; this.next = null; this.planned = Math.floor(song.indexAt(song.pos)) }
      this.pos = song.pos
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
        if (wanted && !breath && !leaving && from > -0.6) { const m = MOVES[ph.move]({ b: song.taal?.n % 3 === 0 ? b * 4 / 3 : b, i, u: i * 2 - 1, j, h: base }); h = m[0]; lx = m[1] * ph.flip; lz = m[2] }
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
    const turn = this.phrase ? this.phrase.turn : 0; const t = this.clockTime
    const beat = playing ? song.indexAt(song.pos) : 0
    for (let i = 0; i < 8; i++) {
      const L = this.lamps[i]; const col = c[(i + turn) % c.length]
      const u = (i % 4) / 3 * 2 - 1; const back = i > 3
      const x = this.span * (u * (back ? 0.72 : 0.98) + 0.1 * Math.sin(t * 0.21 + i * 1.7)); const z = this.depth * (back ? -0.95 : 0.35) + 0.2 * Math.sin(t * 0.17 + i * 2.3)
      const s = Math.min(1, dt * 1.6)
      L.x += (x - L.x) * s; L.z += (z - L.z) * s; L.r = this.span * 0.36 + 0.7
      // The lamps breathe with every second beat, never as a flash.
      const pulse = playing && song.sharp ? 1 + 0.14 * push(beat / 2) : 1
      L.i += (want * pulse * (part === 'build' && back ? 0.8 : 1) - L.i) * Math.min(1, dt * 4)
      for (let q = 0; q < 3; q++) L.c[q] += (col[q] - L.c[q]) * Math.min(1, dt * 1.5)
    }
  }

  /** What other scenes answer to: every beat as it arrives. */
  hits(song) {
    const b = Math.floor(song.indexAt(song.pos))
    if (this.lastHit != null && b !== this.lastHit && b > this.lastHit) { const s = sectionAt(song, Math.max(0, b)); this.events.push({ t: 'beat', n: b, strong: b % (song.taal?.n === 6 ? 3 : 4) === 0, part: s.name, sharp: song.sharp, energy: song.energy }) }
    this.lastHit = b
  }


  /**
   * How much water leaves the lip, for each place along it. The river has three beds; every stroke of the drum sends a surge down
   * one of them. It is written a little early, so the surge reaches the shelves of rock on the beat.
   */
  waterfall(dt, song, playing) {
    const V = this.valves; const p = this.part || 'intro'; const T = this.clockTime
    const want = !playing ? 0.40 : lerp(0.5, 0.8, song.energy) * { intro: 0.72, quiet: 0.72, verse: 0.92, lift: 1, build: 0.9, drop: 1.2, end: 0.7 }[p]
    this.river = (this.river ?? 0.4) + (want - (this.river ?? 0.4)) * Math.min(1, dt * 1.3)
    this.surges = (this.surges || []).filter((s) => (s.a *= 1 - dt * 5.5) > 0.03)
    if (playing) {
      const b = song.indexAt(song.pos + 0.62); const step = Math.floor(b * 4)
      if (this.lastStep != null && step > this.lastStep && step - this.lastStep < 8) {
        const k = Math.floor(step / 4); const q = (step % 4) / 4; const L = song.taal ? strokes(song.taal, k).filter((h) => Math.abs(h[0] - q) < 0.13) : q === 0 ? [[0, k % 4 === 0 ? 1 : k % 2 === 0 ? 0.75 : 0.5, k % 2]] : []
        for (const [, pow, hand] of L) { const r = hash(step * 1.3 + this.seed); const x = pow > 0.9 ? 0 : hand ? (r < 0.4 ? 2.75 : 0.5 + r * 1.1) : (r < 0.4 ? -2.55 : -0.3 - r * 1.1); this.surges.push({ x, a: pow * lerp(0.35, 0.75, song.energy), w: pow > 0.9 ? 1.7 : 0.42 }) }
      }
      this.lastStep = step
    } else this.lastStep = null
    for (let i = 0; i < VALVES; i++) {
      const x = ((i / (VALVES - 1)) * 2 - 1) * FALL
      const bed = Math.max(clamp((1.66 - Math.abs(x + 0.02)) * 2.4) * (0.72 + 0.28 * Math.sin(x * 5.1 + 0.8) * Math.sin(x * 2.3)), Math.exp(-(((x + 2.55) / 0.3) ** 4)) * 0.8, Math.exp(-(((x - 2.75) / 0.3) ** 4)) * 0.8)
      let a = this.river * (0.86 + 0.14 * Math.sin(T * 2.1 + x * 3.7) + 0.1 * Math.sin(T * 5.3 - x * 9.1))
      for (const s of this.surges) a += s.a * Math.exp(-(((x - s.x) / s.w) ** 2))
      V[i] = clamp(a * bed) * 255
    }
  }
}
