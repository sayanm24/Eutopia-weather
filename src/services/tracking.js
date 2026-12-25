// Activity record for signed-in users (stated in the Privacy Policy, section "What we record").
// One Firestore document per user per day: users/{uid}/days/{yyyy-mm-dd}
//   { date, appSeconds, musicSeconds, musicByHour: { '0'..'23': seconds }, plays: [{ t, a, s, skip, src, at, w, l, d, o, x }], updatedAt }
// Time is counted on a 15 s tick: app time only while the tab is visible, music time while a song is playing.
// Everything is buffered in memory and written about once a minute, and when the page is hidden or closed.
import { load } from '../utils/storage.js'

const TICK = 15000
const FLUSH = 60000
const MAX_GAP = 20 // seconds; a longer gap means the device slept, which isn't time spent

let session = null // { db, F, uid }
let musicPlaying = false
let lastTick = Date.now()
let pending = {} // date → { app, music, hours: {h: s}, plays: [] }
let timers = []

const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const bucket = (d = new Date()) => (pending[dayKey(d)] ||= { app: 0, music: 0, hours: {}, plays: [] })

function tick() {
  const now = Date.now()
  const gap = Math.min(MAX_GAP, (now - lastTick) / 1000)
  lastTick = now
  if (!session || gap <= 0) return
  const d = new Date()
  const b = bucket(d)
  if (document.visibilityState === 'visible') b.app += gap
  if (musicPlaying) {
    b.music += gap
    const h = String(d.getHours())
    b.hours[h] = (b.hours[h] || 0) + gap
  }
}

async function flush() {
  tick()
  if (!session) return
  const { db, F, uid } = session
  const batch = pending
  pending = {}
  await Promise.all(Object.entries(batch).map(async ([date, b]) => {
    const app = Math.round(b.app)
    const music = Math.round(b.music)
    if (!app && !music && !b.plays.length) return
    const data = { date, updatedAt: F.serverTimestamp() }
    if (app) data.appSeconds = F.increment(app)
    if (music) data.musicSeconds = F.increment(music)
    const hours = Object.fromEntries(Object.entries(b.hours).map(([h, s]) => [h, Math.round(s)]).filter(([, s]) => s > 0))
    if (Object.keys(hours).length) data.musicByHour = Object.fromEntries(Object.entries(hours).map(([h, s]) => [h, F.increment(s)]))
    if (b.plays.length) data.plays = F.arrayUnion(...b.plays)
    try {
      await F.setDoc(F.doc(db, 'users', uid, 'days', date), data, { merge: true })
    } catch {
      // Keep it for the next attempt (offline, or a brief Firestore hiccup).
      const back = (pending[date] ||= { app: 0, music: 0, hours: {}, plays: [] })
      back.app += b.app; back.music += b.music; back.plays.push(...b.plays)
      for (const [h, s] of Object.entries(b.hours)) back.hours[h] = (back.hours[h] || 0) + s
    }
  }))
}

const onHide = () => { if (document.visibilityState === 'hidden') flush() }

/** Starts recording for a signed-in user. Returns a stop function (flushes what's left). */
export function startTracking({ db, F }, uid) {
  stopTimers()
  session = { db, F, uid }
  pending = {}
  lastTick = Date.now()
  timers = [setInterval(tick, TICK), setInterval(flush, FLUSH)]
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', flush)
  return async () => {
    await flush()
    stopTimers()
    session = null
  }
}

function stopTimers() {
  timers.forEach(clearInterval)
  timers = []
  document.removeEventListener('visibilitychange', onHide)
  window.removeEventListener('pagehide', flush)
}

/** The player reports whether music is playing right now. */
export function setMusicPlaying(on) {
  if (on === musicPlaying) return
  tick() // close the previous stretch before switching
  musicPlaying = on
}

/** One song finished, skipped or replaced: title, artist, seconds actually played. */
// w = weather and time of day ("rain:evening"), l = song language, d = song length, o = where it was started from,
// x = personalisation is off, so the play is never used for recommendations (scripts/export-listening.mjs skips it).
const FROM = ['mix', 'search', 'playlist', 'liked']
export function recordPlay(track, seconds, skipped, { bucket: moment, duration, from } = {}) {
  if (!session || !track) return
  bucket().plays.push({
    t: String(track.title || '').slice(0, 200),
    a: String(track.artist || '').slice(0, 200),
    s: Math.max(0, Math.round(seconds || 0)),
    skip: Boolean(skipped),
    src: track.source === 'spotify' ? 'spotify' : 'youtube',
    at: Date.now(),
    ...(/^[a-z]+:[a-z]+$/.test(moment || '') ? { w: moment } : {}),
    ...(track.lang ? { l: String(track.lang).slice(0, 5) } : {}),
    ...(duration > 0 ? { d: Math.round(duration) } : {}),
    ...(FROM.includes(from) ? { o: from } : {}),
    ...(load('settings', null)?.personal === false ? { x: 1 } : {}),
  })
}
