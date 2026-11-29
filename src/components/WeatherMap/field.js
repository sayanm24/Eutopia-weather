// Turning a coarse grid of real values into map graphics: bilinear sampling, a colour image in
// Web Mercator (what MapLibre expects for image sources) and isolines via marching squares.
import { colorAt } from './mapLayers.js'

const MAX_LAT = 85.0511
const toMerc = (lat) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) * Math.PI) / 360))
const fromMerc = (y) => (Math.atan(Math.sinh(y)) * 180) / Math.PI

/** Index of the forecast hour nearest to `unix` (or -1). */
export function timeIndex(grid, unix) {
  if (!grid?.times?.length) return -1
  let best = 0
  for (let i = 1; i < grid.times.length; i++) if (Math.abs(grid.times[i] - unix) < Math.abs(grid.times[best] - unix)) best = i
  return Math.abs(grid.times[best] - unix) <= 5400 ? best : -1
}

/** Bilinear value at fractional grid coords; NaN corners are skipped (coasts, model gaps). */
function sampleAt(arr, off, nx, ny, fx, fy) {
  if (fx < 0 || fy < 0 || fx > nx - 1 || fy > ny - 1) return NaN
  const i0 = Math.min(nx - 2, Math.floor(fx)); const j0 = Math.min(ny - 2, Math.floor(fy))
  const tx = fx - i0; const ty = fy - j0
  const a = arr[off + j0 * nx + i0]; const b = arr[off + j0 * nx + i0 + 1]
  const c = arr[off + (j0 + 1) * nx + i0]; const d = arr[off + (j0 + 1) * nx + i0 + 1]
  const w = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty]
  const v = [a, b, c, d]
  let sum = 0; let wsum = 0
  for (let k = 0; k < 4; k++) if (!Number.isNaN(v[k])) { sum += v[k] * w[k]; wsum += w[k] }
  return wsum > 0.25 ? sum / wsum : NaN
}

/**
 * Index of the nearest grid node (within 2 cells) that has a value. Used for coastal water, where the
 * surrounding grid points may all lie on land and carry no marine data.
 */
function nearestValid(arr, off, nx, ny, fx, fy) {
  const ci = Math.round(fx); const cj = Math.round(fy)
  let best = -1; let bestD = Infinity
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const i = ci + di; const j = cj + dj
    if (i < 0 || j < 0 || i >= nx || j >= ny) continue
    const k = j * nx + i
    if (Number.isNaN(arr[off + k])) continue
    const d = (i - fx) ** 2 + (j - fy) ** 2
    if (d < bestD) { bestD = d; best = k }
  }
  return best
}

const gridCoords = (grid, lng, lat) => {
  let x = lng
  while (x < grid.w) x += 360
  while (x > grid.w + 360) x -= 360
  return [((x - grid.w) / (grid.e - grid.w)) * (grid.nx - 1), ((lat - grid.s) / (grid.n - grid.s)) * (grid.ny - 1)]
}

/** Vector from the nearest valid node — the coastal fallback for ocean particles. */
export function nearestVector(grid, speedVar, dirVar, t, lng, lat) {
  const [fx, fy] = gridCoords(grid, lng, lat)
  if (fx < -0.5 || fy < -0.5 || fx > grid.nx - 0.5 || fy > grid.ny - 0.5) return null
  const off = t * grid.nx * grid.ny
  const k = nearestValid(grid.data[speedVar], off, grid.nx, grid.ny, fx, fy)
  if (k < 0) return null
  const s = grid.data[speedVar][off + k]; const d = grid.data[dirVar][off + k]
  if (Number.isNaN(d)) return null
  const r = (d * Math.PI) / 180
  return { u: -Math.sin(r) * s, v: -Math.cos(r) * s, speed: s }
}

/** Value of `varName` at a lng/lat for time index t. */
export function sample(grid, varName, t, lng, lat) {
  const arr = grid?.data?.[varName]
  if (!arr || t < 0) return NaN
  let x = lng
  while (x < grid.w) x += 360
  while (x > grid.w + 360) x -= 360
  const fx = ((x - grid.w) / (grid.e - grid.w)) * (grid.nx - 1)
  const fy = ((lat - grid.s) / (grid.n - grid.s)) * (grid.ny - 1)
  return sampleAt(arr, t * grid.nx * grid.ny, grid.nx, grid.ny, fx, fy)
}

/** Wind-like vector (u east, v north) from speed + meteorological "from" direction. */
export function vectorAt(grid, speedVar, dirVar, t, lng, lat) {
  const s = sample(grid, speedVar, t, lng, lat)
  if (Number.isNaN(s)) return null
  // Interpolate direction as a vector, not as an angle (avoids 350°→10° averaging to 180°).
  const arr = grid.data[dirVar]
  const off = t * grid.nx * grid.ny
  let x = lng
  while (x < grid.w) x += 360
  while (x > grid.w + 360) x -= 360
  const fx = ((x - grid.w) / (grid.e - grid.w)) * (grid.nx - 1)
  const fy = ((lat - grid.s) / (grid.n - grid.s)) * (grid.ny - 1)
  if (fx < 0 || fy < 0 || fx > grid.nx - 1 || fy > grid.ny - 1) return null
  const i0 = Math.min(grid.nx - 2, Math.floor(fx)); const j0 = Math.min(grid.ny - 2, Math.floor(fy))
  const tx = fx - i0; const ty = fy - j0
  let ux = 0; let uy = 0; let ws = 0
  const corners = [[i0, j0, (1 - tx) * (1 - ty)], [i0 + 1, j0, tx * (1 - ty)], [i0, j0 + 1, (1 - tx) * ty], [i0 + 1, j0 + 1, tx * ty]]
  for (const [i, j, w] of corners) {
    const d = arr[off + j * grid.nx + i]
    if (Number.isNaN(d)) continue
    const r = (d * Math.PI) / 180
    ux += Math.sin(r) * w; uy += Math.cos(r) * w; ws += w
  }
  if (ws < 0.25) return null
  const len = Math.hypot(ux, uy) || 1
  // "from" direction → flow vector points the opposite way
  return { u: (-ux / len) * s, v: (-uy / len) * s, speed: s }
}

let canvas = null
/**
 * Colour image of one variable at time t, in Web Mercator rows so MapLibre places it exactly.
 * Returns { url, coordinates } for an image source.
 */
export function renderField(grid, varName, t, palette, maxWidth = 1024, { mask = null } = {}) {
  const arr = grid.data[varName]
  const n = Math.min(MAX_LAT, grid.n); const s = Math.max(-MAX_LAT, grid.s)
  const spanX = grid.e - grid.w
  const W = Math.max(64, Math.min(maxWidth, Math.round(spanX * 6)))
  const mercTop = toMerc(n); const mercBot = toMerc(s)
  const H = Math.max(64, Math.min(maxWidth, Math.round((W * (mercTop - mercBot)) / ((spanX * Math.PI) / 180))))
  canvas = canvas || document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(W, H)
  const px = img.data
  const off = t * grid.nx * grid.ny
  const fxs = new Float32Array(W)
  const lngs = new Float32Array(W)
  for (let x = 0; x < W; x++) { fxs[x] = ((x + 0.5) / W) * (grid.nx - 1); lngs[x] = grid.w + (spanX * (x + 0.5)) / W }
  const rgba = [0, 0, 0, 0]
  for (let y = 0; y < H; y++) {
    const lat = fromMerc(mercTop + ((mercBot - mercTop) * (y + 0.5)) / H)
    const fy = ((lat - grid.s) / (grid.n - grid.s)) * (grid.ny - 1)
    for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4
      // Ocean-only layers: land is drawn flat grey (as on Windy) instead of smeared coastal values.
      if (mask && mask.isLand(lngs[x], lat)) { px[k] = 96; px[k + 1] = 100; px[k + 2] = 108; px[k + 3] = 245; continue }
      let v = sampleAt(arr, off, grid.nx, grid.ny, fxs[x], fy)
      if (mask && Number.isNaN(v)) {
        const n = nearestValid(arr, off, grid.nx, grid.ny, fxs[x], fy)
        if (n >= 0) v = arr[off + n]
      }
      colorAt(palette, v, rgba)
      px[k] = rgba[0]; px[k + 1] = rgba[1]; px[k + 2] = rgba[2]; px[k + 3] = rgba[3]
    }
  }
  ctx.putImageData(img, 0, 0)
  return {
    url: canvas.toDataURL('image/png'),
    coordinates: [[grid.w, n], [grid.e, n], [grid.e, s], [grid.w, s]],
  }
}

/**
 * Isolines (e.g. isobars) every `step` units as GeoJSON. The grid is upsampled 4× first so the
 * lines follow the bilinear surface smoothly instead of the coarse cell edges.
 */
export function isolines(grid, varName, t, step) {
  const UP = 4
  const nx = (grid.nx - 1) * UP + 1; const ny = (grid.ny - 1) * UP + 1
  const arr = grid.data[varName]; const off = t * grid.nx * grid.ny
  const f = new Float32Array(nx * ny)
  let min = Infinity; let max = -Infinity
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = sampleAt(arr, off, grid.nx, grid.ny, i / UP, j / UP)
    f[j * nx + i] = v
    if (!Number.isNaN(v)) { min = Math.min(min, v); max = Math.max(max, v) }
  }
  if (!Number.isFinite(min)) return { type: 'FeatureCollection', features: [] }
  const lng = (i) => grid.w + ((grid.e - grid.w) * i) / (nx - 1)
  const lat = (j) => grid.s + ((grid.n - grid.s) * j) / (ny - 1)
  const features = []
  for (let level = Math.ceil(min / step) * step; level <= max; level += step) {
    const segs = []
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = f[j * nx + i]; const b = f[j * nx + i + 1]; const c = f[(j + 1) * nx + i + 1]; const d = f[(j + 1) * nx + i]
      if ([a, b, c, d].some(Number.isNaN)) continue
      const pts = []
      const edge = (v0, v1, x0, y0, x1, y1) => {
        if ((v0 < level) !== (v1 < level)) { const k = (level - v0) / (v1 - v0); pts.push([lng(x0 + (x1 - x0) * k), lat(y0 + (y1 - y0) * k)]) }
      }
      edge(a, b, i, j, i + 1, j); edge(b, c, i + 1, j, i + 1, j + 1); edge(c, d, i + 1, j + 1, i, j + 1); edge(d, a, i, j + 1, i, j)
      if (pts.length === 2) segs.push(pts)
      else if (pts.length === 4) { segs.push([pts[0], pts[1]]); segs.push([pts[2], pts[3]]) }
    }
    for (const line of joinSegments(segs)) {
      if (line.length > 3) features.push({ type: 'Feature', properties: { value: level }, geometry: { type: 'LineString', coordinates: line } })
    }
  }
  return { type: 'FeatureCollection', features }
}

function joinSegments(segs) {
  const key = (p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`
  const byEnd = new Map()
  segs.forEach((s, i) => { for (const p of s) { const k = key(p); if (!byEnd.has(k)) byEnd.set(k, []); byEnd.get(k).push(i) } })
  const used = new Uint8Array(segs.length)
  const lines = []
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue
    used[i] = 1
    const line = [...segs[i]]
    for (const forward of [true, false]) {
      for (;;) {
        const end = forward ? line[line.length - 1] : line[0]
        const next = (byEnd.get(key(end)) || []).find((k) => !used[k])
        if (next == null) break
        used[next] = 1
        const [p, q] = segs[next]
        const other = key(p) === key(end) ? q : p
        if (forward) line.push(other); else line.unshift(other)
      }
    }
    lines.push(line)
  }
  return lines
}

/** CSS gradient + tick values for a palette legend. */
export function legend(palette) {
  const lo = palette[0][0]; const hi = palette[palette.length - 1][0]
  const stops = palette.map(([v, c]) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(c[3], 0.15)}) ${(((v - lo) / (hi - lo)) * 100).toFixed(1)}%`)
  return { gradient: `linear-gradient(90deg, ${stops.join(', ')})`, ticks: palette.map(([v]) => ({ v, pos: ((v - lo) / (hi - lo)) * 100 })) }
}
