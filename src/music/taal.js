// Indian rhythm for the water. The sound itself is never read (players don't allow it), so what a song is made of is told by its
// language, its mood and its speed; the show then moves in that song's own cycle (taal) in place of a western four.
// hits: [matra (beat) in the cycle, power 0..1, hand]. hand 0 = bayan, the deep left drum · 1 = dayan, the ringing right one.
import { DESI_BPM, DESI_FEEL, desiSong } from './desi.js'

export const TAALS = {
  keherwa: { n: 8, sam: 0, khali: 4, hits: [[0, 1, 0], [1, 0.45, 1], [2, 0.5, 1], [2.5, 0.35, 1], [3, 0.6, 1], [4, 0.5, 1], [5, 0.45, 1], [6, 0.85, 0], [7, 0.55, 1]] }, // dha ge na ti · na ka dhi na
  bhajani: { n: 8, sam: 0, khali: 4, hits: [[0, 1, 0], [1.5, 0.55, 1], [2, 0.6, 1], [3, 0.7, 1], [4, 0.55, 1], [5.5, 0.5, 1], [6, 0.65, 0], [7, 0.6, 1]] }, // the swaying keherwa of bhajan and aarti
  dadra: { n: 6, sam: 0, khali: 3, hits: [[0, 1, 0], [1, 0.5, 1], [2, 0.6, 1], [3, 0.55, 1], [4, 0.45, 1], [5, 0.6, 1]] }, // dha dhi na · dha tu na
  dhol: { n: 8, sam: 0, khali: -1, hits: [[0, 1, 0], [0.75, 0.5, 1], [1.5, 0.75, 1], [2, 0.95, 0], [3, 0.7, 1], [3.5, 0.55, 1], [4, 1, 0], [4.75, 0.5, 1], [5.5, 0.75, 1], [6, 0.95, 0], [7, 0.75, 1], [7.5, 0.7, 1]] }, // chaal: bhangra, baraat, dance floor
  tasha: { n: 8, sam: 0, khali: -1, hits: [[0, 1, 0], [0.5, 0.6, 1], [1, 0.9, 0], [1.75, 0.5, 1], [2, 1, 0], [3, 0.95, 0], [3.5, 0.7, 1], [4, 1, 0], [4.5, 0.6, 1], [5, 0.9, 0], [6, 1, 0], [6.5, 0.8, 1], [7, 0.95, 0], [7.5, 0.85, 1]] }, // war drums: tandav, dhol-tasha, rap and rage
  alaap: { n: 16, sam: 0, khali: 8, hits: [[0, 0.8, 0], [4, 0.35, 1], [8, 0.4, 1], [12, 0.55, 0]] }, // a slow song: the voice leads, the drum only marks the way
}

const SCRIPT = /[\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f\u0a80-\u0aff]/ // Devanagari, Bengali, Gurmukhi, Gujarati
const WORDS = /\b(hindi|bollywood|punjabi|bhojpuri|haryanvi|marathi|gujarati|bengali|desi|filmi|indie india|t series|zee music|yrf|saregama|tips|sony music india|speed records|coke studio bharat|bhajan|aarti|kirtan|chalisa|qawwali|ghazal|sufi|garba|bhangra|dandiya|lavani)\b/
const TONGUE = /\b(hai|hain|tum|tumhe|tera|teri|tere|mera|meri|mere|mujhe|tujhe|dil|ishq|pyaa?r|mohabbat|sanam|saath|nahi|nahin|kya|kyun?|jaana?|jaan|raat|zindagi|duniya|yaa?r|aaj|kal|hum|humko|ho|ka|ki|ke|se|mein|main|tu|jab|kabhi|bhi|aur|chal|dard|khuda|rabb?a?|sajna|sajni|saiyaa?n|piya|bin|wal[ae]|gaya|gayi|karo|kar|ram|shiv|shri|hanuman|krishna|radha|maa|jai|om|deva|mahadev|bholenath)\b/g
const VOICES = /arijit|shreya|jubin|atif|sonu nigam|k k|\bkk\b|neha kakkar|badshah|honey singh|diljit|pritam|rahman|vishal|shekhar|sachin jigar|mithoon|b praak|armaan malik|darshan raval|sunidhi|udit|alka yagnik|kumar sanu|lata|kishore kumar|mohammed rafi|asha bhosle|mukesh|gulzar|anuradha|hariharan|kailash kher|sukhwinder|shankar mahadevan|nusrat|rahat|anuv jain|prateek kuhad|the local train|raftaar|divine|emiway|seedhe maut|krsna|king|guru randhawa|ap dhillon|sidhu|karan aujla|jasleen|mika|benny dayal|himesh|vishal mishra|sachet|parampara|stebin|akhil|hansraj|gulshan kumar|anup jalota|amit trivedi|papon|mohit chauhan|javed ali|palak|dhvani|ritviz|nucleya/
const plain = (v) => String(v || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()

/** Is this an Indian song? By its letters, its words, its singer or the words listeners gave it. */
export function isDesi({ title = '', artist = '' } = {}, tags = []) {
  if (SCRIPT.test(title + artist) || desiSong(title)) return true
  const t = plain(title); const all = `${t} ${tags.map(plain).join(' ')}`
  return WORDS.test(all) || VOICES.test(plain(artist)) || new Set(t.match(TONGUE) || []).size >= 2
}
const THREE = /\b(garba|ghazal|dadra|thumri|qawwali|lori|waltz|khemta|hinch|chaand sifarish|ajeeb dastaan|pehla nasha|lag ja gale|tere bina|o re piya)\b/
/** The cycle for a song, with its name in `id`, or null for songs that aren't Indian. */
export function taalOf(track, mode, tags = []) {
  if (!track || !isDesi(track, tags)) return null
  const name = plain(`${track.title} ${tags.join(' ')}`)
  const known = desiSong(track.title)
  const id = known?.three ? 'dadra' : /tandav|dhol tasha|nashik|war|sher\b|rap\b/.test(name) || mode === 'rage' || mode === 'epic' ? 'tasha'
    : THREE.test(name) ? 'dadra'
      : mode === 'devotional' ? 'bhajani' : mode === 'party' || /bhangra|dhol|baraat|nach|thumka/.test(name) ? 'dhol'
        : mode === 'sad' || mode === 'dreamy' ? 'alaap' : 'keherwa'
  return { id, ...TAALS[id], feel: DESI_FEEL[mode] }
}
/** The strokes that fall between beat k and k + 1: [when 0..1, power, hand]. */
export function strokes(taal, k) {
  const p = ((k % taal.n) + taal.n) % taal.n; const F = taal.n % 4 ? null : taal.feel
  // the pattern of the cycle, weighed by how such songs were found to be played
  return taal.hits.filter((h) => h[0] >= p && h[0] < p + 1).map((h) => [h[0] - p, F ? Math.min(1, h[1] * (0.55 + 0.6 * F[h[2]][Math.round(h[0] * 4) % 16])) : h[1], h[2]])
}
/** The tempo to flow with when nobody has written this song's tempo down: measured, or the middle of its mood. */
export const desiTempo = (track, mode) => (track && isDesi(track) ? desiSong(track.title)?.bpm || DESI_BPM[mode] : 0) || 0
