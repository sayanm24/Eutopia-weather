// Finds a song's real beat by itself, for YouTube and Spotify alike (server/beat.js): the tempo first, so the show starts at the
// right speed, then the exact beats when they are known. Final answers are kept, so a song is asked for once.
import { load, save } from '../utils/storage.js'
import { songInfo } from '../recs/clean.js'
import { apiUrl } from '../native.js'

const KEY = 'songBeats' // song key → { at, bpm, exact, offset, beats, mood } or { at, none }
const KEEP = 60
const jobs = new Map()
const settled = new Set() // track ids that need no more asking in this visit
const subs = new Set()
const read = (k) => { const v = load(KEY, {})[k]; return v && Date.now() - v.at < (v.none ? 7 : 120) * 864e5 ? v : null }
/** The Spotify and YouTube cuts of a song differ, so the length is part of its name. */
const keyOf = (track, dur) => `${songInfo(track.title, track.artist).key}|${Math.round((dur || 0) / 3)}`

export const onAutoBeat = (fn) => { subs.add(fn); return () => subs.delete(fn) }
const latest = new Map() // track id → what is known, for this visit
export const autoBeat = (track) => latest.get(track?.id) || null

const wait = (ms) => new Promise((r) => { setTimeout(r, ms) })
function tell(track, beat) {
  const now = beat?.bpm ? beat : null
  if (!now && !latest.get(track.id)) return // nothing new to say
  if (latest.size > 200) { latest.clear(); settled.clear() }
  latest.set(track.id, now); subs.forEach((f) => f(track.id))
}
async function ask(q, extra = '') {
  try { const r = await fetch(apiUrl(`/api/music/beat?${q}${extra}`), { signal: AbortSignal.timeout(20000) }); return r.ok ? await r.json() : null } catch { return null }
}
export async function lookUp(track, dur) {
  if (!track || track.placeholder || !track.title || !(dur > 40 && dur < 1200) || settled.has(track.id)) return
  const key = keyOf(track, dur)
  if (jobs.has(key)) return
  const kept = read(key)
  if (kept) { settled.add(track.id); tell(track, kept); return }
  jobs.set(key, 1)
  try {
    const info = songInfo(track.title, track.artist)
    const q = new URLSearchParams({ title: info.title || track.title, artist: info.artist || '', dur: Math.round(dur) })
    let a = await ask(q, '&quick=1')
    if (a?.beat) tell(track, a.beat)
    // The exact beats come quietly behind it. A busy database is asked again twice, a while apart; the show never waits.
    for (let n = 0; !a?.full && n < 3; n++) {
      if (n) await wait(15000 * n)
      a = await ask(q)
      if (a?.beat) tell(track, a.beat)
    }
    settled.add(track.id)
    if (!a?.full) return // still busy: this visit goes on with what it has, the next one asks again
    const all = load(KEY, {}); delete all[key]; all[key] = { at: Date.now(), ...(a.beat || { none: 1 }) }
    const keys = Object.keys(all); keys.slice(0, Math.max(0, keys.length - KEEP)).forEach((k) => delete all[k])
    save(KEY, all)
  } finally { jobs.delete(key) }
}
