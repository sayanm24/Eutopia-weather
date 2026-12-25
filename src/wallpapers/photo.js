// Create projects: photos (shrunk, metadata removed), painted maps and effect settings, all kept on the device.
import { idbDel, idbGet, idbKeys, idbSet } from './idb.js'

export const MAP = 192 // painted maps are 192 × 192 over the whole photo
export const LIMITS = { lite: { photos: 1, edge: 1280 }, medium: { photos: 5, edge: 1800 }, high: { photos: 5, edge: 2400 }, ultra: { photos: 5, edge: 3200 } }
export const FX = { depth: 0.5, camera: 'zoom', weather: 'none', light: 'none', intensity: 0.6, speed: 0.5, loop: 8, palette: 'natural', amount: 0.6 }
export const CAMERAS = [['none', 'Still'], ['zoom', 'Slow zoom'], ['pan', 'Pan'], ['drift', 'Drift']]
export const SKIES = [['none', 'None'], ['rain', 'Rain'], ['snow', 'Snow'], ['fog', 'Fog'], ['lightning', 'Lightning'], ['leaves', 'Leaves']]
export const LIGHTS = [['none', 'None'], ['glow', 'Glow'], ['rays', 'Sun rays'], ['neon', 'Neon flicker'], ['stars', 'Stars']]
export const PRESETS = [
  { id: 'breathe', name: 'Gentle depth', fx: { depth: 0.6, camera: 'drift', weather: 'none', light: 'none', palette: 'natural', intensity: 0.55, speed: 0.4 } },
  { id: 'golden', name: 'Golden light', fx: { depth: 0.4, camera: 'zoom', weather: 'none', light: 'rays', palette: 'warm', intensity: 0.65, speed: 0.4 } },
  { id: 'monsoon', name: 'Monsoon', fx: { depth: 0.45, camera: 'drift', weather: 'rain', light: 'none', palette: 'cool', intensity: 0.7, speed: 0.6 } },
  { id: 'snowfall', name: 'First snow', fx: { depth: 0.5, camera: 'zoom', weather: 'snow', light: 'glow', palette: 'cool', intensity: 0.6, speed: 0.35 } },
  { id: 'neon', name: 'Neon night', fx: { depth: 0.45, camera: 'pan', weather: 'none', light: 'neon', palette: 'vibrant', intensity: 0.7, speed: 0.5 } },
  { id: 'misty', name: 'Misty morning', fx: { depth: 0.5, camera: 'drift', weather: 'fog', light: 'none', palette: 'pastel', intensity: 0.6, speed: 0.4 } },
  { id: 'starry', name: 'Starry', fx: { depth: 0.35, camera: 'zoom', weather: 'none', light: 'stars', palette: 'dark', intensity: 0.7, speed: 0.4 } },
  { id: 'autumn', name: 'Falling leaves', fx: { depth: 0.45, camera: 'drift', weather: 'leaves', light: 'glow', palette: 'warm', intensity: 0.6, speed: 0.45 } },
]

/** Without any painting: things lower in the picture are nearer, and the middle stands out a little. */
export function defaultDepth() {
  const d = new Uint8Array(MAP * MAP)
  for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) {
    const v = y / MAP; const u = x / MAP - 0.5
    const mid = Math.exp(-(u * u) / 0.06 - ((v - 0.62) ** 2) / 0.09)
    d[y * MAP + x] = Math.round(255 * Math.min(1, 0.08 + 0.6 * v * v + 0.36 * mid))
  }
  return d
}
/** RGBA: direction in red and green (128 = none), strength in blue. */
export const emptyFlow = () => { const f = new Uint8Array(MAP * MAP * 4); for (let i = 0; i < f.length; i += 4) { f[i] = 128; f[i + 1] = 128; f[i + 3] = 255 } return f }

/** Paints one dab into a copy-on-write map. kind: 'flow' | 'near' | 'far' | 'erase'. x, y, r in photo units 0..1; ar = width / height. */
export function dab(map, kind, x, y, r, ar, dir = [0, 0], k = 0.5) {
  const rx = r / Math.max(ar, 0.01); const ry = r
  for (let j = Math.max(0, Math.floor((y - ry) * MAP)); j <= Math.min(MAP - 1, (y + ry) * MAP); j++) for (let i = Math.max(0, Math.floor((x - rx) * MAP)); i <= Math.min(MAP - 1, (x + rx) * MAP); i++) {
    const d = Math.hypot((i / MAP - x) / rx, (j / MAP - y) / ry)
    if (d >= 1) continue
    const a = k * (1 - d * d) ** 2
    const n = j * MAP + i
    if (kind === 'near' || kind === 'far') map[n] += ((kind === 'near' ? 255 : 0) - map[n]) * a
    else if (kind === 'erase') map[n * 4 + 2] *= 1 - a
    else { map[n * 4] += (128 + dir[0] * 127 - map[n * 4]) * a; map[n * 4 + 1] += (128 + dir[1] * 127 - map[n * 4 + 1]) * a; map[n * 4 + 2] += (255 - map[n * 4 + 2]) * a }
  }
}

/** Reads a photo, turns it the right way up, shrinks it and stores it again: that also removes its place and camera data. */
export async function readPhoto(file, level) {
  const edge = LIMITS[level].edge
  let bmp = null
  try {
    // Lite phones let the decoder shrink the photo, so the full picture never fills the memory.
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image', ...(level === 'lite' ? { resizeWidth: edge, resizeQuality: 'medium' } : {}) })
  } catch {
    try { bmp = await createImageBitmap(file) } catch { throw new Error(/hei[cf]/i.test(file.type + file.name) ? 'This browser can’t open HEIC photos. Choose a JPG or PNG, or take a screenshot of the photo.' : 'This photo couldn’t be opened. Try a JPG or PNG.') }
  }
  const k = Math.min(1, edge / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
  const blob = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.92) })
  if (!blob) throw new Error('There isn’t enough free memory for this photo. Close other tabs and try again.')
  return { blob, w: c.width, h: c.height, depth: defaultDepth(), flow: emptyFlow() }
}

const mem = new Map() // open projects, so the preview sees the latest edit at once
export async function saveProject(p) { mem.set(p.id, p); await idbSet('projects', p.id, p) }
export const holdProject = (p) => mem.set(p.id, p)
export async function loadProject(id) { return mem.get(id) || await idbGet('projects', id) || null }
export async function listProjects() { try { const ids = await idbKeys('projects'); return (await Promise.all(ids.map((k) => idbGet('projects', k)))).filter(Boolean).sort((a, b) => b.at - a.at) } catch { return [] } }
export async function deleteProject(id) { mem.delete(id); await idbDel('projects', id) }
export async function copyProject(p) { const q = { ...p, id: `p${Date.now().toString(36)}`, at: Date.now() }; await saveProject(q); return q }
