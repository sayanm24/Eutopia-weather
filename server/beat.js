// The beat and feeling of a song, looked up by its name. No sound is ever read: AcousticBrainz (open data, CC0) keeps the
// exact time of every beat for millions of songs, up to 2022. Newer songs have no entry; the player then flows by estimate.
const UA = 'weather-music-client/1.0'
const AB = 'https://acousticbrainz.org/api/v1'
const wait = (ms) => new Promise((r) => { setTimeout(r, ms) })

/** Answer as JSON. "Busy" gets one more try. null = not there; throws when the service can't be reached. */
async function read(url, get, tries = 2) {
  for (let i = 0; i < tries; i++) {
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
  const d = await read(`https://musicbrainz.org/ws/2/recording?fmt=json&limit=25&query=recording:${quote(title)}%20AND%20artist:${quote(artist)}`, get, 5)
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
  const d = await read(`https://musicbrainz.org/ws/2/artist?fmt=json&limit=1&query=artist:${quote(artist)}`, get, 4)
  const a = d?.artists?.[0]
  return a?.score >= 95 ? (a.tags || []).filter((t) => t.count > 0).sort((x, y) => y.count - x.count).slice(0, 8).map((t) => String(t.name).slice(0, 40)) : []
}

/** Deezer's open catalogue knows the tempo of many songs AcousticBrainz never saw, Hindi ones above all. Tempo only, no moments. */
async function tempoOnly(title, artist, dur, get) {
  const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
  const want = words(title); if (!want.size) return null
  const d = await read(`https://api.deezer.com/search?limit=5&q=${encodeURIComponent(`${title} ${artist}`.slice(0, 120))}`, get, 1).catch(() => null)
  const fits = (d?.data || []).filter((t) => { const h = words(t.title); return [...want].filter((w) => h.has(w)).length / want.size >= 0.6 && (!dur || !t.duration || Math.abs(t.duration - dur) < 25) })
  for (const t of fits.slice(0, 2)) { const x = await read(`https://api.deezer.com/track/${Number(t.id)}`, get, 1).catch(() => null); if (x?.bpm > 50 && x.bpm < 220) return { bpm: Math.round(x.bpm * 10) / 10, exact: false, beats: null, mood: null } }
  return null
}

/** { bpm, exact, beats, mood } or null when nobody has analysed this song. beats: seconds, only when the cut matches. */
export async function findBeat({ title, artist, dur }, get = fetch) {
  if (!artist) return null // a title alone finds too many other songs
  const ids = (await recordings(title, artist, get)).join(';')
  if (!ids) return tempoOnly(title, artist, dur, get)
  const best = pick(await read(`${AB}/low-level?recording_ids=${ids}&features=rhythm.bpm;metadata.audio_properties.length`, get), dur)
  if (!best) return tempoOnly(title, artist, dur, get)
  const [full, high] = await Promise.all([
    best.exact ? read(`${AB}/${best.id}/low-level?n=${best.n}`, get).catch(() => null) : null,
    read(`${AB}/high-level?recording_ids=${best.id}`, get).catch(() => null),
  ])
  const beats = full?.rhythm?.beats_position
  const good = Array.isArray(beats) && beats.length > 16
  return { bpm: Math.round(best.bpm * 10) / 10, exact: good, beats: good ? beats.map((b) => Math.round(b * 100) / 100) : null, mood: feeling(high) }
}
