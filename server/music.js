// Music proxy: GET /api/music/{status|youtube}
//
//   status   — which services are set up: YouTube (server key) and Spotify (public Client ID for the
//              listener's own PKCE login; Spotify calls are made from the browser with their token).
//   youtube  — any song via the YouTube Data API; played in the official embedded player on the client.
//              One search costs 100 of the 10 000 free daily units, so results are cached for 24 h and a
//              daily budget stops runaway usage.
//
// The YouTube key never leaves the server. Responses are normalised to one track shape for the client.
import { parsePlaylist, playlistTracks } from '../src/utils/ytList.js'
import zlib from 'node:zlib'
import { artistTags, findBeat, findTempo } from './beat.js'
import { beatStore } from './beatStore.js'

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
  const spotifyId = /^[0-9a-f]{32}$/i.test(env.SPOTIFY_CLIENT_ID || '') ? env.SPOTIFY_CLIENT_ID : ''
  const ytKey = env.YOUTUBE_API_KEY || ''
  // "Connect Google" for a listener's own playlists. Off until Google has approved it and this id is set.
  const googleId = /^[\w-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_YOUTUBE_CLIENT_ID || '') ? env.GOOGLE_YOUTUBE_CLIENT_ID : ''
  const ytBudget = Number(env.YOUTUBE_DAILY_UNITS) > 0 ? Number(env.YOUTUBE_DAILY_UNITS) : 9000
  const store = beatStore(env)
  const cache = new Map() // key -> { at, ttl, body }
  const inflight = new Map()
  const ytSpent = [] // timestamps of 100-unit searches

  const cached = async (key, ttl, load) => {
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < ttl) return hit.body
    if (inflight.has(key)) return inflight.get(key)
    const job = load().then((body) => {
      // An empty answer is kept only 10 min (not the full day), so one bad search doesn't stick.
      const list = Array.isArray(body) ? body : body?.tracks
      const empty = Array.isArray(list) && !list.length
      cache.set(key, { at: empty ? Date.now() - Math.max(0, ttl - 10 * 60e3) : Date.now(), body })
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
      `&videoSyndicated=true&videoCategoryId=10&maxResults=50&safeSearch=moderate&regionCode=${region}` +
      `&q=${encodeURIComponent(q)}&key=${encodeURIComponent(ytKey)}`
    if (lang) url += `&relevanceLanguage=${lang}`
    const d = await getJson(url, 'YouTube')
    // Mashup searches keep long mashups (up to 20 min, bug #28); a search costs the same for 50 results as 25.
    const mashup = /\bmashup\b/i.test(q)
    const maxSec = mashup ? 1200 : 540
    const skip = mashup ? /\b(jukebox|non[\s-]?stop|\d+\s*(hours?|hrs))\b/i : COMPILATION
    const items = (d.items || []).filter((it) => it.id?.videoId && !skip.test(decode(it.snippet?.title)))
    // Lengths cost 1 unit for all of them: keep real songs (1.5–9 min), drop Shorts and long compilations.
    // The same call (still 1 unit) also says which videos won't play in an embedded player here (bug #60):
    // not embeddable, not public, blocked in this region, or age-restricted. Those are dropped.
    const lengths = new Map()
    const blocked = new Set()
    if (items.length) {
      const v = await getJson('https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status' +
        `&id=${items.map((it) => it.id.videoId).join(',')}&key=${encodeURIComponent(ytKey)}`, 'YouTube').catch(() => null)
      for (const it of v?.items || []) {
        lengths.set(it.id, isoSeconds(it.contentDetails?.duration))
        const st = it.status || {}
        const rr = it.contentDetails?.regionRestriction || {}
        if (st.embeddable === false || (st.privacyStatus && st.privacyStatus !== 'public')
          || rr.blocked?.includes(region) || (rr.allowed && !rr.allowed.includes(region))
          || it.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') blocked.add(it.id)
      }
    }
    return items.filter((it) => {
      if (blocked.has(it.id.videoId)) return false
      const sec = lengths.get(it.id.videoId)
      return sec == null || (sec >= 90 && sec <= maxSec)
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

  // ── A public or unlisted playlist by its id: 1 unit per 50 songs + 1 for its name + 1 per 50 for what can play ──
  async function playlist(id, region) {
    const api = 'https://www.googleapis.com/youtube/v3/'
    const key = `&key=${encodeURIComponent(ytKey)}`
    const read = async (path) => {
      const res = await fetch(`${api}${path}${key}`, { signal: AbortSignal.timeout(12000), headers: { 'user-agent': `${APP}/1.0` } }).catch(() => null)
      if (!res) throw new HttpError(502, 'YouTube unreachable')
      if (res.status === 404) throw new HttpError(404, 'YouTube can’t find this playlist. It may be private, deleted, or a mix made for one person. Set it to Unlisted or Public and try again.')
      if (res.status === 403) {
        const reason = (await res.json().catch(() => null))?.error?.errors?.[0]?.reason || ''
        if (/quota|rateLimit/i.test(reason)) throw new HttpError(429, 'YouTube quota reached for today')
        throw new HttpError(403, 'This playlist is private. Set it to Unlisted or Public in YouTube and try again.')
      }
      if (res.status === 429) throw new HttpError(429, 'YouTube quota reached for today')
      if (!res.ok) throw new HttpError(502, `YouTube responded ${res.status}`)
      return res.json()
    }
    const meta = (await read(`playlists?part=snippet,contentDetails&id=${id}`)).items?.[0]
    if (!meta) throw new HttpError(404, 'YouTube can’t find this playlist. It may be private, deleted, or a mix made for one person. Set it to Unlisted or Public and try again.')
    const items = []
    let page = ''
    for (let i = 0; i < 6; i++) { // up to 300 songs
      const d = await read(`playlistItems?part=snippet,contentDetails,status&maxResults=50&playlistId=${id}${page ? `&pageToken=${page}` : ''}`)
      items.push(...(d.items || []))
      page = d.nextPageToken || ''
      if (!page) break
    }
    const ids = [...new Set(items.map((it) => it.contentDetails?.videoId).filter((v) => /^[\w-]{6,20}$/.test(v || '')))]
    const parts = []
    for (let i = 0; i < ids.length; i += 50) parts.push(read(`videos?part=snippet,contentDetails,status&id=${ids.slice(i, i + 50).join(',')}`))
    const videos = (await Promise.all(parts)).flatMap((d) => d.items || [])
    const th = meta.snippet?.thumbnails || {}
    return {
      playlist: { id, title: decode(meta.snippet?.title || 'Playlist'), owner: decode(meta.snippet?.channelTitle || ''), image: th.medium?.url || th.high?.url || '', count: meta.contentDetails?.itemCount ?? items.length },
      ...playlistTracks(items, videos, region, decode), more: Boolean(page),
    }
  }

  function params(url) {
    const p = url.searchParams
    const lang = (p.get('lang') || '').toLowerCase()
    const region = (p.get('region') || 'IN').toUpperCase()
    return {
      q: clean(p.get('q'), 100),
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
        send(200, { spotify: spotifyId || null, youtube: Boolean(ytKey), googleYouTube: googleId || null, youtubeSearchesLeft: Math.max(0, Math.floor(ytRemaining() / 100)) })
      } else if (route === 'youtube') {
        if (!ytKey) throw new HttpError(503, 'YouTube is not configured on the server')
        const q = params(url)
        if (!q.q) throw new HttpError(400, 'q required')
        const tracks = await cached(`yt|${q.q.toLowerCase()}|${q.lang}|${q.region}`, YT_TTL, () => youtube(q))
        // Shared CDN cache (Vercel): the same search from any listener is answered by the CDN for 24 h, then
        // served once more while it refreshes, so each search reaches YouTube about once a day. Answers hold
        // only public song lists (no user data). Empty answers 10 min only; errors are never cached (sent
        // without this header). Vary: the body may be gzipped by us. Redeploy / purge on Vercel to clear.
        // CORS '*': one cached copy serves the website and the Android app (https://localhost) alike; a copy
        // cached with the app's origin (or none) would otherwise break the other. The body is a public song list.
        const cdn = tracks.length
          ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400'
          : 'public, max-age=60, s-maxage=600'
        send(200, { source: 'youtube', tracks }, { 'cache-control': cdn, vary: 'Accept-Encoding', 'access-control-allow-origin': '*' })
      } else if (route === 'youtube-playlist') {
        if (!ytKey) throw new HttpError(503, 'YouTube is not configured on the server')
        const { id, error } = parsePlaylist(url.searchParams.get('list'))
        if (!id) throw new HttpError(400, error)
        const { region } = params(url)
        const body = await cached(`ytpl|${id}|${region}`, 3600e3, () => playlist(id, region))
        // Unlisted playlists stay out of the shared CDN copy's reach for long: one hour, then it is read again.
        send(200, { source: 'youtube', ...body }, { 'cache-control': 'public, max-age=600, s-maxage=3600', vary: 'Accept-Encoding', 'access-control-allow-origin': '*' })
      } else if (route === 'feel') {
        // Words that say what a song feels like: its video's own tags and genre (1 quota unit) and its artist's genres.
        const video = /^[\w-]{11}$/.test(url.searchParams.get('video') || '') ? url.searchParams.get('video') : ''
        const artist = clean(url.searchParams.get('artist'), 80)
        const tags = await cached(`feel|${video}|${artist.toLowerCase()}`, 24 * 3600e3, async () => {
          const [v, a] = await Promise.allSettled([
            video && ytKey ? getJson(`https://www.googleapis.com/youtube/v3/videos?part=snippet,topicDetails&id=${video}&key=${encodeURIComponent(ytKey)}`, 'YouTube') : null,
            artistTags(artist),
          ])
          const it = v.value?.items?.[0]
          return [...(it?.topicDetails?.topicCategories || []).map((t) => decodeURIComponent(t.split('/').pop()).replace(/_/g, ' ')), ...(it?.snippet?.tags || []).slice(0, 40), ...(a.value || [])].map((t) => clean(t, 50))
        })
        send(200, { tags }, { 'cache-control': tags.length ? 'public, max-age=86400, s-maxage=2592000' : 'public, max-age=600, s-maxage=3600', vary: 'Accept-Encoding', 'access-control-allow-origin': '*' })
      } else if (route === 'beat') {
        // The song's name only: nothing about the listener leaves the server. quick=1: what is kept, or Deezer's tempo, at once;
        // without it: the exact beats too. A busy database is a normal answer here ({ later: true }), never an error.
        const song = { title: clean(url.searchParams.get('title'), 120), artist: clean(url.searchParams.get('artist'), 80), dur: Math.min(1200, Math.max(0, Math.round(Number(url.searchParams.get('dur')) || 0))) }
        if (!song.title) throw new HttpError(400, 'title required')
        const id = `${song.title.toLowerCase()}|${song.artist.toLowerCase()}|${song.dur}`
        const day = 24 * 3600e3
        const tempo = () => cached(`tempo|${id}`, day, () => findTempo(song))
        const headers = (cc) => ({ 'cache-control': cc, vary: 'Accept-Encoding', 'access-control-allow-origin': '*' })
        const long = (beat) => headers(beat ? 'public, max-age=86400, s-maxage=2592000' : 'public, max-age=3600, s-maxage=86400')
        const kept = cache.has(`beat|${id}`) ? { beat: cache.get(`beat|${id}`).body.beat } : await store?.get(song)
        if (kept) send(200, { beat: kept.beat, full: true }, long(kept.beat))
        else if (url.searchParams.get('quick')) {
          const beat = await tempo().catch(() => undefined)
          send(200, { beat: beat || null }, headers(beat === undefined ? 'no-store' : 'public, max-age=600, s-maxage=3600'))
        } else {
          const { beat, later } = await cached(`beat|${id}`, day, () => findBeat(song, fetch, { tempo }))
          if (later) { cache.delete(`beat|${id}`); send(200, { beat, later: true }, headers('no-store')) } else {
            await store?.put(song, beat)
            send(200, { beat, full: true }, long(beat))
          }
        }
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
