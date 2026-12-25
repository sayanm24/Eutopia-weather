// Indian Folk Art: painted once into layers, then only the living parts (fish, birds, sun, rain) move.
import { paletteOf, rng } from '../../recipe.js'
import { Runner } from '../../runner.js'
import { border, cloud, curl, dots, face, fish, bird, hatch, lotus, outline, petal, vine } from './motifs.js'

const TAU = Math.PI * 2
const clamp = (x) => Math.max(0, Math.min(1, x))

// Mineral and plant colours: vermilion, turmeric, leaf, indigo, lamp black, rice white.
const DAY = { ground: '#f7e8c9', ground2: '#efd6a6', ink: '#2a1c1a', ink2: 'rgba(42,28,26,0.5)', line: '#fff8e8', c1: '#cf3b27', c2: '#efa62b', c3: '#2f7d4f', c4: '#2b5a9c', band: '#a62c22', cloud: '#cfe0ea', cloudDark: '#6f8bb0', water: '#5aa3b5', moonDark: '#b9a98f', speck: 'rgba(160,110,60,0.16)' }
const DUSK = { ...DAY, ground: '#f0b27a', ground2: '#d9785a', c4: '#4a4a94', band: '#7c2138', cloud: '#f6d2b8', cloudDark: '#8f6f9f', water: '#7a7fae', moonDark: '#a87868' }
const NIGHT = { ...DAY, ground: '#16214c', ground2: '#0d1433', ink: '#070a1c', ink2: 'rgba(245,232,200,0.34)', line: '#f8ebcf', c1: '#d9563f', c2: '#f0b440', c3: '#3f9a72', c4: '#5a86cf', band: '#3a1734', cloud: '#5566a0', cloudDark: '#333f73', water: '#23407c', moonDark: '#26315e', speck: 'rgba(248,235,207,0.2)' }
const ALPONA = {
  day: { ground: '#a5402a', ground2: '#7d2a1f' }, dusk: { ground: '#7d2a3f', ground2: '#4d1a35' }, night: { ground: '#1b2456', ground2: '#0d1230' },
}

function palette(s, comp) {
  const key = s.sunAlt < -5 ? 'night' : s.sunAlt < 7 ? 'dusk' : 'day'
  let p = { ...(key === 'night' ? NIGHT : key === 'dusk' ? DUSK : DAY) }
  if (comp === 'mandala') p = { ...p, ...ALPONA[key], cloud: 'rgba(255,248,232,0.16)', cloudDark: 'rgba(20,20,50,0.4)', ink2: 'rgba(255,248,232,0.4)', speck: 'rgba(255,240,210,0.09)', band: key === 'night' ? '#0c1130' : '#5c1a16' }
  if (key === 'day' && (s.rain > 0.1 || s.dense > 0.5) && comp !== 'mandala') p = { ...p, ground: '#c9d6cf', ground2: '#8fb0b5', band: '#234a6e', water: '#3f7f9c' }
  if (s.snow > 0.1 && key === 'day') p = { ...p, ground: '#e9eef2', ground2: '#bcd0de', band: '#2b5a9c' }
  return { ...p, key }
}

class Folk extends Runner {
  constructor(canvas, opts) {
    super(canvas, opts)
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.maxFps = 30
    this.ok = Boolean(this.ctx)
  }
  onSize() { this.key = null; this.sprites = null }

  lookKey() { const s = this.cur; return [palette(s, this.recipe.comp).key, s.cloud * 4 | 0, s.rain > 0.1, s.snow > 0.1, Math.abs(s.wind) > 0.3].join() }

  build() {
    const { w, h, recipe } = this
    const s = this.cur
    const comp = COMPS[recipe.comp] ? recipe.comp : 'mandala'
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const x = c.getContext('2d')
    const U = h / 1000
    const W = w / U
    x.scale(U, U)
    const p = palette(s, comp)
    const r = rng(recipe.seed)
    const g = x.createLinearGradient(0, 0, 0, 1000)
    g.addColorStop(0, p.ground); g.addColorStop(1, p.ground2)
    x.fillStyle = g; x.fillRect(0, 0, W, 1000)
    // hand-made paper (or a mud floor): flecks and fibres
    for (let i = 0; i < 1500; i++) { x.fillStyle = p.speck; x.fillRect(r() * W, r() * 1000, r.range(0.6, 2.6), r.range(0.6, 1.8)) }
    x.strokeStyle = p.speck; x.lineWidth = 0.8
    for (let i = 0; i < 130; i++) { const a = r() * W; const b = r() * 1000; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + r.range(-20, 20), b + r.range(-20, 20), a + r.range(-34, 34), b + r.range(-34, 34)); x.stroke() }
    // The sun and clouds pass between the paper and the drawing, so they set behind trees and boats.
    const art = document.createElement('canvas')
    art.width = w; art.height = h
    const ax = art.getContext('2d')
    ax.scale(U, U)
    const env = { c: ax, p, r, W, cx: W / 2, s, b: Math.min(46, W * 0.085), U, sprite: (sw, sh, fn) => { const q = document.createElement('canvas'); q.width = Math.ceil(sw * U); q.height = Math.ceil(sh * U); const k = q.getContext('2d'); k.scale(U, U); k.translate(sw / 2, sh / 2); fn(k); return { q, w: sw, h: sh } } }
    const movers = COMPS[comp](env)
    border(ax, W, 1000, env.b, p, s.rain > 0.1 || Math.abs(s.wind) > 0.3 ? 'wave' : p.key === 'night' ? 'star' : s.cloud < 0.3 && p.key === 'day' ? 'arrow' : 'petal')
    return { canvas: c, art, movers, p, W, U, b: env.b, sky: this.sky(env) }
  }

  /** Sun or moon, clouds and weather marks, shared by every composition. */
  sky(e) {
    const { p, W, sprite, r, s, b } = e
    const R = Math.min(74, W * 0.135)
    const sun = sprite(R * 3.6, R * 3.6, (k) => face(k, R, p))
    const moon = sprite(R * 3.2, R * 3.2, (k) => face(k, R * 0.9, p, { moon: true, phase: s.moonPhase }))
    const n = Math.round(clamp(s.cloud - 0.08) * 6)
    const clouds = Array.from({ length: n }, (_, i) => { const z = r.range(0.6, 1) * Math.min(86, W * 0.16); return { img: sprite(z * 2.5, z * 1.7, (k) => { k.translate(0, z * 0.4); cloud(k, z, p, s.dense + s.rain) }), x: r() * W, y: 92 + (i % 3) * 78 + r.range(-16, 16), v: r.range(3, 7) } })
    const drops = Array.from({ length: 70 }, () => ({ x: r() * W, y: r() * 1000, v: r.range(150, 230), l: r.range(18, 34) }))
    const stars = Array.from({ length: 34 }, () => ({ x: r.range(b * 1.6, W - b * 1.6), y: r.range(b * 1.6, 430), z: r.range(2.2, 6.5), f: r() * 6 }))
    return (c, t, st) => {
      const lo = b * 1.3 + R
      const put = (img, X, Y, rot = 0) => { c.save(); c.translate(X, Y); c.rotate(rot); c.drawImage(img.q, -img.w / 2, -img.h / 2, img.w, img.h); c.restore() }
      if (st.night > 0.4) for (const z of stars) { const a = 0.45 + 0.55 * Math.abs(Math.sin(t * 0.8 + z.f)); c.globalAlpha = a * st.night * (1 - st.cloud * 0.7); c.fillStyle = p.line; for (let i = 0; i < 4; i++) { c.save(); c.translate(z.x, z.y); c.rotate(i * Math.PI / 4); c.fillRect(-z.z, -0.7, z.z * 2, 1.4); c.restore() } c.beginPath(); c.arc(z.x, z.y, z.z * 0.4, 0, TAU); c.fill() } c.globalAlpha = 1
      const spot = (x, y) => [lo + x * (W - 2 * lo), 432 - y * 150]
      if (e.noDisc !== true) {
        if (st.moonAlt > -2 && st.sunAlt < 4) put(moon, ...spot(st.moonX, st.moonY), Math.sin(t * 0.2) * 0.04)
        if (st.sunAlt > -3) put(sun, ...spot(st.sunX, st.sunY), t * 0.02)
      }
      const dir = st.wind < 0 ? -1 : 1
      for (const k of clouds) { const span = W + 260; const X = ((k.x + dir * t * k.v * (0.4 + Math.abs(st.wind) * 2)) % span + span) % span - 130; put(k.img, X, k.y + Math.sin(t * 0.4 + k.x) * 4) }
      if (st.rain > 0.05) { const m = Math.round(drops.length * Math.min(1, 0.35 + st.rain * 0.7)); c.lineCap = 'round'; for (let i = 0; i < m; i++) { const d = drops[i]; const y = 190 + ((d.y + t * d.v) % 770); const x = (((d.x + (y - 190) * st.wind * 0.3) % W) + W) % W; c.strokeStyle = i % 3 ? p.c4 : p.line; c.lineWidth = 2.6; c.globalAlpha = 0.85; c.beginPath(); c.moveTo(x, y); c.lineTo(x + st.wind * d.l * 0.3, y + d.l); c.stroke(); c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(x + st.wind * d.l * 0.42, y + d.l + 7, 2.7, 0, TAU); c.fill() } c.globalAlpha = 1 }
      if (st.snow > 0.05) for (const d of drops) { const y = (d.y + t * d.v * 0.16) % 1000; c.strokeStyle = p.key === 'night' ? p.line : p.c4; c.lineWidth = 1.6; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + t * 0.3; const X = d.x + Math.sin(t * 0.5 + d.y) * 12; c.beginPath(); c.moveTo(X - Math.cos(a) * 6, y - Math.sin(a) * 6); c.lineTo(X + Math.cos(a) * 6, y + Math.sin(a) * 6); c.stroke() } }
      if (st.storm > 0.2) { const ph = (t % 6) / 6; if (ph < 0.12) { c.globalAlpha = 1 - ph / 0.12; const X = W * (0.3 + 0.4 * ((Math.floor(t / 6) * 0.37) % 1)); const z = (k) => { k.beginPath(); k.moveTo(X, 210); k.lineTo(X - 26, 300); k.lineTo(X + 8, 294); k.lineTo(X - 18, 392); k.lineTo(X + 42, 268); k.lineTo(X + 8, 274); k.lineTo(X + 30, 210); k.closePath() }; c.fillStyle = p.c2; z(c); c.fill(); outline(c, z, p.ink, p.line, 2.6); c.globalAlpha = 1 } }
    }
  }

  draw(t) {
    if (!this.w) return
    const key = this.lookKey()
    if (key !== this.key) { this.old = this.scene; this.scene = this.build(); this.key = key; this.fade = this.old && this.raf ? performance.now() : 0 }
    const c = this.ctx
    const paint = (sc) => {
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.drawImage(sc.canvas, 0, 0)
      c.setTransform(sc.U, 0, 0, sc.U, 0, 0)
      c.save(); c.beginPath(); c.rect(sc.b * 1.2, sc.b * 1.2, sc.W - sc.b * 2.4, 1000 - sc.b * 2.4); c.clip()
      sc.sky(c, t, this.cur)
      c.restore()
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.drawImage(sc.art, 0, 0)
      c.setTransform(sc.U, 0, 0, sc.U, 0, 0)
      c.save(); c.beginPath(); c.rect(sc.b * 1.2, sc.b * 1.2, sc.W - sc.b * 2.4, 1000 - sc.b * 2.4); c.clip()
      sc.movers.forEach((m) => m(c, t, this.cur, this.beat))
      c.restore()
    }
    paint(this.scene)
    if (this.fade) { const k = (performance.now() - this.fade) / 1400; if (k < 1) { c.globalAlpha = 1 - k; paint(this.old); c.globalAlpha = 1 } else { this.fade = 0; this.old = null } }
    this.grade()
    if (!this.told) { this.told = true; this.onReady?.() }
  }
  grade() {
    const p = paletteOf(this.recipe)
    const c = this.ctx
    c.setTransform(1, 0, 0, 1, 0, 0)
    const wash = (mode, col) => { c.globalCompositeOperation = mode; c.fillStyle = col; c.fillRect(0, 0, this.w, this.h); c.globalCompositeOperation = 'source-over' }
    if (this.recipe.palette !== 'natural') { const m = Math.max(...p.tint); wash('multiply', `rgb(${p.tint.map((v) => Math.round((v / m) * 255 * p.dim)).join()})`) }
    if (p.lift) wash('screen', 'rgba(120,100,110,0.45)')
    if (this.recipe.palette === 'vibrant') wash('saturation', 'hsla(0,95%,50%,0.28)')
    // raking light: warm by day, lamp-lit at night
    const v = c.createRadialGradient(this.w * 0.5, this.h * 0.42, this.h * 0.2, this.w * 0.5, this.h * 0.5, this.h * 0.72)
    v.addColorStop(0, 'rgba(255,240,200,0.07)'); v.addColorStop(1, `rgba(20,8,20,${0.14 + p.vignette * 0.3})`)
    c.fillStyle = v; c.fillRect(0, 0, this.w, this.h)
  }
  free() { this.scene = null; this.old = null }
}

const put = (c, img, x, y, rot = 0, sx = 1, sy = 1) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(sx, sy); c.drawImage(img.q, -img.w / 2, -img.h / 2, img.w, img.h); c.restore() }
function water(e, y0, y1) {
  const { c, p, W } = e
  c.fillStyle = p.water; c.fillRect(0, y0, W, y1 - y0)
  c.strokeStyle = p.line; c.globalAlpha = 0.5; c.lineWidth = 2.2
  for (let y = y0 + 12, i = 0; y < y1; y += 19, i++) { c.beginPath(); for (let x = -20; x <= W + 20; x += 6) c[x === -20 ? 'moveTo' : 'lineTo'](x, y + Math.sin(x * 0.075 + i * 1.7) * 5); c.stroke() }
  c.globalAlpha = 1; c.strokeStyle = p.ink; c.lineWidth = 5; c.beginPath(); c.moveTo(0, y0); c.lineTo(W, y0); c.stroke(); c.strokeStyle = p.line; c.lineWidth = 1.8; c.stroke()
}

const COMPS = {
  mandala(e) {
    const { c, p, W, cx, b, sprite } = e
    const R = Math.min(W * 0.4, 260)
    const cy = 640
    const line = (k, w) => { k.strokeStyle = p.line; k.lineWidth = w; k.lineCap = 'round' }
    const ring = (n, r0, len, wid, solid) => sprite((r0 + len) * 2.3, (r0 + len) * 2.3, (k) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const q = petal(Math.cos(a) * r0, Math.sin(a) * r0, a, len, wid); if (solid) { k.fillStyle = p.line; q(k); k.fill(); k.fillStyle = p.c1; petal(Math.cos(a) * (r0 + len * 0.14), Math.sin(a) * (r0 + len * 0.14), a, len * 0.62, wid * 0.44)(k); k.fill() } else { line(k, R * 0.015); q(k); k.stroke(); petal(Math.cos(a) * (r0 + len * 0.1), Math.sin(a) * (r0 + len * 0.1), a, len * 0.68, wid * 0.5)(k); k.stroke(); k.fillStyle = p.line; k.beginPath(); k.arc(Math.cos(a) * (r0 + len * 1.09), Math.sin(a) * (r0 + len * 1.09), R * 0.017, 0, TAU); k.fill() } } })
    const rings = [ring(20, R * 0.79, R * 0.2, R * 0.085, false), ring(16, R * 0.5, R * 0.24, R * 0.075, true), ring(12, R * 0.22, R * 0.24, R * 0.075, false), ring(8, R * 0.03, R * 0.17, R * 0.055, true)]
    line(c, R * 0.02)
    for (const q of [0.48, 0.77]) { c.beginPath(); c.arc(cx, cy, R * q, 0, TAU); c.stroke() }
    dots(c, 60, (u) => [cx + Math.cos(u * TAU) * R * 0.765, cy + Math.sin(u * TAU) * R * 0.765], R * 0.011, p.c2)
    for (const s of [-1, 1]) { curl(c, cx + s * R * 0.34, cy + R * 1.2, s > 0 ? -0.2 : Math.PI + 0.2, R * 0.46, p, s); curl(c, cx + s * R * 0.34, cy - R * 1.2, s > 0 ? 0.2 : Math.PI - 0.2, R * 0.46, p, -s) }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) curl(c, s < 0 ? b * 1.6 : W - b * 1.6, 480 + i * 105, s > 0 ? Math.PI - 0.3 : 0.3, Math.min(58, W * 0.1), p, i % 2 ? 1 : -1)
    return [(k, t, s, beat) => { const g = 1 + beat * 0.025; put(k, rings[0], cx, cy, t * 0.035, g, g); put(k, rings[1], cx, cy, -t * 0.05, g, g); put(k, rings[2], cx, cy, t * 0.07, g, g); put(k, rings[3], cx, cy, -t * 0.1, g, g); k.fillStyle = p.c2; k.beginPath(); k.arc(cx, cy, R * 0.055 * (1 + 0.1 * Math.sin(t * 1.6)), 0, TAU); k.fill() }]
  },
  pond(e) {
    const { p, W, cx, r, s, sprite } = e
    water(e, 470, 1000)
    const open = clamp((s.sunAlt + 4) / 16)
    const pads = Array.from({ length: 9 }, (_, i) => ({ x: r.range(60, W - 60), y: 530 + i * 47, z: r.range(26, 44), a: r() * 6 }))
    const pad = sprite(110, 110, (k) => { const q = (x) => { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 46, 0.3, TAU - 0.3); x.closePath() }; k.fillStyle = p.c3; q(k); k.fill(); k.strokeStyle = p.ink2; k.lineWidth = 1.6; for (let i = 0; i < 9; i++) { const a = 0.5 + i * 0.66; k.beginPath(); k.moveTo(0, 0); k.lineTo(Math.cos(a) * 42, Math.sin(a) * 42); k.stroke() } outline(k, q, p.ink, p.line, 2) })
    const F = [0, 1, 2, 3].map((i) => sprite(230, 130, (k) => fish(k, 172, p, i)))
    const big = Math.min(150, W * 0.27)
    const L = sprite(big * 2.4, big * 2.2, (k) => { k.translate(0, big * 0.6); lotus(k, 0, 0, big, open, p) })
    const l2 = sprite(big * 1.4, big * 1.3, (k) => { k.translate(0, big * 0.36); lotus(k, 0, 0, big * 0.56, open, p) })
    return [(k, t) => {
      pads.forEach((q) => put(k, pad, q.x + Math.sin(t * 0.3 + q.a) * 5, q.y, q.a + Math.sin(t * 0.2 + q.a) * 0.06, q.z / 46, q.z / 46))
      // two fish circling the lotus, as on wedding walls, and two crossing below
      for (let i = 0; i < 2; i++) { const a = t * 0.22 + i * Math.PI; const rx = Math.min(W * 0.33, 205); put(k, F[i], cx + Math.cos(a) * rx, 705 + Math.sin(a) * 92, Math.atan2(Math.cos(a) * 92, -Math.sin(a) * rx) + Math.PI, 0.86, 0.86 + Math.sin(t * 5 + i) * 0.02) }
      for (let i = 2; i < 4; i++) { const v = i === 2 ? 1 : -1; const span = W + 260; const x = ((r0(i) * W + v * t * 19) % span + span) % span - 130; put(k, F[i], x, i === 2 ? 872 : 548, Math.sin(t * 1.3 + i) * 0.05, -v * 0.62, 0.62) }
      put(k, L, cx, 700 + Math.sin(t * 0.7) * 5, Math.sin(t * 0.5) * 0.02)
      put(k, l2, W * 0.2, 905 + Math.sin(t * 0.6 + 2) * 4); put(k, l2, W * 0.8, 885 + Math.sin(t * 0.6 + 4) * 4)
    }]
  },
  tree(e) {
    const { c, p, W, cx, r, sprite } = e
    c.fillStyle = p.c3; c.beginPath(); c.moveTo(0, 1000); c.lineTo(0, 915); for (let x = 0; x <= W; x += 10) c.lineTo(x, 905 + Math.sin(x * 0.03) * 9); c.lineTo(W, 1000); c.fill()
    for (let x = 0; x < W; x += 15) { const q = petal(x, 912 + Math.sin(x * 0.03) * 9, -1.57 + Math.sin(x) * 0.4, 30, 5); c.fillStyle = p.c3; q(c); c.fill(); c.strokeStyle = p.ink; c.lineWidth = 1.4; c.stroke() }
    const trunk = (k) => { k.beginPath(); k.moveTo(cx - 46, 915); k.bezierCurveTo(cx - 12, 830, cx - 34, 740, cx - 20, 640); k.lineTo(cx + 20, 640); k.bezierCurveTo(cx + 32, 740, cx + 12, 830, cx + 48, 915); k.closePath() }
    c.fillStyle = '#8a4a2c'; trunk(c); c.fill(); hatch(c, trunk, p.ink2, cx - 60, 640, cx + 60, 915, 8, 1.2, 1.5); outline(c, trunk, p.ink, p.line, 3)
    const S = Math.min(1, W / 480)
    const tips = []
    for (const [dx, dy, n, bend] of [[-205, 430, 3, -52], [205, 430, 3, 52], [-115, 372, 3, -30], [115, 372, 3, 30], [0, 340, 3, 14], [-222, 560, 2, -46], [222, 560, 2, 46]]) { vine(c, cx, 662, cx + dx * S, dy, n, 9, p, 38, bend * S); tips.push([cx + dx * S, dy]) }
    tips.forEach(([x, y], i) => { for (let k = 0; k < 7; k++) { const q = petal(x, y, (k / 7) * TAU, 27, 9); c.fillStyle = i % 2 ? p.c1 : p.c2; q(c); c.fill(); outline(c, q, p.ink, p.line, 1.4) } c.fillStyle = p.line; c.beginPath(); c.arc(x, y, 6.5, 0, TAU); c.fill() })
    const B = [0, 1, 2, 3].map((i) => sprite(230, 190, (k) => bird(k, 150, p, i)))
    const sit = [[-150, 520], [158, 508], [-62, 462], [84, 590], [-168, 640], [172, 660]].map(([x, y], i) => ({ x: cx + x * S, y, k: i % 4, f: i % 2 ? -1 : 1, d: r() * 6 }))
    return [(k, t, s) => { const calm = s.night > 0.6 ? 0.3 : 1; sit.forEach((q) => put(k, B[q.k], q.x, q.y + Math.sin(t * 1.4 + q.d) * 2.2 * calm, Math.max(0, Math.sin(t * 0.9 + q.d)) ** 6 * 0.24 * calm, q.f * 0.54, 0.54)); for (let i = 0; i < 2 && s.night < 0.6 && s.rain < 0.3; i++) { const x = ((t * (26 + i * 9) + i * 300) % (W + 240)) - 120; put(k, B[i + 1], x, 320 + i * 58 + Math.sin(t * 1.2 + i) * 14, Math.sin(t * 6 + i) * 0.08, -0.42, 0.42 * (1 + Math.sin(t * 9 + i) * 0.1)) } }]
  },
  peacock(e) {
    const { c, p, W, cx, r, sprite } = e
    const S = Math.min(1.05, W / 470)
    const oy = 800
    const N = 25
    // the train: rows of eyed feathers that open wider when it rains
    const feather = (len, k) => sprite(60 * S, len * 2.2, (x) => { x.strokeStyle = p.ink; x.lineWidth = 3.4; x.beginPath(); x.moveTo(0, len * 1.05); x.lineTo(0, 0.1 * len); x.stroke(); for (let i = 0; i < 9; i++) { const y = len * (0.98 - i * 0.082); for (const s of [-1, 1]) { const q = petal(0, y, -1.57 + s * 0.72, 22 * S, 4 * S); x.fillStyle = k ? p.c3 : p.c4; q(x); x.fill(); x.strokeStyle = p.ink; x.lineWidth = 0.9; x.stroke() } } for (const [rr, col] of [[21, p.c3], [15.5, p.c2], [10.5, p.c4], [5, p.ink]]) { const q = (z) => { z.beginPath(); z.ellipse(0, len * 0.12, rr * S * 0.82, rr * S, 0, 0, TAU) }; x.fillStyle = col; q(x); x.fill(); if (rr > 14) outline(x, q, p.ink, p.line, 1.5) } })
    const rows = [[feather(330 * S, 0), 330 * S, N], [feather(248 * S, 1), 248 * S, N - 5], [feather(168 * S, 0), 168 * S, N - 11]]
    const body = sprite(260 * S, 420 * S, (x) => {
      x.scale(S, S); x.translate(0, 60)
      const b = (k) => { k.beginPath(); k.moveTo(-6, -190); k.bezierCurveTo(-44, -186, -34, -130, -22, -92); k.bezierCurveTo(-72, -52, -66, 52, 0, 66); k.bezierCurveTo(66, 52, 70, -44, 24, -92); k.bezierCurveTo(14, -128, 26, -168, 6, -186); k.closePath() }
      x.fillStyle = p.c4; b(x); x.fill(); x.save(); b(x); x.clip(); x.strokeStyle = p.line; x.lineWidth = 1.7; for (let y = -84; y < 70; y += 14) for (let q = -70; q < 74; q += 17) { x.beginPath(); x.arc(q + ((y / 14) & 1 ? 8 : 0), y, 8, 0, Math.PI); x.stroke() } x.restore(); outline(x, b, p.ink, p.line, 3)
      for (const y of [-104, -117, -130]) { x.strokeStyle = p.c2; x.lineWidth = 4; x.beginPath(); x.moveTo(-26, y); x.quadraticCurveTo(-4, y + 8, 20, y); x.stroke() }
      for (let i = 0; i < 5; i++) { const a = -1.57 + (i - 2) * 0.27; x.strokeStyle = p.ink; x.lineWidth = 2; x.beginPath(); x.moveTo(-8, -188); x.lineTo(-8 + Math.cos(a) * 40, -188 + Math.sin(a) * 40); x.stroke(); x.fillStyle = p.c1; x.beginPath(); x.arc(-8 + Math.cos(a) * 43, -188 + Math.sin(a) * 43, 5, 0, TAU); x.fill() }
      const bk = (k) => { k.beginPath(); k.moveTo(-32, -172); k.lineTo(-62, -157); k.lineTo(-31, -156); k.closePath() }; x.fillStyle = p.c2; bk(x); x.fill(); outline(x, bk, p.ink, p.line, 1.5)
      x.fillStyle = '#fffaf0'; x.beginPath(); x.ellipse(-16, -167, 8, 5.5, 0, 0, TAU); x.fill(); x.strokeStyle = p.ink; x.lineWidth = 1.6; x.stroke(); x.fillStyle = p.ink; x.beginPath(); x.arc(-17, -167, 2.8, 0, TAU); x.fill()
      x.strokeStyle = p.ink; x.lineWidth = 5; x.beginPath(); for (const s of [-1, 1]) { x.moveTo(s * 18, 60); x.lineTo(s * 18, 104); x.lineTo(s * 18 - 15, 112); x.moveTo(s * 18, 104); x.lineTo(s * 18 + 13, 112) } x.stroke()
    })
    c.fillStyle = p.c3; c.fillRect(0, 905, W, 95); for (let i = 0; i < W / 26; i++) { const q = petal(i * 26 + 8, 912, -1.57 + r.range(-0.4, 0.4), r.range(24, 48), 6); c.fillStyle = i % 4 ? p.c3 : p.c2; q(c); c.fill(); c.strokeStyle = p.ink; c.lineWidth = 1.5; c.stroke() }
    return [(k, t, s, beat) => { const open = 0.62 + 0.38 * clamp(s.rain * 1.6 + 0.35) + Math.sin(t * 0.5) * 0.03 + beat * 0.04; rows.forEach(([f, len, n], j) => { for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * 2; const a = u * 1.62 * open; const sh = Math.sin(t * 2.6 + i * 0.8 + j) * 0.008; k.save(); k.translate(cx, oy - 26 * S); k.rotate(a + sh); k.drawImage(f.q, -f.w / 2, -len * 1.1 - f.h / 2 + len * 0.02, f.w, f.h); k.restore() } }); put(k, body, cx, oy - 62 * S + Math.sin(t * 1.3) * 2, Math.sin(t * 0.8) * 0.015) }]
  },
  boat(e) {
    const { c, p, W, cx, s, sprite } = e
    const y0 = 700
    // far bank with huts and palms
    c.fillStyle = p.c3; c.beginPath(); c.moveTo(0, y0); for (let x = 0; x <= W; x += 10) c.lineTo(x, y0 - 44 - Math.sin(x * 0.02) * 10); c.lineTo(W, y0); c.fill(); c.strokeStyle = p.ink; c.lineWidth = 3; c.stroke()
    for (const [x, z] of [[W * 0.18, 1], [W * 0.34, 0.72], [W * 0.83, 0.92]]) { const b = y0 - 46; const wall = (k) => { k.beginPath(); k.rect(x - 31 * z, b - 34 * z, 62 * z, 40 * z) }; c.fillStyle = p.line; wall(c); c.fill(); outline(c, wall, p.ink, p.line, 1.8); const roof = (k) => { k.beginPath(); k.moveTo(x - 46 * z, b - 30 * z); k.quadraticCurveTo(x, b - 92 * z, x + 46 * z, b - 30 * z); k.closePath() }; c.fillStyle = p.c2; roof(c); c.fill(); hatch(c, roof, p.ink2, x - 50, b - 96, x + 50, b - 20, 6, 1.57, 1.2); outline(c, roof, p.ink, p.line, 1.8); c.fillStyle = s.night > 0.4 ? p.c2 : p.ink; c.fillRect(x - 7 * z, b - 21 * z, 14 * z, 26 * z) }
    for (const [x, z] of [[W * 0.08, 1], [W * 0.5, 0.85], [W * 0.68, 1.05], [W * 0.94, 0.9]]) { const b = y0 - 44; c.strokeStyle = p.ink; c.lineWidth = 8 * z; c.beginPath(); c.moveTo(x, b); c.quadraticCurveTo(x + 9, b - 70 * z, x + 3, b - 132 * z); c.stroke(); for (let i = 0; i < 8; i++) { const q = petal(x + 3, b - 132 * z, -2.9 + i * 0.38, 50 * z, 8 * z); c.fillStyle = i % 2 ? p.c3 : p.c4; q(c); c.fill(); outline(c, q, p.ink, p.line, 1.2) } }
    water(e, y0, 1000)
    const S = Math.min(1, W / 470)
    const boat = sprite(420, 420, (k) => {
      k.translate(0, 120)
      const sail = (x) => { x.beginPath(); x.moveTo(6, -292); x.bezierCurveTo(150, -238, 140, -96, 116, -44); x.lineTo(6, -52); x.closePath() }
      k.fillStyle = p.c1; sail(k); k.fill(); k.save(); sail(k); k.clip(); for (let i = 0; i < 7; i++) { k.fillStyle = i % 2 ? p.c2 : p.line; k.globalAlpha = 0.92; if (i % 2) k.fillRect(0, -300 + i * 38, 170, 17) } k.globalAlpha = 1; for (let i = 0; i < 5; i++) face1(k, 62, -232 + i * 42, 11, p); k.restore(); outline(k, sail, p.ink, p.line, 3)
      k.strokeStyle = p.ink; k.lineWidth = 9; k.beginPath(); k.moveTo(0, -300); k.lineTo(0, 0); k.stroke()
      const hut = (x) => { x.beginPath(); x.moveTo(-104, -8); x.quadraticCurveTo(-98, -72, -56, -74); x.quadraticCurveTo(-14, -72, -10, -8); x.closePath() }
      k.fillStyle = p.c2; hut(k); k.fill(); hatch(k, hut, p.ink2, -110, -80, 0, 0, 7, 0.78, 1.3); hatch(k, hut, p.ink2, -110, -80, 0, 0, 7, -0.78, 1.3); outline(k, hut, p.ink, p.line, 2.4)
      const hull = (x) => { x.beginPath(); x.moveTo(-190, -42); x.quadraticCurveTo(-120, 0, 0, 0); x.quadraticCurveTo(120, 0, 196, -54); x.quadraticCurveTo(150, 62, 0, 64); x.quadraticCurveTo(-140, 62, -190, -42); x.closePath() }
      k.fillStyle = p.c4; hull(k); k.fill(); k.save(); hull(k); k.clip(); for (let i = 0; i < 15; i++) { k.fillStyle = i % 2 ? p.c1 : p.c2; const x = -182 + i * 26; k.beginPath(); k.moveTo(x, 44); k.lineTo(x + 13, 16); k.lineTo(x + 26, 44); k.fill() } k.restore(); outline(k, hull, p.ink, p.line, 3); eyeDot(k, -148, -12, p); eyeDot(k, 156, -14, p)
    })
    const F = [0, 1].map((i) => sprite(170, 100, (k) => fish(k, 120, p, i)))
    return [(k, t, st) => { const w = 0.5 + Math.abs(st.wind); put(k, boat, cx + Math.sin(t * 0.12) * W * 0.05, 700 + Math.sin(t * 0.9) * 5 * w, Math.sin(t * 0.75) * 0.025 * w, S, S); for (let i = 0; i < 2; i++) { const v = i ? -1 : 1; const x = (((i * 200 + v * t * 21) % (W + 200)) + W + 200) % (W + 200) - 100; put(k, F[i], x, 882 + i * 52, Math.sin(t * 1.5 + i) * 0.06, -v * 0.8, 0.8) } }]
  },
  suns(e) {
    const { c, p, W, cx, b, s, sprite, r } = e
    e.noDisc = true
    const R = Math.min(W * 0.235, 165)
    const day = s.sunAlt > -3
    // one great face, sun by day and moon by night, ringed by the other's sign
    const F = sprite(R * 4, R * 4, (k) => (day ? face(k, R, p) : face(k, R * 1.12, p, { moon: true, phase: s.moonPhase })))
    const halo = sprite(R * 5.4, R * 5.4, (k) => { for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; const q = petal(Math.cos(a) * R * 1.86, Math.sin(a) * R * 1.86, a, R * 0.33, R * 0.08); k.fillStyle = [p.c4, p.c3][i % 2]; q(k); k.fill(); outline(k, q, p.ink, p.line, 1.3) } dots(k, 60, (u) => [Math.cos(u * TAU) * R * 1.76, Math.sin(u * TAU) * R * 1.76], R * 0.022, p.c1) })
    const cy = 610
    for (const sx of [-1, 1]) { vine(c, cx + sx * (W * 0.5 - b * 2), 945, cx + sx * (W * 0.5 - b * 2), 360, 5, 11, p, 34); }
    const base = 945
    for (let i = 0; i < 5; i++) lotus(c, cx + (i - 2) * W * 0.15, base, Math.min(66, W * 0.12) * (i === 2 ? 1.25 : 1), day ? 1 : 0.25, p)
    const B = [1, 3].map((i) => sprite(230, 190, (k) => bird(k, 150, p, i)))
    void r
    return [(k, t, st, beat) => { put(k, halo, cx, cy, -t * 0.03, 1 + beat * 0.03, 1 + beat * 0.03); put(k, F, cx, cy, Math.sin(t * 0.3) * 0.04); put(k, B[0], cx - W * 0.27, 822 + Math.sin(t) * 3, 0, -0.5, 0.5); put(k, B[1], cx + W * 0.27, 822 + Math.sin(t + 2) * 3, 0, 0.5, 0.5) }]
  },
}
const r0 = (i) => (i * 0.37) % 1
function face1(k, x, y, r, p) { k.fillStyle = p.ink; k.beginPath(); k.arc(x, y, r, 0, TAU); k.fill(); k.fillStyle = p.line; k.beginPath(); k.arc(x, y, r * 0.6, 0, TAU); k.fill(); k.fillStyle = p.c4; k.beginPath(); k.arc(x, y, r * 0.3, 0, TAU); k.fill() }
function eyeDot(k, x, y, p) { k.fillStyle = '#fffaf0'; k.beginPath(); k.ellipse(x, y, 13, 9, 0, 0, TAU); k.fill(); k.strokeStyle = p.ink; k.lineWidth = 2.6; k.stroke(); k.fillStyle = p.ink; k.beginPath(); k.arc(x, y, 4.4, 0, TAU); k.fill() }

export function create(canvas, opts) {
  const f = new Folk(canvas, opts)
  return f.ok ? f : null
}
