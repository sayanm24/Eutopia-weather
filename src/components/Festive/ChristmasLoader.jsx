import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isFestive } from '../../festive.js'
import { PLATES } from './plates.js'

/**
 * Christmas splash, full screen (website only). The picture is a real night photograph (CC0) with a real moon
 * and ray-traced snowmen; public/xmas has a wide and a tall version. The canvas on top adds what moves: falling
 * snow, the snowball fight, Santa crossing the moon and the twinkling tree lights.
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
const SHOW = 6.8 // seconds: Santa's whole way across the moon, with a throw every 1.7 s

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

const DEER = new Path2D('M-9-1L-15-12L-10-13L-3-4ZM11 0A11 5 0 1 1-11 0A11 5 0 1 1 11 0ZM-10.8-13.5A5 2.8-18 1 1-20.2-10.5A5 2.8-18 1 1-10.8-13.5Z')
const DEER_LINES = new Path2D('M-12-14Q-6-17-7-24M-9-19L-4-20M-13-15L-14-22L-18-24')
const SLED = new Path2D('M16-3C16 9 24 12 40 12C50 12 55 4 54-11C50-1 45-1 38-1Q26 1 16-3ZM54.5-8A7.5 7.5 0 1 1 39.5-8A7.5 7.5 0 1 1 54.5-8ZM28 0Q29-10 36-10Q43-9 42 1ZM38-13A4 4 0 1 1 30-13A4 4 0 1 1 38-13ZM31-15Q35-24 43-19L38-15ZM45-19A2 2 0 1 1 41-19A2 2 0 1 1 45-19Z')
const SLED_LINES = new Path2D('M14 17H48C57 17 58 10 53 9M24 11V17M42 11V17')
const REINS = new Path2D('M-54-13Q-20 8 30-5')

function drawSanta(x, [mx, my, mr], t) {
  const s = (mr / 68) * 0.66
  const p = (t % SHOW) / SHOW
  x.save()
  x.beginPath()
  x.arc(mx, my, mr - 1, 0, 7)
  x.clip()
  x.translate(mx + mr * (1.75 - 3.5 * p), my + mr * (0.2 - 0.36 * p))
  x.rotate(0.09)
  x.scale(s, s)
  x.fillStyle = x.strokeStyle = 'rgba(16,18,30,0.94)'
  x.lineCap = x.lineJoin = 'round'
  for (const [dx, dy, ph] of [[-42, -4, 0], [-10, 0, 1.6]]) {
    const g = Math.sin(t * 7 + ph)
    x.save()
    x.translate(dx, dy + g * 0.8)
    x.fill(DEER)
    x.lineWidth = 1.1
    x.stroke(DEER_LINES)
    x.lineWidth = 1.7
    x.beginPath() // galloping legs
    for (const [hx, dir, k] of [[-7, -1, 1], [-4, -1, -0.6], [6, 1, 1], [9, 1, -0.6]]) {
      const a = dir * 0.55 + g * 0.45 * k
      x.moveTo(hx, 3)
      x.lineTo(hx + Math.sin(a) * 7, 3 + Math.cos(a) * 6)
      x.lineTo(hx + Math.sin(a) * 7 + Math.sin(a - 0.7) * 6, 3 + Math.cos(a) * 6 + Math.cos(a - 0.7) * 5)
    }
    x.stroke()
    x.restore()
  }
  x.fill(SLED)
  x.lineWidth = 1.6
  x.stroke(SLED_LINES)
  x.lineWidth = 0.7
  x.stroke(REINS)
  x.restore()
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

/** `onShown` is called once, when Santa has crossed the moon (or the picture can't be loaded). `hint` replaces "Loading". */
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
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mounted = performance.now()
    const end = () => { shownCb.current?.(); shownCb.current = null }
    let id = 0
    const frame = (now) => {
      const w = cv.clientWidth
      const h = cv.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75)
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr) }
      if (start.current === null && ready(bg)) start.current = now
      const run = start.current === null ? 0 : (now - start.current) / 1000
      const t = still ? 3 : run
      if (run >= (still ? 3 : SHOW) || (start.current === null && now - mounted > 6000)) end()
      x.setTransform(dpr, 0, 0, dpr, 0, 0)
      x.clearRect(0, 0, w, h)
      if (ready(bg)) {
        setShown(true)
        // Same maths as `object-fit: cover; object-position: 50% 62%` on the picture underneath.
        const s = Math.max(w / P.w, h / P.h)
        x.translate((w - P.w * s) / 2, (h - P.h * s) * 0.62)
        x.scale(s, s)
        drawSanta(x, P.moon, t)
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
      }
      drawSnow(x, w, h, t + 40, dots)
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [k])

  return (
    <div className="xl" role="status" aria-label="Loading">
      <img className={shown ? 'is-in' : ''} src={`/xmas/xmas-${k}.webp`} alt="" aria-hidden="true" />
      <canvas ref={ref} aria-hidden="true" />
      <div className="xl-foot">
        <p className="xl-name">EUTOPIA WEATHER</p>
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
