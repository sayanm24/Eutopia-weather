// Music proxy: GET /api/music/{status|library|youtube}
//
//   library  — full, legally streamable tracks for weather moods.
//              Jamendo (Creative Commons) when JAMENDO_CLIENT_ID is set, otherwise Audius (keyless).
//   youtube  — any song (Bollywood, regional, international) via the YouTube Data API; played in the
//              official embedded player on the client. One search costs 100 of the 10 000 free daily
//              units, so results are cached for 24 h and a daily budget stops runaway usage.
//
// Keys never leave the server. Responses are normalised to one track shape for the client.
import zlib from 'node:zlib'

const LIB_TTL = 6 * 3600e3
const YT_TTL = 24 * 3600e3
const MAX_CACHE = 600
const APP = 'EUTOPIA'

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

const decode = (s = '') => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

// ISO 8601 duration ("PT4M33S") → seconds
const isoSeconds = (iso = '') => {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso)
  return m ? (+(m[1] || 0)) * 86400 + (+(m[2] || 0)) * 3600 + (+(m[3] || 0)) * 60 + (+(m[4] || 0)) : null
}

const clean = (s, max = 120) => String(s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max)

export function createMusicHandler(env = {}) {
  const jamendoId = env.JAMENDO_CLIENT_ID || ''
  const ytKey = env.YOUTUBE_API_KEY || ''
  const ytBudget = Number(env.YOUTUBE_DAILY_UNITS) > 0 ? Number(env.YOUTUBE_DAILY_UNITS) : 9000
  const cache = new Map() // key -> { at, ttl, body }
  const inflight = new Map()
  const ytSpent = [] // timestamps of 100-unit searches

  const cached = async (key, ttl, load) => {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < ttl) return hit.body
    if (inflight.has(key)) return inflight.get(key)
    const job = load().then((body) => {
      cache.set(key, { at: Date.now(), body })
      while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value)
      return body
    }).finally(() => inflight.delete(key))
    inflight.set(key, job)
    return job
  }

  const getJson = async (url, what) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': `${APP}/1.0` } }).catch(() => null)
    if (!res) throw new HttpError(502, `${what} unreachable`)
    if (res.status === 403 || res.status === 429) throw new HttpError(429, `${what} quota reached for today`)
    if (!res.ok) throw new HttpError(502, `${what} responded ${res.status}`)
    return res.json()
  }

  // ── Jamendo ──
  async function jamendo({ q, tags, speed, lang, limit }) {
    let url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(jamendoId)}&format=json` +
      `&limit=${limit}&include=musicinfo&audioformat=mp32&imagesize=300&order=popularity_month`
    if (q) url += `&search=${encodeURIComponent(q)}`
    if (tags.length) url += `&fuzzytags=${tags.map(encodeURIComponent).join('+')}`
    if (speed.length) url += `&speed=${speed.join('+')}`
    if (lang) url += `&lang=${lang}`
    const d = await getJson(url, 'Jamendo')
    if (d.headers?.status === 'failed') throw new HttpError(502, `Jamendo: ${d.headers.error_message || 'request failed'}`)
    return (d.results || []).filter((t) => t.audio && t.audiodownload_allowed !== false).map((t) => {
      const mi = t.musicinfo || {}
      return {
        id: `jm:${t.id}`, source: 'jamendo',
        title: t.name, artist: t.artist_name, album: t.album_name || '',
        artwork: t.image || t.album_image || '', artworkSmall: t.image || t.album_image || '',
        streamUrl: t.audio, duration: t.duration || 0,
        tags: [...(mi.tags?.genres || []), ...(mi.tags?.vartags || []), ...(mi.tags?.instruments || [])].map((x) => x.toLowerCase()),
        speed: mi.speed || null, vocal: mi.vocalinstrumental || null, lang: mi.lang || null,
        mood: null, bpm: null,
        pageUrl: t.shareurl || `https://www.jamendo.com/track/${t.id}`, license: t.license_ccurl || null,
      }
    })
  }

  // ── Audius (fallback library, keyless) ──
  // Some uploads there are unlicensed rips of commercial songs; drop the obvious ones.
  const RIP = /\b(320\s?kbps|128\s?kbps|mp3|full song|official (video|audio)|t-series|lyrical)\b/i
  async function audius({ q, tags, limit }) {
    const query = [q, ...tags].filter(Boolean).join(' ').slice(0, 80)
    const d = await getJson(`https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=${APP}&limit=${Math.min(50, limit)}`, 'Audius')
    return (d.data || [])
      .filter((t) => t.is_streamable !== false && !t.is_stream_gated && (t.duration || 0) >= 60 && !RIP.test(t.title || ''))
      .map((t) => ({
        id: `au:${t.id}`, source: 'audius',
        title: t.title, artist: t.user?.name || 'Unknown artist', album: '',
        artwork: t.artwork?.['480x480'] || '', artworkSmall: t.artwork?.['150x150'] || '',
        streamUrl: `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=${APP}`, duration: t.duration || 0,
        tags: [t.genre, ...String(t.tags || '').split(',')].filter(Boolean).map((x) => x.trim().toLowerCase()),
        speed: null, vocal: null, lang: null, mood: t.mood || null, bpm: t.bpm ? Math.round(t.bpm) : null,
        pageUrl: `https://audius.co${t.permalink || ''}`, license: t.license || null,
      }))
  }

  // ── YouTube ──
  const ytRemaining = () => {
    const now = Date.now()
    while (ytSpent.length && now - ytSpent[0] > 24 * 3600e3) ytSpent.shift()
    return ytBudget - ytSpent.length * 100
  }
  // Long compilations aren't songs; keep single tracks.
  const COMPILATION = /\b(jukebox|non[\s-]?stop|\d+\s*(hours?|hrs)|full album|mashup \d{4}|top \d+ songs|back to back)\b|& more\b|\(\s*playlist\s*\)/i
  async function youtube({ q, lang, region }) {
    if (ytRemaining() < 100) throw new HttpError(429, 'YouTube search limit reached for today')
    ytSpent.push(Date.now())
    let url = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true' +
      `&videoSyndicated=true&videoCategoryId=10&maxResults=25&safeSearch=moderate&regionCode=${region}` +
      `&q=${encodeURIComponent(q)}&key=${encodeURIComponent(ytKey)}`
    if (lang) url += `&relevanceLanguage=${lang}`
    const d = await getJson(url, 'YouTube')
    const items = (d.items || []).filter((it) => it.id?.videoId && !COMPILATION.test(decode(it.snippet?.title)))
    // Lengths cost 1 unit for all of them: keep real songs (1.5–9 min), drop Shorts and long compilations.
    const lengths = new Map()
    if (items.length) {
      const v = await getJson('https://www.googleapis.com/youtube/v3/videos?part=contentDetails' +
        `&id=${items.map((it) => it.id.videoId).join(',')}&key=${encodeURIComponent(ytKey)}`, 'YouTube').catch(() => null)
      for (const it of v?.items || []) lengths.set(it.id, isoSeconds(it.contentDetails?.duration))
    }
    return items.filter((it) => {
      const sec = lengths.get(it.id.videoId)
      return sec == null || (sec >= 90 && sec <= 540)
    }).map((it) => {
      const s = it.snippet || {}
      const th = s.thumbnails || {}
      return {
        id: `yt:${it.id.videoId}`, source: 'youtube', videoId: it.id.videoId,
        title: decode(s.title), artist: decode(s.channelTitle || '').replace(/\s*-\s*Topic$/, '').replace(/VEVO$/, ''), album: '',
        artwork: th.high?.url || th.medium?.url || '', artworkSmall: th.medium?.url || th.default?.url || '',
        duration: lengths.get(it.id.videoId) || 0, tags: [], lang: lang || null,
        pageUrl: `https://www.youtube.com/watch?v=${it.id.videoId}`,
      }
    })
  }

  function params(url) {
    const p = url.searchParams
    const list = (k) => (p.get(k) || '').split(',').map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9 _-]{1,30}$/.test(x)).slice(0, 6)
    const lang = (p.get('lang') || '').toLowerCase()
    const region = (p.get('region') || 'IN').toUpperCase()
    return {
      q: clean(p.get('q'), 100),
      tags: list('tags'),
      speed: list('speed').filter((s) => ['verylow', 'low', 'medium', 'high', 'veryhigh'].includes(s)),
      lang: /^[a-z]{2}$/.test(lang) ? lang : '',
      region: /^[A-Z]{2}$/.test(region) ? region : 'IN',
      limit: Math.min(50, Math.max(5, Number(p.get('limit')) || 30)),
    }
  }

  return async function musicHandler(req, res, next) {
    const url = new URL(req.url, 'http://localhost')
    if (!url.pathname.startsWith('/api/music/')) { if (next) next(); return false }
    const send = (status, body, headers = {}) => {
      let buf = Buffer.from(JSON.stringify(body))
      const h = { 'content-type': 'application/json', ...headers }
      if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { buf = zlib.gzipSync(buf); h['content-encoding'] = 'gzip' }
      res.writeHead(status, h)
      res.end(buf)
    }
    try {
      if (req.method !== 'GET') throw new HttpError(405, 'GET only')
      const route = url.pathname.slice('/api/music/'.length)
      if (route === 'status') {
        send(200, { library: jamendoId ? 'jamendo' : 'audius', youtube: Boolean(ytKey), youtubeSearchesLeft: Math.max(0, Math.floor(ytRemaining() / 100)) })
      } else if (route === 'library') {
        const q = params(url)
        if (!q.q && !q.tags.length) throw new HttpError(400, 'q or tags required')
        const key = `lib|${jamendoId ? 'jm' : 'au'}|${q.q}|${q.tags}|${q.speed}|${q.lang}|${q.limit}`
        let tracks = await cached(key, LIB_TTL, () => (jamendoId ? jamendo(q) : audius(q)))
        // Jamendo's speed + tag filters can be too narrow: widen once before giving up.
        if (!tracks.length && jamendoId && (q.speed.length || q.tags.length > 1)) {
          tracks = await cached(`${key}|wide`, LIB_TTL, () => jamendo({ ...q, speed: [], tags: q.tags.slice(0, 1) }))
        }
        // Jamendo empty (narrow tags, or its search index down): Audius keeps the page useful.
        let source = jamendoId ? 'jamendo' : 'audius'
        if (!tracks.length && jamendoId) {
          tracks = await cached(`lib|au|${q.q}|${q.tags}|${q.limit}`, LIB_TTL, () => audius(q)).catch(() => [])
          source = 'audius'
        }
        send(200, { source, tracks }, { 'cache-control': 'private, max-age=600' })
      } else if (route === 'youtube') {
        if (!ytKey) throw new HttpError(503, 'YouTube is not configured on the server')
        const q = params(url)
        if (!q.q) throw new HttpError(400, 'q required')
        const tracks = await cached(`yt|${q.q.toLowerCase()}|${q.lang}|${q.region}`, YT_TTL, () => youtube(q))
        send(200, { source: 'youtube', tracks }, { 'cache-control': 'private, max-age=3600' })
      } else {
        throw new HttpError(404, 'Unknown music route')
      }
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 502
      send(status, { message: err instanceof HttpError ? err.message : 'Music service failed' })
    }
    return true
  }
}
