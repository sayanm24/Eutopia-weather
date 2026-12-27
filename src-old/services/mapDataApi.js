// Data for the weather map. Gridded fields come from Open-Meteo's multi-location endpoints
// (forecast, marine, air quality); live imagery from RainViewer. No keys, no synthetic values.
import { ApiError, getJson } from './http.js'
import { apiUrl } from '../native.js'

const BASE = {
  forecast: 'https://api.open-meteo.com/v1/forecast',
  marine: 'https://marine-api.open-meteo.com/v1/marine',
  air: 'https://air-quality-api.open-meteo.com/v1/air-quality',
}
const FORECAST_DAYS = 5
const norm = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180
const r3 = (v) => Math.round(v * 1000) / 1000

/** Evenly spaced grid over a bbox (east may exceed 180 when the view crosses the antimeridian). */
export function gridSpec(bbox, nx, ny) {
  const lngs = Array.from({ length: nx }, (_, i) => bbox.w + ((bbox.e - bbox.w) * i) / (nx - 1))
  const lats = Array.from({ length: ny }, (_, j) => bbox.s + ((bbox.n - bbox.s) * j) / (ny - 1))
  return { ...bbox, nx, ny, lngs, lats }
}

const cache = new Map()
const CACHE_TTL = 30 * 60 * 1000

/**
 * Hourly values of `vars` on an nx × ny grid. Returns { ...bbox, nx, ny, times, data: { var: Float32Array } }
 * where data[var][t * nx * ny + j * nx + i] is the value at time t, row j (south→north), column i (west→east).
 */
export async function fetchGrid({ src, vars, model, bbox, nx, ny, max, signal }) {
  const key = [src, vars.join(','), model, bbox.w.toFixed(2), bbox.s.toFixed(2), bbox.e.toFixed(2), bbox.n.toFixed(2), nx, ny, max].join('|')
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.promise
  // Cache the promise, so concurrent identical requests (layer + particle overlay) share one call.
  const promise = (serverGrid ? loadCached({ src, vars, model, bbox, max }) : Promise.reject(new Error('direct')))
    .catch((err) => {
      // Static hosting has no /api/grid: fall back to calling Open-Meteo directly with the coarse grid.
      if (err.message !== 'direct' && !FALLBACK_KINDS.has(err.kind)) throw err
      serverGrid = false
      return load({ src, vars, model, bbox, nx, ny, signal })
    })
  if (cache.size > 40) cache.delete(cache.keys().next().value)
  cache.set(key, { at: Date.now(), promise })
  promise.catch(() => cache.delete(key))
  return promise
}

let serverGrid = true
const FALLBACK_KINDS = new Set(['not-found', 'bad-response'])

/** Lattice-aligned grid from the server cache (server/gridCache.js); it may coarsen to stay in budget. */
async function loadCached({ src, vars, model, bbox, max }) {
  const q = new URLSearchParams({ src, vars: vars.join(','), w: bbox.w, s: bbox.s, e: bbox.e, n: bbox.n, max: max || 300 })
  if (model) q.set('model', model)
  const res = await getJson(apiUrl(`/api/grid?${q}`), { timeout: 45000 })
  if (!res || !Array.isArray(res.times) || !res.data) throw new ApiError('bad-response', 'Unexpected grid response')
  const g = gridSpec(res, res.nx, res.ny)
  const data = {}
  for (const v of vars) {
    const vals = res.data[v] || []
    const arr = new Float32Array(res.times.length * res.nx * res.ny).fill(NaN)
    for (let i = 0; i < vals.length; i++) if (vals[i] != null) arr[i] = vals[i]
    data[v] = arr
  }
  return { ...g, step: res.step, times: res.times, data, vars, src, model }
}

async function load({ src, vars, model, bbox, nx, ny }) {

  const g = gridSpec(bbox, nx, ny)
  const lat = []; const lon = []
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { lat.push(r3(g.lats[j])); lon.push(r3(norm(g.lngs[i]))) }
  let url = `${BASE[src]}?latitude=${lat.join(',')}&longitude=${lon.join(',')}&hourly=${vars.join(',')}` +
    `&forecast_days=${FORECAST_DAYS}&timeformat=unixtime`
  if (src === 'forecast') url += '&wind_speed_unit=ms'
  if (src === 'forecast' && model && model !== 'best_match') url += `&models=${model}`

  // Not tied to one caller's AbortSignal: the shared request may serve several components.
  const res = await getJson(url, { timeout: 25000 })
  const list = Array.isArray(res) ? res : [res]
  const times = list[0]?.hourly?.time || []
  const nt = times.length
  const data = {}
  for (const v of vars) {
    const arr = new Float32Array(nt * nx * ny).fill(NaN)
    list.forEach((loc, k) => {
      const series = loc.hourly?.[v]
      if (!series) return
      for (let t = 0; t < nt; t++) { const x = series[t]; if (x != null) arr[t * nx * ny + k] = x }
    })
    data[v] = arr
  }
  return { ...g, times, data, vars, src, model }
}

const POINT_VARS = 'temperature_2m,apparent_temperature,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,pressure_msl,relative_humidity_2m,weather_code'
const COMPARE_MODELS = ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless']

/** Point forecast (local time) plus the same variables from three global models for comparison. */
export async function fetchPoint(lat, lon, model, { signal } = {}) {
  const q = `latitude=${r3(lat)}&longitude=${r3(norm(lon))}&timezone=auto&timeformat=unixtime&wind_speed_unit=ms&forecast_days=${FORECAST_DAYS}`
  const [main, compare] = await Promise.allSettled([
    getJson(`${BASE.forecast}?${q}&hourly=${POINT_VARS}${model && model !== 'best_match' ? `&models=${model}` : ''}`, { signal }),
    getJson(`${BASE.forecast}?${q}&hourly=temperature_2m,precipitation,wind_speed_10m&models=${COMPARE_MODELS.join(',')}`, { signal }),
  ])
  if (main.status !== 'fulfilled') throw main.reason
  return {
    main: main.value,
    compare: compare.status === 'fulfilled' ? compare.value : null,
    models: COMPARE_MODELS,
  }
}

/** RainViewer radar (past ~2 h + nowcast) and infrared satellite frames as tile URL templates. */
export async function fetchImagery() {
  const d = await getJson('https://api.rainviewer.com/public/weather-maps.json')
  const host = d.host
  const radar = [
    ...(d.radar?.past || []).map((f) => ({ time: f.time, kind: 'past', url: `${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png` })),
    ...(d.radar?.nowcast || []).map((f) => ({ time: f.time, kind: 'nowcast', url: `${host}${f.path}/256/{z}/{x}/{y}/2/1_1.png` })),
  ]
  const satellite = (d.satellite?.infrared || []).map((f) => ({ time: f.time, kind: 'past', url: `${host}${f.path}/256/{z}/{x}/{y}/0/0_0.png` }))
  return { radar, satellite }
}
