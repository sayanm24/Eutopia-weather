// Where the beat is, worked out from what every player does tell us: the playback position, plus the song's BPM and the
// time of its first beat. Audio is never read (YouTube's player doesn't allow it, and we don't work around that).
// The position arrives a few times a second and slightly late, so the clock runs by itself and is eased towards it.
import { load, save } from '../utils/storage.js'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export class BeatClock {
  constructor(now = () => performance.now() / 1000) {
    this.now = now
    this.reset()
  }
  reset() { this.base = 0; this.at = this.now(); this.rate = 1; this.running = false; this.bpm = 0; this.offset = 0; this.source = null; this.beats = null; this.rev = (this.rev || 0) + 1 }
  /** The song: source 'tapped' or 'known' = a real tempo, 'estimate' = only a feeling for its speed. beats: every beat's time, when known. */
  song({ bpm, offset = 0, source, beats = null }) {
    const was = [this.bpm, this.offset, this.beats]
    this.bpm = clamp(bpm || 0, 0, 240); this.offset = offset || 0; this.source = source; this.beats = beats?.length > 16 ? beats : null
    if (was[0] !== this.bpm || was[1] !== this.offset || was[2] !== this.beats) this.rev++ // beats are counted anew from here
  }
  position() { return this.base + (this.running ? (this.now() - this.at) * this.rate : 0) }
  /** A reported position. A seek is taken at once; small differences are eased so the beat never jumps. */
  sync(sec) {
    const here = this.position()
    const d = sec - here
    this.base = Math.abs(d) > 0.35 || !this.running ? sec : here + d * 0.18
    this.at = this.now()
  }
  setRunning(on) { if (on === this.running) return; this.base = this.position(); this.at = this.now(); this.running = on }
  setRate(r) { if (!(r > 0) || r === this.rate) return; this.base = this.position(); this.at = this.now(); this.rate = r }
  /** Beats a second that may be shown. Fast songs show every second beat: never more than 3 swells a second. */
  get step() { return (this.bpm * this.rate) / 60 > 2.9 ? 2 : 1 }
  /** { n, phase } of the beat now, or null while nothing plays. */
  beat() {
    if (!this.bpm || !this.running) return null
    const t = this.position()
    let b
    const L = this.beats
    if (L && t >= L[0] && t < L[L.length - 1]) { // the song's own beats, which may speed up or slow down
      let lo = 0; let hi = L.length - 1
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= t) lo = m; else hi = m }
      b = (lo + (t - L[lo]) / Math.max(0.05, L[hi] - L[lo])) / this.step
    } else b = ((t - (L ? L[0] : this.offset)) * this.bpm) / 60 / this.step
    const n = Math.floor(b)
    return { n, phase: b - n }
  }
  /** Every beat of the song (never halved): the time of beat k, and the beat at a time. */
  timeOf(k) {
    const L = this.beats; const spb = 60 / (this.bpm || 100)
    if (!L) return this.offset + k * spb
    if (k < 0) return L[0] + k * spb
    const i = Math.floor(k); const e = L.length - 1
    return i >= e ? L[e] + (k - e) * spb : L[i] + (L[i + 1] - L[i]) * (k - i)
  }
  indexAt(t) {
    const L = this.beats; const spb = 60 / (this.bpm || 100)
    if (!L) return (t - this.offset) / spb
    if (t <= L[0]) return (t - L[0]) / spb
    const e = L.length - 1; if (t >= L[e]) return e + (t - L[e]) / spb
    let lo = 0; let hi = e
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= t) lo = m; else hi = m }
    return lo + (t - L[lo]) / Math.max(0.05, L[hi] - L[lo])
  }
  /** Is there a true beat to hit, or only an estimate to flow with? */
  get sharp() { return this.source === 'tapped' || this.source === 'known' }
  /** 0..1 swell right now. A real beat rises quickly and falls away; an estimate rises and falls softly at the song's likely speed. */
  level() {
    const b = this.beat()
    if (!b) return 0
    if (!this.sharp) return 0.6 * (0.5 - 0.5 * Math.cos(b.phase * Math.PI * 2))
    return Math.min(1, b.phase * 11) * Math.exp(-b.phase * 3.6) * 1.25
  }
}

const KEY = 'beats' // song id → [bpm, offset], from when beats were tapped by hand
export const savedBeat = (id) => { const v = load(KEY, {})[id]; return v ? { bpm: v[0], offset: v[1], source: 'tapped' } : null }
/** The straight line that fits a few taps best, or null while they don't agree. */
export function fromTaps(taps) {
  if (taps.length < 4) return null
  const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b)
  const mid = gaps[Math.floor(gaps.length / 2)]
  if (!(mid > 0.2 && mid < 1.6)) return null
  // Which beat was each tap? (a missed tap counts as two beats), then the straight line that fits them best.
  let n = 0
  const pts = taps.map((t, i) => { if (i) n += Math.max(1, Math.round((t - taps[i - 1]) / mid)); return [n, t] })
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length
  const beat = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0)
  const off = my - beat * mx
  const err = Math.sqrt(pts.reduce((s, p) => s + (p[1] - off - beat * p[0]) ** 2, 0) / pts.length)
  if (!(beat > 0.2) || err > beat * 0.16) return null
  return { bpm: Math.round(600 / beat) / 10, offset: Math.round((((off % beat) + beat) % beat) * 1000) / 1000, taps: taps.length }
}
export function saveBeat(id, v) {
  const all = load(KEY, {})
  delete all[id]
  if (v) all[id] = [v.bpm, v.offset]
  const keys = Object.keys(all)
  keys.slice(0, Math.max(0, keys.length - 300)).forEach((k) => delete all[k])
  save(KEY, all)
}
/** The song's real beats when they were found, then what the listener tapped in older versions, then an estimate from its mood. */
export function beatFor(track, estimate, found = null, tune = null) {
  if (!track) return { bpm: 0 }
  if (tune?.bpm) return { bpm: tune.bpm, offset: tune.first || 0, source: 'known' } // set by an admin in the Song Tuner
  if (load(KEY, {})[track.id]) return savedBeat(track.id) // the listener's own taps
  if (found?.beats) return { bpm: found.bpm, beats: found.beats, source: 'known' }
  const own = savedBeat(track.id)
  if (own) return own
  if (found?.bpm) return { bpm: found.bpm, offset: 0, source: 'known' }
  return (track.bpm > 40 ? { bpm: track.bpm, offset: track.beatOffset || 0, source: track.beatOffset != null ? 'known' : 'estimate' } : { bpm: estimate || 100, offset: 0, source: 'estimate' })
}

export const clock = new BeatClock(typeof performance === 'undefined' ? () => Date.now() / 1000 : undefined)

// One frame loop tells everyone about beats, and only while music plays with the page on screen.
const subs = new Set()
let raf = 0
let last = null
function frame() {
  raf = 0
  if (!subs.size || !clock.running || document.hidden) return
  const b = clock.beat()
  const n = b && (clock.sharp ? b.n : Math.floor(b.n / 4))
  if (b && n !== last) { if (last != null) subs.forEach((f) => f({ n, sharp: clock.sharp })); last = n }
  raf = requestAnimationFrame(frame)
}
export const wakeBeats = () => { if (!raf && subs.size && clock.running) { last = null; raf = requestAnimationFrame(frame) } }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wakeBeats)
/** fn({ n, sharp }) on each beat; sharp = false means a slow swell every four estimated beats. */
export function onBeat(fn) { subs.add(fn); wakeBeats(); return () => subs.delete(fn) }
