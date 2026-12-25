// One name for one song. YouTube and Spotify write the same song in many ways
// ("Kesariya (From "Brahmastra")", "Kesariya - Lyrical | Arijit Singh"), so history is counted by a clean key.

// Recordings that really are different: kept apart from the original.
const VERSION = /\b(remix|mashup|lo-?fi|slowed|reverb|unplugged|acoustic|live|cover|sped up|instrumental|karaoke|reprise)\b/i
// Only whole phrases: "Full Volume" and "Sad Song" are real names, "Full Video Song" isn't.
const NOISE = /\b((official|full|lyrical|lyrics?|new|latest)\s+)*(official|lyrical|(music |lyrics? |hd )?(video|audio)( song)?|(official|full|video|lyrical) song|with lyrics|visuali[sz]er|original motion picture soundtrack|remaster(ed)?( \d{4})?|\d{4} remaster(ed)?|hd|hq|4k|8k)\b/gi
// Channels that publish for many singers: the channel name says nothing about who sings.
const LABEL = /t-?series|sony music|zee music|saregama|tips (official|music)|yrf|yash raj|venus|eros now|speed records|svf|shemaroo|ultra music|times music|desi music|aditya music|lahari|think music|universal music|warner|records|\bfilms?\b|entertainment|\bmusic$|lyrics?|vibes|channel/i

const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase()
const words = (s) => plain(s).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()

export const isLabel = (artist) => LABEL.test(artist || '')
export const cleanArtist = (artist = '') => String(artist).split(/,|&|\||\/| x | feat\.? | ft\.? | featuring /i)[0]
  .replace(/\s*(- Topic|VEVO|Official( Channel)?)\s*$/i, '').trim()

/** { title, artist, key, artistKey } — `artist` is '' when only a label is known. */
export function songInfo(title, artist) {
  const raw = String(title || '')
  const version = raw.match(VERSION)?.[1]?.toLowerCase().replace('-', '') || ''
  const singer = isLabel(artist) ? '' : cleanArtist(artist)
  const bare = raw.replace(/[([{][^)\]}]*[)\]}]?/g, ' ').replace(/\b(feat|ft)\.? .*$/i, ' ')
  const parts = bare.split(/\s*[|•–—:]\s*|\s+-\s+/).map((p) => p.replace(NOISE, ' ').replace(/^\s*(lyrics?|mv|m\/v|ost|title track)\s*$/i, ' ').replace(/\s+/g, ' ').trim()).filter((p) => words(p))
  // "Ed Sheeran - Perfect": the singer comes first on many channels.
  const a = words(singer)
  const rest = a && parts.length > 1 ? parts.filter((p) => !words(p).startsWith(a) && !(a.startsWith(words(p)) && words(p).length > 3)) : parts
  let name = (rest[0] || parts[0] || bare || raw).replace(VERSION, ' ').replace(/\s+/g, ' ').trim()
  if (!words(name)) name = raw.trim()
  const artistKey = words(singer)
  return { title: name, artist: singer, artistKey, key: `${words(name)}${version ? ` ~${version}` : ''}|${artistKey}` }
}
export const songKey = (track) => songInfo(track?.title, track?.artist).key

/** 'hi' | 'bn' from the script the title is written in; null when it can't be told (Latin letters). */
export const scriptLang = (text = '') => (/[\u0900-\u097f]/.test(text) ? 'hi' : /[\u0980-\u09ff]/.test(text) ? 'bn' : null)

/** The words as counted, or null when they might be private (an address, a number, a link) or aren't a search. */
export function missText(term) {
  const q = String(term || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  return q.length < 2 || q.length > 60 || /@|https?:|www\.|\d[\d\s-]{4,}/.test(q) ? null : q
}
