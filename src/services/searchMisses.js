// Searches that found nothing, counted only when the listener agreed (settings.countMisses, off by default).
// Firestore: searchMisses/{hash of the words} = { q, lang, source, n }. No user, date or place is stored with it.
import { getFirebase } from './firebase.js'
import { load } from '../utils/storage.js'
import { missText } from '../recs/clean.js'

const sent = new Set()
const hash = (s) => { let a = 5381; let b = 52711; for (const c of s) { const x = c.codePointAt(0); a = (a * 33) ^ x; b = (b * 31) ^ x } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}` }

export async function countMiss(term, languages = [], service = 'youtube') {
  const q = missText(term)
  if (!q || load('settings', null)?.countMisses !== true || sent.has(q)) return false
  sent.add(q)
  try {
    const { auth, db, F } = await getFirebase()
    if (!auth.currentUser) return false
    const lang = languages.length === 1 ? languages[0] : 'mixed'
    await F.setDoc(F.doc(db, 'searchMisses', hash(`${q}|${lang}|${service}`)), { q, lang, source: service, n: F.increment(1) }, { merge: true })
    return true
  } catch { return false }
}

/** Admin panel: the most missed searches, only those that were missed at least twice. */
export async function topMisses(k = 30) {
  const { db, F } = await getFirebase()
  const snap = await F.getDocs(F.query(F.collection(db, 'searchMisses'), F.where('n', '>=', 2), F.orderBy('n', 'desc'), F.limit(k)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}
