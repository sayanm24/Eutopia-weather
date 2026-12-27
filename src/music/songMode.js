// The mode of the song playing: worked out at once from its name, then again when more is known about it. A mode the
// listener picks is kept for that song.
import { load, save } from '../utils/storage.js'
import { songInfo, songKey } from '../recs/clean.js'
import { apiUrl } from '../native.js'
import { autoBeat, onAutoBeat } from './autoBeat.js'
import { MODES, modeOf } from './modes.js'

const KEY = 'songModes' // song key → the listener's own choice
const TAGS = 'songTags' // song key → words about it, so each song is asked for once
const subs = new Set()
const asked = new Set()
const keep = (name, key, value, max) => { const all = load(name, {}); delete all[key]; if (value) all[key] = value; const k = Object.keys(all); k.slice(0, Math.max(0, k.length - max)).forEach((x) => delete all[x]); save(name, all) }
const tell = () => subs.forEach((f) => f())
export const onSongMode = (fn) => { subs.add(fn); return () => subs.delete(fn) }
onAutoBeat(tell)

/** { id, own, sure } */
export function songMode(track) {
  if (!track) return { id: 'chill', sure: false }
  const key = songKey(track)
  const own = load(KEY, {})[key]
  if (MODES[own]) return { id: own, own: true, sure: true }
  return modeOf(track, { tags: load(TAGS, {})[key], ears: autoBeat(track)?.mood })
}
export function chooseMode(track, id) { keep(KEY, songKey(track), MODES[id] ? id : null, 300); tell() }

export async function learnMode(track) {
  if (!track || track.placeholder || !track.title) return
  const key = songKey(track)
  if (asked.has(key) || load(TAGS, {})[key]) return
  asked.add(key)
  try {
    const q = new URLSearchParams({ title: track.title.slice(0, 120), artist: songInfo(track.title, track.artist).artist })
    if (track.source === 'youtube' && track.videoId) q.set('video', track.videoId)
    const res = await fetch(apiUrl(`/api/music/feel?${q}`), { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return
    const { tags } = await res.json()
    if (tags?.length) { keep(TAGS, key, tags, 80); tell() }
  } catch { /* the name alone still decides */ }
}
