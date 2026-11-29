// Server-side grid cache for the weather map: GET /api/grid?src&vars&model&w&s&e&n&max
//
// Grids are snapped to a fixed global lattice (0.25°…15°), so the same points recur across pans,
// zooms and users. Each point's hourly series is cached for an hour; only missing points are fetched
// from Open-Meteo (which bills per location). A rolling call budget keeps usage inside the free tier:
// when a request would exceed it, the grid is coarsened rather than failing.
// Optional OPEN_METEO_API_KEY switches to the commercial hosts (and a higher default budget).
import zlib from 'node:zlib'

// 20° and 30° are only reached when the budget forces a coarser grid.
const STEPS = [0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10, 15, 20, 30]
const TTL = 60 * 60 * 1000
const CHUNK = 100 // locations per upstream request
const FORECAST_DAYS = 5
const MAX_ENTRIES = 20000

const r3 = (v) => Math.round(v * 1000) / 1000
const norm = (lng) => r3((((((lng + 180) % 360) + 360) % 360) - 180))
const NAME = /^[a-z0-9_]{1,48}$/

class HttpError extends Error {
  constructor(status, message, headers = {}) { super(message); this.status = status; this.headers = headers }
}

export function createGridHandler(env = {}) {
  const key = env.OPEN_METEO_API_KEY || ''
  const host = (sub) => `https://${key ? 'customer-' : ''}${sub}.open-meteo.com/v1/`
  const BASE = {
    forecast: `${host('api')}forecast`,
    marine: `${host('marine-api')}marine`,
    air: `${host('air-quality-api')}air-quality`,
  }
  const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)
  // Free tier: 600/min, 5 000/h, 10 000/day. Stay a little under each.
  const limits = [
    [60e3, num(env.OPEN_METEO_MINUTE_BUDGET, key ? 5000 : 500)],
    [3600e3, num(env.OPEN_METEO_HOURLY_BUDGET, key ? 50000 : 4500)],
    [86400e3, num(env.OPEN_METEO_DAILY_BUDGET, key ? 500000 : 9000)],
  ]
  const maxPoints = num(env.GRID_MAX_POINTS, key ? 2000 : 400)

  const cache = new Map() // pointKey -> { at, t0, nt, nv, values: Float32Array } (insertion order = LRU)
  const inflight = new Map() // pointKey -> Promise<entry>
  const spent = [] // [timestamp, calls]

  const remaining = () => {
    const now = Date.now()
    while (spent.length && now - spent[0][0] > 86400e3) spent.shift()
    return Math.min(...limits.map(([win, cap]) => {
      let used = 0
      for (let i = spent.length - 1; i >= 0 && now - spent[i][0] <= win; i--) used += spent[i][1]
      return cap - used
    }))
  }

  const getEntry = (k) => {
    const e = cache.get(k)
    if (!e) return null
    if (Date.now() - e.at > TTL) { cache.delete(k); return null }
    cache.delete(k); cache.set(k, e) // refresh LRU position
    return e
  }

  function lattice(q, step) {
    const w = Math.floor(q.w / step) * step
    const e = Math.ceil(q.e / step) * step
    const s = Math.max(-90, Math.floor(q.s / step) * step)
    const n = Math.min(90, Math.ceil(q.n / step) * step)
    const nx = Math.round((e - w) / step) + 1
    const ny = Math.round((n - s) / step) + 1
    return { w, e, s, n, nx, ny, step }
  }

  async function fetchChunk(src, vars, model, pts, cost) {
    let url = `${BASE[src]}?latitude=${pts.map((p) => p.lat).join(',')}&longitude=${pts.map((p) => p.lon).join(',')}` +
      `&hourly=${vars.join(',')}&forecast_days=${FORECAST_DAYS}&timeformat=unixtime`
    if (src === 'forecast') url += '&wind_speed_unit=ms'
    if (src === 'forecast' && model && model !== 'best_match') url += `&models=${model}`
    if (key) url += `&apikey=${encodeURIComponent(key)}`
    const charge = [Date.now(), pts.length * cost]
    spent.push(charge)
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null)
    if (!res?.ok) charge[1] = 0 // rejected calls are not billed
    if (!res) throw new HttpError(502, 'Open-Meteo unreachable')
    if (res.status === 429) throw new HttpError(429, 'Open-Meteo rate limit reached', { 'retry-after': '60' })
    if (!res.ok) {
      const reason = await res.json().then((b) => b?.reason).catch(() => null)
      throw new HttpError(502, `Open-Meteo responded ${res.status}${reason ? `: ${reason}` : ''}`)
    }
    const body = await res.json()
    const list = Array.isArray(body) ? body : [body]
    const at = Date.now()
    return pts.map((p, idx) => {
      const h = list[idx]?.hourly || {}
      const nt = h.time?.length || 0
      const values = new Float32Array(nt * vars.length).fill(NaN)
      vars.forEach((v, vi) => {
        const series = h[v]
        if (series) for (let t = 0; t < nt; t++) if (series[t] != null) values[vi * nt + t] = series[t]
      })
      const entry = { at, t0: h.time?.[0] ?? 0, nt, nv: vars.length, values }
      cache.set(p.key, entry)
      return entry
    })
  }

  async function build(q) {
    const cost = Math.max(1, q.vars.length / 10) // Open-Meteo counts >10 variables as fractional extra calls
    const prefix = `${q.src}|${q.model}|${q.vars.join(',')}|`
    const span = (q.e - q.w) * (q.n - q.s)
    let si = STEPS.findIndex((st) => span / (st * st) <= q.max)
    if (si < 0) si = STEPS.length - 1

    // Pick the finest lattice whose uncached points fit the remaining budget.
    let g; let pts; let missing
    for (; si < STEPS.length; si++) {
      g = lattice(q, STEPS[si])
      pts = []
      for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
        const lat = r3(g.s + j * g.step); const lon = norm(g.w + i * g.step)
        pts.push({ lat, lon, key: `${prefix}${lat},${lon}` })
      }
      // Beyond ±85° the map never draws, and the marine API rejects a whole request (400 "No data is
      // available for this location") if even one point sits at a pole. Those points stay empty.
      for (const p of pts) {
        if (Math.abs(p.lat) > 85 && !getEntry(p.key)) cache.set(p.key, { at: Date.now(), t0: 0, nt: 0, nv: q.vars.length, values: new Float32Array(0) })
      }
      missing = pts.filter((p) => !getEntry(p.key) && !inflight.has(p.key))
      // Duplicate locations (e.g. −180 and 180) are fetched once.
      missing = [...new Map(missing.map((p) => [p.key, p])).values()]
      if (pts.length <= q.max * 1.6 && missing.length * cost <= remaining()) break
    }
    if (si === STEPS.length) throw new HttpError(429, 'Map data budget used up for now', { 'retry-after': '120' })

    for (let c = 0; c < missing.length; c += CHUNK) {
      const chunk = missing.slice(c, c + CHUNK)
      const job = fetchChunk(q.src, q.vars, q.model, chunk, cost)
      chunk.forEach((p, idx) => {
        const pr = job.then((entries) => entries[idx])
        pr.catch(() => {}).finally(() => inflight.delete(p.key))
        inflight.set(p.key, pr)
      })
    }
    const entries = await Promise.all(pts.map((p) => getEntry(p.key) || inflight.get(p.key)))
    while (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value)

    // Align every point on the newest series start (points cached before UTC midnight start a day earlier).
    const t0 = Math.max(...entries.map((e) => e.t0))
    const ref = entries.find((e) => e.t0 === t0)
    const nt = ref.nt
    const times = Array.from({ length: nt }, (_, t) => t0 + t * 3600)
    const data = {}
    q.vars.forEach((v, vi) => {
      const out = new Array(nt * pts.length)
      entries.forEach((e, k) => {
        const shift = Math.round((t0 - e.t0) / 3600)
        for (let t = 0; t < nt; t++) {
          const src = t + shift
          const x = src < e.nt ? e.values[vi * e.nt + src] : NaN
          out[t * pts.length + k] = Number.isNaN(x) ? null : Math.round(x * 100) / 100
        }
      })
      data[v] = out
    })
    const { w, e, s, n, nx, ny, step } = g
    return { w, e, s, n, nx, ny, step, times, data }
  }

  function parse(url) {
    const p = url.searchParams
    const src = p.get('src')
    if (!BASE[src]) throw new HttpError(400, 'Unknown src')
    const vars = (p.get('vars') || '').split(',').filter(Boolean)
    if (!vars.length || vars.length > 20 || !vars.every((v) => NAME.test(v))) throw new HttpError(400, 'Bad vars')
    const model = src === 'forecast' ? (p.get('model') || 'best_match') : ''
    if (model && !NAME.test(model)) throw new HttpError(400, 'Bad model')
    const [w, s, e, n] = ['w', 's', 'e', 'n'].map((k) => Number(p.get(k)))
    if (![w, s, e, n].every(Number.isFinite) || e <= w || n <= s || e - w > 360 || w < -360 || e > 540 || s < -90 || n > 90) {
      throw new HttpError(400, 'Bad bbox')
    }
    const max = Math.min(maxPoints, Math.max(16, Number(p.get('max')) || 200))
    return { src, vars, model, w, s, e, n, max }
  }

  // Works as plain Node handler and as Connect middleware (Vite dev/preview).
  return async function gridHandler(req, res, next) {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname !== '/api/grid') { if (next) next(); return false }
    const send = (status, body, headers = {}) => {
      let buf = Buffer.from(JSON.stringify(body))
      const h = { 'content-type': 'application/json', ...headers }
      if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        buf = zlib.gzipSync(buf); h['content-encoding'] = 'gzip'
      }
      res.writeHead(status, h)
      res.end(buf)
    }
    try {
      if (req.method !== 'GET') throw new HttpError(405, 'GET only')
      const grid = await build(parse(url))
      send(200, grid, { 'cache-control': 'private, max-age=300' })
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 502
      send(status, { message: err instanceof HttpError ? err.message : 'Upstream request failed' }, err.headers || {})
    }
    return true
  }
}
