// Saving a wallpaper from the browser: a still at the screen's real size, a seamless loop, or a share picture.
import { createWall, drawView, wallName } from './wall.js'

/** The size to save at. A computer has no phone to measure, so it saves a common phone size unless asked for its own. */
export function targetSize({ level, own = false } = {}) {
  const phone = Math.min(screen.width, screen.height) < 820 && matchMedia('(pointer: coarse)').matches
  let w = 1080; let h = 2400
  if (phone || own) { const d = window.devicePixelRatio || 1; w = Math.round(screen.width * d); h = Math.round(screen.height * d); if (phone && w > h) [w, h] = [h, w] }
  const cap = { lite: 1.6e6, medium: 2.8e6, high: 5.2e6, ultra: 9e6 }[level] || 2.8e6 // pixels this device can surely draw
  const k = Math.min(1, Math.sqrt(cap / (w * h)))
  return { w: Math.round((w * k) / 2) * 2, h: Math.round((h * k) / 2) * 2, reduced: k < 1 }
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
const wait = (ms = 0) => new Promise((r) => { setTimeout(r, ms) })
const NOPE = 'This phone’s browser can’t draw this style. Try an Indian Folk Art wallpaper: it works on every phone.'

async function make(recipe, { w, h, level, now, nowTwo }) {
  const src = document.createElement('canvas')
  const wall = await createWall(src, { recipe, now, nowTwo, quality: level === 'lite' ? 'medium' : level === 'medium' ? 'high' : level, exact: true, preserve: true })
  if (!wall) throw new Error(NOPE)
  wall.resize(w, h, 1)
  return { src, wall }
}

/** → Blob (PNG). Drawn afresh, so it carries no location or camera data. */
export async function exportStill(recipe, opts) {
  const { src, wall } = await make(recipe, opts)
  try {
    wall.still()
    const o = canvas(opts.w, opts.h)
    drawView(o.getContext('2d'), src, opts.w, opts.h, recipe.view)
    const blob = await new Promise((r) => o.toBlob(r, 'image/png'))
    if (!blob) throw new Error('The browser ran out of memory while saving. Try again after closing other tabs.')
    return blob
  } finally { wall.destroy() }
}

const AVC = ['avc1.640033', 'avc1.640032', 'avc1.64002A', 'avc1.4D0032', 'avc1.420032']
async function encoderFor(w, h, fps) {
  if (!('VideoEncoder' in window)) return null
  for (const codec of AVC) {
    const cfg = { codec, width: w, height: h, framerate: fps, bitrate: Math.min(16e6, Math.round(w * h * fps * 0.13)), avc: { format: 'avc' } }
    // Fixed quality first: at a fixed bitrate encoders skip very slow changes, and the loop point then shows as a small jump.
    const { bitrate, ...rest } = cfg
    for (const c of [{ ...rest, bitrateMode: 'quantizer' }, { ...rest, bitrate }]) try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c } catch { /* try the next one */ }
  }
  return null
}
const RECORD = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
export const canRecord = () => 'VideoEncoder' in window || (typeof MediaRecorder !== 'undefined' && RECORD.some((t) => MediaRecorder.isTypeSupported(t)))

/** Video size: at most 1080 wide, because that is what live wallpaper players and phone encoders handle well. */
export function videoSize({ w, h }, level) { const k = Math.min(1, (level === 'lite' ? 540 : level === 'medium' ? 720 : 1080) / Math.min(w, h)); return { w: Math.round((w * k) / 2) * 2, h: Math.round((h * k) / 2) * 2 } }

/**
 * A loop without a visible cut: for its last second the picture fades into a second copy that started again from
 * the beginning, and the file starts one second in, exactly where that fade ends.
 */
export async function exportLoop(recipe, { w, h, level, seconds = 8, fps = 30, onProgress = () => {}, signal, now, nowTwo }) {
  const fade = 1.2
  const A = await make(recipe, { w, h, level, now, nowTwo })
  let B = null
  const o = canvas(w, h)
  const c = o.getContext('2d', { alpha: false })
  const n = Math.round(seconds * fps); const f = Math.round(fade * fps)
  const t0 = (recipe.seed * 3.7) % 200
  const stop = () => { if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError') }
  const paint = async (i) => { // i = f … f + n - 1
    A.wall.frame(t0 + i / fps)
    c.globalAlpha = 1; drawView(c, A.src, w, h, recipe.view)
    const k = i - n
    if (k >= 0) { B ||= await make(recipe, { w, h, level, now, nowTwo }); B.wall.frame(t0 + k / fps); const u = k / f; c.globalAlpha = u * u * (3 - 2 * u); drawView(c, B.src, w, h, recipe.view); c.globalAlpha = 1 }
  }
  try {
    for (let i = 0; i < f; i++) { stop(); A.wall.frame(t0 + i / fps); if (i % 6 === 5) await wait() } // run-in, not saved
    const cfg = await encoderFor(w, h, fps)
    if (cfg) {
      const { Muxer, ArrayBufferTarget } = await import('mp4-muxer')
      const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h, frameRate: fps }, fastStart: 'in-memory' })
      let failed = null
      const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { failed = e } })
      enc.configure(cfg)
      try {
        for (let i = 0; i < n; i++) {
          stop(); if (failed) throw failed
          await paint(f + i)
          const vf = new VideoFrame(o, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) })
          enc.encode(vf, { keyFrame: i === 0, ...(cfg.bitrateMode === 'quantizer' ? { avc: { quantizer: 20 } } : {}) }); vf.close()
          onProgress((i + 1) / n)
          while (enc.encodeQueueSize > 4) await wait(4)
          if (i % 3 === 2) await wait()
        }
        await enc.flush(); if (failed) throw failed
      } finally { if (enc.state !== 'closed') enc.close() }
      muxer.finalize()
      return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4' }
    }
    const type = typeof MediaRecorder !== 'undefined' && RECORD.find((t) => MediaRecorder.isTypeSupported(t))
    if (!type || !o.captureStream) throw new Error('This browser can’t record video. You can still download the image, or open SkyHaze in Chrome.')
    const rec = new MediaRecorder(o.captureStream(fps), { mimeType: type, videoBitsPerSecond: 9e6 })
    const bits = []
    rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data) }
    const ended = new Promise((r) => { rec.onstop = r })
    await paint(f); rec.start()
    const at = performance.now()
    for (;;) { stop(); const i = Math.floor(((performance.now() - at) / 1000) * fps); if (i >= n) break; await paint(f + i); onProgress(i / n); await new Promise(requestAnimationFrame) }
    rec.stop(); await ended
    return { blob: new Blob(bits, { type: type.split(';')[0] }), ext: type.includes('mp4') ? 'mp4' : 'webm' }
  } finally { A.wall.destroy(); B?.wall.destroy() }
}

/** The still with a small mark in the corner, 1080 wide. */
export async function shareImage(recipe, opts) {
  const w = 1080; const h = Math.round((1080 * opts.h) / opts.w / 2) * 2
  const { src, wall } = await make(recipe, { ...opts, w, h })
  try {
    wall.still()
    const o = canvas(w, h); const c = o.getContext('2d')
    drawView(c, src, w, h, recipe.view)
    const g = c.createLinearGradient(0, h - 190, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)'); c.fillStyle = g; c.fillRect(0, h - 190, w, 190)
    try { const img = new Image(); img.src = '/logo-96.png'; await img.decode(); c.drawImage(img, 44, h - 92, 44, 44) } catch { /* the name alone will do */ }
    c.fillStyle = 'rgba(255,255,255,0.94)'; c.font = '700 33px Sora, Inter, sans-serif'; c.textBaseline = 'middle'; c.fillText('SkyHaze', 102, h - 69)
    return await new Promise((r) => o.toBlob(r, 'image/jpeg', 0.92))
  } finally { wall.destroy() }
}
export const fileName = (r, ext) => `SkyHaze-${wallName(r).replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')}-${r.seed}.${ext}`
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3)
}
/** → 'shared' | 'cancelled' | 'downloaded' (no share sheet for files in this browser). */
export async function share(blob, name, text) {
  const file = new File([blob], name, { type: blob.type })
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancelled' } }
  download(blob, name); return 'downloaded'
}
