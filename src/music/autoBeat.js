// Finds a song's real beat by itself, for YouTube and Spotify alike (server/beat.js). Answers are kept, so a song is asked for once.
import { load, save } from '../utils/storage.js'
import { songInfo } from '../recs/clean.js'
import { apiUrl } from '../native.js'

const KEY = 'songBeats' // song key → { at, bpm, exact, offset, beats, mood } or { at, none }
const KEEP = 60
const jobs = new Map()
const tries = new Map()
const subs = new Set()
const read = (k) => { const v = load(KEY, {})[k]; return v && Date.now() - v.at < (v.none ? 7 : 120) * 864e5 ? v : null }
/** The Spotify and YouTube cuts of a song differ, so the length is part of its name. */
const keyOf = (track, dur) => `${songInfo(track.title, track.artist).key}|${Math.round((dur || 0) / 3)}`

export const onAutoBeat = (fn) => { subs.add(fn); return () => subs.delete(fn) }
const latest = new Map() // track id → what is known, for this visit
export const autoBeat = (track) => latest.get(track?.id) || null

export async function lookUp(track, dur) {
  if (!track || track.placeholder || !track.title || !(dur > 40 && dur < 1200) || latest.has(track.id)) return
  const key = keyOf(track, dur)
  if (jobs.has(key)) return
  const done = (v) => { if (latest.size > 200) latest.clear(); latest.set(track.id, v.none ? null : v); subs.forEach((f) => f(track.id)) }
  const kept = read(key)
  if (kept) { done(kept); return }
  jobs.set(key, 1)
  try {
    const info = songInfo(track.title, track.artist)
    const q = new URLSearchParams({ title: info.title || track.title, artist: info.artist || '', dur: Math.round(dur) })
    const res = await fetch(apiUrl(`/api/music/beat?${q}`), { signal: AbortSignal.timeout(20000) })
    if (!res.ok) throw new Error('beat')
    const { beat } = await res.json()
    const v = { at: Date.now(), ...(beat || { none: 1 }) }
    const all = load(KEY, {}); delete all[key]; all[key] = v
    const keys = Object.keys(all); keys.slice(0, Math.max(0, keys.length - KEEP)).forEach((k) => delete all[k])
    save(KEY, all); done(v)
  } catch { // the database is often busy for a moment: two more tries, a while apart
    const n = (tries.get(track.id) || 0) + 1; tries.set(track.id, n)
    if (n < 3) setTimeout(() => lookUp(track, dur), 12000 * n); else latest.set(track.id, null)
  } finally { jobs.delete(key) }
}
