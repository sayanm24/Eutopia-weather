// The tempo, beats and feeling of a song, looked up by its name. No sound is ever read. Deezer's open catalogue answers first
// with the tempo. MusicBrainz names the recording and AcousticBrainz (open data, CC0, up to 2022) keeps the exact time of
// every beat for it: those beats correct the tempo when the cut matches, and stand in when Deezer has nothing.
const UA = 'SkyHaze/1.0 ( https://eutopia-weather.vercel.app )'
const AB = 'https://acousticbrainz.org/api/v1'
// MusicBrainz takes one question a second from an address; asking faster is what makes it answer "busy".
let mbNext = 0
async function mbTurn() { const now = Date.now(); const at = Math.max(now, mbNext); mbNext = at + 1100; if (at > now) await wait(at - now) }

const wait = (ms) => new Promise((r) => { setTimeout(r, ms) })

/** Answer as JSON. "Busy" gets one more try. null = not there; throws when the service can't be reached. */
async function read(url, get, tries = 2) {
  for (let i = 0; i < tries; i++) {
    if (url.startsWith('https://musicbrainz.org/')) await mbTurn()
    const res = await get(url, { signal: AbortSignal.timeout(6000), headers: { 'user-agent': UA } }).catch(() => null)
    if (res?.ok) return res.json()
    if (res && res.status !== 503 && res.status !== 429) return null
    if (i < tries - 1) await wait(900)
  }
  throw new Error('busy')
}

const quote = (s) => encodeURIComponent(`"${s.replace(/["\\]/g, ' ')}"`)
/** Recordings that may be this song. MusicBrainz is often busy for a second, so it is asked patiently. */
async function recordings(title, artist, get) {
  const d = await read(`https://musicbrainz.org/ws/2/recording?fmt=json&limit=25&query=recording:${quote(title)}%20AND%20artist:${quote(artist)}`, get, 3)
  return (d?.recordings || []).filter((r) => r.score >= 80).map((r) => r.id)
}

/** Of several analysed copies, the one whose length is closest to the song playing. */
export function pick(low, dur) {
  const all = Object.entries(low || {}).filter(([k, v]) => k.length === 36 && v).flatMap(([id, v]) => Object.entries(v).map(([n, d]) => ({ id, n, bpm: d?.rhythm?.bpm, length: d?.metadata?.audio_properties?.length })))
    .filter((d) => d.bpm > 40 && d.bpm < 240)
  const far = (d) => (dur && d.length ? Math.abs(d.length - dur) : 999)
  const best = all.sort((x, y) => far(x) - far(y))[0]
  // The same recording has the same length. Another cut (a video with an intro) keeps the tempo but not the moments.
  return best ? { ...best, exact: far(best) <= 2.5 } : null
}

/** What the listening models heard, 0..1 each. Often wrong alone, so the player only leans on clear answers. */
export function feeling(high) {
  const h = Object.values(high || {}).map((v) => v?.['0']?.highlevel).find(Boolean)
  if (!h) return null
  return Object.fromEntries([['mood_aggressive', 'aggressive'], ['mood_party', 'party'], ['mood_relaxed', 'relaxed'], ['mood_happy', 'happy'], ['mood_sad', 'sad']].map(([n, k]) => [k, Math.round((h[n]?.all?.[k] ?? 0.5) * 100) / 100]))
}

/** Words listeners gave the artist (genres), from MusicBrainz. */
export async function artistTags(artist, get = fetch) {
  if (!artist) return []
  const d = await read(`https://musicbrainz.org/ws/2/artist?fmt=json&limit=1&query=artist:${quote(artist)}`, get, 2)
  const a = d?.artists?.[0]
  return a?.score >= 95 ? (a.tags || []).filter((t) => t.count > 0).sort((x, y) => y.count - x.count).slice(0, 8).map((t) => String(t.name).slice(0, 40)) : []
}

/** The tempo from Deezer: strong on new and Hindi songs, but it doesn't say when each beat falls. null = not known; throws when busy. */
export async function findTempo({ title, artist, dur }, get = fetch) {
  const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
  const want = words(title); if (!artist || !want.size) return null // a title alone finds too many other songs
  const who = words(artist)
  const ask = async (path) => { const d = await read(`https://api.deezer.com/${path}`, get); if (d?.error?.code === 4) throw new Error('busy'); return d } // 4 = too many questions, sent as a normal answer
  const d = await ask(`search?limit=8&q=${encodeURIComponent(`${title} ${artist}`.slice(0, 120))}`)
  const off = (t) => (dur && t.duration ? Math.abs(t.duration - dur) : 99)
  const same = (t) => [...words(t.artist?.name)].some((w) => who.has(w))
  const fits = (d?.data || []).filter((t) => { const h = words(t.title); return [...want].filter((w) => h.has(w)).length / want.size >= 0.6 && (same(t) ? !dur || !t.duration || off(t) < 25 : off(t) <= 3) })
    .sort((a, b) => same(b) - same(a) || off(a) - off(b))
  for (const t of fits.slice(0, 2)) { const x = await ask(`track/${Number(t.id)}`); if (x?.bpm > 50 && x.bpm < 220) return { bpm: Math.round(x.bpm * 10) / 10, exact: false, beats: null, mood: null } }
  return null
}

/** What AcousticBrainz measured: { bpm, exact, beats, mood } or null. beats: seconds, only when the cut matches. */
async function findExact({ title, artist, dur }, get) {
  if (!artist) return null
  const ids = (await recordings(title, artist, get)).join(';')
  if (!ids) return null
  const best = pick(await read(`${AB}/low-level?recording_ids=${ids}&features=rhythm.bpm;metadata.audio_properties.length`, get), dur)
  if (!best) return null
  const [full, high] = await Promise.all([
    best.exact ? read(`${AB}/${best.id}/low-level?n=${best.n}`, get) : null,
    read(`${AB}/high-level?recording_ids=${best.id}`, get).catch(() => null),
  ])
  const beats = full?.rhythm?.beats_position
  const good = Array.isArray(beats) && beats.length > 16
  return { bpm: Math.round(best.bpm * 10) / 10, exact: good, beats: good ? beats.map((b) => Math.round(b * 100) / 100) : null, mood: feeling(high) }
}

/** Exact beats win. Without them Deezer's tempo stays, with the feeling from AcousticBrainz; its tempo is only the stand-in. */
export const merge = (tempo, exact) => (exact?.exact || !tempo ? exact || tempo || null : { ...tempo, mood: exact?.mood || null })

/** Everything known about a song. Never throws: later = a database was busy, so a better answer may come if asked again. */
export async function findBeat(song, get = fetch, { tempo = () => findTempo(song, get), limit = 14000 } = {}) {
  const busy = Symbol('busy'); let timer
  const slow = new Promise((r) => { timer = setTimeout(() => r(busy), limit) })
  const safe = (job) => Promise.race([Promise.resolve().then(job).catch(() => busy), slow])
  const [t, e] = await Promise.all([safe(tempo), safe(() => findExact(song, get))])
  clearTimeout(timer)
  const beat = merge(t === busy ? null : t, e === busy ? null : e)
  return { beat, later: e === busy || (t === busy && !beat?.exact) }
}
