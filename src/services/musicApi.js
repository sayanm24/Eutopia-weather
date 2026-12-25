// Music catalogue:
//   spotify — Premium listeners, searched from the browser with their own token (services/spotify.js)
//   youtube — everyone else; searched through our server (/api/music/youtube, key stays server-side),
//             played in YouTube's official embedded player
// Mixes come from the weather profile (engines/musicMood.js). Neither source exposes how a song sounds
// (Spotify withdrew audio features from new apps in 2024), so lists are ranked by the source's relevance
// for the weather query, the listener's on-device taste, and variety rules.
import { ApiError } from './http.js'
import { apiUrl } from '../native.js'
import { songKey } from '../recs/clean.js'
import { externalArtists, isBlocked as notForMe, isUnheard, personal, likedForNow, likedTracks, mainArtist, playedThisSession, playsIn, tasteScore, topArtists } from '../utils/musicTaste.js'
import { isBlocked, loadSharedBlocked } from '../utils/ytBlocked.js'
import { savedSpotifySongs, searchSpotify, spotifyHold, untilAbort } from './spotify.js'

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

/** A public or unlisted YouTube playlist: { playlist, tracks, skipped, more }. Kept for the visit. */
const ytLists = new Map()
export async function fetchYouTubePlaylist(id, { signal, region = 'IN' } = {}) {
  const key = `${id}|${region}`
  if (!ytLists.has(key)) {
    const r = await api(`youtube-playlist?list=${encodeURIComponent(id)}&region=${region}`, { signal })
    ytLists.set(key, { ...r, tracks: r.tracks.filter((t) => !isBlocked(t.videoId)) })
  }
  return ytLists.get(key)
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
  // Mixes: one copy of each song, and never one marked "Not for me" (a typed search still finds everything).
  if (mix) {
    const keys = new Set()
    tracks = tracks.filter((t) => { const k = songKey(t); return !notForMe(t) && !keys.has(k) && keys.add(k) })
  }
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

// YouTube searches (bug #43): the server takes ~1.2 s each, so they're kept on this device too: fresh for 6 h,
// kept 3 days as a stand-in when the server fails, and a search already on its way is shared, not sent twice.
const YT_KEY = 'eutopia.yt.search'
const YT_FRESH = 6 * 3600e3
const YT_KEEP = 3 * 24 * 3600e3
const ytCache = new Map()
const ytSaved = () => {
  let all = null
  try { all = JSON.parse(localStorage.getItem(YT_KEY)) } catch { /* storage blocked */ }
  all ||= {}
  for (const k of Object.keys(all)) if (!(all[k]?.at > Date.now() - YT_KEEP)) delete all[k]
  return all
}
const ytSave = (key, tracks) => {
  const all = ytSaved()
  all[key] = { at: Date.now(), tracks }
  const keys = Object.keys(all).sort((a, b) => all[a].at - all[b].at)
  keys.slice(0, Math.max(0, keys.length - 40)).forEach((k) => delete all[k])
  try { localStorage.setItem(YT_KEY, JSON.stringify(all)) } catch { /* full or blocked */ }
}
// #73: YouTube's daily quota (10k units, resets at midnight Pacific time) ran out. Every search error used to be
// swallowed into 'found no songs', which hid the real reason. Now the first quota answer is remembered, further
// searches skip the server for 10 min (cached songs still show) and empty mixes say what actually happened.
let ytQuotaAt = 0
const ytQuotaOut = () => Date.now() - ytQuotaAt < 10 * 60e3
function ytResetTime() {
  const now = new Date()
  const la = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }))
  const next = new Date(la); next.setHours(24, 0, 0, 0)
  return new Date(now.getTime() + (next - la)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
export const ytQuotaError = () => new ApiError('rate-limit', `YouTube's daily song limit for EUTOPIA is used up. New songs come back after it resets, around ${ytResetTime()}. Your liked songs still play.`)
const ytNoSongs = (msg) => (ytQuotaOut() ? ytQuotaError() : new ApiError('unavailable', msg))

// Songs the embedded player refused before (here or for any user) are left out (bug #60).
const playable = (p) => p.then((list) => list.filter((t) => !isBlocked(t.videoId)))
function youtubeTracks(q, lang, profile, signal) {
  loadSharedBlocked()
  // English searches ranked as in the US, else from India they come back as Hindi songs (bug #30).
  const path = `youtube?${qs({ q, lang, region: lang === 'en' ? 'US' : region(profile) })}`
  if (ytCache.has(path)) return playable(untilAbort(ytCache.get(path), signal))
  const saved = ytSaved()[path]
  if (saved?.at > Date.now() - YT_FRESH) { const p = Promise.resolve(saved.tracks); ytCache.set(path, p); return playable(p) }
  if (ytQuotaOut()) return saved ? playable(Promise.resolve(saved.tracks)) : Promise.reject(ytQuotaError())
  const p = api(path).then((d) => { if (d.tracks?.length) ytSave(path, d.tracks); return d.tracks || [] }, (err) => {
    if (err.kind === 'rate-limit') ytQuotaAt = Date.now()
    if (saved) return saved.tracks
    throw err
  })
  ytCache.set(path, p)
  p.catch(() => ytCache.delete(path))
  return playable(untilAbort(p, signal))
}

/** Spotify mix: its queries in order, until there are enough songs (each query = 2 requests of 10). */
const INDIAN_MARK = /bollywood|lofi flip|from "|filmi|chalisa|hanuman|bhajan|sunderkand|arijit|shreya ghoshal|atif aslam|pritam|alka yagnik|kumar sanu|lata mangeshkar|anuv jain|jubin|neha kakkar|baarish|ishq|pyaar|\bdil\b/i
async function spotifyMixTracks(mix, signal, need = 10) {
  let tracks = []
  for (const q of mix.queries) {
    const seen = new Set(tracks.map((t) => t.id))
    tracks = tracks.concat((await searchSpotify(q, { pages: 1, signal, lang: mix.lang })).filter((t) => !seen.has(t.id)))
    if (tracks.length >= need) break
  }
  // English mixes: leave out Indian film, devotional and "lofi flip" remakes that slip through (bug #30).
  // Always, even if few are left: the card is filled up from other English songs, never Hindi (bug #52).
  if (mix.lang === 'en') tracks = tracks.filter((t) => !INDIAN_MARK.test(`${t.title} ${t.artist} ${t.album || ''}`))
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
  if (!personal()) return null // Settings → Privacy: no picks from listening history
  const artists = forYouArtists(profile)
  const liked = likedForNow(profile.bucket, 3).filter((t) => t.source === service)
  if (!artists.length && !liked.length) return null
  return { id: `foryou:${service}`, kind: service, forYou: true, name: 'For you', artists, q: `${artists.join('|')}|${profile.moodWords}` }
}

// Time budget (bug #42/#43): a mix shows within ~4 s with what has come back by then; with fewer than ENOUGH
// songs it waits up to GRACE more for the quick searches. Late searches carry on into the caches, so the next
// load (or Refresh) has them at once.
const BUDGET = 4000
const GRACE = 2500
const ENOUGH = 10
// Spotify cards (user's rule, 2026-12-05): no minimum; a mix card shows at most 10 songs, 7 from Spotify's own
// search + 3 YouTube picks matched on Spotify. For you at most 13: 5 the listener's own (artists + liked),
// 4 English (YouTube picks matched on Spotify, one request each), 4 Indian-language (the Hindi/Bengali card's
// own Spotify search, usually cached) — user's rule 2026-12-05, bug #55: For you mixes Hindi and English.
const SP_CARD = { max: 10, spotify: 7, youtube: 3 }
const SP_FOR_YOU = { max: 13, own: 5, english: 4, local: 4 }
const YT_FOR_YOU = { max: 24, own: 8, english: 8, local: 8 }
/** Lists laid out in turns (own, Indian, English, own, …): each up to its share, then topped up from the rest. */
function takeTurns(lists, shares, max) {
  const seen = new Set()
  const picked = lists.map((l, i) => l.filter((t) => !seen.has(t.id)).slice(0, shares[i]).map((t) => (seen.add(t.id), t)))
  let total = picked.reduce((n, p) => n + p.length, 0)
  lists.forEach((l, i) => l.forEach((t) => { if (total < max && !seen.has(t.id)) { seen.add(t.id); picked[i].push(t); total++ } }))
  const out = []
  for (let k = 0; out.length < total; k++) picked.forEach((p) => { if (p[k]) out.push(p[k]) })
  return out
}
/** a's first `na` + b's first `nb` (no repeats), then whichever has more tops it up to `max`. */
function blend(a, b, na, nb, max) {
  const out = merge(a.slice(0, na), b.slice(0, nb))
  return merge(out, merge(a, b)).slice(0, max)
}
/** p's value, or `late` if it isn't back by the deadline `by`; `onLate` is told so the result isn't kept. */
const soon = (p, by, late, onLate) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { onLate?.(); resolve(late) }, Math.max(0, by - Date.now()))
  p.then((v) => { clearTimeout(t); resolve(v) }, (err) => { clearTimeout(t); reject(err) })
})
const isAbort = (err) => err?.kind === 'aborted' || err?.name === 'AbortError'
/**
 * Last resort when the searches gave this card too little (Spotify busy, a YouTube search with no songs): songs
 * of the same service only (bug #47: never YouTube in a Spotify card): liked songs, the listener's own Spotify
 * playlists saved on this device, then songs from earlier searches.
 */
function lastResort(list, mix, profile, max = 20) {
  if (list.length >= Math.min(ENOUGH, max)) return list
  const earlier = []
  const add = (x) => { if (Array.isArray(x)) x.forEach(add); else if (x && typeof x === 'object' && x.id && x.title) earlier.push(x) }
  try {
    if (mix.kind === 'spotify') {
      const pl = JSON.parse(localStorage.getItem('eutopia.spotify.pl')) || {}
      Object.entries(pl).filter(([k]) => k !== 'playlists').forEach(([, e]) => add(e?.value))
    }
    if (mix.kind === 'spotify') add(savedSpotifySongs())
    else Object.values(ytSaved()).sort((x, y) => y.at - x.at).forEach((e) => add(e.tracks))
  } catch { /* storage blocked */ }
  // A language card takes only songs known to be in its language (bug #52: an English card showed the
  // listener's Hindi songs). Songs saved before languages were recorded have none, so they're left out.
  const sameLang = (t) => !mix.lang || (t.lang === mix.lang && (mix.lang !== 'en' || !INDIAN_MARK.test(`${t.title} ${t.artist} ${t.album || ''}`)))
  const pool = merge(likedTracks(mix.kind), earlier.filter((t) => t.source === mix.kind && (mix.kind !== 'spotify' || t.uri) && !NOT_ORIGINAL.test(t.title || '')))
    .filter(sameLang)
  const out = merge(list, rank(pool, { ...mix, id: `${mix.id}:last` }, profile, max - list.length))
  if (out.length > list.length) out.standIn = true
  return out
}
const merge = (a, b) => { const seen = new Set(a.map((t) => t.id)); return [...a, ...b.filter((t) => !seen.has(t.id))] }
/** A Spotify card with nothing at all to show: why, in Spotify's own terms (bug #48). */
const spotifyEmpty = (refused) => (spotifyHold()?.quota
  ? new ApiError('rate-limit', 'Spotify has paused song searches for EUTOPIA for a while (its limit for apps in Development Mode). Your picks come back by themselves.')
  : refused || new ApiError('rate-limit', 'Spotify is busy. Try again in a moment.'))

const forYouCache = new Map()
async function forYouTracks(mix, profile, signal, by) {
  const key = `${mix.id}|${mix.q}|${profile.localLang}|${Math.floor(Date.now() / 1800e3)}|${mix.shuffle || 0}`
  if (forYouCache.has(key)) return forYouCache.get(key)
  let partial = false // a search refused (Spotify busy, bug #41) or late: don't keep the thin result for half an hour
  const thin = () => { partial = true }
  // The listener's artists, the English half and the Indian half are fetched side by side.
  const englishP = englishFor(mix, profile, signal, by, thin)
  const localP = localFor(mix, profile, signal, by, thin)
  const searches = mix.artists.map((a) => soon((mix.kind === 'spotify'
    ? searchSpotify(`artist:"${a}"`, { pages: 1, signal })
    : youtubeTracks(`${a} ${profile.moodWords} songs`, undefined, profile, signal)), by + GRACE, [], thin).catch((err) => { if (isAbort(err)) throw err; thin(); return [] }))
  const found = (await Promise.all(searches)).flat().filter((t) => !NOT_ORIGINAL.test(t.title))
  const liked = likedForNow(profile.bucket, 3).filter((t) => t.source === mix.kind)
  const seen = new Set()
  const all = [...liked, ...found].filter((t) => !seen.has(t.id) && seen.add(t.id))
  const singles = all.filter((t) => !/medley|songs of|best .*songs|jukebox|non ?stop/i.test(t.title))
  const out = rank(singles.length >= MIN ? singles : all, mix, profile, 20).map((t) => ({ ...t, discovery: false }))
  // Liked songs that suit this weather go first in their half.
  const lovedFirst = [...out.filter((t) => liked.some((l) => l.id === t.id)), ...out.filter((t) => !liked.some((l) => l.id === t.id))]
  // Too little of their own to go on (few artists, or searches refused): the weather's first mix tops it up,
  // fetched now, alongside the English half.
  let extra = []
  const fallback = mix.kind !== 'spotify' && out.length < MIN && profile.ytMixes[0] // Spotify: no minimum (no extra searches)
  if (fallback) {
    thin()
    extra = await soon(fetchMix(fallback, profile, { signal }), by + GRACE, []).catch((err) => { if (isAbort(err)) throw err; return [] })
  }
  const [english, local] = await Promise.all([englishP, localP])
  // Own songs, then the Indian and English halves taking turns with them (bug #55: was nearly all English).
  const sizes = mix.kind === 'spotify' ? SP_FOR_YOU : YT_FOR_YOU
  const half = (list, lang, tag) => rank(list.filter((t) => !lovedFirst.some((o) => o.id === t.id)), { ...mix, id: `${mix.id}:${tag}` }, profile, sizes.max)
    .map((t) => ({ ...t, lang, discovery: false }))
  const en = half(english.tracks, 'en', 'en')
  const loc = half(local.filter((t) => !en.some((e) => e.id === t.id)), profile.localLang, 'loc')
  let blended = takeTurns([lovedFirst, loc, en], [sizes.own, sizes.local, sizes.english], sizes.max)
  if (mix.kind === 'spotify') {
    blended = lastResort(blended, mix, profile, SP_FOR_YOU.max)
  } else {
    blended = merge(blended, extra)
    if (extra.standIn) blended.standIn = true
    // Nearly nothing came back: the listener's own songs on this service fill it (bug #47).
    blended = lastResort(blended, mix, profile)
  }
  // The halves come from different searches, so the same song can be in two of them under another spelling.
  const keys = new Set()
  const standIn = blended.standIn
  blended = blended.filter((t) => { const k = songKey(t); return !keys.has(k) && keys.add(k) })
  if (standIn) blended.standIn = true
  if (!blended.length) throw mix.kind === 'spotify' ? spotifyEmpty() : ytNoSongs('YouTube found no songs right now. Try another mix or a search.')
  if (!partial) forYouCache.set(key, blended)
  return blended
}

/** The English songs for a For you mix: the same weather × time × place mood search (bug #32). */
async function englishFor(mix, profile, signal, by, onLate) {
  if (!profile.enQ) return { tracks: [], yt: [] }
  try {
    if (mix.kind === 'spotify') return await spotifyFromYoutube(profile.enQ, 'en', profile, signal, by, onLate, SP_FOR_YOU.english)
    return { tracks: (await soon(youtubeTracks(profile.enQ, 'en', profile, signal), by, [], onLate)).filter((t) => !NOT_ORIGINAL.test(t.title)), yt: [] }
  } catch (err) { if (isAbort(err)) throw err; onLate?.(); return { tracks: [], yt: [] } }
}

/** For you's Indian half: the Hindi/Bengali card's own search, same mood (bug #55); [] for English-only listeners. */
async function localFor(mix, profile, signal, by, onLate) {
  const lang = profile.localLang
  if (!lang) return []
  try {
    if (mix.kind === 'spotify') {
      const card = profile.spotifyMixes.find((m) => m.id === `sp:${lang}`)
      return card ? await soon(spotifyMixTracks(card, signal), by, [], onLate) : []
    }
    return (await soon(youtubeTracks(profile.localQ, lang, profile, signal), by, [], onLate)).filter((t) => !NOT_ORIGINAL.test(t.title))
  } catch (err) { if (isAbort(err)) throw err; onLate?.(); return [] }
}

// "Ed Sheeran - Perfect (Official Music Video)" → "Ed Sheeran Perfect": what to look up on Spotify.
const ytSongName = (t) => t.title.replace(/[([{][^)\]}]*[)\]}]/g, ' ').replace(/\b(official|music|video|lyrics?|audio|hd|4k|mv)\b/gi, ' ')
  .replace(/[|•–—-]+/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * The YouTube search's songs, each matched to its Spotify track (bug #31), as many as are matched by `by`:
 * { tracks: the Spotify matches, yt: the YouTube songs themselves (stand-ins when Spotify is busy) }.
 */
async function spotifyFromYoutube(q, lang, profile, signal, by = Date.now() + BUDGET, onLate, count = SP_CARD.youtube) {
  const yt = (await soon(youtubeTracks(q, lang, profile, signal), by, [], onLate)).filter((t) => !NOT_ORIGINAL.test(t.title))
  const hits = await Promise.all(yt.slice(0, count).map((t) => {
    const name = ytSongName(t)
    const q2 = /\s/.test(name) ? name : `${name} ${mainArtist(t.artist)}`
    return soon(searchSpotify(q2, { pages: 1, take: 1, signal, lang }).then((r) => r[0] || null), by, null, onLate).catch((err) => { if (isAbort(err)) throw err; return null })
  }))
  const seen = new Set()
  return { tracks: hits.filter((t) => t && (lang !== 'en' || !INDIAN_MARK.test(`${t.title} ${t.artist}`)) && !seen.has(t.id) && seen.add(t.id)), yt }
}

const MIN = 13// songs every mix should offer (the YouTube mashup card excepted)
const NOT_ORIGINAL = /lo-?fi|slowed|reverb|8d audio|sped up/i

export async function fetchMix(mix, profile, { signal, shuffle = 0 } = {}) {
  if (shuffle) mix = { ...mix, shuffle }
  const by = Date.now() + BUDGET
  if (mix.forYou) return forYouTracks(mix, profile, signal, by)
  if (mix.kind === 'spotify') {
    // Both halves go out together: Spotify's own search (one page) and the weather's YouTube search, whose top
    // picks are looked up on Spotify (one request each).
    let refused = null
    const directP = soon(spotifyMixTracks(mix, signal), by + GRACE, []).catch((err) => { if (isAbort(err)) throw err; refused = err; return [] })
    const ytQ = mix.ytQ || mix.standInQ
    const matchedP = ytQ
      ? spotifyFromYoutube(ytQ, mix.lang, profile, signal, by).then((r) => r.tracks, (err) => { if (isAbort(err)) throw err; return [] })
      : Promise.resolve([])
    const [direct, matched] = await Promise.all([directP, matchedP])
    const own = rank(direct, mix, profile, SP_CARD.max)
    const yt = rank(matched.filter((t) => !direct.some((d) => d.id === t.id)), { ...mix, id: `${mix.id}:yt` }, profile, SP_CARD.youtube)
    const out = blend(own, yt, SP_CARD.spotify, SP_CARD.youtube, SP_CARD.max)
    // Spotify busy: the listener's own Spotify songs fill it, never YouTube (bug #47).
    const last = lastResort(out, mix, profile, SP_CARD.max)
    if (!last.length) throw spotifyEmpty(refused)
    return last
  }
  // Original songs and mashups only: no lo-fi / slowed+reverb remakes (bug #25), no "best of" medleys.
  const ytOk = (err) => { if (isAbort(err)) throw err; return [] }
  const clean = (list) => list.filter((t) => !NOT_ORIGINAL.test(t.title))
  let tracks = clean(await youtubeTracks(mix.q, mix.lang, profile, signal).catch(ytOk))
  if (!mix.mashup && tracks.length < MIN && mix.q) {
    // Too few left after the filters: one more search with looser wording, merged in (bug #28).
    tracks = merge(tracks, clean(await youtubeTracks(mix.q.replace(/ songs?$/, '') + ' hit songs', mix.lang, profile, signal).catch(ytOk)))
  }
  if (tracks.length < ENOUGH && mix.standInQ) {
    // Still nothing (YouTube has no single songs for this wording, bug #46): the language's hit songs.
    tracks = merge(tracks, clean(await youtubeTracks(mix.standInQ, mix.lang, profile, signal).catch(ytOk)))
  }
  const singles = mix.mashup ? tracks : tracks.filter((t) => !/medley|songs of|best .*songs|covers\b/i.test(t.title))
  const out = lastResort(rank(singles.length >= MIN ? singles : tracks, mix, profile), mix, profile)
  if (!out.length) throw ytNoSongs('YouTube found no songs for this mix right now. Try another mix or a search.')
  return out
}

/** Free search on the active service. */
export async function searchMusic(term, profile, { signal, languages = [], service = 'youtube' } = {}) {
  if (service === 'spotify') return rank(await searchSpotify(term, { pages: 2, signal }), null, profile, 20)
  const lang = languages.length === 1 ? languages[0] : undefined
  return rank(await youtubeTracks(term, lang, profile, signal), null, profile, 15)
}
