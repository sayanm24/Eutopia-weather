// Turns a recipe into a picture: one style, two skies joined by a band of light, or a style with festival motifs.
// Thumbnails, preview and export all come through here, so what is previewed is what is saved.
import { rng, stateOf } from './recipe.js'
import { compOf, loadStyle } from './styles/index.js'
import { festiveLayer } from './festive.js'

/** Waits for the graphics driver to finish compiling without holding up the page (it can take seconds the first time). */
async function compiled(inst) {
  for (let i = 0; i < 400 && inst?.programs?.some((p) => !p.ready()); i++) await new Promise((r) => { setTimeout(r, 25) })
  return inst
}
const build = async (mod, canvas, opts) => { const prep = await mod.prepare?.(opts); return compiled(mod.create(canvas, { ...opts, prep })) }

const needsLayers = (r) => Boolean(r.two || r.festival)
const RATE = { lite: 24, medium: 30, high: 60, ultra: 60 }

/** → the style interface (resize, setState, still, frame, start, stop, destroy, pulse), or null when it can't be drawn here. */
export async function createWall(canvas, opts) {
  const { recipe, now = null } = opts
  const mod = await loadStyle(recipe.style)
  if (!needsLayers(recipe)) return build(mod, canvas, { ...opts, state: stateOf(recipe, now) })
  const parts = []
  const add = async (r, n) => {
    const m = r.style === recipe.style ? mod : await loadStyle(r.style)
    const cv = document.createElement('canvas')
    // The pictures are copied out after each draw, so the buffers must keep them.
    const inst = await build(m, cv, { ...opts, recipe: r, state: stateOf(r, n), preserve: true, onReady: undefined, onFps: undefined })
    if (inst) parts.push({ cv, inst, recipe: r })
    return Boolean(inst)
  }
  const ok = await add({ ...recipe, two: null, festival: null }, now) && (!recipe.two || await add({ ...recipe, ...recipe.two, two: null, festival: null }, opts.nowTwo || null))
  if (!ok) { parts.forEach((p) => p.inst.destroy()); return null }
  return new Layers(canvas, parts, opts)
}

class Layers {
  constructor(canvas, parts, { recipe, quality = 'high', exact = false, onReady, onFps }) {
    Object.assign(this, { canvas, parts, recipe, quality, exact, onReady, onFps })
    this.c = canvas.getContext('2d', { alpha: false })
    this.t = (recipe.seed * 3.7) % 200
    this.tick = this.tick.bind(this)
    this.vis = () => { if (document.hidden) this.halt(); else if (this.want) this.go() }
    document.addEventListener('visibilitychange', this.vis)
  }
  resize(w, h, dpr = window.devicePixelRatio || 1) {
    const cap = { lite: 0.5e6, medium: 0.9e6, high: 1.6e6, ultra: 3e6 }[this.quality]
    const k = this.exact ? dpr : Math.min(dpr, Math.sqrt(cap / (w * h)))
    this.w = Math.max(2, Math.round(w * k)); this.h = Math.max(2, Math.round(h * k))
    this.canvas.width = this.w; this.canvas.height = this.h
    const two = this.parts.length === 2
    this.parts.forEach((p) => { p.h = two ? Math.ceil(this.h * 0.58) : this.h; p.inst.resize(this.w, p.h, 1) })
    this.fest = this.recipe.festival ? festiveLayer(this.recipe.festival, (this.w / this.h) * 1000, this.recipe.seed) : null
    this.mask = null
  }
  setState(s, o) { this.parts[0].inst.setState(s, o); this.state = s }
  setStateTwo(s, o) { this.parts[1]?.inst.setState(s, o) }
  pulse(k) { this.parts.forEach((p) => p.inst.pulse?.(k)) }
  still() { this.parts.forEach((p) => p.inst.still()); this.compose(this.t) }
  frame(t) { this.parts.forEach((p) => p.inst.frame(t)); this.compose(t) }
  compose(t) {
    const { c, w, h, parts } = this
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(parts[0].cv, 0, parts.length === 2 ? h - parts[0].h : 0, w, parts[0].h)
    if (parts.length === 2) this.join(t)
    if (this.fest) { c.setTransform(h / 1000, 0, 0, h / 1000, 0, 0); this.fest(c, t, this.state || parts[0].inst.cur || {}); c.setTransform(1, 0, 0, 1, 0, 0) }
    if (!this.told) { this.told = true; this.onReady?.() }
  }
  /** The other city's sky fills the top and flows into this one along a slow ribbon of light. */
  join(t) {
    const { c, w, h, parts } = this
    const top = parts[1]
    if (!this.mask) { this.mask = document.createElement('canvas'); this.mask.width = w; this.mask.height = top.h; this.mc = this.mask.getContext('2d'); const r = rng(this.recipe.seed + 5); this.wave = [r() * 6, r() * 6, r.sign()] }
    const [a, b, dir] = this.wave
    const y = (x, k = 0) => h * (0.5 + dir * 0.034 * Math.sin((x / w - 0.5) * 3 + a * 0.2) + 0.011 * Math.sin((x / w) * 7 + t * 0.21 + b + k))
    const line = (q, k = 0) => { q.beginPath(); for (let i = 0; i <= 40; i++) q[i ? 'lineTo' : 'moveTo']((i / 40) * w, y((i / 40) * w, k)) }
    const m = this.mc
    m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, w, top.h); m.drawImage(top.cv, 0, 0)
    // Feather along the wave: many thin steps so no hard edge shows.
    m.globalCompositeOperation = 'destination-out'
    const f = h * 0.05
    for (let i = 0; i < 14; i++) { m.fillStyle = 'rgba(0,0,0,0.24)'; m.beginPath(); m.moveTo(0, h); for (let j = 0; j <= 30; j++) { const x = (j / 30) * w; m.lineTo(x, y(x) - f + (i / 13) * f * 1.6) } m.lineTo(w, h); m.closePath(); m.fill() }
    c.drawImage(this.mask, 0, 0)
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'
    for (const [lw, al, k] of [[0.075, 0.05, 0], [0.034, 0.08, 0.2], [0.012, 0.16, 0], [0.0026, 0.85, 0], [0.0013, 0.4, 0.9]]) { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, `rgba(255,214,150,${al * 0.35})`); g.addColorStop(0.5, `rgba(255,238,206,${al})`); g.addColorStop(1, `rgba(255,190,170,${al * 0.35})`); c.strokeStyle = g; c.lineWidth = h * lw; line(c, k); c.stroke() }
    c.restore()
    const label = (text, yy) => { if (!text) return; c.font = `600 ${Math.round(h * 0.0165)}px Sora, Inter, sans-serif`; c.textAlign = 'center'; c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = h * 0.008; c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillText(text, w / 2, yy); c.shadowBlur = 0 }
    label(this.recipe.two.moment.place, y(w / 2) - h * 0.026); label(this.recipe.moment.place, y(w / 2) + h * 0.036)
  }
  start() { this.want = true; if (!document.hidden) this.go() }
  stop() { this.want = false; this.halt() }
  go() { if (this.raf) return; this.last = performance.now(); this.n = 0; this.sum = 0; this.raf = requestAnimationFrame(this.tick) }
  halt() { cancelAnimationFrame(this.raf); this.raf = 0 }
  tick(now) {
    this.raf = requestAnimationFrame(this.tick)
    const gap = now - this.last
    if (gap < 1000 / RATE[this.quality] - 4) return
    this.last = now
    this.t += Math.min(0.1, gap / 1000)
    this.frame(this.t)
    this.n++; this.sum += gap
    if (this.sum > 2500) { this.onFps?.((this.n * 1000) / this.sum); this.n = 0; this.sum = 0 }
  }
  destroy() { this.stop(); document.removeEventListener('visibilitychange', this.vis); this.parts.forEach((p) => p.inst.destroy()); this.parts = [] }
}

/** Crop, move and zoom: view = { z ≥ 1, x, y in -1..1 of the spare room }. */
export function drawView(ctx, src, W, H, view = null) {
  const z = Math.max(1, view?.z || 1)
  const k = Math.max(W / src.width, H / src.height) * z
  const w = src.width * k; const h = src.height * k
  ctx.drawImage(src, (W - w) / 2 + ((view?.x || 0) * (w - W)) / 2, (H - h) / 2 + ((view?.y || 0) * (h - H)) / 2, w, h)
}
export const wallName = (r) => r.name || compOf(r).name
