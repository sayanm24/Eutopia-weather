// Which quality level this device gets: Ultra · High · Medium · Lite.
// A guess from what the browser reveals (often missing or rounded), corrected by real frame times. A level is
// only lowered during a visit, never raised; a visit that ran smoothly may start one level higher next time.
import { load, save } from '../utils/storage.js'

export const LEVELS = ['lite', 'medium', 'high', 'ultra']
export const LEVEL_INFO = {
  auto: ['Auto', 'Picks the best level this device can keep smooth'],
  lite: ['Lite', 'A still sky that updates every minute. For older phones'],
  medium: ['Medium', 'Layered clouds and light rain at 30 fps'],
  high: ['High', 'Volumetric clouds and rain on glass'],
  ultra: ['Ultra', 'Everything, at full detail'],
}
const WEEK = 7 * 86400e3
const LOOK = 1 // bump when the shaders are fixed, so phones that failed try the live sky again

/** This device's graphics chip broke the live sky lately: films are shown instead (sky/SkyFilm.jsx). */
export const chipFailed = () => { const f = load('skyChip', null); return Boolean(f && f.look === LOOK && Date.now() - f.at < 3 * 86400e3) }
export const chipFail = () => save('skyChip', { look: LOOK, at: Date.now() })

function probe() {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2')
    if (!gl) return { gl2: false, name: '' }
    const half = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '')
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { gl2: half, name }
  } catch { return { gl2: false, name: '' } }
}

/** First guess, exported for tests: d = { gl2, name, memory, cores, phone }. */
export function guessLevel({ gl2, name = '', memory = 0, cores = 0, phone = false }) {
  if (!gl2 || /swiftshader|llvmpipe|software|basic render/i.test(name)) return 'lite'
  if ((memory && memory <= 2) || (cores && cores <= 2)) return 'lite'
  if (memory && memory <= 4) return 'medium'
  if (/mali-(4|t|g3|g5[127])|adreno \(tm\) [3-5]\d\d|adreno \(tm\) 6[01]\d|powervr/i.test(name)) return 'medium'
  if (phone) return 'high'
  if (/(rtx|gtx 1[06]|radeon (rx|pro)|apple m\d|arc)/i.test(name)) return 'ultra'
  return /intel|uhd|iris|vega|radeon/i.test(name) ? 'medium' : 'high'
}

let device = null
export function deviceInfo() {
  const memory = navigator.deviceMemory || 0
  // 2 GB or less is Lite whatever the graphics chip is, so those phones skip the slow test.
  device ||= {
    ...(memory && memory <= 2 ? { gl2: true, name: '' } : probe()), memory, cores: navigator.hardwareConcurrency || 0,
    phone: window.matchMedia?.('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent),
  }
  return device
}

/** Level to start this visit with, for the Auto setting. */
export function autoLevel() {
  if (chipFailed()) return 'lite'
  const d = deviceInfo()
  const base = guessLevel(d)
  if (!d.gl2) return base
  const h = load('skyLevel', null) // { level, smooth, failed: {level: time} }
  if (!h || !LEVELS.includes(h.level)) return base
  let i = LEVELS.indexOf(h.level)
  const up = LEVELS[i + 1]
  if (h.smooth && up && i < LEVELS.indexOf(base) + 1 && !(h.failed?.[up] > Date.now() - WEEK)) i++
  return LEVELS[i]
}

/** Watches live frame rates for one visit. onDrop(level) when the device can't hold the current one. */
export class QualityWatch {
  constructor(level, onDrop, auto = true) { Object.assign(this, { level, onDrop, auto, bad: 0, good: 0 }) }
  report(fps) {
    const need = this.level === 'medium' ? 23 : 42
    if (fps < need) { this.bad++; this.good = 0 } else { this.bad = 0; this.good++ }
    if (!this.auto) return
    // The first windows double as the opening speed test, so one very slow window is enough.
    if (this.bad >= 2 || (this.bad === 1 && fps < need * 0.6)) {
      const i = LEVELS.indexOf(this.level)
      if (i <= 0) return
      const h = load('skyLevel', null) || {}
      const failed = { ...(h.failed || {}), [this.level]: Date.now() }
      this.level = LEVELS[i - 1]
      this.bad = 0
      this.good = 0
      save('skyLevel', { level: this.level, smooth: false, failed })
      this.onDrop(this.level)
    } else if (this.good === 8) save('skyLevel', { ...(load('skyLevel', null) || {}), level: this.level, smooth: fps > (this.level === 'medium' ? 28 : 55) })
  }
}
