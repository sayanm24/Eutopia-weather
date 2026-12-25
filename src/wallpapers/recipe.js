// A wallpaper is a small recipe, not an image: style, composition, seed and the moment it shows. The same recipe
// always draws the same picture at any size, which is also what lets Android render it natively later.
import { skyState, weatherOf } from '../sky/state.js'

export const RECIPE_VERSION = 1

/** Small seeded generator (mulberry32): every random choice in a style must come from here. */
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1
  const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  f.range = (lo, hi) => lo + (hi - lo) * f()
  f.pick = (list) => list[Math.floor(f() * list.length)]
  f.sign = () => (f() < 0.5 ? -1 : 1)
  return f
}
export const newSeed = () => 1 + Math.floor(Math.random() * 99999)

/** What a wallpaper follows once it is live. */
export const FOLLOW = { weather: true, time: true, music: false, festival: false }

/** moment = { sec, lat, lon, tz, place, env, w }: w is the weather in renderer units, kept so the still never changes. */
export function makeMoment({ sec, lat, lon, tz, place, env, current, aqi, live = true }) {
  const w = weatherOf(env, current, { aqi, live })
  for (const k in w) w[k] = Math.round(w[k] * 100) / 100
  return { sec: Math.round(sec), lat: +lat.toFixed(3), lon: +lon.toFixed(3), tz, place: place || '', env, w }
}

export function makeRecipe(patch) {
  return {
    v: RECIPE_VERSION, style: 'cinematic', comp: 'lake', seed: newSeed(), kind: 'style', palette: 'natural',
    follow: { ...FOLLOW }, screens: { live: true, home: 'live', lock: 'live' }, ...patch,
  }
}

/** Stable id of the picture itself (not of its live settings): used for caching and for spotting duplicates. */
export function recipeKey(r) {
  const m = r.moment || {}
  const s = JSON.stringify([r.v, r.style, r.comp, r.seed, r.palette, r.festival || 0, r.mood || 0, m.sec, m.lat, m.lon, m.w, r.two ? [r.two.moment?.sec, r.two.moment?.lat, r.two.moment?.lon, r.two.moment?.w] : 0, r.view || 0, r.photo || 0, r.rev || 0])
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

/** The sky a recipe shows: its saved moment, or the moment passed in for whatever it follows live. */
export function stateOf(recipe, now = null) {
  const m = recipe.moment
  const f = recipe.follow || FOLLOW
  const sec = now && f.time ? now.sec : m.sec
  const w = now && f.weather ? now.w : m.w
  return skyState({ sec, lat: m.lat, lon: m.lon, env: now && f.weather ? now.env : m.env, weather: w })
}

// Colour moods from the choice form. Applied by every style through the same five numbers.
export const PALETTES = {
  natural: { label: 'Natural' },
  warm: { label: 'Warm', tint: [1.13, 1, 0.84], sat: 1.12 },
  cool: { label: 'Cool', tint: [0.86, 1, 1.16], sat: 1.06 },
  dark: { label: 'Dark', tint: [0.8, 0.84, 0.95], sat: 1, vignette: 0.85, contrast: 0.5, dim: 0.6 },
  pastel: { label: 'Pastel', tint: [1.05, 1, 1.05], sat: 0.8, contrast: 0, lift: 0.1, vignette: 0.12 },
  vibrant: { label: 'Vibrant', tint: [1.03, 1, 1.02], sat: 1.42, contrast: 0.36 },
}
export const paletteOf = (r) => ({ tint: [1, 1, 1], sat: 1.08, contrast: 0.24, vignette: 0.42, lift: 0, dim: 1, ...(PALETTES[r.palette] || {}) })

/**
 * Checks a finished picture for use behind a clock and icons. Returns { ok, score, clock, icons, notes }.
 * It measures how busy and how bright those areas are and picks light or dark clock text.
 */
export function inspect(canvas) {
  const w = 90
  const h = Math.round((w * canvas.height) / canvas.width)
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(canvas, 0, 0, w, h)
  const px = x.getImageData(0, 0, w, h).data
  const L = (i) => (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255
  const area = (x0, x1, y0, y1) => {
    let s = 0; let e = 0; let n = 0; let s2 = 0
    for (let y = Math.floor(y0 * h); y < y1 * h - 1; y++) for (let k = Math.floor(x0 * w); k < x1 * w - 1; k++) {
      const i = (y * w + k) * 4
      const l = L(i)
      s += l; s2 += l * l; n++
      e += Math.abs(l - L(i + 4)) + Math.abs(l - L(i + w * 4))
    }
    const mean = s / n
    return { mean, spread: Math.sqrt(Math.max(0, s2 / n - mean * mean)), busy: e / n }
  }
  const clock = area(0.18, 0.82, 0.1, 0.27)
  const icons = area(0.06, 0.94, 0.55, 0.95)
  const all = area(0, 1, 0, 1)
  const text = clock.mean > 0.62 ? 'dark' : 'light'
  // WCAG-style contrast of the clock against the area's average, less what its unevenness takes away.
  const lum = Math.pow(clock.mean, 2.2)
  const contrast = text === 'light' ? 1.05 / (lum + 0.05) : (lum + 0.05) / 0.06
  const notes = []
  if (contrast < 3) notes.push('low contrast behind the clock')
  if (clock.busy > 0.11 || clock.spread > 0.24) notes.push('busy behind the clock')
  if (all.spread < 0.015) notes.push('nearly empty')
  if (all.mean < 0.02) notes.push('too dark')
  const score = Math.max(0, Math.min(1, 1 - clock.busy * 3 - icons.busy * 1.2 - Math.max(0, 3 - contrast) * 0.25))
  return { ok: notes.length === 0, score, text, contrast, notes }
}
