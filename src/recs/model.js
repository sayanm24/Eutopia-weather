// What a listener enjoys, learned from their own plays. Pure functions, no storage and no clock, so the website and
// scripts/analyse-listening.mjs (which tests it on hidden plays) run exactly the same code.
import { songInfo, songKey, scriptLang } from './clean.js'

const MAX_SONGS = 400
const MAX_ARTISTS = 160
const HALF = 220 // plays after which an old habit counts half

/** What one play says. `secs` = seconds listened. A skip in the first seconds is a strong no; a late one is mild. */
export function playValue({ skip, secs = 0, finished }) {
  if (skip) return secs < 10 ? -1.6 : -0.8
  return finished === false ? 0.3 : 1
}
export const LIKE = 2.5
export const MORE = 3
export const NOT_FOR_ME = -2

export const emptyModel = () => ({ v: 1, n: 0, s: {}, a: {}, l: {} })
export const contextOf = (bucket, festival) => {
  const [sky, part] = String(bucket || '').split(':')
  return [sky && sky !== '*' && `w:${sky}`, part && `p:${part}`, sky && sky !== '*' && part && `b:${sky}:${part}`, festival && `f:${festival}`].filter(Boolean)
}

const add = (e, v) => { if (v > 0) e[0] += v; else e[1] -= v }
const faded = (m, at) => 0.5 ** (Math.max(0, m.n - at) / HALF)
function trim(map, max, n) {
  const keys = Object.keys(map)
  if (keys.length <= max) return
  const worth = (e) => (e.c[0] + e.c[1]) * 0.5 ** ((n - e.t) / HALF)
  keys.sort((x, y) => worth(map[x]) - worth(map[y])).slice(0, keys.length - max).forEach((k) => delete map[k])
}

/** Add one event to the model (changes and returns it). track: { title, artist, lang? }. */
export function learnPlay(m, track, value, ctx = []) {
  const info = songInfo(track.title, track.artist)
  if (!info.key || info.key === '|') return m
  m.n++
  // e.c = [liked, disliked] weight; e.t = when (in plays); e.f = times finished
  const s = (m.s[info.key] ||= { c: [0, 0], t: m.n, f: 0 })
  const again = value > 0 && s.f > 0
  add(s.c, again ? value * 1.4 : value); s.t = m.n
  if (value >= 1) s.f++
  if (info.artistKey) {
    const a = (m.a[info.artistKey] ||= { c: [0, 0], t: m.n, f: 0, name: info.artist, x: {} })
    add(a.c, value); a.t = m.n
    if (value >= 1) a.f++
    for (const k of ctx) {
      const e = (a.x[k] ||= [0, 0, 0])
      add(e, value)
      if (value >= 1) e[2]++
    }
  }
  const lang = track.lang || scriptLang(track.title)
  if (lang) add((m.l[lang] ||= [0, 0]), value)
  trim(m.s, MAX_SONGS, m.n); trim(m.a, MAX_ARTISTS, m.n)
  return m
}

// Smoothed share of good minus bad, −1 … 1. `k` = how much evidence it needs: one skip barely moves an artist.
const rate = ([p, n], k) => (p - 1.1 * n) / (p + n + k)

/** Artists and songs that go with what this listener enjoys, from grouped patterns (≥3 listeners each). */
function company(m, info, patterns) {
  let s = 0
  let from = null
  let top = 0
  for (const [k, w] of patterns.songs?.[info.key] || []) {
    const e = m.s[k]
    if (!e) continue
    const v = w * rate(e.c, 1) * 1.2
    s += v
    if (v > top) { top = v; from = { song: k.split('|')[0] } }
  }
  for (const [k, w] of patterns.artists?.[info.artistKey] || []) {
    const e = m.a[k]
    if (!e) continue
    const v = w * rate(e.c, 3) * Math.min(1.6, Math.log1p(e.c[0]) / 1.6)
    s += v
    if (v > top) { top = v; from = { artist: e.name } }
  }
  return { s: Math.max(-1.2, Math.min(1.8, s)), from }
}

/** How well a song fits this listener now, about −4 … 4. */
export function scoreSong(m, track, ctx = [], patterns = null) {
  const info = songInfo(track.title, track.artist)
  const sure = m.n / (m.n + 15) // with little history, what similar listeners do counts less
  let out = 0
  const s = m.s[info.key]
  if (s) out += 1.6 * rate(s.c, 1.5) * (0.5 + 0.5 * faded(m, s.t))
  const a = m.a[info.artistKey]
  if (a) {
    const fresh = 0.4 + 0.6 * faded(m, a.t)
    const base = rate(a.c, 3)
    out += base * (1 + Math.min(1.4, Math.log1p(a.c[0]) / 2)) * fresh
    // This weather, this time, this festival: only where it differs from the usual.
    for (const k of ctx) if (a.x[k]) out += (k[0] === 'b' || k[0] === 'f' ? 0.6 : 0.4) * rate(a.x[k], 4) * fresh
  }
  const lang = track.lang || scriptLang(track.title)
  if (lang && m.l[lang]) out += 0.5 * rate(m.l[lang], 5)
  if (patterns) {
    out += 1.3 * sure * company(m, info, patterns).s
    const liked = patterns.popular?.[info.key] // share of listeners who finish it, 0 … 1
    if (liked) out += (0.25 + 0.75 * (1 - sure)) * liked
  }
  return out
}

const SKY = { rain: 'rainy', storm: 'stormy', sun: 'sunny', cloud: 'cloudy', fog: 'foggy', snow: 'snowy' }
const PART = { morning: 'mornings', noon: 'afternoons', afternoon: 'afternoons', evening: 'evenings', night: 'nights' }
const titleCase = (s) => s.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())

/** Why this song is here, only when the listener's own history really says so; null otherwise. */
export function whySong(m, track, bucket, { liked = false, patterns = null } = {}) {
  const info = songInfo(track.title, track.artist)
  const a = m.a[info.artistKey]
  const [sky, part] = String(bucket || '').split(':')
  if (liked) return 'Because you liked this song'
  if (a && rate(a.c, 3) > 0.15) {
    if (SKY[sky] && PART[part] && (a.x[`b:${sky}:${part}`]?.[2] || 0) >= 2) return `Because you finish ${a.name} songs on ${SKY[sky]} ${PART[part]}`
    if (SKY[sky] && (a.x[`w:${sky}`]?.[2] || 0) >= 3) return `Because you finish ${a.name} songs when it’s ${SKY[sky]}`
    if (PART[part] && (a.x[`p:${part}`]?.[2] || 0) >= 3) return `Because you finish ${a.name} songs in the ${part === 'night' ? 'night' : part}`.replace('in the night', 'at night')
    if (a.f >= 2) return `Because you often finish ${a.name} songs`
  }
  const s = m.s[info.key]
  if (s?.f >= 1 && rate(s.c, 1.5) > 0) return 'Because you played this to the end'
  if (patterns) {
    const c = company(m, info, patterns)
    if (c.s > 0.12 && c.from) return `People who enjoy ${c.from.artist || titleCase(c.from.song)} often enjoy this too`
  }
  return null
}

export { songKey }
