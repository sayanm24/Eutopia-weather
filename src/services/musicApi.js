// Music catalogue:
//   spotify — Premium listeners, searched from the browser with their own token (services/spotify.js)
//   youtube — everyone else; searched through our server (/api/music/youtube, key stays server-side),
//             played in YouTube's official embedded player
// Mixes come from the weather profile (engines/musicMood.js). Neither source exposes how a song sounds
// (Spotify withdrew audio features from new apps in 2024), so lists are ranked by the source's relevance
// for the weather query, the listener's on-device taste, and variety rules.
import { ApiError } from './http.js'
import { apiUrl } from '../native.js'
import { externalArtists, isUnheard, likedForNow, mainArtist, playedThisSession, playsIn, tasteScore, topArtists } from '../utils/musicTaste.js'
import { searchSpotify } from './spotify.js'

async function api(path, { signal } = {}) {
  let res
  try {
    res = await fetch(apiUrl(`/api/music/${path}`), { signal })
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

// Variety without randomness: the "dice" are seeded by the mix and the half hour, so every device on the
// same account (same synced taste) shows the same songs at the same time, and they reshuffle every 30 min
// (bug #32). Refresh adds its own count to the seed for a new order by the same rules.
function seeded(text) {
  let h = 1779033703 ^ text.length
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19) }
  return () => { // mulberry32
    h = (h + 0x6D2B79F5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function score(track, i, n, mix, profile, rnd) {
  // The source's relevance order; it dominates for a typed search, where the listener named what they want.
  const s = (1 - i / n) * (mix ? 2 : 6) + 0.8 * tasteScore(profile.bucket, track)
  return s + (mix ? rnd() * 1.4 : 0) // variety between half hours for the same mix; taste and fit still lead
}

/**
 * Ranked list with variety: at most two songs per artist, nothing already played this session
 * (unless the list would run dry), and for weather mixes a few "discovery" slots for unheard artists
 * from the better half of the results, so the list doesn't settle into the same ten songs.
 */
function rank(tracks, mix, profile, limit = 20) {
  const rnd = seeded(`${mix?.id}|${mix?.q || mix?.queries?.[0] || ''}|${Math.floor(Date.now() / 1800e3)}|${mix?.shuffle || 0}`)
  const scored = tracks.map((t, i) => ({ t, s: score(t, i, tracks.length, mix, profile, rnd) })).sort((a, b) => b.s - a.s)
  const fresh = scored.filter((x) => !playedThisSession(x.t.id))
  const pool = fresh.length >= 5 ? fresh : [...fresh, ...scored.filter((x) => playedThisSession(x.t.id))]

  const perArtist = new Map()
  const allowed = pool.filter(({ t }) => {
    const a = (t.artist || '').toLowerCase()
    if ((perArtist.get(a) || 0) >= 2) return false
    perArtist.set(a, (perArtist.get(a) || 0) + 1)
    return true
  })

  // At least MIN songs per mix: if the two-per-artist rule leaves too few, let more by the same artists back in.
  if (allowed.length < limit) allowed.push(...pool.filter((x) => !allowed.includes(x)).slice(0, limit - allowed.length))

  const slots = mix && allowed.length > 10 ? Math.min(3, Math.floor(limit / 6)) : 0
  const main = allowed.slice(0, limit - slots)
  const out = main.map(({ t }) => t)
  if (!slots) return out

  const taken = new Set(out.map((t) => t.id))
  const half = allowed.slice(0, Math.ceil(allowed.length / 2) + slots)
  const candidates = half.filter((x) => !taken.has(x.t.id) && isUnheard(x.t))
  for (let k = 0; k < slots && candidates.length; k++) {
    const { t } = candidates.splice(Math.floor(rnd() * candidates.length), 1)[0]
    out.splice(Math.min(out.length, 3 + k * 5), 0, { ...t, discovery: true })
  }
  return out
}

const region = (profile) => (profile.india ? 'IN' : (navigator.language || 'en-US').split('-')[1]?.toUpperCase() || 'US')

async function youtubeTracks(q, lang, profile, signal) {
  // English searches ranked as in the US, else from India they come back as Hindi songs (bug #30).
  const d = await api(`youtube?${qs({ q, lang, region: lang === 'en' ? 'US' : region(profile) })}`, { signal })
  return d.tracks
}

/** Spotify mix: its queries in order, until there are enough songs (each query = 2 requests of 10). */
const INDIAN_MARK = /bollywood|lofi flip|from "|filmi|chalisa|hanuman|bhajan|sunderkand|arijit|shreya ghoshal|atif aslam|pritam|alka yagnik|kumar sanu|lata mangeshkar|anuv jain|jubin|neha kakkar|baarish|ishq|pyaar|\bdil\b/i
async function spotifyMixTracks(mix, signal) {
  let tracks = []
  for (const q of mix.queries) {
    const seen = new Set(tracks.map((t) => t.id))
    tracks = tracks.concat((await searchSpotify(q, { signal })).filter((t) => !seen.has(t.id)))
    if (tracks.length >= 20) break
  }
  // English mixes: leave out Indian film, devotional and "lofi flip" remakes that slip through (bug #30).
  if (mix.lang === 'en') {
    const english = tracks.filter((t) => !INDIAN_MARK.test(`${t.title} ${t.artist} ${t.album || ''}`))
    if (english.length >= 5) tracks = english
  }
  return tracks
}

// ── Which mix cards to show ──
/**
 * The cards on show: For you, every per-language card (each kind the weather picked — mood, lofi, mashup,
 * festival — in all the listener's languages, bug #29) and up to two they keep choosing here always stay,
 * even past `count`; at least two more rotate through the weather's pool every 2 hours (local time).
 */
export function pickCards(mixes, { count = 4, scoreOf = () => 0, now = Date.now(), tzOffset = 0 } = {}) {
  if (mixes.length <= count) return mixes
  const pinned = []
  const pin = (m) => { if (m && !pinned.includes(m)) pinned.push(m) }
  pin(mixes.find((m) => m.forYou))
  mixes.filter((m) => m.lang).forEach(pin)
  mixes.filter((m) => scoreOf(m) >= 1).sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 2).forEach(pin)
  const rest = mixes.filter((m) => !pinned.includes(m))
  if (!rest.length) return mixes
  const slot = Math.floor((now + tzOffset * 1000) / (2 * 3600e3))
  const need = Math.min(rest.length, Math.max(2, count - pinned.length))
  const rotated = rest.map((_, i) => rest[(i + slot * need) % rest.length]).slice(0, need)
  return mixes.filter((m) => pinned.includes(m) || rotated.includes(m)) // keep the weather's order
}

// ── For you ──
// The listener's own artists (this weather first, then their Spotify top artists, then overall), searched
// with this moment's mood words, plus liked songs that suit the situation. Weather fit comes from the
// mood words and the situation-aware taste score; variety from the usual ranking rules.

/** The artists For you is built from right now (≤ 2, rotating hourly), or [] for a listener we don't know yet. */
export function forYouArtists(profile) {
  const pool = []
  const add = (name) => { const n = mainArtist(name); if (n && !pool.some((p) => p.toLowerCase() === n.toLowerCase())) pool.push(n) }
  if (playsIn(profile.bucket) >= 3) topArtists(profile.bucket, 3).forEach((a) => add(a.name))
  externalArtists().slice(0, 4).forEach((n) => add(n.replace(/\b\w/g, (c) => c.toUpperCase())))
  topArtists('*', 3, 2).forEach((a) => add(a.name))
  if (!pool.length) return []
  const h = Math.floor(Date.now() / 3600e3)
  const pick = [pool[h % pool.length], pool[(h + 1) % pool.length]]
  return [...new Set(pick)]
}

/** A "For you" mix entry for the current service, or null when there's nothing personal to go on yet. */
export function forYouMix(profile, service) {
  const artists = forYouArtists(profile)
  const liked = likedForNow(profile.bucket, 3).filter((t) => t.source === service)
  if (!artists.length && !liked.length) return null
  return { id: `foryou:${service}`, kind: service, forYou: true, name: 'For you', artists, q: `${artists.join('|')}|${profile.moodWords}` }
}

const forYouCache = new Map()
async function forYouTracks(mix, profile, signal) {
  const key = `${mix.id}|${mix.q}|${Math.floor(Date.now() / 1800e3)}|${mix.shuffle || 0}`
  if (forYouCache.has(key)) return forYouCache.get(key)
  let failed = false // a refused search (Spotify busy, bug #41): don't keep the thin result for half an hour
  const searches = mix.artists.map((a) => (mix.kind === 'spotify'
    ? searchSpotify(`artist:"${a}"`, { pages: 2, signal })
    : youtubeTracks(`${a} ${profile.moodWords} songs`, undefined, profile, signal)).catch((err) => { if (err.kind === 'aborted' || err.name === 'AbortError') throw err; failed = true; return [] }))
  const found = (await Promise.all(searches)).flat().filter((t) => !NOT_ORIGINAL.test(t.title))
  const liked = likedForNow(profile.bucket, 3).filter((t) => t.source === mix.kind)
  const seen = new Set()
  const all = [...liked, ...found].filter((t) => !seen.has(t.id) && seen.add(t.id))
  const singles = all.filter((t) => !/medley|songs of|best .*songs|jukebox|non ?stop/i.test(t.title))
  const out = rank(singles.length >= MIN ? singles : all, mix, profile, 20).map((t) => ({ ...t, discovery: false }))
  // Liked songs that suit this weather go first in their half.
  const lovedFirst = [...out.filter((t) => liked.some((l) => l.id === t.id)), ...out.filter((t) => !liked.some((l) => l.id === t.id))]
  const blended = await withEnglish(lovedFirst, mix, profile, signal)
  if (!failed) forYouCache.set(key, blended)
  return blended
}

/**
 * For you mixes in English songs (bug #32), not at random: they come from the same weather × time × place mood
 * search (so the same rhythm), ranked by the same rules, and are laid out English, English, then the listener's
 * own songs and English taking turns — never an English song dropped between two unrelated ones.
 */
async function withEnglish(main, mix, profile, signal) {
  if (!profile.enQ) return main
  let en = []
  try {
    en = mix.kind === 'spotify'
      ? await spotifyFromYoutube(profile.enQ, 'en', profile, signal)
      : (await youtubeTracks(profile.enQ, 'en', profile, signal)).filter((t) => !NOT_ORIGINAL.test(t.title))
  } catch (err) { if (err.kind === 'aborted' || err.name === 'AbortError') throw err }
  const taken = new Set(main.map((t) => t.id))
  en = rank(en.filter((t) => !taken.has(t.id)), { ...mix, id: `${mix.id}:en` }, profile, 10).map((t) => ({ ...t, lang: 'en', discovery: false }))
  if (!en.length) return main
  const out = [...en.splice(0, 2)]
  const rest = [...main]
  while (rest.length || en.length) {
    if (rest.length) out.push(rest.shift())
    if (en.length) out.push(en.shift())
  }
  return out.slice(0, 24)
}

// "Ed Sheeran - Perfect (Official Music Video)" → "Ed Sheeran Perfect": what to look up on Spotify.
const ytSongName = (t) => t.title.replace(/[([{][^)\]}]*[)\]}]/g, ' ').replace(/\b(official|music|video|lyrics?|audio|hd|4k|mv)\b/gi, ' ')
  .replace(/[|•–—-]+/g, ' ').replace(/\s+/g, ' ').trim()

/** The YouTube search's songs, each matched to its Spotify track (bug #31). */
async function spotifyFromYoutube(q, lang, profile, signal) {
  const yt = (await youtubeTracks(q, lang, profile, signal)).filter((t) => !NOT_ORIGINAL.test(t.title)).slice(0, 12) // one Spotify call each: kept few (bug #41)
  const hits = await Promise.all(yt.map((t) => {
    const name = ytSongName(t)
    const q2 = /\s/.test(name) ? name : `${name} ${mainArtist(t.artist)}`
    return searchSpotify(q2, { pages: 1, signal }).then((r) => r[0] || null).catch((err) => { if (err.name === 'AbortError') throw err; return null })
  }))
  const seen = new Set()
  return hits.filter((t) => t && !INDIAN_MARK.test(`${t.title} ${t.artist}`) && !seen.has(t.id) && seen.add(t.id))
}

const MIN = 13// songs every mix should offer (the YouTube mashup card excepted)
const NOT_ORIGINAL = /lo-?fi|slowed|reverb|8d audio|sped up/i

export async function fetchMix(mix, profile, { signal, shuffle = 0 } = {}) {
  if (shuffle) mix = { ...mix, shuffle }
  if (mix.forYou) {
    const mine = await forYouTracks(mix, profile, signal)
    if (mine.length >= MIN) return mine
    // Too little to go on (or searches unavailable): top up with the weather's own first mix.
    const fallback = (mix.kind === 'spotify' ? profile.spotifyMixes : profile.ytMixes)[0]
    if (!fallback) return mine
    const extra = await fetchMix(fallback, profile, { signal })
    const seen = new Set(mine.map((t) => t.id))
    return [...mine, ...extra.filter((t) => !seen.has(t.id))]
  }
  if (mix.kind === 'spotify' && mix.ytQ) {
    const found = await spotifyFromYoutube(mix.ytQ, mix.lang, profile, signal).catch((err) => { if (err.name === 'AbortError' || err.kind === 'aborted') throw err; return [] })
    if (found.length < MIN) {
      const seen = new Set(found.map((t) => t.id))
      found.push(...(await spotifyMixTracks(mix, signal)).filter((t) => !seen.has(t.id)))
    }
    return rank(found, mix, profile)
  }
  if (mix.kind === 'spotify') return rank(await spotifyMixTracks(mix, signal), mix, profile)
  // Original songs and mashups only: no lo-fi / slowed+reverb remakes (bug #25), no "best of" medleys.
  let tracks = (await youtubeTracks(mix.q, mix.lang, profile, signal)).filter((t) => !NOT_ORIGINAL.test(t.title))
  if (!mix.mashup && tracks.length < MIN && mix.q) {
    // Too few left after the filters: one more search with looser wording, merged in (bug #28).
    const more = await youtubeTracks(mix.q.replace(/ songs?$/, '') + ' hit songs', mix.lang, profile, signal).catch(() => [])
    const seen = new Set(tracks.map((t) => t.id))
    tracks = tracks.concat(more.filter((t) => !seen.has(t.id) && !NOT_ORIGINAL.test(t.title)))
  }
  const singles = mix.mashup ? tracks : tracks.filter((t) => !/medley|songs of|best .*songs|covers\b/i.test(t.title))
  return rank(singles.length >= MIN ? singles : tracks, mix, profile)
}

/** Free search on the active service. */
export async function searchMusic(term, profile, { signal, languages = [], service = 'youtube' } = {}) {
  if (service === 'spotify') return rank(await searchSpotify(term, { pages: 2, signal }), null, profile, 20)
  const lang = languages.length === 1 ? languages[0] : undefined
  return rank(await youtubeTracks(term, lang, profile, signal), null, profile, 15)
}
