// Thumbnails, drawn one at a time by the same renderers as the wallpaper itself and kept on the device.
import { inspect, recipeKey } from './recipe.js'
import { createWall, drawView } from './wall.js'
import { keepContext } from '../sky/gl.js'
import { idbClear, idbGet, idbKeys, idbSet } from './idb.js'

const W = 270; const H = 585
const VERSION = 1 // bump when a style's look changes
const ready = new Map() // key → { url, check } | null when this device can't draw it
const waiting = new Map() // key → { promise, run }
// One canvas per WebGL style, given back when nothing has been drawn for a while.
const kept = new Map()
let rest = 0
function canvasFor({ style, two, festival }) {
  clearTimeout(rest)
  rest = setTimeout(() => { kept.forEach((c) => { c.ctx?.getExtension('WEBGL_lose_context')?.loseContext(); c.width = c.height = 1 }); kept.clear() }, 25e3)
  if (two || festival || style === 'folk' || style === 'photo') return document.createElement('canvas')
  if (!kept.has(style)) { const c = document.createElement('canvas'); c.ctx = keepContext(c); kept.set(style, c) }
  return kept.get(style)
}
let queue = []
let busy = false

export const thumbNow = (recipe) => ready.get(recipeKey(recipe))

/** → { url, check } or null. `cancel()` drops it again if it hasn't started (scrolled away). */
export function thumb(recipe, first = false) {
  const key = recipeKey(recipe)
  if (ready.has(key)) return { promise: Promise.resolve(ready.get(key)), cancel() {} }
  let job = waiting.get(key)
  if (!job) {
    job = { key, recipe, users: 0 }
    job.promise = new Promise((res) => { job.done = res })
    waiting.set(key, job); queue.push(job); next()
  }
  // Pictures inside an open preview go before the cards hidden behind it.
  if (first && !job.first) { job.first = true; if (queue.includes(job)) { queue = queue.filter((j) => j !== job); const at = queue.findIndex((j) => !j.first); queue.splice(at < 0 ? queue.length : at, 0, job) } }
  job.users++
  let gone = false
  return { promise: job.promise, cancel() { if (gone) return; gone = true; if (--job.users <= 0 && queue.includes(job)) { queue = queue.filter((j) => j !== job); waiting.delete(key); job.done(undefined) } } }
}
const idle = () => new Promise((r) => { (window.requestIdleCallback || ((f) => setTimeout(f, 30)))(r, { timeout: 400 }) })

async function next() {
  if (busy) return
  const job = queue.shift()
  if (!job) return
  busy = true
  let out = null
  try { out = await make(job) } catch (e) { console.warn('thumbnail', e?.message) }
  ready.set(job.key, out); waiting.delete(job.key); job.done(out)
  busy = false
  await idle(); next()
}
async function make({ key, recipe }) {
  const id = `${VERSION}:${key}`
  try { const hit = await idbGet('thumbs', id); if (hit) return { url: URL.createObjectURL(hit.blob), check: hit.check } } catch { /* private mode */ }
  await idle()
  const cv = canvasFor(recipe)
  const wall = await createWall(cv, { recipe, quality: 'medium', exact: true, preserve: true, small: true })
  if (!wall) return null
  try {
    wall.resize(W, H, 1); wall.still()
    const o = document.createElement('canvas'); o.width = W; o.height = H
    drawView(o.getContext('2d'), cv, W, H, recipe.view)
    const { ok, text, notes, score } = inspect(o)
    const check = { ok, text, notes, score }
    const blob = await new Promise((r) => o.toBlob(r, 'image/webp', 0.86))
    if (!blob) return null
    idbSet('thumbs', id, { blob, check }).then(trim).catch(() => {})
    return { url: URL.createObjectURL(blob), check }
  } finally { wall.destroy() }
}
let saved = 0
async function trim() { if (++saved % 40) return; const k = await idbKeys('thumbs'); if (k.length > 320) await idbClear('thumbs') }
