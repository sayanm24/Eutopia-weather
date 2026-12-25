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
  reset() { this.base = 0; this.at = this.now(); this.rate = 1; this.running = false; this.bpm = 0; this.offset = 0; this.source = null }
  /** The song: source 'tapped' or 'known' = a real tempo, 'estimate' = only a feeling for its speed. */
  song({ bpm, offset = 0, source }) { this.bpm = clamp(bpm || 0, 0, 240); this.offset = offset || 0; this.source = source }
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
    const b = ((this.position() - this.offset) * this.bpm) / 60 / this.step
    const n = Math.floor(b)
    return { n, phase: b - n }
  }
  /** Is there a true beat to hit, or only an estimate to flow with? */
  get sharp() { return this.source === 'tapped' || this.source === 'known' }
  /** 0..1 swell right now. A real beat rises quickly and falls away; an estimate only breathes, over four beats. */
  level() {
    const b = this.beat()
    if (!b) return 0
    if (!this.sharp) return 0.34 * (0.5 - 0.5 * Math.cos(((b.n % 4) + 4) % 4 * Math.PI / 2 + b.phase * Math.PI / 2))
    return Math.min(1, b.phase * 11) * Math.exp(-b.phase * 3.6) * 1.25
  }
}

/** Tempo and first beat from taps: song positions (seconds) of four or more taps. null when they don't agree. */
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

const KEY = 'beats' // song id → [bpm, offset]; the newest 300
export const savedBeat = (id) => { const v = load(KEY, {})[id]; return v ? { bpm: v[0], offset: v[1], source: 'tapped' } : null }
export function saveBeat(id, v) {
  const all = load(KEY, {})
  delete all[id]
  if (v) all[id] = [v.bpm, v.offset]
  const keys = Object.keys(all)
  keys.slice(0, Math.max(0, keys.length - 300)).forEach((k) => delete all[k])
  save(KEY, all)
}
/** Saved by the listener, then a tempo that came with the song, then an estimate from its mood. */
export function beatFor(track, estimate) {
  if (!track) return { bpm: 0 }
  return savedBeat(track.id) || (track.bpm > 40 ? { bpm: track.bpm, offset: track.beatOffset || 0, source: track.beatOffset != null ? 'known' : 'estimate' } : { bpm: estimate || 100, offset: 0, source: 'estimate' })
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
