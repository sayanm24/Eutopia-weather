// Made-up listening for building and testing the scripts. Every listener, singer and song here is invented.
import { seeded } from './listening.mjs'

const SCENES = {
  monsoon: { lang: 'hi', artists: ['Neel Varsha', 'Ira Barkha', 'Kavi Sawan', 'Meher Ghata'], words: ['Baarish', 'Bheegi Raat', 'Boondein', 'Kaale Badal', 'Khidki', 'Chai Aur Tum', 'Saawan'] },
  indie: { lang: 'en', artists: ['Paper Harbour', 'The Slow Lamps', 'Juno Ferris', 'Northline'], words: ['Glasshouse', 'Low Tide', 'Winter Coat', 'Halfway Home', 'Old Maps', 'Kite Season', 'Ferry Lights'] },
  dance: { lang: 'hi', artists: ['DJ Rangeela', 'Tara Dhoom', 'Bindaas Band', 'Zoya Beat'], words: ['Nacho Re', 'Dhoop Dhamaka', 'Full Volume', 'Garmi', 'Aaj Ki Party', 'Dilli Drive', 'Latka'] },
  bangla: { lang: 'bn', artists: ['Shiuli Sen Trio', 'Ajoy Nodi', 'Megh Brishti', 'Dola Kotha'], words: ['Shohor', 'Nodir Gaan', 'Kuasha', 'Bikel Bela', 'Ekla Chhad', 'Pujor Alo', 'Brishti Dupur'] },
}
const WRITE = [(t, a) => [t, a], (t, a) => [`${t} (Official Music Video)`, a], (t, a) => [`${a} - ${t} | Lyrical`, `${a} - Topic`], (t, a) => [`${t} - From "Megh"`, `${a}, Various`]]

/** Raw day documents shaped like Firestore's, for 24 invented listeners. */
export function sampleDocs({ listeners = 24, plays = 90, seed = 'sky' } = {}) {
  const rnd = seeded(seed)
  const pick = (a) => a[Math.floor(rnd() * a.length)]
  const names = Object.keys(SCENES)
  const songs = names.flatMap((s) => SCENES[s].artists.flatMap((a, ai) => SCENES[s].words.map((w, wi) => ({ scene: s, artist: a, title: ai % 2 ? `${w} ${['Again', 'Tonight', 'Slowly'][wi % 3]}` : w, lang: SCENES[s].lang, good: rnd() }))))
  const days = new Map()
  for (let u = 0; u < listeners; u++) {
    const main = names[u % names.length]; const second = pick(names)
    const rainOnly = u % 3 === 0 // some like the monsoon songs only when it rains
    const fav = new Set(SCENES[main].artists.filter(() => rnd() < 0.6)); if (!fav.size) fav.add(SCENES[main].artists[0])
    let at = Date.UTC(2026, 9, 1, 4) + u * 7e6
    const n = Math.round(plays * (0.4 + rnd() * 1.2))
    for (let i = 0; i < n; i++) {
      at += (rnd() < 0.7 ? 4 : 400) * 60e3 * (0.6 + rnd())
      const wet = rnd() < 0.35
      const r = rnd()
      const pool = songs.filter((s) => (r < 0.5 ? s.scene === main : r < 0.7 ? s.scene === second : true))
      const s = pick(pool)
      let like = 0.12 + 0.45 * (s.scene === main) + 0.25 * fav.has(s.artist) + 0.12 * (s.scene === second) + 0.2 * (s.good - 0.5)
      if (rainOnly && s.scene === 'monsoon') like += wet ? 0.2 : -0.25
      const ok = rnd() < like
      const [t, a] = pick(WRITE)(s.title, s.artist)
      const d = new Date(at + 5.5 * 3600e3); const date = d.toISOString().slice(0, 10)
      const id = `person-${u}|${date}`
      if (!days.has(id)) days.set(id, { uid: `person-${u}`, date, plays: [] })
      const h = d.getUTCHours()
      const part = h < 5 || h >= 21 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'
      days.get(id).plays.push({ t, a, s: ok ? 190 + Math.round(rnd() * 40) : Math.round(rnd() * 28), skip: !ok, src: rnd() < 0.7 ? 'youtube' : 'spotify', at: Math.round(at), ...(i > n / 2 ? { w: `${wet ? 'rain' : 'sun'}:${part}`, l: s.lang, d: 215, o: rnd() < 0.8 ? 'mix' : 'search' } : {}) })
    }
  }
  return [...days.values()]
}
