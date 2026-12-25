// Per-listener taste, learned on this device (the play/skip record in the account is separate: services/tracking.js); the list of liked
// songs (`liked`) is also synced to the listener's account when they are signed in (services/userSync.js).
//
// Signals: a skip in the first 30 s counts against a track's tags and artist, playing it through counts
// for them, a like counts double. Weights are kept per weather situation ("rain:evening") and globally,
// so the app can learn that this listener likes ghazals on rainy nights but Punjabi pop on sunny mornings.
//
// Scoring a song for a situation (tasteScore):
//   this situation (full weight) + same weather at another time of day / same time in other weather (part)
//   + everything (a little) — artist weights fade with time since they were last heard (half-life 45 days)
//   + liked + the listener's Spotify top artists − songs heard in the last hours/days (any session).
import { load, save } from './storage.js'
import { contextOf, emptyModel, learnPlay, LIKE, MORE, NOT_FOR_ME, playValue, scoreSong, whySong } from '../recs/model.js'
import { songKey } from '../recs/clean.js'
import { engineName, patterns } from '../recs/patterns.js'

const KEY = 'musicTaste'
const LIMIT = 5
const DECAY = 0.97
const MAX_KEYS = 120
const DAY = 86400e3
const HALF_LIFE = 45 * DAY
const MAX_LIKED = 300
const MAX_RECENT = 80

let state = load(KEY, { buckets: {}, liked: {} })
if (!state.buckets) state = { buckets: {}, liked: {} }
state.recent ||= {}

/** Settings → Privacy: off means nothing is learned from listening and nothing learned is used. */
export const personal = () => load('settings', null)?.personal !== false
let festival = null
export const setTasteFestival = (id) => { festival = id || null }
const learn = (bucket, track, value) => { learnPlay((state.m ||= emptyModel()), track, value, contextOf(bucket, festival)) }

const bump = (map, k, delta) => {
  if (!k) return
  map[k] = Math.max(-LIMIT, Math.min(LIMIT, (map[k] || 0) * DECAY + delta))
  const keys = Object.keys(map)
  if (keys.length > MAX_KEYS) {
    keys.sort((a, b) => Math.abs(map[a]) - Math.abs(map[b])).slice(0, keys.length - MAX_KEYS).forEach((x) => delete map[x])
  }
}

// Main artist as people say it: "Pritam, Arijit Singh" → "Pritam"; YouTube channel suffixes dropped.
export const mainArtist = (artist = '') => artist.split(/,|&| x | feat\.? | ft\.? /i)[0].replace(/\s*(- Topic|VEVO|Official)$/i, '').trim()
const artistKey = (track) => (track.artist || '').toLowerCase()

function apply(bucket, track, delta) {
  const key = artistKey(track)
  if (key) (state.names ||= {})[key] = mainArtist(track.artist)
  for (const b of [bucket, '*']) {
    const entry = (state.buckets[b] ||= { tags: {}, artists: {}, tracks: {} })
    if (delta > 0) entry.plays = (entry.plays || 0) + 1
    for (const t of (track.tags || []).slice(0, 6)) bump(entry.tags, t, delta)
    bump(entry.artists, key, delta)
    bump(entry.tracks, track.id, delta)
    if (track.lang) bump(entry.tags, `lang:${track.lang}`, delta * 0.5)
    if (key) { entry.when ||= {}; entry.when[key] = Date.now(); trimWhen(entry) }
    entry.at = Date.now() // newest copy of a situation wins when devices merge (mergeTaste)
  }
  save(KEY, state)
}
function trimWhen(entry) {
  for (const k of Object.keys(entry.when)) if (entry.artists[k] == null) delete entry.when[k]
}

export function recordSkip(bucket, track, secs = 15) {
  if (!personal()) return
  learn(bucket, track, playValue({ skip: true, secs }))
  apply(bucket || '*', track, secs < 10 ? -1.4 : -0.7) // in the first seconds it's a clear no; later a mild one
}
export function recordComplete(bucket, track) {
  if (!personal()) return
  learn(bucket, track, playValue({ skip: false }))
  apply(bucket || '*', track, 1)
}

// "More like this" / "Not for me". Not for me leaves this one song out of mixes; its artist only drops a little.
const tuneSubs = new Set()
export function onTuned(fn) { tuneSubs.add(fn); return () => tuneSubs.delete(fn) }
export const tuned = (track) => state.no?.[songKey(track)] ? 'no' : state.more?.[songKey(track)] ? 'more' : null
export const isBlocked = (track) => Boolean(state.no?.[songKey(track)])
export const blockedSongs = () => Object.entries(state.no || {}).map(([key, v]) => ({ key, ...v })).sort((a, b) => b.at - a.at)
export function tune(bucket, track, what) {
  const key = songKey(track)
  const was = tuned(track)
  state.no ||= {}; state.more ||= {}
  delete state.no[key]; delete state.more[key]
  if (what && what !== was) {
    const map = what === 'no' ? state.no : state.more
    map[key] = { t: String(track.title).slice(0, 120), a: String(track.artist || '').slice(0, 80), at: Date.now() }
    const keys = Object.keys(map)
    if (keys.length > 200) keys.sort((a, b) => map[a].at - map[b].at).slice(0, keys.length - 200).forEach((k) => delete map[k])
    learn(bucket, track, what === 'no' ? NOT_FOR_ME : MORE)
    apply(bucket || '*', track, what === 'no' ? -1 : 2)
  } else save(KEY, state)
  tuneSubs.forEach((fn) => { try { fn() } catch { /* keep notifying */ } })
}
export function unblock(key) { delete state.no?.[key]; save(KEY, state); tuneSubs.forEach((fn) => fn()) }

/** One honest sentence on why a song is offered, or null. */
export const why = (bucket, track) => (personal() ? whySong((state.m ||= emptyModel()), track, bucket, { liked: Boolean(state.liked[track.id]), patterns: patterns() }) : null)

/** Everything needed to play a liked song again later (For you), not just its name. */
const likedEntry = (t) => ({
  title: t.title, artist: t.artist, at: Date.now(), source: t.source, uri: t.uri || null,
  artworkSmall: t.artworkSmall || '', artwork: t.artwork || '', pageUrl: t.pageUrl || '', duration: t.duration || 0, lang: t.lang || null,
})
export const isLiked = (id) => Boolean(state.liked[id])
export function toggleLike(bucket, track) {
  const liked = !state.liked[track.id]
  if (liked) {
    state.liked[track.id] = { ...likedEntry(track), bucket: bucket || '*' }
    const ids = Object.keys(state.liked)
    if (ids.length > MAX_LIKED) ids.sort((a, b) => (state.liked[a].at || 0) - (state.liked[b].at || 0)).slice(0, ids.length - MAX_LIKED).forEach((id) => delete state.liked[id])
  } else delete state.liked[track.id]
  if (personal()) { learn(bucket, track, liked ? LIKE : -1); apply(bucket || '*', track, liked ? 2 : -2) } else save(KEY, state)
  likesChanged()
  return liked
}

// Listeners for the Liked songs list (a like/unlike here, or likes arriving from the account).
const likeSubs = new Set()
export function onLikesChanged(fn) { likeSubs.add(fn); return () => likeSubs.delete(fn) }
function likesChanged() { likeSubs.forEach((fn) => { try { fn() } catch { /* keep notifying */ } }) }

const likedAsTrack = (id, l) => ({ id, ...l, tags: [], videoId: l.source === 'youtube' ? id.replace(/^yt:/, '') : undefined })

/** The Liked songs playlist for one service ('youtube' | 'spotify'), newest like first, ready to play. */
export function likedTracks(source) {
  return Object.entries(state.liked)
    .filter(([id, l]) => id && l.source === source && (source !== 'spotify' || l.uri))
    .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
    .map(([id, l]) => likedAsTrack(id, l))
}

/** Situations that share the weather or the time of day with `bucket` ("rain:evening" ↔ "rain:night", "cloud:evening"). */
function neighbours(bucket) {
  const [sky, part] = (bucket || '').split(':')
  if (!part) return []
  return Object.keys(state.buckets).filter((b) => b !== bucket && b !== '*').map((b) => {
    const [s, p] = b.split(':')
    return s === sky ? [b, 0.5] : p === part ? [b, 0.3] : null
  }).filter(Boolean)
}

const freshness = (entry, key) => {
  const at = entry.when?.[key]
  return at ? Math.max(0.3, 0.5 ** ((Date.now() - at) / HALF_LIFE)) : 0.7 // older data had no dates
}

/** Learned preference for a track in a situation: roughly −4 … +4. */
export function tasteScore(bucket, track) {
  if (!personal()) return -recentPenalty(track.id)
  let s = 0
  const key = artistKey(track)
  // The new engine ranks only once it has won the test on hidden plays (recs/patterns.js); until then the current one.
  if (engineName() === 'new') {
    s = scoreSong((state.m ||= emptyModel()), track, contextOf(bucket, festival), patterns())
    if (state.liked[track.id]) s += 1
    if (external.size && (track.artist || '').split(/,|&/).some((a) => external.has(a.trim().toLowerCase()))) s += 0.6
    return s - recentPenalty(track.id)
  }
  for (const [b, w] of [[bucket, 1], ...neighbours(bucket), ['*', 0.4]]) {
    const e = state.buckets[b]
    if (!e) continue
    const tags = (track.tags || []).slice(0, 6)
    const tagScore = tags.reduce((a, t) => a + (e.tags[t] || 0), 0) / Math.max(1, Math.sqrt(tags.length))
    const langScore = track.lang ? (e.tags[`lang:${track.lang}`] || 0) : 0
    s += w * (0.25 * tagScore + 0.15 * langScore + 0.4 * (e.artists[key] || 0) * freshness(e, key) + 0.5 * (e.tracks[track.id] || 0))
  }
  if (state.liked[track.id]) s += 1.5
  if (external.size && (track.artist || '').split(/,|&/).some((a) => external.has(a.trim().toLowerCase()))) s += 0.8
  return s - recentPenalty(track.id)
}

// Artists the listener follows elsewhere (their Spotify top artists): a gentle boost in ranking.
let external = new Set()
// Top artists replace the list; artists from the listener's own playlists are added to it (this session).
const fromPlaylists = new Set()
export const setExternalArtists = (names = []) => { external = new Set([...names.map((n) => n.toLowerCase()), ...fromPlaylists]) }
export const addExternalArtists = (names = []) => {
  for (const n of names) { if (n) { fromPlaylists.add(n.toLowerCase()); external.add(n.toLowerCase()) } }
}
export const externalArtists = () => [...external]

// Which mixes a listener actually plays from, per situation (and in similar ones), to order the mix cards.
const mixKey = (name) => (name || '').replace(/^.*· /, '· ') // "Hindi · lofi" and "Bengali · lofi" share "· lofi"
export function recordMixUse(bucket, mixName) {
  if (!mixName) return
  for (const b of [bucket || '*', '*']) {
    const e = (state.buckets[b] ||= { tags: {}, artists: {}, tracks: {} })
    bump((e.mixes ||= {}), mixKey(mixName), 1)
    bump(e.mixes, mixName, 0.5)
  }
  save(KEY, state)
}
export function mixScore(bucket, mixName) {
  let s = 0
  for (const [b, w] of [[bucket, 1], ...neighbours(bucket), ['*', 0.2]]) {
    const m = state.buckets[b]?.mixes
    if (m) s += w * ((m[mixKey(mixName)] || 0) + (m[mixName] || 0))
  }
  return s
}

/** Songs played through (or liked) in a situation. */
export const playsIn = (bucket) => (!personal() ? 0 : state.buckets[bucket]?.plays || 0)

/** Best-liked artists in a situation, strongest first: [{ name, score }]. Only clearly positive ones. */
export function topArtists(bucket, k = 3, min = 1.5) {
  const e = personal() && state.buckets[bucket]
  if (!e) return []
  return Object.entries(e.artists).map(([key, v]) => [key, v * freshness(e, key)]).filter(([, v]) => v >= min * 0.7)
    .sort((a, b) => b[1] - a[1]).slice(0, k)
    .map(([key, score]) => ({ name: state.names?.[key] || mainArtist(key.replace(/\b\w/g, (c) => c.toUpperCase())), score }))
}

/** Liked songs that can be played again, best for this situation first. */
export function likedForNow(bucket, k = 3) {
  return Object.entries(state.liked).filter(([id, l]) => l.source && (l.source !== 'spotify' || l.uri) && id)
    .map(([id, l]) => likedAsTrack(id, l))
    .map((t) => ({ t, s: tasteScore(bucket, t) + (t.bucket === bucket ? 1 : 0) }))
    .filter((x) => recentPenalty(x.t.id) < 1 && !isBlocked(x.t))
    .sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.t)
}

/** True when this listener has no history with the track or its artist: a candidate "discovery" pick. */
export function isUnheard(track) {
  const e = state.buckets['*']
  if (state.liked[track.id]) return false
  return !e || (e.tracks[track.id] == null && e.artists[artistKey(track)] == null)
}

// Variety: what has played this session, plus a short memory across sessions so yesterday's songs
// don't come straight back at the top.
const played = new Set()
export function markPlayed(id) {
  if (!id) return
  played.add(id)
  state.recent[id] = Date.now()
  const ids = Object.keys(state.recent)
  if (ids.length > MAX_RECENT) ids.sort((a, b) => state.recent[a] - state.recent[b]).slice(0, ids.length - MAX_RECENT).forEach((x) => delete state.recent[x])
  save(KEY, state)
}
export const playedThisSession = (id) => played.has(id)
function recentPenalty(id) {
  const at = state.recent[id]
  if (!at) return 0
  const age = Date.now() - at
  const p = age < 6 * 3600e3 ? 1.2 : age < 2 * DAY ? 0.5 : 0
  return state.liked[id] ? p / 2 : p
}

/** Liked songs from the listener's account, merged with this device's. Returns the merged map. */
export function mergeLikes(cloud) {
  state.liked = { ...state.liked, ...(cloud || {}) }
  save(KEY, state, { from: 'cloud' })
  likesChanged()
  return state.liked
}
export const likedSongs = () => state.liked

/** What the account keeps of the learned taste (likes are synced separately). */
export const tasteForSync = () => ({ buckets: state.buckets, names: state.names || {}, recent: state.recent, m: state.m || null, no: state.no || {}, more: state.more || {} })

/**
 * Taste from the listener's account merged with this device's, so every device ranks songs the same way.
 * Per situation the more recently updated copy wins; recently-played marks and artist names are combined.
 */
export function mergeTaste(cloud) {
  if (!cloud?.buckets) return
  const buckets = { ...state.buckets }
  for (const [b, entry] of Object.entries(cloud.buckets)) {
    if (!buckets[b] || (entry.at || 0) > (buckets[b].at || 0)) buckets[b] = entry
  }
  const recent = { ...(cloud.recent || {}) }
  for (const [id, at] of Object.entries(state.recent)) recent[id] = Math.max(at, recent[id] || 0)
  // The newer engine's memory: the copy that has heard more. Not for me / More like this: both devices' choices.
  const m = (cloud.m?.n || 0) > (state.m?.n || 0) ? cloud.m : state.m
  state = { ...state, m, no: { ...(cloud.no || {}), ...(state.no || {}) }, more: { ...(cloud.more || {}), ...(state.more || {}) }, buckets, names: { ...(cloud.names || {}), ...(state.names || {}) }, recent }
  save(KEY, state, { from: 'cloud' })
}

export function resetTaste() { state = { buckets: {}, liked: {}, recent: {} }; save(KEY, state); likesChanged() }
