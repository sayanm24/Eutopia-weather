// Feedback (bug #58). Firestore:
//   feedback/{uid_yyyy-mm-dd}        — one per user per day; the user creates it, only admins read all / change status.
//   publicFeedback/{same id}         — the copy an admin features: first name, city, month, rating, message only.
import { getFirebase } from './firebase.js'
import { isNative } from '../native.js'
import { dayKey } from './tracking.js'

// The owner's own words for the five ratings.
export const RATINGS = [
  { v: 1, word: 'Ok' },
  { v: 2, word: 'Time pass' },
  { v: 3, word: 'Think about' },
  { v: 4, word: 'Go for it' },
  { v: 5, word: 'Perfection' },
]
export const ratingWord = (v) => RATINGS.find((r) => r.v === v)?.word || ''
export const TOPICS = ['Weather', 'Music', 'Design', 'App speed', 'Other']
export const MSG_MIN = 10
export const MSG_MAX = 1000
export const APP_VERSION = import.meta.env.VITE_APP_VERSION || '1.0.0'

const toDate = (v) => (v?.toDate ? v.toDate() : v ? new Date(v) : null)
/** "Dec'26" */
export const monthYear = (d) => (d ? `${d.toLocaleString('en', { month: 'short' })}'${String(d.getFullYear()).slice(2)}` : '')

/** Sends the signed-in user's feedback. Throws a readable Error (already sent today, offline, …). */
export async function sendFeedback({ rating, topic, message, allowShow, city }) {
  const { auth, db, F } = await getFirebase()
  const u = auth.currentUser
  if (!u) throw new Error('Sign in to send feedback.')
  const day = dayKey(new Date())
  const ref = F.doc(db, 'feedback', `${u.uid}_${day}`)
  const doc = {
    uid: u.uid, day,
    name: (u.displayName || '').trim().split(/\s+/)[0].slice(0, 40),
    city: (city || '').slice(0, 60),
    rating, topic, message: message.trim(), allowShow: Boolean(allowShow),
    platform: isNative ? 'android' : 'web', version: APP_VERSION,
    status: 'new', createdAt: F.serverTimestamp(),
  }
  try {
    // Already one today → the rules refuse a second (create only, no overwrite).
    if ((await F.getDoc(ref)).exists()) throw Object.assign(new Error('dup'), { code: 'dup' })
    await F.setDoc(ref, doc)
  } catch (err) {
    if (err?.code === 'dup' || err?.code === 'permission-denied') throw new Error('You’ve already sent feedback today. Thank you! You can send more tomorrow.')
    if (err?.code === 'unavailable') throw new Error('No connection. Your message is still here; try again when you’re online.')
    throw new Error('Couldn’t send your feedback. Please try again.')
  }
}

/** Admin: every feedback, newest first. */
export async function loadAllFeedback({ db, F }) {
  const snap = await F.getDocs(F.collection(db, 'feedback'))
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: toDate(d.data().createdAt) }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
}

/** Admin: new status for one feedback. Featuring writes the public copy; anything else takes it down. */
export async function setFeedbackStatus({ db, F }, fb, status) {
  const pub = F.doc(db, 'publicFeedback', fb.id)
  if (status === 'featured') {
    if (!fb.allowShow) throw new Error('This person didn’t allow their feedback to be shown.')
    await F.setDoc(pub, {
      name: fb.name || '', city: fb.city || '', rating: fb.rating, message: fb.message,
      month: monthYear(fb.createdAt), featuredAt: F.serverTimestamp(),
    })
  } else if (fb.status === 'featured') {
    await F.deleteDoc(pub)
  }
  await F.updateDoc(F.doc(db, 'feedback', fb.id), { status })
}

/** Everyone: the feedback the admin picked to show in the app. */
export async function loadFeatured() {
  const { db, F } = await getFirebase()
  const snap = await F.getDocs(F.query(F.collection(db, 'publicFeedback'), F.limit(12)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), featuredAt: toDate(d.data().featuredAt) }))
    .sort((a, b) => (b.featuredAt || 0) - (a.featuredAt || 0))
}

/** Account deletion: the user's feedback loses name and city and is hidden; a featured copy is taken down. */
export async function anonymizeFeedback({ db, F }, uid) {
  const own = await F.getDocs(F.query(F.collection(db, 'feedback'), F.where('uid', '==', uid)))
  await Promise.all(own.docs.map(async (d) => {
    if (d.data().status === 'featured') await F.deleteDoc(F.doc(db, 'publicFeedback', d.id)).catch(() => {})
    await F.updateDoc(d.ref, { name: '', city: '', status: 'hidden' })
  }))
}

/** Has this user already sent feedback for this app version (on any device)? Asked before an automatic prompt. */
export async function sentForThisVersion() {
  const { auth, db, F } = await getFirebase()
  const u = auth.currentUser
  if (!u) return false
  const own = await F.getDocs(F.query(F.collection(db, 'feedback'), F.where('uid', '==', u.uid)))
  return own.docs.some((d) => d.data().version === APP_VERSION)
}
