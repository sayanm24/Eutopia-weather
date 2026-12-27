// Song suggestions while typing in the Music search (like YouTube's search box).
// Sources, in order:
//   1. This listener's own songs (liked, any service) and their earlier searches: instant, no network.
//   2. Apple's iTunes Search API: keyless and free (about 20 requests a minute per device, CORS open), good
//      Hindi / Bengali / film coverage. Only the typed text is sent. YouTube is never used here: its search
//      is limited to 100 a day for the whole app.
// Picking a suggestion runs the normal search (YouTube or Spotify) with "<song> <artist>".
import { load, save } from '../utils/storage.js'
import { likedSongs, mainArtist } from '../utils/musicTaste.js'

const RECENT_KEY = 'musicRecentSearches'
const MAX_RECENT = 12
const cache = new Map() // "country|text" → suggestions
let pausedUntil = 0 // iTunes said "too many": local suggestions only for a minute

const norm = (s = '') => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Remembers a search the listener ran (newest first). */
export function rememberSearch(term) {
  const t = term.trim()
  if (!t) return
  const list = load(RECENT_KEY, []).filter((x) => norm(x) !== norm(t))
  save(RECENT_KEY, [t, ...list].slice(0, MAX_RECENT))
}
export const recentSearches = () => load(RECENT_KEY, [])
export function forgetSearch(term) {
  save(RECENT_KEY, load(RECENT_KEY, []).filter((x) => x !== term))
}

// "Kesariya (From "Brahmastra")" → title "Kesariya", film "Brahmastra"
function splitTitle(name = '') {
  const m = /\s*[([]\s*From\s+["“”']?([^"“”')\]]+)["“”']?\s*[)\]]\s*/i.exec(name)
  return m ? { title: name.replace(m[0], ' ').trim(), film: m[1].trim() } : { title: name.trim(), film: '' }
}

/** Instant suggestions from this device: earlier searches and liked songs that match. */
export function localSuggestions(text, max = 4) {
  const q = norm(text)
  const out = []
  for (const t of recentSearches()) {
    if (out.length >= 2) break
    if (!q || norm(t).includes(q)) out.push({ kind: 'recent', key: `r:${t}`, title: t, query: t })
  }
  if (!q) return out.slice(0, max)
  const seen = new Set(out.map((s) => norm(s.query)))
  for (const s of Object.values(likedSongs()).sort((a, b) => (b.at || 0) - (a.at || 0))) {
    if (out.length >= max) break
    const hay = norm(`${s.title} ${s.artist}`)
    if (!hay.includes(q)) continue
    const { title } = splitTitle(s.title)
    const query = `${title} ${mainArtist(s.artist)}`.trim()
    if (seen.has(norm(query))) continue
    seen.add(norm(query))
    out.push({ kind: 'liked', key: `l:${query}`, title, artist: mainArtist(s.artist), query })
  }
  return out
}

/** Song names from iTunes for what's typed so far (empty on any failure). */
export async function onlineSuggestions(text, { country = 'IN', signal } = {}) {
  const q = text.trim()
  if (q.length < 2 || Date.now() < pausedUntil) return []
  const key = `${country}|${norm(q)}`
  if (cache.has(key)) return cache.get(key)
  const url = `https://itunes.apple.com/search?media=music&entity=song&limit=15&country=${country}&term=${encodeURIComponent(q)}`
  let data
  try {
    const res = await fetch(url, { signal })
    if (res.status === 403 || res.status === 429) { pausedUntil = Date.now() + 60e3; return [] }
    if (!res.ok) return []
    data = await res.json()
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    return []
  }
  // Every typed word must start a word of the song, artist or film (the last one may be half typed): iTunes
  // pads short inputs with unrelated chart hits.
  const words = norm(q).split(' ')
  const fits = (hay) => {
    const have = ` ${norm(hay)}`
    return words.every((w) => have.includes(` ${w}`))
  }
  const seen = new Set()
  const out = []
  for (const r of data?.results || []) {
    const { title: full, film } = splitTitle(r.trackName || '')
    const title = full.replace(/\s*[([]\s*(feat|ft)\.?[^)\]]*[)\]]/i, '').trim()
    const artists = r.artistName || ''
    if (!title || !fits(`${title} ${artists} ${film} ${r.collectionName || ''}`)) continue
    // One row per song: versions (Instrumental, Reprise, Remix, "- Rock Version") fold into the first one.
    const base = norm(title.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s+-\s+.*$/, ''))
    if (seen.has(base)) continue
    seen.add(base)
    // The singer the listener typed, if any (iTunes often lists the composer first), else the first name.
    const names = artists.split(/,|&/).map((s) => s.trim()).filter(Boolean)
    const artist = names.find((n) => words.some((w) => w.length > 2 && norm(n).includes(w))) || mainArtist(artists)
    out.push({
      kind: 'song', key: `s:${base}|${norm(artist)}`, title, artist: names.slice(0, 3).join(', '), film,
      art: r.artworkUrl60 || '',
      // The film name finds the original on YouTube better than a composer's name does.
      query: film ? `${title} ${film}` : `${title} ${artist}`,
    })
    if (out.length >= 7) break
  }
  cache.set(key, out)
  if (cache.size > 200) cache.delete(cache.keys().next().value)
  return out
}
