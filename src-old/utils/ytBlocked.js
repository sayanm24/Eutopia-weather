// YouTube videos that refused to play in our embedded player (bug #60). Record labels can block playback on
// other sites even when the API says "embeddable", and only the player finds out (errors 100/101/150/153).
// Kept on this device and shared with every user through Firestore `ytBlocked/{videoId}`, so a song that
// failed once never shows up again for anyone.
import { load, save } from './storage.js'
import { firebaseEnabled, getFirebase } from '../services/firebase.js'
import { isNative } from '../native.js'

const KEY = 'ytBlocked'
// Labels block playback on addresses they don't know: localhost (dev server, and the Android app's webview) fails
// for songs that play fine on the real site. Failures there are skipped for this session only — never saved
// or shared, so testing can't hide good songs from everyone. The Android app counts too (bug #62): its address
// is ours but not a real website, so its failures must never hide songs from website users.
const LOCAL = isNative || /^(localhost|127\.\d|0\.0\.0\.0$|\[::1\]$|10\.\d|192\.168\.)/.test(window.location.hostname)
if (LOCAL) save(KEY, {}) // earlier dev-server entries
const KEEP = 60 * 24 * 3600e3 // a label may lift the block: try again after 60 days
let local = LOCAL ? {} : load(KEY, {})
const ids = () => { const now = Date.now(); return new Set(Object.keys(local).filter((id) => now - local[id] < KEEP)) }
let blocked = ids()
let shared = null

/** Loads everyone's list once per session (quietly; the device list works without it). */
export function loadSharedBlocked() {
  if (shared || !firebaseEnabled || LOCAL) return shared
  shared = getFirebase().then(async ({ db, F }) => {
    const snap = await F.getDocs(F.collection(db, 'ytBlocked'))
    const now = Date.now()
    snap.docs.forEach((d) => { if (!local[d.id]) local[d.id] = d.data().at?.toMillis?.() || now })
    save(KEY, local)
    blocked = ids()
  }).catch(() => { shared = null })
  return shared
}

export const isBlocked = (videoId) => Boolean(videoId && blocked.has(videoId))

/** The player couldn't play it: never offer it again, here or for anyone else. */
export function markBlocked(videoId) {
  if (!videoId || blocked.has(videoId)) return
  blocked.add(videoId)
  if (LOCAL) return
  local[videoId] = Date.now()
  save(KEY, local)
  if (!firebaseEnabled) return
  getFirebase().then(({ auth, db, F }) => auth.currentUser && F.setDoc(F.doc(db, 'ytBlocked', videoId), { at: F.serverTimestamp() }))
    .catch(() => {}) // already listed, or offline: the device list still has it
}
