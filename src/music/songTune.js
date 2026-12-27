// What the admins know about a song for sure: tempo, first beat, build-ups and drops (Song Tuner, songTunes/{id}).
// Everyone's player reads it once per song and visit; it beats every other guess.
import { tuneId } from './tuneId.js'
import { firebaseEnabled, getFirebase } from '../services/firebase.js'

const known = new Map() // id → tune, or null when there is none
const subs = new Set()
export const onTune = (fn) => { subs.add(fn); return () => subs.delete(fn) }
const tell = () => subs.forEach((f) => f())

export { tuneId }
export const tuneOf = (track) => known.get(tuneId(track)) || null
/** Shown in the Tuner's preview before it is saved. */
export function draftTune(track, tune) { const id = tuneId(track); if (id) { known.set(id, tune); tell() } }

export async function loadTune(track, again = false) {
  const id = tuneId(track)
  if (!id || !firebaseEnabled || (known.has(id) && !again)) return
  known.set(id, known.get(id) || null)
  try {
    const { db, F } = await getFirebase()
    const s = await F.getDoc(F.doc(db, 'songTunes', id))
    known.set(id, s.exists() ? s.data() : null); tell()
  } catch { known.delete(id) /* asked again with the next play */ }
}
export async function saveTune({ db, F }, uid, track, t) {
  const id = tuneId(track); const r = (v) => Math.round(v * 1000) / 1000
  const clean = { title: String(track.title || '').slice(0, 200), artist: String(track.artist || '').slice(0, 200), bpm: r(t.bpm), first: r(t.first), builds: [...t.builds].sort((a, b) => a - b).slice(0, 24).map(r), drops: [...t.drops].sort((a, b) => a - b).slice(0, 24).map(r) }
  await F.setDoc(F.doc(db, 'songTunes', id), { ...clean, by: uid, updatedAt: F.serverTimestamp() })
  known.set(id, clean); tell()
}
export async function removeTune({ db, F }, track) { const id = tuneId(track); await F.deleteDoc(F.doc(db, 'songTunes', id)); known.set(id, null); tell() }
export async function allTunes({ db, F }) { return (await F.getDocs(F.collection(db, 'songTunes'))).docs.map((d) => ({ id: d.id, ...d.data() })) }
