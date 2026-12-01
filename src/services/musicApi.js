// Music catalogue:
//   spotify — Premium listeners, searched from the browser with their own token (services/spotify.js)
//   youtube — everyone else; searched through our server (/api/music/youtube, key stays server-side),
//             played in YouTube's official embedded player
// Mixes come from the weather profile (engines/musicMood.js). Neither source exposes how a song sounds
// (Spotify withdrew audio features from new apps in 2024), so lists are ranked by the source's relevance
// for the weather query, the listener's on-device taste, and variety rules.
import { ApiError } from './http.js'
import { isUnheard, playedThisSession, tasteScore } from '../utils/musicTaste.js'
import { searchSpotify } from './spotify.js'

async function api(path, { signal } = {}) {
  let res
  try {
    res = await fetch(`/api/music/${path}`, { signal })
  } catch (err) {
    if (err.name === 'AbortError') throw new ApiError('aborted', 'Request cancelled')
    throw new ApiError(navigator.onLine === false ? 'offline' : 'network', 'Could not reach the music service.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const kind = res.status === 429 ? 'rate-limit' : res.status === 404 ? 'not-found' : res.status === 503 ? 'unavailable' : 'server'
    throw new ApiError(kind, body.message || 'The music service failed.', res.status)
  }
  return body
}

let statusPromise = null
/** { spotify: clientId | null, youtube: bool } — null when the server has no music routes (static hosting). */
export function musicStatus() {
  statusPromise ||= api('status').catch(() => { statusPromise = null; return null })
  return statusPromise
}

export const SOURCE_LABEL = { spotify: 'Spotify', youtube: 'YouTube' }

const qs = (o) => Object.entries(o).filter(([, v]) => v != null && v !== '')
  .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')

function score(track, i, n, mix, profile) {
  // The source's relevance order; it dominates for a typed search, where the listener named what they want.
  const s = (1 - i / n) * (mix ? 2 : 6) + 0.8 * tasteScore(profile.bucket, track)
  return s + (mix ? Math.random() * 0.6 : 0) // a little variety between visits to the same mix
}

/**
 * Ranked list with variety: at most two songs per artist, nothing already played this session
 * (unless the list would run dry), and for weather mixes a few "discovery" slots for unheard artists
 * from the better half of the results, so the list doesn't settle into the same ten songs.
 */
function rank(tracks, mix, profile, limit = 20) {
  const scored = tracks.map((t, i) => ({ t, s: score(t, i, tracks.length, mix, profile) })).sort((a, b) => b.s - a.s)
  const fresh = scored.filter((x) => !playedThisSession(x.t.id))
  const pool = fresh.length >= 5 ? fresh : [...fresh, ...scored.filter((x) => playedThisSession(x.t.id))]

  const perArtist = new Map()
  const allowed = pool.filter(({ t }) => {
    const a = (t.artist || '').toLowerCase()
    if ((perArtist.get(a) || 0) >= 2) return false
    perArtist.set(a, (perArtist.get(a) || 0) + 1)
    return true
  })

  const slots = mix && allowed.length > 10 ? Math.min(3, Math.floor(limit / 6)) : 0
  const main = allowed.slice(0, limit - slots)
  const out = main.map(({ t }) => t)
  if (!slots) return out

  const taken = new Set(out.map((t) => t.id))
  const half = allowed.slice(0, Math.ceil(allowed.length / 2) + slots)
  const candidates = half.filter((x) => !taken.has(x.t.id) && isUnheard(x.t))
  for (let k = 0; k < slots && candidates.length; k++) {
    const { t } = candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0]
    out.splice(Math.min(out.length, 3 + k * 5), 0, { ...t, discovery: true })
  }
  return out
}

const region = (profile) => (profile.india ? 'IN' : (navigator.language || 'en-US').split('-')[1]?.toUpperCase() || 'US')

async function youtubeTracks(q, lang, profile, signal) {
  const d = await api(`youtube?${qs({ q, lang, region: region(profile) })}`, { signal })
  return d.tracks
}

/** Spotify mix: its queries in order, until there are enough songs (each query = 2 requests of 10). */
async function spotifyMixTracks(mix, signal) {
  let tracks = []
  for (const q of mix.queries) {
    const seen = new Set(tracks.map((t) => t.id))
    tracks = tracks.concat((await searchSpotify(q, { signal })).filter((t) => !seen.has(t.id)))
    if (tracks.length >= 16) break
  }
  return tracks
}

export async function fetchMix(mix, profile, { signal } = {}) {
  if (mix.kind === 'spotify') return rank(await spotifyMixTracks(mix, signal), mix, profile)
  const tracks = await youtubeTracks(mix.q, mix.lang, profile, signal)
  // A mood mix should be single songs; mashups and "best of" medleys only when searched for.
  const singles = tracks.filter((t) => !/mashup|medley|songs of|best .*songs|covers\b/i.test(t.title))
  return rank(singles.length >= 5 ? singles : tracks, mix, profile)
}

/** Free search on the active service. */
export async function searchMusic(term, profile, { signal, languages = [], service = 'youtube' } = {}) {
  if (service === 'spotify') return rank(await searchSpotify(term, { pages: 2, signal }), null, profile, 20)
  const lang = languages.length === 1 ? languages[0] : undefined
  return rank(await youtubeTracks(term, lang, profile, signal), null, profile, 15)
}
