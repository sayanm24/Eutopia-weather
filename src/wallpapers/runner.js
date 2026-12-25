// The loop shared by the styles that aren't drawn by SkyEngine: easing, frame cap, visibility, live frame times.
import { EASED } from '../sky/state.js'

export class Runner {
  constructor(canvas, { recipe, state, quality = 'high', exact = false, onReady, onFps }) {
    Object.assign(this, { canvas, recipe, quality, exact, onReady, onFps })
    this.cur = { ...state }
    this.to = state
    this.t = (recipe.seed * 3.7) % 200
    this.beat = 0
    this.tick = this.tick.bind(this)
    this.vis = () => { if (document.hidden) this.halt(); else if (this.want) this.go() }
    document.addEventListener('visibilitychange', this.vis)
  }
  resize(w, h, dpr = window.devicePixelRatio || 1) {
    const cap = { lite: 0.5e6, medium: 0.9e6, high: 1.8e6, ultra: 3.6e6 }[this.quality]
    const k = this.exact ? dpr : Math.min(dpr, Math.sqrt(cap / (w * h)))
    const W = Math.max(2, Math.round(w * k))
    const H = Math.max(2, Math.round(h * k))
    if (this.w === W && this.h === H) return
    this.w = W; this.h = H
    this.canvas.width = W; this.canvas.height = H
    this.onSize?.()
  }
  setState(s, { snap = false } = {}) { this.to = s; if (snap) this.cur = { ...s } }
  ease(dt) {
    const k = 1 - Math.exp(-dt / 1.5)
    for (const key of EASED) {
      const d = this.to[key] - this.cur[key]
      this.cur[key] = key === 'moonPhase' && Math.abs(d) > 0.5 ? this.to[key] : this.cur[key] + d * k
    }
    this.cur.sec = this.to.sec
  }
  start() { this.want = true; if (!document.hidden) this.go() }
  stop() { this.want = false; this.halt() }
  go() { if (this.raf) return; this.last = performance.now(); this.n = 0; this.sum = 0; this.raf = requestAnimationFrame(this.tick) }
  halt() { cancelAnimationFrame(this.raf); this.raf = 0 }
  tick(now) {
    this.raf = requestAnimationFrame(this.tick)
    const gap = now - this.last
    const cap = this.maxFps || (this.quality === 'medium' ? 30 : 0)
    if (cap && gap < 1000 / cap - 4) return
    this.last = now
    const dt = Math.min(0.1, gap / 1000)
    this.t += dt
    this.beat *= Math.exp(-dt * 5)
    this.ease(dt)
    this.draw(this.t)
    this.n++; this.sum += gap
    if (this.sum > 2500) { this.onFps?.((this.n * 1000) / this.sum); this.n = 0; this.sum = 0 }
  }
  frame(t) { this.draw(t) }
  still() { this.cur = { ...this.to }; this.draw((this.recipe.seed * 3.7) % 200) }
  pulse(k = 1) { this.beat = Math.max(this.beat, k) }
  destroy() { this.stop(); document.removeEventListener('visibilitychange', this.vis); this.free?.() }
}
