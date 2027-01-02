// SkyEngine: the WebGL2 sky shared by the home screen, weather cards, wallpapers and exports.
// Give it a SkyState (state.js) and it eases there; it never cuts. Falls back to the Canvas 2D engine when
// WebGL2 or half-float targets are missing (components/WeatherAnimations/Atmosphere.jsx).
import { draw, freeTarget, getGL, Prog, target, release } from './gl.js'
import { ATMOS, NOISE3D } from './shaders/common.js'
import { CLOUDS } from './shaders/clouds.js'
import { BAKE, SCENES, SHADOW } from './shaders/land.js'
import { BLUR, DOWN, FINAL, RAYS, SCENE } from './shaders/scene.js'
import { EASED } from './state.js'

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t

export const QUALITY = {
  ultra: { px: 3.6e6, dpr: 2, cloud: 2, steps: 52, light: 6, keep: 0.88, rainLayers: 5, glass: 3, reflect: true, rays: true, noise: 96, fps: 0 },
  high: { px: 1.7e6, dpr: 1.6, cloud: 3, steps: 34, light: 5, keep: 0.9, rainLayers: 4, glass: 2, reflect: true, rays: true, noise: 64, fps: 0 },
  medium: { px: 0.85e6, dpr: 1.25, cloud: 4, steps: 18, light: 3, keep: 0.92, rainLayers: 2, glass: 1, reflect: true, rays: false, noise: 48, fps: 30 },
  lite: { px: 0.42e6, dpr: 1, cloud: 4, steps: 14, light: 3, keep: 0.9, rainLayers: 2, glass: 0, reflect: true, rays: false, noise: 32, fps: 1 },
}

/** Framing of each landscape: horizon height, field of view, and what the water and air are like. */
export const FRAMES = {
  home: { hz: 0.2, fov: 1.15, sea: 0, mist: 0.12 },
  lake: { hz: 0.36, fov: 0.92, sea: 0, mist: 0.15 },
  sea: { hz: 0.35, fov: 0.95, sea: 1, mist: 0 },
  city: { hz: 0.36, fov: 0.95, sea: 0, mist: 0.12 },
  forest: { hz: 0.3, fov: 0.95, sea: 0, mist: 0.5 },
  peaks: { hz: 0.4, fov: 0.85, sea: 0, mist: 0.75 },
  dunes: { hz: 0.4, fov: 0.95, sea: 0, mist: 0 },
  paddy: { hz: 0.34, fov: 0.95, sea: 0, mist: 0.18 },
}

// Eye adaptation: how much light is let in at each sun height, so twilight is dim but never black.
const EXPO = [[-19, 60], [-13, 52], [-9, 36], [-6, 17], [-4, 8], [-2, 4.1], [0, 2.35], [3, 1.5], [8, 0.92], [20, 0.62], [90, 0.5]]
export function exposure(alt) {
  if (alt <= EXPO[0][0]) return EXPO[0][1]
  for (let i = 1; i < EXPO.length; i++) {
    if (alt <= EXPO[i][0]) {
      const [a, x] = EXPO[i - 1]
      const [b, y] = EXPO[i]
      return Math.exp(mix(Math.log(x), Math.log(y), (alt - a) / (b - a)))
    }
  }
  return EXPO.at(-1)[1]
}
// Colour of sunlight after its path through the air (longer and redder near the horizon).
export function sunColour(alt, haze = 0) {
  const a = Math.max(alt, -1.5)
  const mass = Math.min(1 / (Math.sin(Math.max(a, 0) * Math.PI / 180) + 0.15 * Math.pow(Math.max(a, 0) + 3.885, -1.253)), 34)
  return [0.0058 * 8, 0.0135 * 8, 0.0331 * 8].map((b, i) => Math.exp(-(b + 0.0053 * (1 + haze * 3) + [0.004, 0.011, 0.0006][i]) * mass * 0.92))
}

// Home screen on a phone: text fills the left of the sky and cards cover the land, so the horizon sits just above the
// first card, and the sun and moon cross the open right side between the top bar and the cards.
const PHONE = { hz: 0.31, phone: true }
/** Same path, same order of heights, fitted to that open part. Exported for tests. */
export const phonePlace = (x, y) => [0.78 + (x - 0.5) * 0.22, 0.07 + (y > 0 ? 0.45 * Math.pow(y / 0.92, 0.6) : y)]

/** Everything the shaders need that is derived from the state, worked out once per frame. */
function lights(s, frame, aspect) {
  const { hz, fov } = frame
  const at = (x, y) => {
    const v = [(x - 0.5) * aspect * fov, (y - hz) * fov, 1]
    const l = Math.hypot(...v)
    return v.map((n) => n / l)
  }
  const put = (x, y) => { const [a, b] = frame.phone ? phonePlace(x, y) : [x, y]; return [a, hz + b * (1 - hz)] }
  const sun = put(s.sunX, s.sunY)
  const moon = put(s.moonX, s.moonY)
  const expo = exposure(s.sunAlt)
  const sc = sunColour(s.sunAlt, s.haze)
  const day = smooth(-4.6, 3, s.sunAlt)
  const moonUp = smooth(-1, 5, s.moonAlt) * (1 - s.cloud * 0.35)
  const moonlight = smooth(-5, -10, s.sunAlt) * smooth(0, 10, s.moonAlt) * (0.15 + 0.85 * s.moonLit)
  const bySun = s.sunAlt > -5
  const k = bySun ? day * (1.5 + 1.1 * smooth(0, 16, s.sunAlt)) * (1 - 0.45 * s.haze) : 0
  // An afternoon sun lights clouds cream and peach, not khaki: the air's yellow is softened by light scattered back
  // off the whole sky. Near sunset the full orange returns.
  const soft = 0.42 * smooth(3, 11, s.sunAlt)
  const mid = sc[0] * 0.97
  const lit = [mix(sc[0], mid, soft), mix(sc[1], mid * 0.9, soft), mix(sc[2], mid * 0.8, soft)]
  // In the last minutes the straight sunlight is blood red, but clouds also catch the pink and violet of the sky
  // around them: coral and rose, never dark red.
  const rose = 1 - smooth(1.5, 6, s.sunAlt)
  lit[1] += rose * Math.max(0, lit[0] * 0.56 - lit[1])
  lit[2] += rose * Math.max(0, lit[0] * 0.47 - lit[2])
  const boost = 1 + 0.55 * smooth(2, 9, s.sunAlt) * (1 - smooth(22, 42, s.sunAlt))
  const lcol = bySun
    ? [lit[0] * k * boost * mix(1, 1.25, 1 - smooth(0, 8, s.sunAlt)), lit[1] * k * boost, lit[2] * k * boost * 0.96]
    : [0.115, 0.15, 0.235].map((c) => c * moonlight)
  const low = 1 - smooth(1, 24, s.sunAlt)
  // Night is never black: clouds hold the glow of the land below, and a clear sky gives a little starlight.
  const glim = smooth(2, -8, s.sunAlt) * mix(0.4, 1, s.cloud) * (1 - 0.12 * s.storm)
  // Under a thick deck by day the light comes evenly from all of it: grey, not dusk.
  const veil = smooth(-4, 6, s.sunAlt) * s.cloud * s.dense
  return {
    sun, moon, expo, bySun,
    uSunDir: at(...sun), uMoonDir: at(...moon), uL: bySun ? at(...sun) : at(...moon),
    uLCol: lcol.map((c) => c * (1 - 0.55 * s.dense * s.cloud)),
    uSunCol: [sc[0] + 0.05, sc[1] * 0.96 + 0.02, sc[2] * 0.9 + 0.01].map((c) => c * 1.25),
    uAmb: [0.055 * glim + 0.075 * veil, 0.071 * glim + 0.083 * veil, 0.1 * glim + 0.095 * veil],
    uSunUp: smooth(-1.6, 0.6, s.sunAlt), uSunSize: mix(frame.phone ? 0.026 : 0.021, 0.043, low), uMoonSize: mix(0.034, 0.045, 1 - smooth(4, 25, s.moonAlt)),
    // Broken cloud thins in front of the sun and moon, so they can be seen; a closed deck still hides them.
    uGap: frame.phone ? 0.97 * (1 - smooth(0.2, 0.5, s.dense)) * (1 - s.fog) * (1 - s.rain) * (1 - s.snow) : 0,
    uMoonUp: moonUp, glow: moonUp * (0.1 + 0.9 * s.moonLit),
    level: mix(0.06 + 0.05 * moonlight, 0.55, smooth(-9, 8, s.sunAlt)) * (1 - 0.35 * s.dense),
    // offices empty late: the most windows are lit in the evening
    lamps: smooth(2, -5, s.sunAlt),
  }
}

/** Is this much light impossible for the sun's height? Wide limits: only a broken picture falls outside. Exported for tests. */
export function wrongLight({ mean, lo, hi, sunAlt, flash = 0 }) {
  if (hi < 0.012) return 'black'
  if (lo > 0.94) return 'white'
  if (sunAlt < -8 && flash < 0.05 && mean > 0.55) return 'day at night'
  if (sunAlt > 8 && mean < 0.05) return 'night by day'
  return ''
}

export class SkyEngine {
  /**
   * opts: quality ('ultra'|'high'|'medium'|'lite'), scene (SCENES), seed, still (render on demand), onReady, onStrike(delay),
   * onSlow(fps), onLost, grade { tint, sat, contrast, vignette, grain, glass }, landOnly…
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas
    this.opts = { quality: 'high', scene: 'home', seed: 1, glass: 1, leaves: true, motion: 1, ...opts }
    this.gl = getGL(canvas, { preserveDrawingBuffer: Boolean(opts.preserve) })
    this.ok = Boolean(this.gl)
    if (!this.ok) return
    this.q = QUALITY[this.opts.quality] || QUALITY.high
    this.t = (this.opts.seed * 37.7) % 600
    this.windOff = [this.opts.seed * 0.317 % 1, this.opts.seed * 0.713 % 1]
    this.par = [0, 0]
    this.parTo = [0, 0]
    this.frameNo = 0
    this.flash = { a: 0, x: 0.5, y: 0.7, next: 2 }
    this.bolt = { a: 0, segs: new Float32Array(96), n: 0 }
    this.beat = 0
    this.running = false
    this.paused = false
    this.ready = false
    this.frame = this.frame.bind(this)
    this.onLost = (e) => { e.preventDefault(); this.lost = true; this.stop(); opts.onLost?.() }
    this.onRestored = () => { this.lost = false; this.setup(); this.resize(this.cssW, this.cssH, this.dpr); if (!this.paused) this.start(); opts.onRestored?.() }
    this.onVis = () => (document.hidden ? this.stop() : this.start())
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
    if (!this.opts.still) document.addEventListener('visibilitychange', this.onVis)
    this.setup()
  }

  setup() {
    const { gl, q } = this
    gl.vao = gl.createVertexArray()
    gl.bindVertexArray(gl.vao)
    this.P = {
      noise: new Prog(gl, NOISE3D, 'noise'), atmos: new Prog(gl, ATMOS, 'atmos'), clouds: new Prog(gl, CLOUDS(q.steps, q.light), 'clouds'),
      scene: new Prog(gl, SCENE(q), 'scene'), down: new Prog(gl, DOWN, 'down'), blur: new Prog(gl, BLUR, 'blur'), rays: new Prog(gl, RAYS, 'rays'), final: new Prog(gl, FINAL(q), 'final'),
    }
    this.R = {}
    this.n3 = null
    this.slice = 0
    this.setScene(this.opts.scene, this.opts.seed)
  }

  setScene(scene, seed = 1) {
    const id = Math.max(0, SCENES.indexOf(scene))
    this.opts.scene = SCENES[id]
    this.opts.seed = seed
    this.sceneId = id
    this.F = { ...FRAMES[SCENES[id]], ...(this.opts.frame || {}) }
    this.P.bake?.destroy()
    this.P.shadow?.destroy()
    this.P.bake = new Prog(this.gl, BAKE(id), 'bake')
    this.P.shadow = new Prog(this.gl, SHADOW(id), 'shadow')
    this.strip = 0
    this.shadowFor = null
    this.ready = false
  }

  resize(cssW, cssH, dpr = window.devicePixelRatio || 1) {
    if (!this.ok || this.lost || !cssW || !cssH) return
    const { gl, q } = this
    this.cssW = cssW
    this.cssH = cssH
    this.dpr = dpr
    let k = Math.min(dpr, this.opts.exact ? 99 : q.dpr)
    if (!this.opts.exact) k = Math.min(k, Math.sqrt(q.px / (cssW * cssH)))
    const w = Math.max(2, Math.round(cssW * k))
    const h = Math.max(2, Math.round(cssH * k))
    if (this.w === w && this.h === h && this.R.scene) return
    this.w = w
    this.h = h
    this.canvas.width = w
    this.canvas.height = h
    this.F = { ...FRAMES[this.opts.scene], ...(this.opts.frame || {}), ...(this.opts.hero && w / h < 0.75 ? PHONE : {}) }
    Object.values(this.R).forEach((t) => freeTarget(gl, t))
    const c = q.cloud * (this.opts.exact ? Math.max(1, Math.sqrt((w * h) / 2.2e6)) : 1)
    const cw = Math.ceil(w / c)
    const ch = Math.ceil(h / c)
    const b = Math.max(4, Math.round(h / 270))
    this.R = {
      lut: target(gl, 96, 192), c0: target(gl, cw, ch), c1: target(gl, cw, ch), scene: target(gl, w, h),
      land: target(gl, w, h, { count: 2, linear: false }), shadow: target(gl, Math.ceil(w / 2), Math.ceil(h / 2), { half: false }),
      b0: target(gl, Math.ceil(w / b), Math.ceil(h / b)), b1: target(gl, Math.ceil(w / b), Math.ceil(h / b)),
      b2: target(gl, Math.ceil(w / b / 4), Math.ceil(h / b / 4)), b3: target(gl, Math.ceil(w / b / 4), Math.ceil(h / b / 4)),
      rays: target(gl, Math.ceil(w / 4), Math.ceil(h / 4)),
    }
    this.strip = 0
    this.shadowFor = null
    this.fresh = 0
    this.ready = false
  }

  /** New target sky. glide = true: the opening move, where the sun or moon travels in from the horizon. */
  setState(state, { snap = false, tau = 1.5, glide = false } = {}) {
    this.to = state
    this.tau = tau
    if (!this.cur || snap) {
      this.cur = { ...state }
      this.fresh = 0
      if (glide && !snap) {
        const rise = (alt) => (alt > 3 ? 1.5 : alt)
        this.cur.sunAlt = rise(state.sunAlt)
        if (state.sunAlt > 3) this.cur.sunY = 0.02
        if (state.sunAlt < -4 && state.moonAlt > 3) this.cur.moonY = 0.02
        this.tau = 0.55
        this.glideUntil = performance.now() + 2600
      }
    }
  }

  setParallax(x, y) { this.parTo = [clamp(x, -1, 1), clamp(y, -1, 1)] }
  setPaused(p) { this.paused = p; if (p || this.cap < 0) this.stop(); else this.start() }
  /** A calmer rate while something else needs the graphics chip: 0 = own rate, -1 = hold the picture. */
  setCap(fps) { this.cap = fps; this.slow = { n: 0, sum: 0 }; if (fps < 0 && this.ready) this.stop(); else if (!this.paused) this.start() }
  start() {
    if (!this.ok || this.running || this.paused || (this.cap < 0 && this.ready) || this.lost || document.hidden || this.opts.still) return
    this.running = true
    this.last = performance.now()
    this.slow = { n: 0, sum: 0 }
    this.raf = requestAnimationFrame(this.frame)
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf) }

  frame(now) {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.frame)
    const gap = now - this.last
    const cap = this.cap || this.q.fps
    if (cap && gap < 1000 / cap - 4) return
    this.last = now
    try { this.step(Math.min(0.1, gap / 1000)) } catch (err) { if (!this.lost) { this.stop(); this.opts.onError?.(err) } return }
    if (!this.ready) return
    // Live frame times: a phone that can't hold the rate is reported once per window of about 2.5 s.
    if (gap < 400 && !this.cap) { this.slow.n++; this.slow.sum += gap }
    if (this.slow.sum > 2500) {
      const fps = (this.slow.n * 1000) / this.slow.sum
      this.fps = fps
      this.opts.onFps?.(fps)
      this.slow = { n: 0, sum: 0 }
    }
  }

  ease(dt) {
    const { cur, to } = this
    if (!to) return
    const k = 1 - Math.exp(-dt / this.tau)
    for (const key of EASED) {
      const d = to[key] - cur[key]
      cur[key] = key === 'moonPhase' && Math.abs(d) > 0.5 ? to[key] : cur[key] + d * k
    }
    cur.moonFlip = to.moonFlip
    if (this.glideUntil && performance.now() > this.glideUntil) { this.glideUntil = 0; this.tau = 1.5 }
  }

  /** Prepares noise, land and shadows a slice per call, so a slow GPU never freezes the page. */
  prepare(all = false) {
    const { gl, P, R } = this
    if (!Object.values(P).every((p) => p.ready())) { if (!all) return false }
    if (!this.n3) {
      this.n3 = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_3D, this.n3)
      gl.texStorage3D(gl.TEXTURE_3D, 5, gl.RGBA8, this.q.noise, this.q.noise, this.q.noise)
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, a, b)
      this.nfb = gl.createFramebuffer()
      this.slice = 0
    }
    const size = this.q.noise
    if (this.slice < size) {
      const until = all ? size : Math.min(size, this.slice + 12)
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.nfb)
      gl.viewport(0, 0, size, size)
      for (; this.slice < until; this.slice++) {
        P.noise.use().set({ uSize: size, uSlice: (this.slice + 0.5) / size })
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.n3, 0, this.slice)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      if (this.slice === size) { gl.bindTexture(gl.TEXTURE_3D, this.n3); gl.generateMipmap(gl.TEXTURE_3D) }
      if (!all) return false
    }
    const strips = this.q.steps > 40 ? 6 : 14
    while (this.strip < strips) {
      const y = Math.floor((R.land.h * this.strip) / strips)
      const y2 = Math.floor((R.land.h * (this.strip + 1)) / strips)
      draw(gl, P.bake, R.land, { ...this.cam(), uSeed: this.opts.seed % 17 }, [0, y, R.land.w, y2 - y])
      this.strip++
      if (!all) return false
    }
    return true
  }

  cam() { return { uAspect: this.w / this.h, uHz: this.F.hz, uFov: this.F.fov, uTime: this.t } }

  lightning(dt) {
    const s = this.cur
    const f = this.flash
    f.a *= Math.exp(-dt * 7)
    this.bolt.a *= Math.exp(-dt * 5)
    if (f.again && (f.again -= dt) <= 0) { f.a = 0.8; this.bolt.a = 0.7; f.again = 0 }
    if (s.storm < 0.1 || !this.opts.motion) return
    f.next -= dt
    if (f.next > 0) return
    // At most about one strike every 2.5 s, each a double pulse: never a strobe.
    f.next = 2.6 + Math.random() * 9 / s.storm
    f.x = 0.15 + Math.random() * 0.7
    f.y = this.F.hz + (1 - this.F.hz) * (0.42 + Math.random() * 0.4)
    f.a = 1
    f.again = 0.11 + Math.random() * 0.12
    const near = Math.random()
    if (near > 0.35) this.makeBolt(f.x, f.y)
    this.opts.onStrike?.(0.5 + (1 - near) * 5) // seconds until the thunder arrives: about 340 m per second
  }

  makeBolt(x, y) {
    const { segs } = this.bolt
    let n = 0
    const end = this.F.hz + 0.01
    let px = x
    let py = y
    const steps = 12
    const lean = (Math.random() - 0.5) * 0.02
    const mid = []
    for (let i = 0; i < steps; i++) {
      const nx = px + (Math.random() - 0.5) * 0.085 + lean
      const ny = y + (end - y) * ((i + 1) / steps) + (Math.random() - 0.5) * 0.012
      segs.set([px, py, nx, ny], n++ * 4)
      mid.push([nx, ny])
      px = nx; py = ny
    }
    for (let b = 0; b < 3; b++) {
      let [bx, by] = mid[2 + Math.floor(Math.random() * 6)]
      const dir = Math.random() < 0.5 ? -1 : 1
      for (let i = 0; i < 4; i++) {
        const nx = bx + dir * (0.012 + Math.random() * 0.03)
        const ny = by - 0.012 - Math.random() * 0.026
        segs.set([bx, by, nx, ny], n++ * 4)
        bx = nx; by = ny
      }
    }
    this.bolt.n = n
    this.bolt.a = 1
  }

  /** Advances by dt seconds and draws one frame. */
  step(dt) {
    if (!this.R.scene || !this.cur) return
    if (!this.prepare()) return
    const move = dt * this.opts.motion
    this.t += move
    this.ease(dt)
    this.lightning(dt)
    const s = this.cur
    const dir = Math.sign(s.wind || 1)
    const speed = (0.0016 + Math.abs(s.wind) * 0.0105) * dir * move
    this.windOff[0] -= speed
    this.windOff[1] -= Math.abs(speed) * 0.12
    for (let i = 0; i < 2; i++) this.par[i] += (this.parTo[i] - this.par[i]) * Math.min(1, dt * 4)
    this.beat *= Math.exp(-dt * 6)
    this.render()
  }

  render({ keep = null, hidden = false } = {}) {
    const { gl, P, R, q, F, opts } = this
    const s = this.cur
    const cam = this.cam()
    const L = lights(s, F, cam.uAspect)
    const n = this.frameNo++
    const base = { ...cam, uL: L.uL, uLCol: L.uLCol, uNight: s.night, uHaze: s.haze, uFrame: n % 1024, uWind: s.wind, uAmb: L.uAmb }
    draw(gl, P.atmos, R.lut, { ...base, uSunDir: L.uSunDir, uMoonDir: L.uMoonDir, uSunAlt: s.sunAlt, uExpo: L.expo, uMoonUp: L.glow, uDense: s.dense * s.cloud })

    const flash = [this.flash.x, this.flash.y, this.flash.a * 1.5]
    // History from another moment would smear: trust it less right after a jump, and while things move fast.
    const hist = keep ?? Math.min(q.keep, this.fresh / (this.fresh + 1))
    this.fresh = Math.min(this.fresh + 1, 60)
    draw(gl, P.clouds, R.c1, { ...base, uN3: this.n3, uLut: R.lut, uHist: R.c0, uCover: s.cloud, uDense: s.dense, uKeep: hist, uStorm: s.storm, uWindOff: this.windOff, uFlash: flash })
    ;[R.c0, R.c1] = [R.c1, R.c0]

    if (hidden) return // still settling: only the clouds need more passes
    if (!this.shadowFor || L.uL.some((v, i) => Math.abs(v - this.shadowFor[i]) > 0.006)) {
      draw(gl, P.shadow, R.shadow, { ...cam, uG0: R.land.texs[0], uL: L.uL, uSeed: opts.seed % 17 })
      this.shadowFor = L.uL
    }
    draw(gl, P.scene, R.scene, {
      ...base, uLut: R.lut, uCloud: R.c0, uG0: R.land.texs[0], uG1: R.land.texs[1], uSh: R.shadow, uN3: this.n3,
      uSunDir: L.uSunDir, uMoonDir: L.uMoonDir, uSunCol: L.uSunCol, uSun: L.sun, uMoon: L.moon, uPar: [this.par[0] * 0.008, this.par[1] * 0.005],
      uSunSize: L.uSunSize, uMoonSize: L.uMoonSize, uSunUp: L.uSunUp, uGap: L.uGap, uMoonUp: L.uMoonUp, uPhase: s.moonPhase, uFlip: s.moonFlip || 0,
      uFog: s.fog, uRain: s.rain, uSnow: s.snow, uSettle: s.snow, uWet: Math.max(s.rain, s.fog * 0.4), uCirrus: (1 - s.cloud) * 0.5 + 0.08,
      uCover: s.cloud, uLights: Math.max(L.lamps, s.dense * 0.45), uSea: F.sea, uMist: F.mist * (1 - s.rain * 0.75), uDust: s.dust, uStarRot: (s.sec || 0) / 86400 * 0.6 % 6.28,
      uFlash: flash, uBolt: this.bolt.segs, uBoltN: this.bolt.a > 0.02 ? this.bolt.n : 0, uBoltA: this.bolt.a,
    })
    draw(gl, P.down, R.b0, { uT: R.scene, uCut: 0.85 })
    draw(gl, P.blur, R.b1, { uT: R.b0, uDir: [1.4, 0], uMix: 0 })
    draw(gl, P.blur, R.b0, { uT: R.b1, uDir: [0, 1.4], uMix: 0 })
    draw(gl, P.down, R.b2, { uT: R.b0, uCut: 0 })
    draw(gl, P.blur, R.b3, { uT: R.b2, uDir: [1.6, 0], uMix: 0 })
    draw(gl, P.blur, R.b2, { uT: R.b3, uDir: [0, 1.6], uMix: 0 })
    draw(gl, P.blur, R.b1, { uT: R.b0, uAdd: R.b2, uDir: [0.7, 0.7], uMix: 0.8 })
    const rays = q.rays && L.uSunUp > 0.02 && s.sunY > -0.05 ? L.uSunUp * (1 - s.dense * 0.8) * mix(0.35, 0.75, smooth(0.15, 0.5, s.cloud)) : 0
    if (rays) draw(gl, P.rays, R.rays, { ...cam, uCloud: R.c0, uG0: R.land.texs[0], uSun: L.sun, uCol: L.uSunCol, uFrame: n % 64 })
    const g = opts.grade || {}
    draw(gl, P.final, null, {
      ...base, uT: R.scene, uBloom: R.b1, uRays: R.rays, uRain: s.rain, uSnow: s.snow, uGlass: q.glass ? Math.min(1, s.rain * 1.3) * opts.glass : 0,
      uGrain: g.grain ?? 0.028, uBloomA: (g.bloom ?? 0.42) * (1 + this.beat * 0.5), uRaysA: rays * 0.42, uLeaves: opts.leaves && s.gust > 0.38 && !s.rain && !s.snow ? smooth(0.38, 0.6, s.gust) : 0,
      uSat: g.sat ?? 1.1, uVig: g.vignette ?? 0.42, uContrast: g.contrast ?? 0.24, uTint: g.tint || [1, 1, 1], uLift: g.lift || 0, uDim: g.dim || 1, uLevels: L.level,
    })
    // Some phone chips accept the shaders and still paint a white or empty picture: look before anyone sees it, and twice more.
    if (opts.check && [0, 40, 200].includes(this.seen = (this.seen ?? -1) + 1)) { const bad = this.wrong(s); if (bad) throw new Error(`wrong picture: ${bad}`) }
    if (!this.ready) { this.ready = true; opts.onReady?.() }
  }

  /** What is wrong with the picture just drawn, or '' when it can be true for this sky. */
  wrong(s) {
    const { gl } = this
    const row = new Uint8Array(this.w * 4)
    let sum = 0
    let n = 0
    let lo = 255
    let hi = 0
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    for (const y of [0.15, 0.35, 0.55, 0.75, 0.92]) {
      gl.readPixels(0, Math.floor(this.h * y), this.w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row)
      for (let i = 0; i < row.length; i += 28) { const v = (row[i] + row[i + 1] + row[i + 2]) / 3; sum += v; n++; if (v < lo) lo = v; if (v > hi) hi = v }
    }
    return wrongLight({ mean: sum / n / 255, lo: lo / 255, hi: hi / 255, sunAlt: s.sunAlt, flash: this.flash.a })
  }

  /** One finished picture now (exports, previews, Lite): settles the clouds over `frames` passes. */
  still(frames = 24) {
    if (!this.ok || this.lost || !this.R.scene || !this.cur) return false
    this.prepare(true)
    this.fresh = 0
    for (let i = 0; i < frames; i++) this.render({ keep: i / (i + 1), hidden: i < frames - 1 })
    return true
  }

  /** The same picture built one light step per animation frame: how Lite and reduced motion refresh without a stall. */
  settle(frames = 12) {
    cancelAnimationFrame(this.settling)
    let i = 0
    return new Promise((done) => {
      const go = () => {
        if (this.lost || !this.R.scene || !this.cur) { done(false); return }
        try {
          if (this.prepare()) this.render({ keep: i / (i + 1), hidden: ++i < frames })
        } catch (err) { this.opts.onError?.(err); done(false); return }
        if (i < frames) this.settling = requestAnimationFrame(go)
        else done(true)
      }
      this.settling = requestAnimationFrame(go)
    })
  }

  destroy() {
    this.stop()
    cancelAnimationFrame(this.settling)
    document.removeEventListener('visibilitychange', this.onVis)
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    if (!this.ok) return
    const { gl } = this
    Object.values(this.R).forEach((t) => freeTarget(gl, t))
    Object.values(this.P).forEach((p) => p.destroy())
    if (this.n3) gl.deleteTexture(this.n3)
    release(gl)
  }
}
