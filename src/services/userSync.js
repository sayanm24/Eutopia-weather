// Keeps a signed-in user's settings, favourite places, song languages, music service and liked songs in
// Firestore at users/{uid}, so they follow the user to every device. The same document holds the profile
// (email, name, provider, createdAt, lastSeen) and the accepted Terms version. Daily activity lives in
// users/{uid}/days (services/tracking.js).
//
// On sign-in: values already in the account win (they are written locally and announced with
// from: 'cloud' so open screens update); anything the account doesn't have yet is uploaded from this
// device; liked songs from both are merged. After that, every local save is uploaded (debounced).
import { clearAll, load, onSaved, save } from '../utils/storage.js'
import { likedSongs, mergeLikes, mergeTaste, resetTaste, tasteForSync } from '../utils/musicTaste.js'

const KEYS = ['settings', 'favourites', 'musicLangs', 'musicService', 'wallPrefs', 'walls', 'homeCards']
// Fields added after the first release. If the published rules don't list them yet, the newest are left out first and
// everything else keeps syncing.
const NEWER = [['homeCards'], ['wallPrefs', 'walls'], ['taste']]
const DELAY = 1500

const providerOf = (u) => (u.providerData.some((p) => p.providerId === 'google.com') ? 'google' : 'password')

/**
 * onProfile(cloudDoc | null) is called once the account document has been read (null if it couldn't be).
 */
export function startSync({ db, F }, u, onStatus = () => {}, onProfile = () => {}) {
  const uid = u.uid
  const ref = F.doc(db, 'users', uid)
  // #73: what this device holds belongs to the account that saved it. Another account signing in starts clean, so
  // its liked songs, taste and settings are never merged into (and uploaded to) the new account.
  const owner = load('owner', null)
  if (owner && owner !== uid) { clearAll(); resetTaste() }
  save('owner', uid)
  let stopped = false
  let pending = {}
  let timer = null
  let lastLiked = ''
  let lastTaste = ''
  const refused = new Set()

  const flush = async () => {
    timer = null
    if (stopped || !Object.keys(pending).length) return
    const data = pending
    pending = {}
    onStatus('saving')
    try {
      // mergeFields replaces each listed field whole (a removed like or favourite really goes away)
      // while leaving the account's other fields alone.
      await F.setDoc(ref, { ...data, updatedAt: F.serverTimestamp() }, { mergeFields: [...Object.keys(data), 'updatedAt'] })
      if (!stopped) onStatus('saved')
    } catch (err) {
      if (stopped) return
      const drop = NEWER.find((g) => g.some((k) => k in data && !refused.has(k)))
      if (err?.code === 'permission-denied' && drop) {
        drop.forEach((k) => refused.add(k))
        pending = { ...Object.fromEntries(Object.entries(data).filter(([k]) => !refused.has(k))), ...pending }
        timer = setTimeout(flush, 0)
        return
      }
      pending = { ...data, ...pending } // try again with the next change
      onStatus('error')
    }
  }
  const queue = (patch) => {
    refused.forEach((k) => delete patch[k])
    if (!Object.keys(patch).length) return
    Object.assign(pending, patch)
    clearTimeout(timer)
    timer = setTimeout(flush, DELAY)
  }

  // A change that failed to save (offline) goes out as soon as the connection is back.
  const onOnline = () => { if (Object.keys(pending).length && !timer) flush() }
  window.addEventListener('online', onOnline)

  // Reads the account document. Opened offline → report it, then try again when the connection returns
  // (or every 30 s) until it works, so the account catches up without reopening the app.
  let stopRetry = () => {}
  const readAccount = () => new Promise((resolve) => {
    const attempt = async () => {
      if (stopped) return
      try {
        const snap = await F.getDoc(ref)
        if (!stopped) resolve(snap.exists() ? snap.data() : {})
      } catch {
        if (stopped) return
        onStatus('error')
        onProfile(null)
        const again = () => { stopRetry(); attempt() }
        const t = setTimeout(again, 30e3)
        window.addEventListener('online', again)
        stopRetry = () => { clearTimeout(t); window.removeEventListener('online', again); stopRetry = () => {} }
      }
    }
    attempt()
  })

  let unsubscribe = () => {}
  ;(async () => {
    onStatus('loading')
    const cloud = await readAccount()
    if (stopped) return
    onStatus('loading')
    onProfile(cloud)

    // Profile: who this is and when they were last here.
    const created = u.metadata?.creationTime ? new Date(u.metadata.creationTime) : new Date()
    const profile = {
      email: u.email || '', name: u.displayName || '', provider: providerOf(u), lastSeen: F.serverTimestamp(),
      ...(cloud.createdAt ? {} : { createdAt: F.Timestamp.fromDate(created) }),
    }
    F.setDoc(ref, profile, { merge: true }).catch(() => {})

    const upload = {}
    for (const key of KEYS) {
      if (cloud[key] !== undefined && cloud[key] !== null) save(key, cloud[key], { from: 'cloud' })
      else {
        const local = load(key, null)
        if (local != null) upload[key] = local
      }
    }
    const merged = mergeLikes(cloud.liked)
    lastLiked = JSON.stringify(merged)
    if (lastLiked !== JSON.stringify(cloud.liked || {})) upload.liked = merged
    // Learned taste: merged both ways, so the phone and the computer rank songs alike.
    mergeTaste(cloud.taste)
    lastTaste = JSON.stringify(tasteForSync())
    if (lastTaste !== JSON.stringify(cloud.taste || null)) upload.taste = tasteForSync()

    unsubscribe = onSaved((key, value, from) => {
      if (from === 'cloud') return
      if (KEYS.includes(key)) queue({ [key]: value })
      else if (key === 'musicTaste') {
        const liked = JSON.stringify(likedSongs())
        if (liked !== lastLiked) { lastLiked = liked; queue({ liked: likedSongs() }) }
        const taste = JSON.stringify(tasteForSync())
        if (taste !== lastTaste) { lastTaste = taste; queue({ taste: tasteForSync() }) }
      }
    })
    // Back after a while (phone unlocked, app reopened): take in what other devices learned meanwhile.
    let hiddenAt = 0
    const onVisible = async () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return }
      if (!hiddenAt || Date.now() - hiddenAt < 2 * 60e3) return
      hiddenAt = 0
      try {
        const snap = await F.getDoc(ref)
        if (stopped || !snap.exists()) return
        const c = snap.data()
        if (c.liked) lastLiked = JSON.stringify(mergeLikes(c.liked))
        if (c.taste) { mergeTaste(c.taste); lastTaste = JSON.stringify(tasteForSync()) }
      } catch { /* offline: try next time */ }
    }
    document.addEventListener('visibilitychange', onVisible)
    const stopSaved = unsubscribe
    unsubscribe = () => { stopSaved(); document.removeEventListener('visibilitychange', onVisible) }
    if (Object.keys(upload).length) { Object.assign(pending, upload); await flush() } else onStatus('saved')
  })()

  return () => {
    stopped = true
    unsubscribe()
    stopRetry()
    window.removeEventListener('online', onOnline)
    clearTimeout(timer)
  }
}

/** Records that the user accepted this version of the Terms and Privacy Policy. */
export const saveTermsAcceptance = ({ db, F }, uid, version) => F.setDoc(
  F.doc(db, 'users', uid),
  { termsVersion: version, acceptedTermsAt: F.serverTimestamp() },
  { merge: true },
)

/**
 * Account deletion (bug #57, owner's choice "A"): name, email, favourite places, settings, languages and taste
 * are removed; the activity record (days) and plain numbers stay, so the admin panel keeps the usage as an
 * anonymous "Deleted user" and the charts stay whole. The document is locked afterwards (firestore.rules).
 */
export async function anonymizeUserData({ db, F }, uid) {
  const ref = F.doc(db, 'users', uid)
  const snap = await F.getDoc(ref)
  const c = snap.exists() ? snap.data() : {}
  const keep = {}
  for (const k of ['createdAt', 'lastSeen', 'provider', 'musicService', 'liked']) if (c[k] != null) keep[k] = c[k]
  await F.setDoc(ref, { ...keep, deletedAt: F.serverTimestamp() }) // no merge: everything else goes
}

/** True when this account has an admins/{uid} document with role "admin" (created by hand in the console).
 *  null when it couldn't be checked (offline) — the caller asks again later. */
export async function checkAdmin({ db, F }, uid) {
  try {
    const snap = await F.getDoc(F.doc(db, 'admins', uid))
    return snap.exists() && snap.data().role === 'admin'
  } catch (err) {
    return err?.code === 'permission-denied' ? false : null
  }
}
