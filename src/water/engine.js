// WaterEngine: draws the water show. It keeps its own time in fixed steps of 1/60 s, so the water moves alike on every
// screen, and it makes nothing new while it runs. The director says what happens, WaterShow.jsx connects it to the song.
import { draw, freeTarget, getGL, noiseTexture, Prog, release, target } from '../sky/gl.js'
import { BEAMS, Director, JETS, lampColours, STRIDE, TINTS, VALVES } from './director.js'
import { strokes } from '../music/taal.js'
import { INKS } from './looks.js'
import * as SH from './shaders.js'

const STEP = 1 / 60
const { HIST, HX, HZ, EVENTS } = SH
/** What each level spends. drops: flowing + thrown · wave: pool grid · rings: share of drops whose circles are drawn, ringPx: how finely · refl: share of drops drawn again as reflections. */
export const BUDGET = {
  ultra: { flow: 60000, thrown: 60000, wave: 512, scale: 1, rings: 0.6, ringPx: 1536, refl: 0.5, reflPx: 0.6, strands: 4, mist: 288, bloom: 6, layers: 3, ink: [224, 768], jacobi: 22, fps: 60, hits: 1 },
  high: { flow: 28000, thrown: 28000, wave: 256, scale: 0.8, rings: 0.5, ringPx: 1024, refl: 0.4, reflPx: 0.5, strands: 3, mist: 200, bloom: 5, layers: 3, ink: [160, 512], jacobi: 16, fps: 60, hits: 0.6 },
  medium: { flow: 7000, thrown: 6400, wave: 128, scale: 0.6, rings: 0.45, ringPx: 640, refl: 0.34, reflPx: 0.4, strands: 2, mist: 120, bloom: 4, layers: 2, ink: [96, 320], jacobi: 10, fps: 30, hits: 1 },
}
export const SCENES = ['grand', 'ink', 'rain', 'curtain']
/* The rendered backgrounds: files, what they are, where they stand (z) and the rectangle they fill [x0, x1, y0, y1], and where the pool ends. */
const PLATES = {
  grand: { files: ['city-a'], kind: 0, z: -32, rect: [-40, 40, 0, 21], back: -31.9 },
  curtain: { files: ['cliff-a', 'cliff-b'], kind: 1, z: -0.4, rect: [-9, 9, 0, 6.6], back: -0.3 },
  rain: { files: ['stage-a', 'stage-b'], kind: 2, z: -7.2, rect: [-14, 14, 0, 11], back: -7.15 },
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l) }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const mix = (a, b, k) => a + (b - a) * k
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export class WaterEngine {
  constructor(canvas, { level = 'high', scene = 'grand', seed = 1, still = false, keep = false, plates = '/water/plates/', onLost, onFail } = {}) {
    this.canvas = canvas; this.level = level; this.B = BUDGET[level] || BUDGET.high; this.onFail = onFail; this.still = still; this.from = plates; this.plates = {}; this.eq = new Float32Array(8); this.eqTo = new Float32Array(8); this.par = 0; this.storm = 0; this.pour = 5
    const gl = getGL(canvas, { preserveDrawingBuffer: keep })
    if (!gl) throw new Error('no webgl2')
    this.gl = gl
    this.lost = (e) => { e.preventDefault(); this.dead = true; onLost?.() }
    canvas.addEventListener('webglcontextlost', this.lost)
    this.director = new Director(seed)
    this.scene = scene; this.director.scene = scene
    this.steps = 0; this.left = 0; this.fade = 0; this.slot = 0; this.res = 1
    this.sky = { a: [0.0004, 0.0009, 0.0032], b: [0.0022, 0.0042, 0.0105], moon: [0.42, 0.36, 0.7], cover: 0.3, stars: 1 }
    this.wind = [0.1, 0, 0]; this.windy = 0.2
    this.wash = 0; this.pushes = []; this.rainRow = new Uint8Array(VALVES)
    this.lampA = new Float32Array(32); this.lampB = new Float32Array(24); this.col = new Float32Array(JETS * 2 * 4)
    this.eventRow = new Float32Array(12); this.vp = new Float32Array(16)
    this.noise = noiseTexture(gl)
    this.hist = this.table(HIST, JETS * 2, gl.RGBA32F, gl.RGBA, gl.FLOAT)
    this.events = this.table(3, EVENTS, gl.RGBA32F, gl.RGBA, gl.FLOAT)
    this.valve = this.table(HIST, VALVES, gl.R8, gl.RED, gl.UNSIGNED_BYTE)
    this.tint = this.table(HIST, TINTS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
    this.cone = new Float32Array(8); this.coneV = new Float32Array(8); this.beam = new Float32Array(BEAMS * 4); this.wet = [0, 0, 0]; this.gust = [0, 0, 0]; this.pace = 1
    this.programs()
    this.resize()
  }

  table(w, h, inner, format, type) {
    const { gl } = this; const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, inner, w, h)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, type, type === gl.FLOAT ? new Float32Array(w * h * 4) : new Uint8Array(w * h * (format === gl.RGBA ? 4 : 1)))
    return t
  }

  /** Fetches the background of this scene once; until it is there the live sky stands alone, then it fades in. */
  plate(scene) {
    const P = PLATES[scene]; if (!P || this.plates[scene]) return this.plates[scene]
    const { gl } = this; const at = (this.plates[scene] = { ...P, tex: [], on: 0, w: 1 }); const size = this.level === 'medium' ? '-s' : ''
    at.wait = Promise.all(P.files.map(async (f, i) => {
      const res = await fetch(`${this.from}${f}${size}.webp`); if (!res.ok) throw new Error(`${f} ${res.status}`)
      const pic = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
      if (this.dead) return
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, pic); gl.generateMipmap(gl.TEXTURE_2D)
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
      at.tex[i] = t; at.w = pic.width; pic.close?.()
    })).then(() => { at.ok = !this.dead }).catch((e) => console.warn('Water background:', e.message))
    return at
  }

  programs() {
    this.plate(this.scene)
    const { gl } = this; const P = (this.p ||= {}); const add = (n, f, v) => { P[n] ||= new Prog(gl, f, n, v) }
    add('lens', SH.LENS_FS); add('down', SH.DOWN_FS); add('up', SH.UP_FS); add('wave', SH.WAVE_FS); add('push', SH.PUSH_FS)
    const s = this.scene
    if (s === 'ink') { for (const [n, f] of [['advect', SH.ADVECT_FS], ['curl', SH.CURL_FS], ['div', SH.DIV_FS], ['jacobi', SH.JACOBI_FS], ['grad', SH.GRAD_FS], ['blot', SH.BLOT_FS], ['ink', SH.INK_FS]]) add(n, f); return }
    add('drop', SH.DROP_FS, SH.DROP_VS); add('hit', SH.HIT_FS, SH.HIT_VS); add('mist', SH.MIST_FS)
    add('pool', SH.POOL_FS); add('ring', SH.RING_FS, SH.RING_VS)
    if (s === 'grand') add('column', SH.COLUMN_FS, SH.COLUMN_VS)
    if (s === 'curtain') { add('curtain', SH.CURTAIN_FS); add('foot', SH.FOOT_FS) }
  }
  need() { return { grand: ['drop', 'hit', 'mist', 'pool', 'ring', 'column'], rain: ['drop', 'hit', 'mist', 'pool', 'ring'], curtain: ['drop', 'hit', 'mist', 'pool', 'ring', 'curtain', 'foot'], ink: ['advect', 'curl', 'div', 'jacobi', 'grad', 'blot', 'ink'] }[this.scene].concat('lens', 'down', 'up', 'wave', 'push') }
  ready() { return this.need().every((n) => this.p[n].ready()) }

  setScene(scene) { if (scene === this.scene || !SCENES.includes(scene)) return; this.scene = scene; this.director.scene = scene; this.director.reset(); this.fade = 0; this.programs(); this.resize(true) }
  setSong({ mode, seed, energy }) { this.director.seed = seed; this.director.colours = lampColours(mode, seed); this.mode = mode; this.energy = energy }

  resize(force = false) {
    const { gl, canvas, B } = this; const r = canvas.getBoundingClientRect()
    const css = this.size || [r.width || canvas.width, r.height || canvas.height]
    const k = B.scale * this.res * Math.min(window.devicePixelRatio || 1, 2)
    // No picture larger than about 1440p: beyond that nobody sees the difference, the graphics chip does.
    const most = Math.min(1, Math.sqrt((this.level === 'ultra' ? 3.7e6 : this.level === 'high' ? 2.1e6 : 7e5) / Math.max(1, css[0] * css[1] * k * k)))
    const w = Math.max(2, Math.round(css[0] * k * most)); const h = Math.max(2, Math.round(css[1] * k * most))
    if (!force && w === canvas.width && h === canvas.height && this.t) return
    canvas.width = w; canvas.height = h; this.free()
    const T = (this.t = {}); T.hdr = target(gl, w, h)
    T.chain = []; let bw = w; let bh = h
    for (let i = 0; i < B.bloom && Math.min(bw, bh) > 12; i++) { bw = Math.max(4, bw >> 1); bh = Math.max(4, bh >> 1); T.chain.push([target(gl, bw, bh), target(gl, bw, bh)]) }
    const N = B.wave; const M = Math.round((N * HZ) / HX); T.wave = [target(gl, N, M), target(gl, N, M)]
    const aspect = w / h
    if (this.scene === 'ink') {
      const [v, d] = B.ink; const size = (n) => (aspect > 1 ? [Math.round(n * aspect), n] : [n, Math.round(n / aspect)])
      const a = size(v); const b = size(d)
      T.vel = [target(gl, ...a), target(gl, ...a)]; T.div = target(gl, ...a); T.prs = [target(gl, ...a), target(gl, ...a)]; T.ink = [target(gl, ...b), target(gl, ...b)]
    } else { T.ring = target(gl, B.ringPx, Math.round((B.ringPx * HZ) / HX)); T.refl = target(gl, Math.max(2, Math.round(w * B.reflPx)), Math.max(2, Math.round(h * B.reflPx))); const mh = B.mist; T.mist = [target(gl, Math.round(mh * Math.min(2.2, aspect)), mh), target(gl, Math.round(mh * Math.min(2.2, aspect)), mh)] }
    this.camera()
  }
  free() { const T = this.t; if (!T) return; for (const v of Object.values(T)) (Array.isArray(v) ? v.flat() : [v]).forEach((x) => freeTarget(this.gl, x)); this.t = null }

  camera() {
    const a = this.canvas.width / this.canvas.height; const t = this.steps * STEP; const D = this.director
    const tall = smooth(1.3, 0.6, a); const drift = this.still ? 0 : 1
    let eye; let at; let fov
    if (this.scene === 'rain') { eye = [Math.sin(t * 0.05) * 0.5 * drift, mix(1.25, 1.7, tall), 6.6]; at = [0, mix(0.72, 0.85, tall), -4]; fov = mix(0.46, 0.74, tall) } else if (this.scene === 'curtain') { eye = [Math.sin(t * 0.06) * 0.7 * drift, mix(1.72, 1.6, tall), mix(8.4, 10.6, tall)]; at = [0, mix(1.5, 1.8, tall), 0]; fov = mix(0.35, 0.44, tall) } else { eye = [Math.sin(t * 0.045) * 1.1 * drift, mix(1.35, 1.5, tall) + 0.12 * Math.sin(t * 0.031) * drift, mix(8.5, 11, tall)]; at = [0, mix(1.98, 2.2, tall), 0]; fov = mix(0.37, 0.47, tall) }
    const f = norm(sub(at, eye)); const r = norm(cross(f, [0, 1, 0])); const u = cross(r, f)
    const n = 0.1; const far = 60; const sx = 1 / (fov * a); const sy = 1 / fov; const m = this.vp
    const zz = (far + n) / (n - far); const zw = (2 * far * n) / (n - far)
    const px = -dot(r, eye); const py = -dot(u, eye); const pz = dot(f, eye)
    // projection × view, written out (columns)
    for (let i = 0; i < 3; i++) { m[i * 4] = sx * r[i]; m[i * 4 + 1] = sy * u[i]; m[i * 4 + 2] = zz * -f[i]; m[i * 4 + 3] = f[i] }
    m[12] = sx * px; m[13] = sy * py; m[14] = zz * pz + zw; m[15] = -pz
    this.cam = { eye, f, r, u, tan: [fov * a, fov], px: sy, over: Math.max(0.1, (f[1] + u[1] * fov) / Math.hypot(f[2] + u[2] * fov, 0.01)), hor: 0.5 + (0.5 * (-f[1] / Math.hypot(f[0], f[2]))) / fov }
    const half = Math.abs(eye[2]) * fov * a
    D.span = this.scene === 'curtain' ? Math.min(4.6, half * 0.86) : Math.min(5.6, half * 0.84); D.depth = Math.min(1.9, D.span * 0.62)
    D.top = mix(4.55, 5.3, tall); D.lift = mix(1, 1.5, tall); this.body = Math.max(0.5, Math.min(1, D.span / 4.6))
  }

  /** A soft push on the pool: finger, beat, heavy landing. */
  push(x, z, r, force, foam = 0, ring = 0, dx = 0, dz = 0) { if (this.pushes.length < 40) this.pushes.push([x, z, r, ring, force, foam, dx, dz]) }
  event(e, type) {
    const { gl } = this; const R = this.eventRow; const t = this.steps * STEP
    if (type === 'shot') R.set([e.x, e.z, 0.02, e.t0, e.vx, e.vy, e.vz, 0, e.dur, e.spread, e.r, (this.slot * 0.37) % 1]); else R.set([e.x, e.z, 0.02, t, e.lx || 0, e.v, e.lz || 0, 1, 0.05, e.ring, e.size, (this.slot * 0.61) % 1])
    gl.bindTexture(gl.TEXTURE_2D, this.events); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, this.slot, 3, 1, gl.RGBA, gl.FLOAT, R)
    this.slot = (this.slot + 1) % EVENTS
  }
  crown(x, z, power, crown = true) {
    this.push(x, z, 0.1 + power * 0.055, -0.020 * power, 0.55 * power)
    if (crown) this.event({ x, z, v: 1.1 + power * 0.62, ring: 0.05 + power * 0.035, size: 0.75 + power * 0.14 }, 'crown')
  }

  /** Where a point of the screen (0..1, from the top left) meets the water. */
  toPool(sx, sy) {
    const c = this.cam; const nx = (sx * 2 - 1) * c.tan[0]; const ny = (1 - sy * 2) * c.tan[1]
    const d = [0, 1, 2].map((i) => c.f[i] + c.r[i] * nx + c.u[i] * ny)
    const t = d[1] < -0.01 ? -c.eye[1] / d[1] : -1; const z = c.eye[2] + d[2] * t
    if (t > 0 && z > -HZ) return [c.eye[0] + d[0] * t, Math.min(HZ - 0.3, z)]
    const k = -c.eye[2] / d[2]; return [c.eye[0] + d[0] * k, 0] // above the horizon: the pool below that point
  }
  touch(sx, sy, dx = 0, dy = 0, fresh = false) {
    if (!this.cam || !this.t) return
    if (this.scene === 'ink') { this.blots.push({ x: sx, y: 1 - sy, r: fresh ? 0.05 : 0.035, vx: dx * 5, vy: -dy * 5, ink: fresh ? 1.4 : 0.35 }); return }
    const [x, z] = this.toPool(sx, sy)
    if (fresh) this.crown(x, z, 2.1); else { this.push(x, z, 0.24, -0.012, 0.16, 0, dx * 0.9, dy * 1.4); if ((this.steps & 3) === 0) this.event({ x, z, v: 1 + Math.min(1.6, Math.hypot(dx, dy) * 26), ring: 0.06, size: 0.8, lx: dx * 60, lz: dy * 60 }, 'crown') }
  }
  get blots() { return (this.inks ||= []) }

  step(song) {
    const { gl, director: D } = this
    this.steps++; const t = this.steps * STEP; D.clockTime = t - STEP
    D.step(STEP, song)
    // This step's nozzles become one more column of history.
    const c = this.steps % HIST; const J = D.jets; const C = this.col
    for (let j = 0; j < JETS; j++) { const o = j * STRIDE; C.set(J.subarray(o, o + 4), j * 8); C.set(J.subarray(o + 4, o + 8), j * 8 + 4) }
    if (this.scene === 'grand') { gl.bindTexture(gl.TEXTURE_2D, this.hist); gl.texSubImage2D(gl.TEXTURE_2D, 0, c, 0, 1, JETS * 2, gl.RGBA, gl.FLOAT, C) }
    if (this.scene === 'curtain') { gl.bindTexture(gl.TEXTURE_2D, this.valve); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, c, 0, 1, VALVES, gl.RED, gl.UNSIGNED_BYTE, D.valves); gl.bindTexture(gl.TEXTURE_2D, this.tint); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, c, 0, 1, TINTS, gl.RGBA, gl.UNSIGNED_BYTE, D.tint) }
    for (const e of D.events) this.answer(e, song)
    this.pulse(song); if (song.running) this.pace += (Math.max(0.86, Math.min(1.28, 0.62 + (song.bpm || 100) / 260)) - this.pace) * 0.004 // the fall runs at the song's own speed; it changes so slowly that no streak jumps
    for (let i = 0; i < 8; i++) { const L = D.lamps[i]; this.lampA.set([L.x, L.z, L.r, L.i], i * 4); this.lampB.set(L.c, i * 3) }
    if (this.scene === 'ink') this.fluid(song); else { this.waves(); this.mists() }
  }

  /**
   * The eight bands of the speaker wall and the weather over it. Bass answers the deep strokes, the others what lies between.
   * Rain: how much falls and how fast is written down for every step, and each drop keeps what it was given when it left.
   */
  pulse(song) {
    const E = this.eq; const G = this.eqTo; const e = song.energy; const part = this.director.part || 'intro'; const on = song.running
    const loud = on ? mix(0.45, 1, e) * { intro: 0.5, quiet: 0.5, verse: 0.75, lift: 0.88, build: 0.85, drop: 1, end: 0.5 }[part] : 0
    if (on) {
      const step = Math.floor(song.indexAt(song.pos) * 4)
      if (step !== this.lastStep) {
        this.lastStep = step; const k = Math.floor(step / 4); const q = ((step % 4) + 4) % 4; const rnd = (n) => { const v = Math.sin(step * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v) }
        const L = song.taal ? strokes(song.taal, k).filter((h) => Math.abs(h[0] - q / 4) < 0.13) : q === 0 ? [[0, k % 4 === 0 ? 1 : 0.8, 0], ...(k % 2 ? [[0, 0.9, 1]] : [])] : q === 2 ? [[0.5, 0.5, 1]] : []
        for (const [, p, hand] of L) this.punch(p * loud, hand)
        for (const [, p, hand] of L) if (hand) { G[2] = Math.max(G[2], p * 0.8); G[3] = p; G[4] = p * (0.6 + 0.4 * rnd(1)); G[6] = p * (0.5 + 0.5 * rnd(2)) } else { G[0] = p; G[1] = p * 0.92; G[2] = p * 0.6 }
        G[5] = Math.max(G[5], 0.3 + 0.6 * rnd(5)); G[7] = Math.max(G[7], (0.2 + 0.7 * rnd(7)) * (e > 0.5 ? 1 : 0.6)); if (q % 2 === 0) G[4] = Math.max(G[4], 0.35 + 0.5 * rnd(4))
      }
    }
    for (let i = 0; i < 8; i++) { const to = G[i] * loud; E[i] += (to - E[i]) * (to > E[i] ? 0.42 : 0.10); G[i] *= 0.90 - i * 0.004 }
    this.par += ((on ? (part === 'drop' ? 1 : part === 'lift' || part === 'build' ? 0.6 : 0.32) * mix(0.5, 1, e) + E[0] * 0.35 : 0) - this.par) * 0.05
    if (this.scene !== 'rain') return
    // Speaker cones: a mass on a spring. A stroke throws them out, they swing back past their rest and settle.
    for (let i = 0; i < 8; i++) { const w = i < 2 ? 44 : 60; this.coneV[i] += (-w * w * this.cone[i] - 2 * 0.17 * w * this.coneV[i]) * STEP; this.cone[i] += this.coneV[i] * STEP }
    for (let i = 0; i < BEAMS; i++) { const B = this.director.beams[i]; this.beam[i * 4] = B.s[0]; this.beam[i * 4 + 1] = B.s[1]; this.beam[i * 4 + 2] = B.s[2]; this.beam[i * 4 + 3] = B.i }
    // The rain of this phrase, written down for this moment: a drop keeps what it was given when it left (rows: see DROPS in shaders.js).
    const W = this.director.rain(STEP, song, on); const row = this.rainRow; const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)))
    this.storm = W.amount * (0.5 + 0.5 * W.dens[8]); this.pour = W.speed; const fall = Math.min(18, W.speed + (W.speed > 9 ? 3 : 0.8) * E[0])
    for (let i = 0; i < 16; i++) { row[i] = W.amount < 0.01 ? 0 : byte(W.amount * W.dens[i]); row[16 + i] = byte(0.5 + W.slant[i] / 1.6); row[32 + i] = byte(0.5 + W.bend[i] / 1.6) }
    row.fill(byte(fall / 18), 48, 64); row.fill(byte(W.size), 64, 80); row.fill(byte(W.other), 80, 96)
    this.wet[0] += fall * STEP; this.wet[1] = this.storm; this.wet[2] = W.slant[8]
    this.gust[0] = this.wind[0] + W.slant[8] * W.amount * 1.4
    const { gl } = this; gl.bindTexture(gl.TEXTURE_2D, this.valve); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, this.steps % HIST, 0, 1, VALVES, gl.RED, gl.UNSIGNED_BYTE, this.rainRow)
  }
  /** One stroke reaches the speakers and the air in front of them. */
  punch(p, hand) {
    if (p < 0.12) return
    if (hand) { for (const i of [2, 3, 4, 6]) this.coneV[i] += p * 34; this.coneV[0] += p * 7 } else { for (const i of [0, 1]) this.coneV[i] += p * 46; for (const i of [2, 5, 7]) this.coneV[i] += p * 18; this.director.kick = p }
    if (this.scene === 'rain' && !hand && p > 0.5) for (let i = -3; i <= 3; i++) this.push(i * 1.5, -5.7, 0.5, -0.02 * p, 0.05 * p)
  }
  /** Water boils where jets leave the pool. (Where the fall comes down: FOOT_FS.) */
  boil() {
    const D = this.director; const r = Math.random
    if (this.scene === 'grand') for (let i = 0; i < 3; i++) { const o = Math.floor(r() * JETS) * STRIDE; if (D.jets[o + 5] > 0.2) this.push(D.jets[o] + (r() - 0.5) * 0.12, D.jets[o + 1] + (r() - 0.5) * 0.12, 0.13, (r() - 0.5) * 0.01, 0.10) }
  }

  answer(e, song) {
    const D = this.director; const r = Math.random
    if (e.t === 'shot') this.event(e, 'shot')
    else if (e.t === 'land') this.crown(e.x, e.z, Math.min(3.4, e.power))
    else if (e.t === 'boom') this.boom(e.power)
    else if (e.t === 'beat') {
      if (this.scene === 'rain') { const a = e.strong ? 1 : 0.55; const n = e.n; const x = Math.sin(n * 2.4) * D.span * 0.55; const z = Math.cos(n * 1.7) * 1.6 - 0.8; if (e.sharp || e.strong) { this.push(x, z, 0.34, -0.026 * a, 0.10 * a); this.push(x, z, 0.2, 0.012 * a, 0, 0.45); if (e.strong && e.part === 'drop') this.crown(x, z, 3) } }
      if (this.scene === 'ink') {
        const quiet = e.part === 'intro' || e.part === 'quiet' || e.energy < 0.45; if (quiet ? !e.strong : e.part !== 'drop' && !e.strong && e.n % 2) return
        this.pourInk(e.n, (e.part === 'drop' ? 1.25 : 1) * mix(0.8, 1.1, e.energy))
      }
    }
  }
  /** One pour of ink: which of the hundred is the phrase's to say, its colours go round. */
  pourInk(n, power) {
    const D = this.director; const look = INKS[D.phrase?.look]; if (!look) return
    const r = Math.random; for (const b of look.pour(n)) if (this.blots.length < 160) this.blots.push({ ...b, x: b.x + (r() - 0.5) * 0.02, vx: b.vx * power, vy: b.vy * power, r: b.r * Math.sqrt(power), c: (n + b.src + (D.phrase.turn || 0)) % 4 })
  }
  /** The beat goes up. The pool is pushed down in the middle and a ring of high water runs out from it; in ink a flower of colour opens. */
  boom(power) {
    if (this.scene === 'ink') { for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.2832; this.blots.push({ wait: i % 4, x: 0.5 + 0.03 * Math.cos(a), y: 0.5 + 0.04 * Math.sin(a), r: 0.03, vx: Math.cos(a) * 2.6 * power, vy: Math.sin(a) * 2.6 * power, ink: 0.9, c: i % 4 }) } return }
    if (this.scene === 'curtain') return
    const z = this.scene === 'rain' ? -0.6 : 0
    this.push(0, z, 0.8, -0.05 * power, 0.3 * power); this.push(0, z, 0.16, 0.035 * power, 0.5 * power, 1.3)
    if (this.scene === 'rain') for (const x of [-0.6, 0.6]) this.crown(x * this.director.span, z + 0.4, 3.2 * power)
  }

  common() {
    const c = this.cam; const s = this.sky
    const bk = PLATES[this.scene]; const pl = this.plates[this.scene]; const ok = pl?.ok
    return { uPA: ok ? pl.tex[0] : this.noise, uPB: ok ? pl.tex[1] || pl.tex[0] : this.noise, uPR: bk?.rect || [0, 1, 0, 1], uPZ: bk?.z || -30, uKind: bk?.kind || 0, uPOn: ok ? pl.on : 0, uLod: ok ? Math.max(0, Math.log2((pl.w / (bk.rect[1] - bk.rect[0])) * 2 * c.tan[1] * (c.eye[2] - bk.z) / this.canvas.height)) : 0, uPar: this.par, uEq: this.eq, uCone: this.cone, uBeam: this.beam, uWet: this.wet, uTint: this.tint, uBack: bk?.back ?? -7, uLayers: this.B.layers, uPace: this.pace, uDeepC2: this.director.deep || 0, uOver: c.over, uFine2: (18 / this.B.ringPx), uRing: this.t.ring?.tex || this.noise, uNow: this.steps * STEP, uTime: this.steps * STEP, uHist: this.hist, uEvent: this.events, uValve: this.valve, uNoise: this.noise, uWind: this.scene === 'rain' ? this.gust : this.wind, uVP: this.vp, uCam: c.eye, uF: c.f, uR: c.r, uU: c.u, uTan: c.tan, uPx: c.px, uLP: this.lampA, uLC: this.lampB, uSkyA: s.a, uSkyB: s.b, uMoon: this.scene === 'rain' ? this.noMoon || (this.noMoon = [0.42, 0.36, 0.0]) : s.moon, uCover: s.cover, uStars: s.stars, uKey: this.key || (this.key = [0.20, 0.24, 0.31]), uBody: this.body, uHigh: 3.75, uFlip: 1, uPer: Math.floor(this.B.thrown / EVENTS), uWindy: this.windy, uTexel: [1 / this.t.wave[0].w, 1 / this.t.wave[0].h] }
  }
  /** The groups of drops this scene has: [mode, how many]. */
  groups() { const B = this.B; return { grand: [[0, B.flow], [1, B.thrown]], rain: [[2, Math.round(B.flow * 1.1)], [1, Math.round(B.thrown * 0.6)]], curtain: [[3, Math.round(B.flow * 1.5)], [1, Math.round(B.thrown * 0.3)]] }[this.scene] }
  mat(p, name, m) { const u = p.locs[name]; if (u) this.gl.uniformMatrix4fv(u.loc, false, m) }

  waves() {
    this.boil()
    const { gl, t: T, B } = this; const [a, b] = T.wave
    const c = 1.3; const kx = (c * STEP / ((2 * HX) / a.w)) ** 2; const ky = (c * STEP / ((2 * HZ) / a.h)) ** 2
    draw(gl, this.p.wave, b, { uW: a.tex, uK: [kx, ky], uDamp: this.scene === 'curtain' ? 0.9966 : 0.9945 })
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    if (this.scene === 'curtain') draw(gl, this.p.foot, b, { ...this.common(), uStep: STEP })
    const h = this.p.hit; h.use().set({ ...this.common(), uStep: STEP, uTex: a.w / (2 * HX) * 1.0, uGain: 0.0026 * Math.min(3, 60000 / (B.flow + B.thrown)) * (a.w / 256) ** 0.5 })
    this.mat(h, 'uVP', this.vp)
    for (const [mode, n] of this.groups()) { h.set({ uMode: mode }); gl.drawArrays(gl.POINTS, 0, Math.round(n * B.hits)) }
    for (const p of this.pushes) draw(gl, this.p.push, b, { uAt: p.slice(0, 4), uHow: p.slice(4) })
    this.pushes.length = 0; gl.disable(gl.BLEND); T.wave.reverse()
  }

  /** The circles that drops leave on the pool, each one round the place where its own drop came down. Drawn fresh for every picture.
   *  In the rain there are never more than about 4000 at once, on any level: with more no single circle could be seen. */
  rings() {
    const { gl, t: T, B } = this; const p = this.p.ring; const share = { rain: 1, grand: 0.16, curtain: 0.10 }[this.scene]
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ring.fb); gl.viewport(0, 0, T.ring.w, T.ring.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
    p.use().set({ ...this.common(), uRes: [T.ring.w, T.ring.h] }); this.mat(p, 'uVP', this.vp)
    for (const [mode, n] of this.groups()) { p.set({ uMode: mode }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.max(1, Math.round(this.scene === 'rain' && mode === 2 ? Math.min(n * 0.7, 4200 / Math.max(0.24, Math.min(1, this.storm))) : n * B.rings * share))) }
    gl.disable(gl.BLEND)
  }

  mists() {
    const { gl, t: T } = this; const [a, b] = T.mist
    draw(gl, this.p.mist, b, { uM: a.tex, uNoise: this.noise, uTime: this.steps * STEP, uMove: [this.wind[0] * 0.0009, -0.00035], uKeep: 0.966 })
    if (this.steps % 2 === 0) { this.drops(b, { soft: 1, share: this.scene === 'rain' ? 0.05 : this.scene === 'curtain' ? 0.3 : 0.3 }) }
    T.mist.reverse()
  }

  drops(dst, { flip = 1, soft = 0, share = 1 } = {}) {
    const { gl } = this; const p = this.p.drop
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, soft ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA)
    p.use().set({ ...this.common(), uRes: [dst.w, dst.h], uFlip: flip, uSoft: soft, uShutter: this.scene === 'rain' ? 0.026 : 0.034 }); this.mat(p, 'uVP', this.vp)
    for (const [mode, n] of this.groups()) { p.set({ uMode: mode }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.max(1, Math.round(n * share))) }
    gl.disable(gl.BLEND)
  }
  columns(dst, flip) {
    if (this.scene !== 'grand') return
    const { gl } = this; const p = this.p.column; const S = flip < 0 ? 1 : this.B.strands
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    p.use().set({ ...this.common(), uRes: [dst.w, dst.h], uFlip: flip, uStrands: S }); this.mat(p, 'uVP', this.vp)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, SH.COLUMN_VERTS, JETS * S); gl.disable(gl.BLEND)
  }
  sheet(dst, flip) { const { gl } = this; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); draw(gl, this.p.curtain, dst, { ...this.common(), uFlip: flip }); gl.disable(gl.BLEND) }

  fluid() {
    const { gl, t: T, p: P, B } = this; const dt = STEP * 1.0; const asp = this.canvas.width / this.canvas.height; const time = this.steps * STEP
    if (this.level === 'medium' && this.steps & 1) return
    const D = this.level === 'medium' ? dt * 2 : dt
    draw(gl, P.curl, T.vel[1], { uVel: T.vel[0].tex, uInk: T.ink[0].tex, uNoise: this.noise, uTime: time, uDt: D, uSwirl: 0.34, uAsp: asp }); T.vel.reverse()
    this.inks = this.blots.filter((b) => {
      if (b.wait-- > 0) return true
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const c = [0, 0, 0, 0]; c[b.c ?? this.steps % 4] = b.ink * 0.42
      const u = { uNoise: this.noise, uTime: time, uAsp: asp, uAt: [b.x, b.y, b.r, time] }
      draw(gl, P.blot, T.vel[0], { ...u, uAdd: [(b.vx || 0) * 0.42, (b.vy || 0) * 0.42, 0, 0] }); draw(gl, P.blot, T.ink[0], { ...u, uAdd: c }); gl.disable(gl.BLEND); return false
    })
    draw(gl, P.div, T.div, { uVel: T.vel[0].tex })
    for (let i = 0; i < B.jacobi; i++) { draw(gl, P.jacobi, T.prs[1], { uP: T.prs[0].tex, uDiv: T.div.tex }); T.prs.reverse() }
    draw(gl, P.grad, T.vel[1], { uP: T.prs[0].tex, uVel: T.vel[0].tex }); T.vel.reverse()
    draw(gl, P.advect, T.vel[1], { uVel: T.vel[0].tex, uQ: T.vel[0].tex, uDt: D, uKeep: 0.997, uLift: [0, 0] }); T.vel.reverse()
    draw(gl, P.advect, T.ink[1], { uVel: T.vel[0].tex, uQ: T.ink[0].tex, uDt: D, uKeep: 0.9958, uLift: [0, 0] }); T.ink.reverse()
  }

  /** seconds since the last call and the song (see Director.step). Returns false while programs still compile. */
  frame(seconds, song) {
    if (this.dead || !this.t || !this.ready()) return false
    const { gl } = this
    this.wash += ((song.running ? mix(0.28, 1, song.energy) * { intro: 0.4, quiet: 0.35, verse: 0.65, lift: 0.8, build: 0.8, drop: 1, end: 0.4 }[this.director.part || 'intro'] : 0.05) - this.wash) * Math.min(1, seconds * 0.8)
    this.left = Math.min(this.left + seconds, STEP * 5)
    const pos = song.pos; let first = true
    gl.disable(gl.BLEND)
    while (this.left >= STEP) { this.left -= STEP; if (!first || this.left < STEP * 5) { song.pos = pos - this.left * (song.running ? 1 : 0); this.step(song) } first = false }
    song.pos = pos
    this.fade = Math.min(1, this.fade + seconds * 0.7); const pl = this.plates[this.scene]; if (pl?.ok) pl.on = Math.min(1, pl.on + seconds * 1.4)
    this.camera(); this.paint(); return true
  }

  paint() {
    const { gl, t: T, p: P, B } = this; const u = this.common(); const S = this.scene
    if (S === 'ink') { const c = this.inkColours(); draw(gl, P.ink, T.hdr, { uInk: T.ink[0].tex, uNoise: this.noise, uTime: u.uTime, uInkC: c.ink, uDeepC: c.deep, uLite: c.lite, uAsp: T.hdr.w / T.hdr.h }) } else {
      this.rings(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.refl.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      if (S === 'curtain') this.sheet(T.refl, -1)
      this.columns(T.refl, -1); this.drops(T.refl, { flip: -1, share: B.refl })
      draw(gl, P.pool, T.hdr, { ...u, uW: T.wave[0].tex, uRefl: T.refl.tex, uDeep: 1.05, uWaveK: S === 'curtain' ? 0.8 : S === 'rain' ? 0.25 : 0.35, uRingK: S === 'rain' ? 1.25 - 0.4 * Math.min(1, this.storm) : 0.45, uFine: S === 'rain' ? 0.4 + 0.75 * this.storm : 1 })
      if (S === 'curtain') this.sheet(T.hdr, 1)
      this.columns(T.hdr, 1); this.drops(T.hdr)
    }
    const C = T.chain; let src = T.hdr
    C.forEach(([d], i) => { draw(gl, P.down, d, { uS: src.tex, uFirst: i === 0 ? 1 : 0 }); src = d })
    let up = C[C.length - 1][0]
    for (let i = C.length - 2; i >= 0; i--) { draw(gl, P.up, C[i][1], { uS: C[i][0].tex, uB: up.tex, uMix: 1 }); up = C[i][1] }
    draw(gl, P.lens, null, { uS: T.hdr.tex, uB: up.tex, uSoftS: C[0][0].tex, uMist: T.mist?.[0].tex || this.noise, uMistOn: S === 'ink' ? 0 : 1, uGlow: S === 'ink' ? 0.03 : 0.045, uDof: S === 'ink' ? 0 : S === 'rain' ? 0.15 : 0.6, uHor: this.cam.hor, uFade: this.fade * this.fade * (3 - 2 * this.fade), uTime: u.uTime, uExp: S === 'ink' ? 2.1 : 1.3 })
  }
  inkColours() {
    const c = this.director.colours || lampColours('chill', 1); const at = (i) => c[i % c.length]; const f = (this.inkSet ||= { ink: new Float32Array(12), deep: [0, 0, 0], lite: [0, 0, 0] })
    for (let i = 0; i < 4; i++) f.ink.set(i < c.length ? at(i) : at(i).map((v, q) => v * [0.8, 0.55, 1][q] + 0.05), i * 3)
    const a = at(0); const g = 0.55 + 0.45 * this.director.power
    f.deep = [0.0012, 0.004, 0.011]; f.lite = [(0.010 + a[0] * 0.03) * g, (0.05 + a[1] * 0.03) * g, (0.105 + a[2] * 0.04) * g]; return f
  }

  loaded() { const p = this.plates[this.scene]; return !p || !!p.ok }
  dispose() { this.canvas.removeEventListener('webglcontextlost', this.lost); if (!this.dead) { this.free(); for (const p of Object.values(this.p)) p.destroy(); release(this.gl) } this.dead = true }
}
