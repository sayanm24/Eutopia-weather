import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isFestive } from '../../festive.js'
import { PLATES } from './plates.js'
import { autoLevel } from '../../sky/quality.js'
import { load as saved } from '../../utils/storage.js'

/**
 * Christmas splash, full screen (website only). The picture is a real night photograph (CC0) with a real moon
 * and ray-traced snowmen; public/xmas has a wide and a tall version. The canvas on top adds what moves: falling
 * snow, the snowball fight, Santa flying across the sky with his banner and the twinkling tree lights.
 */
const pick = () => (window.innerWidth / window.innerHeight < 0.9 ? 'p' : 'l')
const load = (src) => { const i = new Image(); i.src = src; return i }
const cache = {}
const assets = (k) => (cache[k] ||= {
  bg: load(`/xmas/xmas-${k}.webp`), arms: [0, 1].map((i) => load(`/xmas/xmas-${k}-arm${i}.webp`)),
})
if (isFestive()) assets(pick()) // start the download with the page, not with the first render

const ready = (img) => img.complete && img.naturalWidth > 0
const clamp = (v) => Math.min(1, Math.max(0, v))
const ease = (v) => { const t = clamp(v); return t * t * (3 - 2 * t) }
const rand = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

const LOOP = 3.4 // seconds: one throw from each side
const RELEASE = 0.52
const isLite = () => { const q = saved('settings', null)?.quality; return q === 'lite' || ((!q || q === 'auto') && autoLevel() === 'lite') }
const SHOW = 8.5 // seconds: Santa's whole way across the sky, with a throw every 1.7 s

/** Arm swing in radians, positive = towards the opponent. The sprite is drawn half raised. */
function swing(t) {
  if (t < 0.36) return -0.85 * ease(t / 0.36)
  if (t < 0.62) return -0.85 + 1.6 * ease((t - 0.36) / 0.26)
  return 0.75 * (1 - ease((t - 0.62) / 0.6))
}

function softDot(size, core) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = c.getContext('2d')
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(238,243,255,1)')
  g.addColorStop(core, 'rgba(232,239,255,0.85)')
  g.addColorStop(1, 'rgba(225,234,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, size, size)
  return c
}

// Santa's team, facing left. Drawn in moonlit colours on the sky and again as a shadow inside the moon.
const DEER = new Path2D('M-27.5-13.2C-27-15-23-17.6-20-19.4C-18.5-20.6-16.6-20-15.6-18.4C-13.5-14-12-10.2-7-9.2C-1-8.2 4-10 9-9.4C12-9 14-7.6 14.4-5L16.6-6.4C16.8-4 15.6-2.8 14-2C13.6 1 11 3 8 2.6C4 1.4 0 2.6-4 3.8C-8 4.8-11 3-12-0.4C-13-4-15-7.6-17.6-10.6C-20-10.6-23-10.8-25.4-10.8C-27-10.8-28-12-27.5-13.2ZM-17-19L-12.2-21.4L-15-17.4Z')
const ANTLERS = new Path2D('M-18-19.6C-17-25-12-27-11-34M-16.6-25.4C-18-28-20-29-20.6-32M-13.4-28C-11-29.5-8-29.6-6.6-32M-17.6-22C-20-23-22.5-24-23.6-26.4')
const HARNESS = new Path2D('M-13.6-14.6L-17-10.4M-7-9.2Q-9-3-6 4M-24-16.4L-23-10.9')
const SLEIGH = new Path2D('M15-6C14 4 20 12 32 12H45C54 12 59 3 58-13C55-6 50-3 42-3H27C22-3 20-9 15-6Z')
const TRIM = new Path2D('M15-6C20-9 22-3 27-3H42C50-3 55-6 58-13')
const RUNNERS = new Path2D('M10 10C9 16 13 17.5 18 17.5H56M25 11.6V17.5M45 11.6V17.5')
const SACK = new Path2D('M42-3C39-11 42-19 47-20L46-23H51L50-20C57-17 58-8 55-4Z')
const COAT = new Path2D('M26-2C25-9 28-14.5 33-14.5C39-14.5 42-9 41-2Z')
const SLEEVE = new Path2D('M34-11Q29-6 24.5-7')
const HAT = new Path2D('M28.6-19.4C30-25.5 36-27 42.5-21.5C39.5-21.6 37.8-20.5 37-18.4Z')
const BEARD = new Path2D('M28-16.6C27-12.5 28.5-9.6 31-8.8C34-9.8 36-13 35.6-16.4Z')
const TEAM = [[-88, 0], [-38, 1.9]] // x and gallop phase of each pair
const NOSE = 117 // units from the origin to the leading nose
const TAIL = 60 // units from the origin to the back of the sleigh

function drawTeam(x, t, shadow) {
  const ink = (c) => { x.fillStyle = x.strokeStyle = shadow ? 'rgba(15,17,28,0.95)' : c }
  const fur = x.createLinearGradient(0, -20, 0, 5)
  fur.addColorStop(0, '#cbb5a4')
  fur.addColorStop(0.45, '#8d7265')
  fur.addColorStop(1, '#4a3f48')
  const red = x.createLinearGradient(0, -26, 0, 13)
  red.addColorStop(0, '#c8464c')
  red.addColorStop(1, '#571a2b')
  x.lineCap = x.lineJoin = 'round'
  for (const [dx, ph] of TEAM) {
    for (const far of [true, false]) {
      const q = t * 6.5 + ph + (far ? 0.9 : 0)
      const g = Math.sin(q)
      x.save()
      x.translate(dx + (far ? -5 : 0), (far ? -3.5 : 0) + Math.sin(q + 0.8) * 0.9)
      x.rotate(Math.cos(q) * 0.035)
      const coat = far ? '#5d4f52' : fur
      for (const [hx, hy, base, k, bend] of [[-8.5, 1, -0.75, 0.5, 1.15], [-6, 1.5, -0.45, -0.45, 1.1], [11, -1, 0.55, 0.5, 0.3], [8.5, 0, 0.3, -0.45, 0.45]]) {
        const a = base + g * k
        const b = a + bend * (1 - 0.35 * g * Math.sign(k))
        const kx = hx + Math.sin(a) * 8
        const ky = hy + Math.cos(a) * 8
        ink(far ? '#4b4148' : '#6e5a56')
        x.lineWidth = 3.1
        x.beginPath(); x.moveTo(hx, hy); x.lineTo(kx, ky); x.stroke()
        x.lineWidth = 1.5
        x.beginPath(); x.moveTo(kx, ky); x.lineTo(kx + Math.sin(b) * 8.5, ky + Math.cos(b) * 8.5); x.stroke()
      }
      ink(coat)
      x.fill(DEER)
      ink(far ? '#8f8077' : '#d8c6b0')
      x.lineWidth = 1.05
      x.stroke(ANTLERS)
      if (!far) { ink('#a8323a'); x.lineWidth = 1.2; x.stroke(HARNESS) }
      x.restore()
    }
  }
  ink('#8d6a45')
  x.lineWidth = 0.6
  x.beginPath() // reins
  x.moveTo(24.5, -7); x.quadraticCurveTo(-10, 0, -45, -9); x.quadraticCurveTo(-70, 0, -95, -9)
  x.moveTo(16, 4); x.quadraticCurveTo(-8, 5, -44, 0)
  x.stroke()
  ink('#6f5847'); x.fill(SACK)
  ink(red); x.fill(COAT)
  ink('#d9deea'); x.fill(BEARD)
  ink('#b98672'); x.beginPath(); x.ellipse(30.2, -17.2, 2.6, 1.7, 0, 0, 7); x.fill()
  ink(red); x.fill(HAT)
  ink('#e4e9f4'); x.lineWidth = 2.2
  x.beginPath(); x.moveTo(28.6, -19.3); x.lineTo(37, -18); x.stroke()
  x.beginPath(); x.arc(43, -20.8, 1.8, 0, 7); x.fill()
  ink('#8f2c38'); x.lineWidth = 4; x.stroke(SLEEVE)
  ink('#e4e9f4'); x.beginPath(); x.arc(25, -7, 1.7, 0, 7); x.fill()
  ink(red); x.fill(SLEIGH)
  ink('#d0a85e'); x.lineWidth = 1.3; x.stroke(TRIM)
  x.lineWidth = 1.5; x.stroke(RUNNERS)
}

/** The flat cloth, twice as sharp as the picture. It is waved column by column in drawBanner. */
function makeBanner(height) {
  const H = Math.round(height * 2)
  const size = H * 0.6
  const font = `800 ${size}px Sora, "Arial Black", Arial, sans-serif`
  const cv = document.createElement('canvas')
  let x = cv.getContext('2d')
  x.font = font
  const gap = size * 0.07
  const widths = [...'MERRY CHRISTMAS'].map((c) => [c, (c === ' ' ? size * 0.42 : x.measureText(c).width) + gap])
  const pad = H * 0.42
  cv.width = Math.ceil(widths.reduce((n, [, v]) => n + v, 0) + pad * 2 + H * 0.45)
  cv.height = H
  x = cv.getContext('2d')
  const W = cv.width
  const cloth = x.createLinearGradient(0, 0, 0, H)
  cloth.addColorStop(0, '#b32b36')
  cloth.addColorStop(1, '#7d1a29')
  x.fillStyle = cloth
  x.beginPath() // swallow-tailed end
  x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W - H * 0.4, H / 2); x.lineTo(W, H); x.lineTo(0, H)
  x.fill()
  x.globalCompositeOperation = 'source-atop'
  x.fillStyle = '#cfa65c'
  x.fillRect(0, H * 0.07, W, H * 0.035)
  x.fillRect(0, H * 0.895, W, H * 0.035)
  x.font = font
  x.textBaseline = 'alphabetic'
  x.fillStyle = '#f3ecdf'
  let at = pad
  for (const [c, v] of widths) { x.fillText(c, at, H / 2 + size * 0.36); at += v }
  const wave = document.createElement('canvas')
  wave.width = W
  wave.height = Math.round(H * 1.7)
  return { cv, wave, W, H }
}

/** Draws the cloth with its front edge at 0,0. Wind waves grow towards the loose end. */
function drawBanner(x, B, t) {
  const c = B.wave.getContext('2d')
  const top = (B.wave.height - B.H) / 2
  c.globalCompositeOperation = 'source-over'
  c.clearRect(0, 0, B.wave.width, B.wave.height)
  for (let i = 0; i < B.W; i += 2) {
    const u = i / B.W
    const amp = B.H * (0.03 + 0.12 * u)
    const q = (i / B.H) * 1.9 - t * 6
    c.drawImage(B.cv, i, 0, 2, B.H, i, top + amp * (Math.sin(q) + 0.35 * Math.sin(q * 1.7 + 1)), 2, B.H)
  }
  c.globalCompositeOperation = 'source-atop' // folds: light where the cloth turns to the moon
  for (let i = 0; i < B.W; i += 2) {
    const q = (i / B.H) * 1.9 - t * 6
    const f = (Math.cos(q) + 0.5 * Math.cos(q * 1.7 + 1)) * (0.45 + 0.55 * (i / B.W))
    c.fillStyle = f > 0 ? `rgba(8,10,34,${f * 0.36})` : `rgba(205,220,255,${-f * 0.13})`
    c.fillRect(i, 0, 2, B.wave.height)
  }
  x.drawImage(B.wave, 0, -B.wave.height / 4, B.W / 2, B.wave.height / 2)
}

/** The whole flight, from beyond the right edge of the visible sky to beyond the left one. `v` = [left, right, top]. */
function drawSanta(x, P, B, t, [left, right, top]) {
  const [mx, my, mr] = P.moon
  const s = P.team
  const rope = 34 * s
  const p = (t % SHOW) / SHOW
  const ox = right + NOSE * s - (right - left + (NOSE + TAIL) * s + rope + B.W / 2) * p
  const line = Math.max(my - 16 * s, top + 44 * s) // stays in view where a wide window cuts the top of the sky
  const oy = line + (ox - mx) * 0.014 + Math.sin(t * 1.5) * 4 * s
  const bx = ox + TAIL * s + rope
  const by = line + (bx - mx) * 0.014 + Math.sin(t * 1.5 - 0.7) * 4 * s
  const half = B.H / 4
  x.strokeStyle = 'rgba(178,160,132,0.9)'
  x.lineWidth = 0.8 * s
  x.beginPath()
  x.moveTo(bx, by - half); x.lineTo(ox + 55 * s, oy + 2 * s); x.lineTo(bx, by + half)
  x.stroke()
  x.save()
  x.translate(bx, by)
  drawBanner(x, B, t)
  x.restore()
  x.strokeStyle = '#9a7a52'
  x.lineWidth = 2.2 * s
  x.lineCap = 'round'
  x.beginPath(); x.moveTo(bx, by - half - 2 * s); x.lineTo(bx, by + half + 2 * s); x.stroke()
  for (const shadow of [false, true]) {
    x.save()
    if (shadow) { x.beginPath(); x.arc(mx, my, mr - 1, 0, 7); x.clip() }
    x.translate(ox, oy)
    x.rotate(0.03 + Math.sin(t * 1.5 + 1) * 0.015)
    x.scale(s, s)
    drawTeam(x, t, shadow)
    x.restore()
  }
}

/** One side's throw at time t of its own loop: arm, ball in the hand, flight with loose powder, burst on impact. */
function drawThrow(x, P, i, arm, t, dot) {
  const dir = i ? -1 : 1
  const [px, py] = P.arms[i]
  const [tx, ty] = [P.arms[1 - i][0] - dir * P.reach * 0.1, P.arms[1 - i][1] - P.reach * 0.1]
  const tip = (a) => {
    const ang = -0.753 + a
    return [px + dir * Math.cos(ang) * P.reach, py + Math.sin(ang) * P.reach]
  }
  const a = swing(t)
  if (ready(arm)) {
    x.save()
    x.translate(px, py)
    x.rotate(dir * a)
    x.drawImage(arm, -arm.width / 2, -arm.height / 2)
    x.restore()
  }
  const R = P.ball
  const [sx, sy] = tip(swing(RELEASE))
  const fly = (u) => [sx + (tx - sx) * u, sy + (ty - sy) * u - P.arc * 4 * u * (1 - u)]
  const ball = (bx, by, vx = 0, vy = 0) => {
    for (let k = 3; k >= 0; k--) { // motion blur, then the ball itself
      x.globalAlpha = k ? 0.16 : 1
      const cx = bx - vx * k * 0.35
      const cy = by - vy * k * 0.35
      const g = x.createRadialGradient(cx + R * 0.3, cy - R * 0.4, R * 0.1, cx, cy, R)
      g.addColorStop(0, '#d3dbec')
      g.addColorStop(0.6, '#98a6c6')
      g.addColorStop(1, '#55638a')
      x.fillStyle = g
      x.beginPath()
      for (let n = 0; n < 14; n++) {
        const q = (n / 14) * Math.PI * 2 + t * 5
        const r = R * (0.78 + 0.3 * rand(n + i * 20))
        x.lineTo(cx + Math.cos(q) * r, cy + Math.sin(q) * r)
      }
      x.fill()
    }
    x.globalAlpha = 1
  }
  const grain = (gx, gy, r, alpha) => {
    if (alpha <= 0) return
    x.globalAlpha = alpha
    x.drawImage(dot, gx - r, gy - r, r * 2, r * 2)
    x.globalAlpha = 1
  }
  if (t < RELEASE) { if (t > 0.05) ball(...tip(a)); return }
  const u = (t - RELEASE) / P.flight
  if (u < 1) {
    for (let n = 0; n < 16; n++) {
      const back = u - 0.02 - n * 0.016
      if (back > 0) { const [gx, gy] = fly(back); grain(gx + (rand(n) - 0.5) * R, gy + (rand(n + 9) - 0.3) * R + n * n * 0.07, R * (0.12 + rand(n + 3) * 0.2), 0.6 - n * 0.035) }
    }
    const [bx, by] = fly(u)
    const [ox, oy] = fly(u - 0.016)
    ball(bx, by, bx - ox, by - oy)
    return
  }
  const s = t - RELEASE - P.flight
  if (s > 1.1) return
  for (let n = 0; n < 7; n++) { // fine cloud
    const q = rand(n + 40) * 6.28
    const o = R * (0.5 + 2.8 * (1 - Math.exp(-s * 5))) * rand(n + 50)
    grain(tx + Math.cos(q) * o - dir * R * s * 2, ty + Math.sin(q) * o + s * R * 1.5, R * (1.2 + s * 4), 0.34 * (1 - s / 0.8))
  }
  for (let n = 0; n < 46; n++) { // chunks, falling under gravity
    const q = (rand(n) - 0.5) * 2.7
    const v = R * (5 + rand(n + 60) * 17)
    const gx = tx - dir * Math.cos(q) * v * s
    const gy = ty + Math.sin(q) * v * s - R * 5 * s + R * 38 * s * s
    if (gy < ty + P.floor) grain(gx, gy, R * (0.09 + 0.26 * rand(n + 80) ** 2), 1 - s / 1.1)
  }
}

function drawSnow(x, w, h, t, dots) {
  const unit = Math.max(0.8, Math.min(w, h) / 800)
  const far = Math.min(260, (w * h) / 5200)
  for (let i = 0; i < far + 46; i++) {
    const near = i > far + 34
    const mid = !near && i > far
    const depth = near ? 1 + rand(i) : mid ? 0.4 + rand(i) * 0.3 : 0.1 + rand(i) * 0.25
    const r = unit * (near ? 7 + rand(i + 7) * 13 : 0.7 + depth * 4.2)
    const speed = unit * (28 + depth * 130)
    const span = h + r * 4
    const y = ((rand(i + 1) * span + t * speed) % span) - r * 2
    const wx = rand(i + 2) * (w + 80) + t * unit * (6 + depth * 26) + Math.sin(t * (0.5 + rand(i + 3)) + i) * unit * (5 + depth * 14)
    x.globalAlpha = near ? 0.13 + rand(i + 4) * 0.12 : 0.3 + rand(i + 4) * 0.55
    x.drawImage(near ? dots.blur : dots.flake, (wx % (w + 80)) - 40 - r, y - r, r * 2, r * 2.15)
  }
  x.globalAlpha = 1
}

/** `onShown` is called once, when Santa has crossed the sky (or the picture can't be loaded). `hint` replaces "Loading". */
export default function ChristmasLoader({ onShown, hint }) {
  const shownCb = useRef(onShown)
  shownCb.current = onShown
  const start = useRef(null) // the scene's clock starts when its picture is there
  const ref = useRef(null)
  const [k, setK] = useState(pick)
  const [shown, setShown] = useState(() => ready(assets(pick()).bg))

  useEffect(() => {
    const on = () => setK(pick())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  useEffect(() => {
    const cv = ref.current
    const x = cv.getContext('2d')
    const P = PLATES[k]
    const { bg, arms } = assets(k)
    const dots = { flake: softDot(32, 0.35), blur: softDot(96, 0.6) }
    let banner = makeBanner(P.banner)
    let live = true
    document.fonts?.load('800 40px Sora').then(() => { if (live) banner = makeBanner(P.banner) }).catch(() => {})
    // Weak devices get the picture with falling snow and a short stay, so the weather isn't kept waiting.
    const lite = isLite()
    const still = lite || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mounted = performance.now()
    const end = () => { shownCb.current?.(); shownCb.current = null }
    let id = 0
    let drawn = 0
    let baked = null // Lite: the still scene is drawn once and reused
    const frame = (now) => {
      if (lite && now - drawn < 80) { id = requestAnimationFrame(frame); return }
      drawn = now
      const w = cv.clientWidth
      const h = cv.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr) }
      if (start.current === null && ready(bg)) start.current = now
      const run = start.current === null ? 0 : (now - start.current) / 1000
      const t = still ? 5 : run
      if (run >= (lite ? 1.2 : still ? 3 : SHOW) || (start.current === null && now - mounted > 6000)) end()
      x.setTransform(dpr, 0, 0, dpr, 0, 0)
      x.clearRect(0, 0, w, h)
      if (baked && baked.width === cv.width && baked.height === cv.height) {
        x.setTransform(1, 0, 0, 1, 0, 0)
        x.drawImage(baked, 0, 0)
        x.setTransform(dpr, 0, 0, dpr, 0, 0)
      } else if (ready(bg)) {
        setShown(true)
        // Same maths as `object-fit: cover; object-position: 50% 42%` on the picture underneath.
        const s = Math.max(w / P.w, h / P.h)
        const left = (w - P.w * s) / 2
        const top = (h - P.h * s) * 0.42
        x.translate(left, top)
        x.scale(s, s)
        drawSanta(x, P, banner, t, [-left / s, (w - left) / s, -top / s])
        x.globalCompositeOperation = 'lighter'
        P.lights.forEach(([lx, ly, red], n) => {
          x.globalAlpha = Math.max(0, Math.sin(t * (1.4 + rand(n) * 1.8) + n * 2.1)) * 0.6
          const g = x.createRadialGradient(lx, ly, 0, lx, ly, P.bulb)
          g.addColorStop(0, red ? 'rgba(255,190,160,1)' : 'rgba(255,232,190,1)')
          g.addColorStop(0.2, red ? 'rgba(255,90,60,0.5)' : 'rgba(255,180,90,0.5)')
          g.addColorStop(1, 'rgba(255,140,60,0)')
          x.fillStyle = g
          x.fillRect(lx - P.bulb, ly - P.bulb, P.bulb * 2, P.bulb * 2)
        })
        x.globalAlpha = 1
        x.globalCompositeOperation = 'source-over'
        drawThrow(x, P, 0, arms[0], t % LOOP, dots.flake)
        drawThrow(x, P, 1, arms[1], t < LOOP / 2 ? LOOP - 0.01 : (t - LOOP / 2) % LOOP, dots.flake) // answers the first throw
        x.setTransform(dpr, 0, 0, dpr, 0, 0)
        if (lite && arms.every(ready)) {
          baked = document.createElement('canvas')
          baked.width = cv.width
          baked.height = cv.height
          baked.getContext('2d').drawImage(cv, 0, 0)
        }
      }
      drawSnow(x, w, h, t + 40, dots)
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => { live = false; cancelAnimationFrame(id) }
  }, [k])

  return (
    <div className="xl" role="status" aria-label="Loading">
      <img className={shown ? 'is-in' : ''} src={`/xmas/xmas-${k}.webp`} alt="" aria-hidden="true" />
      <canvas ref={ref} aria-hidden="true" />
      <div className="xl-foot">
        <img className="xl-name" src="/wordmark-480.webp" width="480" height="100" alt="SkyHaze" />
        <p className="xl-by">by Eutopia Ventures</p>
        {hint || <p className="xl-text" aria-hidden="true">Loading</p>}
      </div>
    </div>
  )
}

/**
 * The scene as an opening over the whole site. It plays to the end even when the site is ready sooner (which
 * loads underneath meanwhile); a click, tap, Enter, Space or Esc skips it. While `busy` it always stays.
 */
export function ChristmasIntro({ busy, onDone }) {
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
    const id = setTimeout(() => done.current(), 450) // the fade in festive.css
    return () => clearTimeout(id)
  }, [leaving])

  return createPortal(
    <div className={`xl-intro${leaving ? ' is-out' : ''}`} onClick={() => setOver(true)}>
      <ChristmasLoader onShown={() => setOver(true)} hint={over ? null : <button type="button" className="xl-skip">Click to skip</button>} />
    </div>,
    document.body,
  )
}
