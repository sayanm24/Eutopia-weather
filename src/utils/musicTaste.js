// Per-listener taste, learned on this device (the play/skip record in the account is separate: services/tracking.js); the list of liked
// songs (`liked`) is also synced to the listener's account when they are signed in (services/userSync.js).
//
// Signals: a skip in the first 30 s counts against a track's tags and artist, playing it through counts
// for them, a like counts double. Weights are kept per weather situation ("rain:evening") and globally,
// so the app can learn that this listener likes ghazals on rainy nights but Punjabi pop on sunny mornings.
import { load, save } from './storage.js'

const KEY = 'musicTaste'
const LIMIT = 5
const DECAY = 0.97
const MAX_KEYS = 120

let state = load(KEY, { buckets: {}, liked: {} })
if (!state.buckets) state = { buckets: {}, liked: {} }

const bump = (map, k, delta) => {
  if (!k) return
  map[k] = Math.max(-LIMIT, Math.min(LIMIT, (map[k] || 0) * DECAY + delta))
  const keys = Object.keys(map)
  if (keys.length > MAX_KEYS) {
    keys.sort((a, b) => Math.abs(map[a]) - Math.abs(map[b])).slice(0, keys.length - MAX_KEYS).forEach((x) => delete map[x])
  }
}

function apply(bucket, track, delta) {
  for (const b of [bucket, '*']) {
    const entry = (state.buckets[b] ||= { tags: {}, artists: {}, tracks: {} })
    for (const t of (track.tags || []).slice(0, 6)) bump(entry.tags, t, delta)
    bump(entry.artists, (track.artist || '').toLowerCase(), delta)
    bump(entry.tracks, track.id, delta)
    if (track.lang) bump(entry.tags, `lang:${track.lang}`, delta * 0.5)
  }
  save(KEY, state)
}

export const recordSkip = (bucket, track) => apply(bucket || '*', track, -1)
export const recordComplete = (bucket, track) => apply(bucket || '*', track, 1)

export const isLiked = (id) => Boolean(state.liked[id])
export function toggleLike(bucket, track) {
  const liked = !state.liked[track.id]
  if (liked) state.liked[track.id] = { title: track.title, artist: track.artist, at: Date.now() }
  else delete state.liked[track.id]
  apply(bucket || '*', track, liked ? 2 : -2)
  return liked
}

/** Learned preference for a track in a situation: roughly −3 … +3. */
export function tasteScore(bucket, track) {
  let s = 0
  for (const [b, w] of [[bucket, 1], ['*', 0.4]]) {
    const e = state.buckets[b]
    if (!e) continue
    const tags = (track.tags || []).slice(0, 6)
    const tagScore = tags.reduce((a, t) => a + (e.tags[t] || 0), 0) / Math.max(1, Math.sqrt(tags.length))
    s += w * (0.25 * tagScore + 0.4 * (e.artists[(track.artist || '').toLowerCase()] || 0) + 0.5 * (e.tracks[track.id] || 0))
  }
  if (state.liked[track.id]) s += 1.5
  return s
}

/** True when this listener has no history with the track or its artist: a candidate "discovery" pick. */
export function isUnheard(track) {
  const e = state.buckets['*']
  if (state.liked[track.id]) return false
  return !e || (e.tracks[track.id] == null && e.artists[(track.artist || '').toLowerCase()] == null)
}

// Variety: what has played this session (memory only — a new session starts fresh).
const played = new Set()
export const markPlayed = (id) => { if (id) played.add(id) }
export const playedThisSession = (id) => played.has(id)

/** Liked songs from the listener's account, merged with this device's. Returns the merged map. */
export function mergeLikes(cloud) {
  state.liked = { ...state.liked, ...(cloud || {}) }
  save(KEY, state, { from: 'cloud' })
  return state.liked
}
export const likedSongs = () => state.liked

export function resetTaste() { state = { buckets: {}, liked: {} }; save(KEY, state) }
