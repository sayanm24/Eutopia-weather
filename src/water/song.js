// The song as the show director wants it, read from the beat clock on every frame without making new objects.
import { clock } from '../music/beatClock.js'
import { MODES } from '../music/modes.js'

const none = []
export function songFeed() {
  const s = {
    pos: 0, rev: 0, bpm: 100, sharp: false, running: false, dur: 0, energy: 0.5, builds: none, drops: none, taal: null,
    timeOf: (k) => clock.timeOf(k), indexAt: (t) => clock.indexAt(t),
    read(mode, dur, tune, playing, taal = null) {
      s.taal = taal
      s.pos = clock.position(); s.rev = clock.rev; s.bpm = clock.bpm; s.sharp = clock.sharp; s.running = playing && clock.running && clock.bpm > 0
      s.dur = dur || 0; s.energy = MODES[mode]?.energy ?? 0.5; s.builds = tune?.builds || none; s.drops = tune?.drops || none
      return s
    },
  }
  return s
}

export const SCENE_INFO = { grand: 'Grand Fountain', ink: 'Ink', rain: 'Rain Stage', curtain: 'Waterfall' }
/** Auto: the song's mood first, then the weather outside. */
export function autoScene(mode, env = '') {
  if (/rain/.test(env) && ['sad', 'chill', 'romantic', 'dreamy'].includes(mode)) return 'rain'
  return { dreamy: 'ink', sad: 'rain', chill: 'ink', devotional: 'curtain' }[mode] || 'grand'
}
/** The live sky with its lights turned down, as the pool sees it. */
export function poolSky(st) {
  if (!st) return null
  const alt = st.sunAlt ?? -20; const day = Math.max(0, Math.min(1, (alt + 2) / 14)); const dusk = Math.max(0, 1 - Math.abs(alt + 1) / 9); const cloud = st.cloud ?? 0.3
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
  let a = mix([0.0004, 0.0009, 0.0032], [0.0007, 0.0023, 0.0066], day); let b = mix([0.0022, 0.0042, 0.0105], [0.0032, 0.0074, 0.0145], day)
  a = mix(a, [0.002, 0.0018, 0.0062], dusk * 0.7); b = mix(b, [0.026, 0.0095, 0.0068], dusk * (1 - cloud * 0.5))
  const up = (st.moonAlt ?? -9) > 2; const x = ((st.moonX ?? 0.7) - 0.5) * 1.1
  return { a, b, cover: 0.1 + cloud * 0.5, stars: (1 - day) * (1 - dusk * 0.8) * (1 - cloud * 0.7), moon: [x, 0.2 + Math.min(0.3, (st.moonAlt || 0) / 160), up ? (st.moonLit ?? 0.6) * (1 - day) * 0.75 : 0], wind: (st.wind || 0) * 1.1, windy: Math.min(1, Math.abs(st.wind || 0) * 1.5 + 0.1) }
}
