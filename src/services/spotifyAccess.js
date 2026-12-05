// Spotify access requests (bug #68). Spotify's Development Mode plays only for accounts the admin adds by hand
// in the Spotify Developer Dashboard (User Management: name + email). Users ask here; the admin approves or rejects.
// Firestore:
//   spotifyRequests/{uid} — the request: Spotify name + email, status pending | approved | rejected. Owner + admins read.
//   spotifyQueue/{uid}    — { at } only, while pending. Signed-in users may count it to know their place in the queue.
import { getFirebase } from './firebase.js'

export const SPOTIFY_SLOTS = 5 // Development Mode limit
export const SPOTIFY_DASHBOARD = 'https://developer.spotify.com/dashboard'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const toDate = (v) => (v?.toDate ? v.toDate() : v ? new Date(v) : null)

/** The signed-in user's request (or null) and, while pending, their place in the queue (1 = next). */
export async function loadMyRequest() {
  const { auth, db, F } = await getFirebase()
  const u = auth.currentUser
  if (!u) return null
  const snap = await F.getDoc(F.doc(db, 'spotifyRequests', u.uid))
  if (!snap.exists()) return null
  const req = { id: snap.id, ...snap.data(), createdAt: toDate(snap.data().createdAt) }
  if (req.status === 'pending') {
    const mine = await F.getDoc(F.doc(db, 'spotifyQueue', u.uid))
    const at = mine.exists() ? mine.data().at : null
    if (at) {
      const ahead = await F.getCountFromServer(F.query(F.collection(db, 'spotifyQueue'), F.where('at', '<', at)))
      req.position = ahead.data().count + 1
    }
  }
  return req
}

/** Sends (or, after a rejection, re-sends) the request and joins the end of the queue. Throws a readable Error. */
export async function sendSpotifyRequest({ spotifyName, spotifyEmail }) {
  const name = spotifyName.trim()
  const email = spotifyEmail.trim().toLowerCase()
  if (!name || name.length > 80) throw new Error('Enter the full name on your Spotify account.')
  if (!EMAIL.test(email) || email.length > 120) throw new Error('Enter the email address of your Spotify account.')
  const { auth, db, F } = await getFirebase()
  const u = auth.currentUser
  if (!u) throw new Error('Sign in first.')
  const b = F.writeBatch(db)
  b.set(F.doc(db, 'spotifyRequests', u.uid), {
    uid: u.uid, name: (u.displayName || '').slice(0, 80), email: u.email || '',
    spotifyName: name, spotifyEmail: email, premium: true,
    status: 'pending', createdAt: F.serverTimestamp(),
  })
  b.set(F.doc(db, 'spotifyQueue', u.uid), { at: F.serverTimestamp() })
  try { await b.commit() } catch (err) {
    if (err?.code === 'unavailable') throw new Error('No connection. Try again when you’re online.')
    throw new Error('Couldn’t send your request. Please try again.')
  }
}

/** Admin: every request, pending first in queue order, then newest decisions. */
export async function loadSpotifyRequests({ db, F }) {
  const snap = await F.getDocs(F.collection(db, 'spotifyRequests'))
  const all = snap.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: toDate(d.data().createdAt), decidedAt: toDate(d.data().decidedAt) }))
  const pending = all.filter((r) => r.status === 'pending').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  pending.forEach((r, i) => { r.position = i + 1 })
  const rest = all.filter((r) => r.status !== 'pending').sort((a, b) => (b.decidedAt || 0) - (a.decidedAt || 0))
  return [...pending, ...rest]
}

/** Admin: approve or reject. The person leaves the queue, so everyone behind moves up one place. */
export async function decideSpotifyRequest({ db, F }, req, status) {
  const b = F.writeBatch(db)
  b.update(F.doc(db, 'spotifyRequests', req.id), { status, decidedAt: F.serverTimestamp() })
  b.delete(F.doc(db, 'spotifyQueue', req.id))
  await b.commit()
}

/** Account deletion: the request (it holds an email address) and the queue place go. */
export async function deleteMySpotifyRequest({ db, F }, uid) {
  await Promise.all([
    F.deleteDoc(F.doc(db, 'spotifyQueue', uid)).catch(() => {}),
    F.deleteDoc(F.doc(db, 'spotifyRequests', uid)).catch(() => {}),
  ])
}
