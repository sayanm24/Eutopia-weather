import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Capacitor } from '@capacitor/core'
import { inNewYear } from '../../newYear.js'
import { autoLevel } from '../../sky/quality.js'
import { load as saved } from '../../utils/storage.js'
import { EutopiaName, SkyHazeName } from './names.jsx'
import { BULBS, PINE, STAR } from './bulbs.js'
import './newYear.css'

/**
 * New Year splash, full screen (website only, January). One canvas: night sky, a ray-traced skyline, the river that
 * reflects it, fireworks that write HAPPY NEW YEAR, two snowy pines on the near bank and falling snow. Both sites use it:
 * `brand` is 'skyhaze' (default) or 'eutopia' (src-old). Every spark is a closed-form function of the scene's time,
 * so the show looks the same at any frame rate. Dev only: `?nyt=4.5` freezes the scene at that second.
 */
const isLite = () => { const q = saved('settings', null)?.quality; return q === 'lite' || ((!q || q === 'auto') && autoLevel() === 'lite') }
const cache = {}
const picture = (src) => {
  if (!cache[src]) { cache[src] = new Image(); cache[src].src = src }
  return cache[src]
}
const city = (lite) => picture(`/water/plates/city-a${lite ? '-s' : ''}.webp`)
const pines = () => [1, 2].map((n) => picture(`/newyear/pine-${n}.webp`)) // ray-traced: resources/plates/festive.py
if (inNewYear() && window.location.pathname === '/' && !Capacitor.isNativePlatform()) { city(isLite()); pines(); picture('/newyear/hat.webp') } // start the download with the page, not with the first render

const ready = (img) => img.complete && img.naturalWidth > 0
const clamp = (v) => Math.min(1, Math.max(0, v))
const rand = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

const SHOW = 8.5 // seconds: the words are written, read and fall
const CYCLE = 9 // then the show starts again
const BURST = [1.2, 1.7, 2.2] // when HAPPY, NEW and YEAR burst
const FLY = 1.15 // from the burst to the letters
const DROOP = 6.5
const RISE = 1 // rocket flight time

// Real firework chemistry: strontium, barium, copper, mixed violet, sodium/iron gold, magnesium silver.
const GOLD = [255, 186, 82]
const RED = [255, 66, 58]
const GREEN = [76, 255, 138]
const BLUE = [86, 138, 255]
const VIOLET = [188, 108, 255]
const SILVER = [206, 220, 255]
const WHITE = [255, 247, 232]
const EMBER = [190, 52, 20]
const LAMP = [255, 142, 48]
const FLAKE = [236, 242, 255]

const TYPES = {
  peony: { stars: 110, life: 1.7, drag: 2, tail: 0.25, segs: 3, fall: 1 },
  chrys: { stars: 150, life: 2.1, drag: 1.7, tail: 0.5, segs: 4, fall: 1 },
  willow: { stars: 90, life: 3.4, drag: 2.2, tail: 1.1, segs: 5, fall: 2.3 },
  crackle: { stars: 100, life: 1.4, drag: 2.1, tail: 0.3, segs: 3, fall: 1 },
}

// [burst time, x, y (fractions of the screen), type, colour, size, brightness]. Dim and to the side while the words read.
const EVENTS = [
  [0.45, 0.22, 0.24, 'peony', RED, 1, 1], [0.8, 0.79, 0.19, 'chrys', SILVER, 1.05, 1],
  [2.7, 0.07, 0.4, 'peony', BLUE, 0.7, 0.42], [3.3, 0.93, 0.38, 'chrys', VIOLET, 0.7, 0.42],
  [4.2, 0.3, 0.52, 'crackle', GREEN, 0.65, 0.45], [4.9, 0.72, 0.5, 'peony', RED, 0.65, 0.45],
  [5.6, 0.06, 0.3, 'willow', GOLD, 0.7, 0.42], [6.1, 0.94, 0.28, 'crackle', SILVER, 0.75, 0.5],
  [7.35, 0.28, 0.25, 'chrys', GREEN, 1.1, 0.9], [7.55, 0.74, 0.22, 'peony', VIOLET, 1.15, 0.9],
  [7.7, 0.5, 0.2, 'willow', GOLD, 1.35, 1], [8.1, 0.16, 0.34, 'crackle', RED, 0.85, 0.85],
  [8.35, 0.86, 0.36, 'peony', BLUE, 0.85, 0.85],
]
const LITE_EVENTS = [[0.25, 0.2, 0.46, 'peony', RED, 0.6, 0.8], [0.55, 0.8, 0.44, 'peony', GREEN, 0.6, 0.8]]

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

const sprites = new Map()
/** Soft light (puff = false) or a lumpy cloud of smoke, cached per colour. */
function sprite(c, puff = false) {
  const key = `${c}${puff}`
  let s = sprites.get(key)
  if (s) return s
  s = canvas(128, 128)
  const x = s.getContext('2d')
  const blob = (cx, cy, r, a) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, rgb(c, a))
    g.addColorStop(0.4, rgb(c, a * 0.4))
    g.addColorStop(1, rgb(c, 0))
    x.fillStyle = g
    x.fillRect(0, 0, 128, 128)
  }
  if (puff) for (let i = 0; i < 14; i++) blob(34 + rand(i) * 60, 40 + rand(i + 20) * 48, 14 + rand(i + 40) * 20, 0.22)
  else blob(64, 64, 64, 1)
  sprites.set(key, s)
  return s
}
const glow = (x, img, cx, cy, rx, alpha, ry = rx) => {
  if (alpha <= 0.004) return
  x.globalAlpha = Math.min(1, alpha)
  x.drawImage(img, cx - rx, cy - ry, rx * 2, ry * 2)
}

const dirCache = new Map()
/** Even directions on a sphere, turned at random, seen from the front. */
function sphere(n, seed) {
  const key = n * 1000 + seed
  let d = dirCache.get(key)
  if (d) return d
  const a = rand(seed) * 6.28
  const b = rand(seed + 5) * 6.28
  d = []
  for (let i = 0; i < n; i++) {
    const z = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - z * z)
    const q = i * 2.39996
    const px = r * Math.cos(q)
    const py = r * Math.sin(q)
    const y1 = py * Math.cos(a) - z * Math.sin(a)
    const z1 = py * Math.sin(a) + z * Math.cos(a)
    const speed = 0.9 + rand(seed + i) * 0.18
    d.push([(px * Math.cos(b) + z1 * Math.sin(b)) * speed, y1 * speed])
  }
  dirCache.set(key, d)
  return d
}

const stroke = (x, path, colour, width, alpha) => {
  if (alpha <= 0.004) return
  x.globalAlpha = Math.min(1, alpha)
  x.strokeStyle = rgb(colour)
  x.lineWidth = width
  x.stroke(path)
}

/** The rocket climbing to (bx, by); `age` is negative until the burst at 0. */
function drawRocket(x, S, bx, by, age, seed, bright) {
  const t = age + RISE
  if (t < 0 || t > RISE + 0.45) return
  const x0 = bx + (rand(seed) - 0.5) * S.base * 0.12
  const at = (s) => {
    const u = clamp(s / RISE)
    const e = 1 - (1 - u) * (1 - u)
    return [x0 + (bx - x0) * u + Math.sin(u * 14 + seed) * S.unit * 1.2, S.H + (by - S.H) * e]
  }
  if (t < RISE) {
    for (let k = 0; k < 4; k++) {
      const p = new Path2D()
      p.moveTo(...at(t - k * 0.04))
      p.lineTo(...at(t - (k + 1) * 0.04))
      stroke(x, p, k ? GOLD : WHITE, S.unit * (2.2 - k * 0.45), bright * (0.9 - k * 0.2))
    }
  }
  const sparks = new Path2D()
  for (let j = 0; j < 26; j++) { // gold sparks shed along the way up
    const born = j * (RISE / 26)
    const a = t - born
    if (a < 0 || a > 0.45 || rand(seed + j + Math.floor(t * 24)) < 0.3) continue
    const [px, py] = at(born)
    const vx = (rand(seed + j * 3) - 0.5) * S.unit * 40
    const sx = px + vx * a
    const sy = py + S.unit * (20 * a + 110 * a * a)
    sparks.moveTo(sx, sy)
    sparks.lineTo(sx - vx * 0.03, sy - S.unit * (2 + 8 * a))
  }
  stroke(x, sparks, GOLD, S.unit, bright * 0.75)
}

function drawStars(x, S, ev, bx, by, age, seed) {
  const [, , , kind, colour, size, bright] = ev
  const T = TYPES[kind]
  if (age < 0 || age > T.life + 0.7) return
  const R = S.base * 0.19 * size
  const k = T.drag
  const g = S.base * 0.085 * T.fall
  const dirs = sphere(Math.round(T.stars * (S.lite ? 0.5 : 1)), seed % 7 + 1)
  const pos = (d, t, out) => {
    const e = (1 - Math.exp(-k * t)) / k
    out[0] = bx + d[0] * R * k * e
    out[1] = by + d[1] * R * k * e + (g / k) * (t - e)
  }
  const u = age / T.life
  if (u < 1) {
    const paths = Array.from({ length: T.segs }, () => new Path2D())
    const head = new Path2D()
    const len = Math.min(T.tail, age) / T.segs
    const a = [0, 0]
    const b = [0, 0]
    const tick = Math.floor(age * 22)
    for (let i = 0; i < dirs.length; i++) {
      if (u > 0.68 && rand(i * 13 + tick + seed) < (u - 0.68) * 2) continue // flicker out
      const d = dirs[i]
      pos(d, age, a)
      for (let s = 0; s < T.segs; s++) {
        pos(d, age - (s + 1) * len, b)
        paths[s].moveTo(a[0], a[1])
        paths[s].lineTo(b[0], b[1])
        if (!s) { head.moveTo(a[0], a[1]); head.lineTo(a[0] + (b[0] - a[0]) * 0.22, a[1] + (b[1] - a[1]) * 0.22) }
        a[0] = b[0]
        a[1] = b[1]
      }
    }
    const body = mix(mix(WHITE, colour, clamp(age / 0.22)), EMBER, clamp((u - 0.62) / 0.38))
    const fade = bright * (1 - clamp((u - 0.75) / 0.25) * 0.7)
    for (let s = T.segs - 1; s >= 0; s--) {
      const f = 1 - s / T.segs
      stroke(x, paths[s], kind === 'willow' && s > 1 ? mix(body, EMBER, 0.45) : body, S.unit * size * (0.5 + 1.7 * f), fade * (0.12 + 0.82 * f * f))
    }
    stroke(x, head, mix(WHITE, colour, clamp(u * 1.4)), S.unit * size * 2.5, fade * (1 - u * 0.6))
  }
  if (kind === 'crackle' && age > T.life * 0.75) { // tiny white pops where the stars end
    const pops = new Path2D()
    const tick = Math.floor(age * 30)
    const p = [0, 0]
    for (let i = 0; i < dirs.length; i++) {
      const s = age - T.life * 0.75 - rand(i + seed) * 0.75
      if (s < 0 || s > 0.16 || rand(i + tick) < 0.35) continue
      pos(dirs[i], T.life * 0.75 + rand(i + seed) * 0.75, p)
      const px = p[0] + (rand(i + 2) - 0.5) * R * 0.18
      const py = p[1] + (rand(i + 3) - 0.5) * R * 0.18
      for (let n = 0; n < 4; n++) {
        const q = rand(i * 5 + n + tick) * 6.28
        const r = S.unit * (2 + rand(n + i) * 5)
        pops.moveTo(px + Math.cos(q) * r * 0.35, py + Math.sin(q) * r * 0.35)
        pops.lineTo(px + Math.cos(q) * r, py + Math.sin(q) * r)
      }
    }
    stroke(x, pops, WHITE, S.unit * 1.1, bright)
  }
}

/** Layout and spark targets of the three words for this screen size. */
function makeWords(w, h, lite) {
  const tall = w / h < 0.9
  const names = ['HAPPY', 'NEW', 'YEAR']
  const cv = canvas(w, h * 0.65)
  const x = cv.getContext('2d', { willReadFrequently: true })
  const font = (s) => `700 ${s}px Sora, "Arial Black", Arial, sans-serif`
  x.font = font(100)
  const gap = 5
  const span = (word) => [...word].reduce((n, c) => n + x.measureText(c).width + gap, -gap)
  const widths = names.map(span)
  const space = 42
  const size = tall
    ? Math.min((w * 0.84 * 100) / Math.max(...widths), h * 0.12)
    : Math.min((w * 0.84 * 100) / (widths[0] + widths[1] + widths[2] + space * 2), h * 0.2)
  const k = size / 100
  const step = Math.max(2.3, size * (lite ? 0.05 : 0.034))
  let left = (w - (widths[0] + widths[1] + widths[2] + space * 2) * k) / 2
  const glowCv = canvas(w, h * 0.65)
  const gx = glowCv.getContext('2d')
  const words = names.map((name, i) => {
    const wide = widths[i] * k
    const cx = tall ? w / 2 : left + wide / 2
    const cy = tall ? h * 0.27 + (i - 1) * size * 1.08 : h * 0.23
    left += wide + space * k
    x.clearRect(0, 0, cv.width, cv.height)
    x.font = gx.font = font(size)
    x.textBaseline = gx.textBaseline = 'middle'
    x.fillStyle = gx.fillStyle = '#fff'
    gx.shadowColor = rgb(GOLD)
    gx.shadowBlur = size * 0.3
    gx.shadowOffsetX = w * 2 // paint outside the canvas, keep only the soft halo
    let at = cx - wide / 2
    for (const c of name) {
      x.fillText(c, at, cy)
      gx.fillStyle = rgb(GOLD, 0.9)
      gx.fillText(c, at - w * 2, cy)
      at += x.measureText(c).width + gap * k
    }
    const x0 = Math.max(0, Math.floor(cx - wide / 2 - 4))
    const y0 = Math.max(0, Math.floor(cy - size * 0.6))
    const bw = Math.ceil(wide + 8)
    const bh = Math.ceil(size * 1.2)
    const data = x.getImageData(x0, y0, bw, bh).data
    const points = []
    for (let py = 0; py < bh; py += step) {
      for (let px = 0; px < bw; px += step) {
        const n = points.length + i * 5000
        const jx = px + (rand(n) - 0.5) * step * 0.85
        const jy = py + (rand(n + 1) - 0.5) * step * 0.85
        const ix = Math.round(jx)
        const iy = Math.round(jy)
        if (ix >= 0 && iy >= 0 && ix < bw && iy < bh && data[(iy * bw + ix) * 4 + 3] > 140) points.push([x0 + jx, y0 + jy])
      }
    }
    return { cx, cy, points }
  })
  return { words, size, step, glow: glowCv }
}

function drawWords(x, S, W, t) {
  const g = S.base * 0.07
  W.words.forEach((word, i) => {
    const age = t - BURST[i]
    if (age < 0) return
    const fly = new Path2D()
    const lit = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]
    const shed = [new Path2D(), new Path2D()]
    const fall = new Path2D()
    const tails = new Path2D()
    const glints = []
    const heads = new Path2D() // the burning points at the front of moving sparks
    const R = W.size * 1.05
    // Out of the shell as a round burst, then each spark slows down and bends to its place in the letter.
    const path = (u, px, py, n) => {
      const v = clamp(u)
      const a = rand(n + 11) * 6.283
      const out = R * Math.sqrt(rand(n + 12)) * (1 - Math.exp(-6 * v))
      const m = clamp((v - 0.22) / 0.78)
      const k = m * m * (3 - 2 * m)
      return [(word.cx + Math.cos(a) * out) * (1 - k) + px * k, (word.cy + Math.sin(a) * out) * (1 - k) + py * k]
    }
    word.points.forEach(([px, py], j) => {
      const n = j + i * 5000
      const u = (age - rand(n + 2) * 0.12) / FLY
      const d = t - DROOP - rand(n + 3) * 0.5
      const q = rand(n + 4) * 6.28
      if (u < 1) {
        fly.moveTo(...path(u, px, py, n))
        fly.lineTo(...path(u - 0.07 * (1 - clamp(u) * 0.6), px, py, n))
        if (rand(n + Math.floor(t * 20)) > 0.25) { const [hx, hy] = path(u, px, py, n); heads.moveTo(hx, hy); heads.lineTo(hx + 0.01, hy) }
      } else if (d > 0) {
        if (rand(n + Math.floor(t * 18)) < d * 0.42) return
        const drift = (rand(n + 6) - 0.5) * g * 0.16
        const back = Math.max(0, d - 0.28)
        fall.moveTo(px + drift * d, py + g * d * d)
        fall.lineTo(px + drift * back, py + g * back * back)
        heads.moveTo(px + drift * d, py + g * d * d)
        heads.lineTo(px + drift * d + 0.01, py + g * d * d)
      } else {
        const tw = Math.sin(t * (7 + rand(n + 7) * 9) + q * 3)
        const p = lit[tw > 0.9 ? 3 : Math.floor(((tw + 1) / 1.91) * 3)]
        p.moveTo(px, py) // a round point of light, not a dash
        p.lineTo(px + 0.01, py)
        if (j % 3 === 0) { // fine burning tail
          tails.moveTo(px, py)
          tails.lineTo(px + S.unit, py + W.size * (0.05 + 0.07 * rand(n + 13 + Math.floor(t * 9))))
        }
        if (j % 29 === 0 && tw > 0.2) glints.push([px, py, tw])
        if (j % 7 === 0) {
          const f = (t * (0.6 + rand(n + 8) * 0.5) + rand(n + 9)) % 1
          const s = shed[f < 0.5 ? 0 : 1]
          const fx = px + (rand(n + 10) - 0.5) * W.size * 0.1 * f
          const fy = py + f * f * W.size * 0.38
          s.moveTo(fx, fy)
          s.lineTo(fx, fy - 1 - f * W.size * 0.05)
        }
      }
    })
    const heat = clamp((age - FLY) / 0.5)
    const thick = Math.max(0.9, W.step * 0.36)
    stroke(x, fly, mix(WHITE, GOLD, clamp(age / 0.5)), thick * 0.5, 0.55 - 0.35 * clamp(age / FLY))
    stroke(x, tails, GOLD, thick * 0.5, 0.3)
    stroke(x, lit[0], mix(WHITE, [255, 150, 54], heat), thick * 0.8, 0.75)
    stroke(x, lit[1], mix(WHITE, GOLD, heat), thick * 1.05, 0.9)
    stroke(x, lit[2], [255, 220, 150], thick * 1.3, 1)
    stroke(x, lit[3], WHITE, thick * 1.8, 1)
    for (const [gx, gy, tw] of glints) glow(x, sprite(GOLD), gx, gy, W.size * 0.11, tw * 0.6)
    stroke(x, shed[0], GOLD, thick * 0.6, 0.6)
    stroke(x, shed[1], EMBER, thick * 0.6, 0.55)
    const d = clamp((t - DROOP) / 1.8)
    stroke(x, fall, mix(GOLD, EMBER, d), thick * 0.55, (1 - d) * 0.6)
    stroke(x, heads, d > 0 ? mix([255, 220, 150], EMBER, d) : mix(WHITE, [255, 214, 140], clamp(age / FLY)), thick * 1.15, 1 - d)
  })
  x.globalAlpha = clamp((t - BURST[2] - 0.2) / 0.7) * (1 - clamp((t - DROOP) / 0.8)) * 0.4
  if (x.globalAlpha > 0) x.drawImage(W.glow, 0, 0, W.glow.width, W.glow.height)
}

/** Where the two pines stand: [left, top, width, height], the near one on the left. */
function placePines(w, h) {
  const tall = w / h < 0.9
  const th = tall ? Math.min(h * 0.335, w * 0.8) : Math.min(h * 0.64, w * 0.46)
  return [1, 0.84].map((k, i) => {
    const ph = th * k
    const pw = ph * PINE
    const c = tall ? w * 0.05 : Math.max(pw * 0.38, w * 0.09)
    return [(i ? w - c : c) - pw / 2, h - ph * 0.985, pw, ph]
  })
}

/** The pines: their snow catches each burst's colour, their lights twinkle. */
function drawPines(x, S, t, live) {
  const { dpr } = S
  S.pines.forEach(([px, py, pw, ph], i) => {
    const img = S.trees[i]
    if (!ready(img)) return
    const cv = S.wood[i]
    const c = cv.getContext('2d')
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    c.clearRect(0, 0, cv.width, cv.height)
    c.drawImage(img, 0, 0, cv.width, cv.height)
    c.globalCompositeOperation = 'source-atop'
    for (const { ev, age, bx, by } of live) {
      if (age >= 0) glow(c, sprite(ev[4]), (bx - px) * dpr, (by - py) * dpr, S.base * 1.1 * dpr, ev[6] * 0.4 * Math.exp(-age * 1.7))
    }
    x.globalCompositeOperation = 'source-over'
    x.globalAlpha = 1
    x.drawImage(cv, px, py, pw, ph)
    x.globalCompositeOperation = 'lighter'
    BULBS[i].forEach(([bx, by], n) => {
      const on = 0.55 + 0.45 * Math.sin(t * (1.3 + rand(n + i * 90) * 2) + n * 2.1)
      glow(x, sprite(LAMP), px + bx * pw, py + by * ph, ph * 0.03, on * 0.75)
      glow(x, sprite(WHITE), px + bx * pw, py + by * ph, ph * 0.006, on)
    })
    glow(x, sprite(GOLD), px + pw * STAR[i][0], py + ph * STAR[i][1], ph * 0.1, 0.3 + 0.07 * Math.sin(t * 1.9))
  })
  x.globalCompositeOperation = 'source-over'
}

/** Falling snow, three depths: fine far flakes, soft middle ones and a few large blurred ones close by. */
function drawSnow(x, S, t) {
  const { w, h } = S
  const unit = Math.max(0.8, Math.min(w, h) / 800)
  const far = Math.min(S.lite ? 90 : 300, (w * h) / 2600)
  const total = far + (S.lite ? 14 : 96)
  for (let i = 0; i < total; i++) {
    const near = i > far + 78
    const depth = near ? 1 + rand(i) : i > far ? 0.4 + rand(i) * 0.3 : 0.1 + rand(i) * 0.25
    const r = unit * (near ? 7 + rand(i + 7) * 12 : 1.1 + depth * 7.5)
    const span = h + r * 4
    const y = ((rand(i + 1) * span + t * unit * (26 + depth * 115)) % span) - r * 2
    const wx = rand(i + 2) * (w + 80) + t * unit * (6 + depth * 24) + Math.sin(t * (0.5 + rand(i + 3)) + i) * unit * (5 + depth * 14)
    x.globalAlpha = near ? 0.13 + rand(i + 4) * 0.12 : 0.42 + rand(i + 4) * 0.5
    x.drawImage(sprite(FLAKE), (wx % (w + 80)) - 40 - r, y - r, r * 2, r * 2.15)
  }
  x.globalAlpha = 1
}

/** Everything that depends on the screen size. */
function makeScene(w, h, dpr, lite, img, words) {
  const H = Math.round(h * 0.76)
  const sky = canvas(w * dpr, h * dpr)
  const x = sky.getContext('2d')
  x.scale(dpr, dpr)
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#02050f')
  g.addColorStop(0.55, '#071230')
  g.addColorStop(1, '#1a2750')
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  x.fillStyle = '#dfe7ff'
  for (let i = 0; i < Math.min(420, (w * h) / 3200); i++) {
    x.globalAlpha = 0.1 + rand(i + 2) ** 3 * 0.55
    x.beginPath()
    x.arc(rand(i) * w, rand(i + 1) ** 1.3 * H * 0.88, 0.35 + rand(i + 3) * 0.65, 0, 7)
    x.fill()
  }
  const dh = Math.min(Math.max(w / 3.81, h * 0.2), h * 0.46)
  const dw = Math.max(w, dh * 3.81)
  const fx = canvas(w * dpr, h * dpr)
  const stand = placePines(w, h)
  return {
    pines: stand,
    trees: pines(),
    wood: stand.map(([, , pw, ph]) => canvas(pw * dpr, ph * dpr)),
    w, h, H, dpr, lite, img, sky, fx, dw, dh,
    base: Math.min(w, h * 1.3),
    unit: Math.max(0.8, Math.min(w, h) / 760),
    q: canvas(fx.width / 4, fx.height / 4),
    e: canvas(fx.width / 10, fx.height / 10),
    town: canvas(w * dpr, dh * dpr),
    mirror: canvas((w * dpr) / 2, ((h - H) * dpr) / 2),
    words: words || makeWords(w, h, lite),
  }
}

/** One picture of the show at time t; `wordsAt` is the words' own time. */
function draw(x, S, t, wordsAt, events, loop) {
  const { w, h, H, dpr } = S
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.globalCompositeOperation = 'source-over'
  x.globalAlpha = 1
  x.drawImage(S.sky, 0, 0)
  x.setTransform(dpr, 0, 0, dpr, 0, 0)

  const live = []
  const add = (ev, age, seed, bx, by) => { if (age > -RISE && age < 5) live.push({ ev, age, seed, bx, by }) }
  const n = loop ? Math.floor(t / CYCLE) : 0
  for (let c = Math.max(0, n - 1); c <= n + (loop ? 1 : 0); c++) {
    events.forEach((ev, i) => add(ev, t - c * CYCLE - ev[0], c * 31 + i * 7 + 3, ev[1] * w, ev[2] * h))
  }
  const wc = loop ? wordsAt % CYCLE : wordsAt
  S.words.words.forEach((word, i) => add([BURST[i], 0, 0, null, GOLD, 1, 0.9], wc - BURST[i], 900 + i, word.cx, word.cy))

  // Each burst lights the sky around it and the smoke it leaves. Only soft local light: nothing flashes the screen.
  x.globalCompositeOperation = 'lighter'
  for (const { ev, age, bx, by } of live) {
    if (age < 0) continue
    const [, , , , colour, size, bright] = ev
    const R = S.base * 0.19 * size
    glow(x, sprite(colour), bx, by, R * 2.6, bright * 0.2 * Math.exp(-age * 1.5))
    glow(x, sprite(colour), bx, H, R * 3, bright * 0.13 * Math.exp(-age * 1.8), R * 0.9)
  }
  for (const { ev, age, seed, bx, by } of live) {
    if (age < 0.15) continue
    const [, , , , colour, size, bright] = ev
    const R = S.base * 0.19 * size
    for (let p = 0; p < 3; p++) {
      const px = bx + (rand(seed + p) - 0.5) * R + age * S.unit * 14
      const py = by + (rand(seed + p + 9) - 0.5) * R * 0.7 + age * S.unit * 5
      const r = R * (0.45 + rand(seed + p + 4) * 0.3 + age * 0.12)
      const a = clamp((age - 0.15) * 2) * (1 - clamp(age / 5))
      glow(x, sprite(mix(colour, [120, 132, 170], 0.55), true), px, py, r, bright * a * (0.08 + 0.3 * Math.exp(-age * 1.6)), r * 0.75)
    }
  }

  const f = S.fx.getContext('2d')
  f.setTransform(1, 0, 0, 1, 0, 0)
  f.clearRect(0, 0, S.fx.width, S.fx.height)
  f.setTransform(dpr, 0, 0, dpr, 0, 0)
  f.globalCompositeOperation = 'lighter'
  f.lineCap = 'round'
  for (const { ev, age, seed, bx, by } of live) {
    const [, , , kind, colour, size, bright] = ev
    drawRocket(f, S, bx, by, age, seed, bright)
    if (kind) drawStars(f, S, ev, bx, by, age, seed)
    if (age >= 0 && age < 0.14) {
      const a = 1 - age / 0.14
      glow(f, sprite(WHITE), bx, by, S.base * 0.07 * size, a * bright)
      glow(f, sprite(colour), bx, by, S.base * 0.14 * size, a * bright * 0.6)
    }
  }
  drawWords(f, S, S.words, wc)
  f.globalAlpha = 1

  x.setTransform(1, 0, 0, 1, 0, 0)
  x.globalAlpha = 1
  x.drawImage(S.fx, 0, 0)
  if (!S.lite) { // bloom: a small blurred copy added back
    const q = S.q.getContext('2d')
    q.clearRect(0, 0, S.q.width, S.q.height)
    q.filter = 'blur(2px)' // ignored where unsupported; the scaling still softens
    q.drawImage(S.fx, 0, 0, S.q.width, S.q.height)
    const e = S.e.getContext('2d')
    e.clearRect(0, 0, S.e.width, S.e.height)
    e.drawImage(S.q, 0, 0, S.e.width, S.e.height)
    x.globalAlpha = 0.55
    x.drawImage(S.q, 0, 0, x.canvas.width, x.canvas.height)
    x.globalAlpha = 0.45
    x.drawImage(S.e, 0, 0, x.canvas.width, x.canvas.height)
    x.globalAlpha = 1
  }
  x.globalCompositeOperation = 'source-over'

  if (ready(S.img)) { // the skyline, dark, catching a little of each burst's colour
    const c = S.town.getContext('2d')
    const tw = S.town.width
    const th = S.town.height
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = 1
    c.clearRect(0, 0, tw, th)
    c.drawImage(S.img, ((w - S.dw) / 2) * dpr, 0, S.dw * dpr, S.dh * dpr)
    c.globalCompositeOperation = 'source-atop'
    c.fillStyle = 'rgba(5,10,32,0.28)'
    c.fillRect(0, 0, tw, th)
    for (const { ev, age, bx } of live) {
      if (age >= 0) glow(c, sprite(ev[4]), bx * dpr, 0, S.base * 0.5 * dpr, ev[6] * 0.32 * Math.exp(-age * 1.7), th * 1.2)
    }
    x.drawImage(S.town, 0, Math.round(H * dpr) - th)
  }

  // The river: the scene above, upside down, in strips that ripples push sideways.
  const m = S.mirror.getContext('2d')
  const light = S.lite ? S.fx : S.q
  const mw = S.mirror.width
  const mh = S.mirror.height
  const y0 = Math.round(H * dpr)
  const below = x.canvas.height - y0
  m.setTransform(1, 0, 0, -1, 0, mh)
  m.globalCompositeOperation = 'source-over'
  m.globalAlpha = 1
  m.drawImage(x.canvas, 0, y0 - below, x.canvas.width, below, 0, 0, mw, mh)
  m.globalCompositeOperation = 'lighter' // ripples also catch the high fireworks, squeezed, and a path of light under each
  m.globalAlpha = 1
  m.drawImage(light, 0, 0, light.width, light.height * (H / h), 0, 0, mw, mh)
  for (const { ev, age, bx } of live) {
    if (age >= 0) glow(m, sprite(ev[4]), (bx / w) * mw, mh, S.base * 0.17 * ev[5] * (mw / w), ev[6] * 0.9 * Math.exp(-age * 0.8), mh * 0.95)
  }
  x.setTransform(dpr, 0, 0, dpr, 0, 0)
  x.fillStyle = '#040a1c'
  x.fillRect(0, H, w, h - H)
  const deep = h - H
  const strip = (S.lite ? 6 : 3) / dpr
  for (let y = 0; y < deep; y += strip) {
    const d = y / deep
    const amp = S.unit * (1 + d * 11)
    const q = 170 * Math.log(1 + y / 40) // ripples grow towards the viewer
    const dx = (Math.sin(q * 0.55 - t * 2.6) + 0.6 * Math.sin(q * 0.23 + t * 1.7 + 2)) * amp
    x.globalAlpha = (0.95 - d * 0.3) * (0.82 + 0.18 * Math.sin(q * 0.8 - t * 3.1))
    x.drawImage(S.mirror, 0, (y / deep) * mh, mw, (strip / deep) * mh, dx - 16, H + y, w + 32, strip)
  }
  x.globalAlpha = 1
  const tint = x.createLinearGradient(0, H, 0, h)
  tint.addColorStop(0, 'rgba(12,30,78,0.25)')
  tint.addColorStop(1, 'rgba(2,6,20,0.5)')
  x.fillStyle = tint
  x.fillRect(0, H, w, deep)

  drawPines(x, S, t, live)
  drawSnow(x, S, t + 40) // already snowing when the screen opens
}

/** `onShown` is called once, when the words have been shown (or the skyline can't be loaded). `hint` replaces "Loading". */
export default function NewYearLoader({ onShown, hint, brand }) {
  const shownCb = useRef(onShown)
  shownCb.current = onShown
  const start = useRef(null) // the scene's clock starts when its picture is there
  const ref = useRef(null)

  useEffect(() => {
    const cv = ref.current
    const x = cv.getContext('2d')
    // Weak devices get still words, two small bursts and a short stay, so the weather isn't kept waiting.
    const lite = isLite()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const frozen = import.meta.env.DEV ? parseFloat(new URLSearchParams(window.location.search).get('nyt')) : NaN
    const img = city(lite)
    const mounted = performance.now()
    const end = () => { shownCb.current?.(); shownCb.current = null }
    let S = null
    let id = 0
    let drawn = 0
    let dirty = true
    for (const p of pines()) if (!ready(p)) p.addEventListener('load', () => { dirty = true }, { once: true })
    let scale = 1 // goes down when the device can't keep up
    let last = 0
    let slow = 0
    let pace = 16 // average frame time
    let before = 0 // the pace when the picture was last made smaller
    document.fonts?.load('700 40px Sora').then(() => { S = null }).catch(() => {}) // write the words again in Sora
    const frame = (now) => {
      id = requestAnimationFrame(frame)
      if (lite && now - drawn < 80) return
      drawn = now
      if (start.current === null && (img.complete || now - mounted > 2000)) { // slow or missing skyline: the show starts without it
        start.current = now; dirty = true }
      const run = start.current === null ? 0 : (now - start.current) / 1000
      if (Number.isNaN(frozen) && (run >= (lite ? 1.5 : still ? 3 : SHOW) || (start.current === null && now - mounted > 6000))) end()
      const w = cv.clientWidth
      const h = cv.clientHeight
      if (!w || !h) return
      if (!lite && !still && run > 0.3) { // a steady run of late frames: fewer pixels instead of a stutter
        slow = now - last > 21 ? slow + 1 : Math.max(0, slow - 0.5)
        pace += (Math.min(100, now - last) - pace) * 0.15
        if (slow > 8 && scale > 0.5 && before >= 0) {
          if (before && pace > before * 0.88) { scale = 1; before = -1 } // no faster: the browser itself is capped, so stay sharp
          else { before = pace; scale = Math.max(0.5, scale * 0.75) }
          slow = 0
        }
      }
      last = now
      const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1.25 : 1.75) * scale
      if (!S || S.w !== w || S.h !== h || S.dpr !== dpr) {
        cv.width = Math.round(w * dpr)
        cv.height = Math.round(h * dpr)
        S = makeScene(w, h, dpr, lite, img, S && S.w === w && S.h === h ? S.words : null)
        dirty = true
      }
      if (!Number.isNaN(frozen)) { if (dirty) draw(x, S, frozen, frozen, lite ? LITE_EVENTS : EVENTS, !lite) }
      else if (still) { if (dirty) draw(x, S, 4.6, 4.6, EVENTS, false) }
      else if (lite) draw(x, S, run, 5, LITE_EVENTS, false)
      else draw(x, S, run, run, EVENTS, true)
      dirty = false
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [])

  return (
    <div className="xl" role="status" aria-label="Loading">
      <canvas ref={ref} aria-hidden="true" />
      <div className="xl-foot">
        {brand === 'eutopia' ? <EutopiaName /> : <><SkyHazeName /><p className="xl-by">by Eutopia Ventures</p></>}
        {hint || <p className="xl-text" aria-hidden="true">Loading</p>}
      </div>
    </div>
  )
}

/**
 * The scene as an opening over the whole site. It plays to the end even when the site is ready sooner (which
 * loads underneath meanwhile); a click, tap, Enter, Space or Esc skips it. While `busy` it always stays.
 */
export function NewYearIntro({ busy, onDone, brand }) {
  const [over, setOver] = useState(false)
  const leaving = over && !busy
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => { // nothing behind the scene can be focused, clicked or scrolled
    const root = document.getElementById('root')
    root.inert = true
    document.documentElement.style.overflow = 'hidden'
    const onKey = (e) => { if (['Enter', ' ', 'Escape'].includes(e.key)) { e.preventDefault(); setOver(true) } }
    window.addEventListener('keydown', onKey)
    return () => {
      root.inert = false
      document.documentElement.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (!leaving) return undefined
    const id = setTimeout(() => done.current(), 450) // the fade in newYear.css
    return () => clearTimeout(id)
  }, [leaving])

  return createPortal(
    <div className={`xl-intro${leaving ? ' is-out' : ''}`} onClick={() => setOver(true)}>
      <NewYearLoader brand={brand} onShown={() => setOver(true)} hint={over ? null : <button type="button" className="xl-skip">Click to skip</button>} />
    </div>,
    document.body,
  )
}
