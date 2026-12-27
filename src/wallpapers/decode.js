// Admin upload: proves the file really opens in a browser and makes its small poster picture.
import { checkFile, POSTER_MAX, TYPES } from './library.js'

const once = (el, ok, ms = 20000) => new Promise((res, rej) => {
  const done = (fn) => () => { clearTimeout(t); el.removeEventListener(ok, good); el.removeEventListener('error', bad); fn() }
  const good = done(res)
  const bad = done(() => rej(new Error('This browser can’t open that file. It may be damaged or use an unusual format.')))
  const t = setTimeout(bad, ms)
  el.addEventListener(ok, good); el.addEventListener('error', bad)
})

function posterOf(source, w, h) {
  const c = document.createElement('canvas')
  for (let side = 480; side >= 120; side *= 0.8) {
    const k = Math.min(1, side / Math.max(w, h))
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
    const g = c.getContext('2d'); g.fillStyle = '#05070f'; g.fillRect(0, 0, c.width, c.height); g.drawImage(source, 0, 0, c.width, c.height)
    for (const q of [0.82, 0.65, 0.5]) { const url = c.toDataURL('image/jpeg', q); if (url.length <= POSTER_MAX) return url }
  }
  throw new Error('Couldn’t make a preview picture for that file.')
}

/** { poster, w, h, seconds } or throws with a plain reason. */
export async function readWallFile(file) {
  const live = TYPES[file.type] === 'live'
  const early = checkFile({ type: file.type, size: file.size, seconds: 1 })
  if (early) throw new Error(early)
  const url = URL.createObjectURL(file)
  try {
    if (!live) {
      const img = new Image(); const ready = once(img, 'load'); img.src = url; await ready
      const w = img.naturalWidth; const h = img.naturalHeight
      if (!w || !h || w > 10000 || h > 10000) throw new Error('Pictures can be up to 10,000 pixels on a side.')
      return { poster: posterOf(img, w, h), w, h, seconds: 0 }
    }
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'
    const ready = once(v, 'loadeddata'); v.src = url; v.load(); await ready
    if (!Number.isFinite(v.duration)) { // recorded WebM: the length shows only after seeking past the end
      const known = once(v, 'seeked'); v.currentTime = 1e7; await known
    }
    const seconds = Number.isFinite(v.duration) ? Math.round(v.duration * 100) / 100 : 0
    const bad = checkFile({ type: file.type, size: file.size, seconds })
    if (bad) throw new Error(bad)
    const w = v.videoWidth; const h = v.videoHeight
    if (!w || !h || w > 10000 || h > 10000) throw new Error('That video has no picture this browser can show.')
    const seek = once(v, 'seeked'); v.currentTime = Math.min(0.5, seconds / 2); await seek
    return { poster: posterOf(v, w, h), w, h, seconds }
  } finally { URL.revokeObjectURL(url) }
}
