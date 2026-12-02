// Keeps a signed-in user's settings, favourite places, song languages, music service and liked songs in
// Firestore at users/{uid}, so they follow the user to every device. Skip/play history stays on the device.
//
// On sign-in: values already in the account win (they are written locally and announced with
// from: 'cloud' so open screens update); anything the account doesn't have yet is uploaded from this
// device; liked songs from both are merged. After that, every local save is uploaded (debounced).
import { load, onSaved, save } from '../utils/storage.js'
import { likedSongs, mergeLikes } from '../utils/musicTaste.js'

const KEYS = ['settings', 'favourites', 'musicLangs', 'musicService']
const DELAY = 1500

export function startSync({ db, F }, uid, onStatus = () => {}) {
  const ref = F.doc(db, 'users', uid)
  let stopped = false
  let pending = {}
  let timer = null
  let lastLiked = ''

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
    } catch {
      if (stopped) return
      pending = { ...data, ...pending } // try again with the next change
      onStatus('error')
    }
  }
  const queue = (patch) => {
    Object.assign(pending, patch)
    clearTimeout(timer)
    timer = setTimeout(flush, DELAY)
  }

  let unsubscribe = () => {}
  ;(async () => {
    onStatus('loading')
    let cloud = {}
    try {
      const snap = await F.getDoc(ref)
      cloud = snap.exists() ? snap.data() : {}
    } catch {
      if (!stopped) onStatus('error')
      return
    }
    if (stopped) return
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

    unsubscribe = onSaved((key, value, from) => {
      if (from === 'cloud') return
      if (KEYS.includes(key)) queue({ [key]: value })
      else if (key === 'musicTaste') {
        const liked = JSON.stringify(likedSongs())
        if (liked !== lastLiked) { lastLiked = liked; queue({ liked: likedSongs() }) }
      }
    })
    if (Object.keys(upload).length) { Object.assign(pending, upload); await flush() } else onStatus('saved')
  })()

  return () => {
    stopped = true
    unsubscribe()
    clearTimeout(timer)
  }
}

/** Removes the account's saved data (used before deleting the account). */
export const deleteUserData = ({ db, F }, uid) => F.deleteDoc(F.doc(db, 'users', uid))
