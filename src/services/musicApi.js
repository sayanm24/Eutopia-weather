// Music catalogue through our server (/api/music/*, keys stay server-side):
//   library — full Creative Commons / independent tracks (Jamendo, or Audius until a Jamendo key is set)
//   youtube — any song, played in YouTube's official embedded player
// Tracks are ranked against the weather profile (engines/musicMood.js) and the listener's taste.
import { ApiError } from './http.js'
import { tasteScore } from '../utils/musicTaste.js'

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
/** { library: 'jamendo' | 'audius', youtube: bool } — null when the server has no music routes (static hosting). */
export function musicStatus() {
  statusPromise ||= api('status').catch(() => { statusPromise = null; return null })
  return statusPromise
}

export const SOURCE_LABEL = { jamendo: 'Jamendo', audius: 'Audius', youtube: 'YouTube' }

const qs = (o) => Object.entries(o).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length))
  .map(([k, v]) => `${k}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : v)}`).join('&')

// How well a track fits the moment. Library tracks carry tags / speed / mood / BPM to match on;
// YouTube results only have their search relevance, so taste and position decide there.
function fit(track, i, n, mix, profile) {
  // The source's own relevance order; it dominates for a typed search, where the user named what they want.
  let s = (1 - i / n) * (mix ? 1.2 : 4)
  if (mix?.tags?.length && track.tags?.length) s += 0.8 * mix.tags.filter((t) => track.tags.includes(t)).length
  if (track.speed && profile.speed.includes(track.speed)) s += 1
  if (track.mood && profile.moods.includes(track.mood)) s += 0.8
  if (track.bpm && track.bpm >= profile.bpm[0] && track.bpm <= profile.bpm[1]) s += 0.5
  if (track.vocal === 'instrumental' && profile.energy < 0.35) s += 0.3
  s += 0.8 * tasteScore(profile.bucket, track)
  return s + (mix ? Math.random() * 0.4 : 0) // a little variety between visits to the same mix
}

function rank(tracks, mix, profile, limit = 20) {
  const scored = tracks.map((t, i) => ({ t, s: fit(t, i, tracks.length, mix, profile) })).sort((a, b) => b.s - a.s)
  const perArtist = new Map()
  const out = []
  for (const { t } of scored) {
    const a = (t.artist || '').toLowerCase()
    if ((perArtist.get(a) || 0) >= 2) continue // no more than two songs by one artist per list
    perArtist.set(a, (perArtist.get(a) || 0) + 1)
    out.push(t)
    if (out.length >= limit) break
  }
  return out
}

const region = (profile) => (profile.india ? 'IN' : (navigator.language || 'en-US').split('-')[1]?.toUpperCase() || 'US')

export async function fetchMix(mix, profile, { signal } = {}) {
  if (mix.kind === 'youtube') {
    const d = await api(`youtube?${qs({ q: mix.q, lang: mix.lang, region: region(profile) })}`, { signal })
    // A mood mix should be single songs; mashups and "best of" medleys only when searched for.
    const singles = d.tracks.filter((t) => !/mashup|medley|songs of|best .*songs|covers\b/i.test(t.title))
    return rank(singles.length >= 5 ? singles : d.tracks, mix, profile)
  }
  const d = await api(`library?${qs({ tags: mix.tags, speed: profile.speed, limit: 40 })}`, { signal })
  let tracks = d.tracks
  if (tracks.length < 6 && mix.q) tracks = tracks.concat((await api(`library?${qs({ q: mix.q, limit: 40 })}`, { signal })).tracks)
  return rank(tracks, mix, profile)
}

/** Free search: songs on YouTube plus matching full tracks. Either side may fail on its own. */
export async function searchMusic(term, profile, { signal, languages = [] } = {}) {
  const lang = languages.length === 1 ? languages[0] : undefined
  const [yt, lib] = await Promise.allSettled([
    api(`youtube?${qs({ q: term, lang, region: region(profile) })}`, { signal }),
    api(`library?${qs({ q: term, limit: 30 })}`, { signal }),
  ])
  if (yt.status === 'rejected' && lib.status === 'rejected') throw yt.reason
  return {
    youtube: yt.status === 'fulfilled' ? rank(yt.value.tracks, null, profile, 15) : [],
    youtubeError: yt.status === 'rejected' ? yt.reason.message : null,
    library: lib.status === 'fulfilled' ? rank(lib.value.tracks, null, profile, 15) : [],
  }
}
