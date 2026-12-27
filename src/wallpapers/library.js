// Wallpapers the admin uploads (Firestore `wallLibrary`, bytes split into parts) and the built-in ones the admin
// has removed (`siteConfig/wallpapers`). Read once per session; a full file is fetched only when opened, then kept
// in IndexedDB. The helpers above the Firestore code are pure, so they can be tested.
import { useEffect, useSyncExternalStore } from 'react'
import { load, save } from '../utils/storage.js'

export const TYPES = { 'image/jpeg': 'still', 'image/png': 'still', 'image/webp': 'still', 'video/mp4': 'live', 'video/webm': 'live' }
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm' }
export const MAX_BYTES = 15 * 1024 * 1024
export const MAX_SECONDS = 60
export const PART_BYTES = 900 * 1000
export const POSTER_MAX = 150 * 1024

/** Why this file can't be uploaded, or '' when it can. `seconds` is known only after decoding. */
export function checkFile({ type, size, seconds = 0 }) {
  if (!TYPES[type]) return 'Choose a JPEG, PNG or WebP picture, or an MP4 or WebM video.'
  if (!size) return 'That file is empty.'
  if (size > MAX_BYTES) return 'That file is over 15 MB.'
  if (TYPES[type] === 'live' && !(seconds > 0 && seconds <= MAX_SECONDS)) return `Videos can be up to ${MAX_SECONDS} seconds long.`
  return ''
}
export const partCount = (size) => Math.ceil(size / PART_BYTES)
export const cleanName = (name) => String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60).trim()
export const fileNameOf = (item) => `${item.name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'wallpaper'}.${EXT[item.type] || 'bin'}`

/** The styles with removed pictures taken out; a style with none left goes too. The visitor's own photo never does. */
export const visibleStyles = (styles, removed) => (removed.length
  ? styles.map((s) => (s.id === 'photo' ? s : { ...s, comps: s.comps.filter((c) => !removed.includes(`${s.id}/${c.id}`)) })).filter((s) => s.comps.length)
  : styles)

/** Does this saved or built recipe show something the admin removed? */
export function isRemoved(recipe, removed) {
  if (!removed.length || recipe.style === 'photo') return false
  if (recipe.kind === 'festival' && removed.includes(`festival/${recipe.festival}`)) return true
  return removed.includes(`${recipe.style}/${recipe.comp}`) || Boolean(recipe.two && removed.includes(`${recipe.two.style}/${recipe.two.comp}`))
}

/** The recipe with any removed scene swapped for one that is left, or null when there is no fair swap. */
export function available(recipe, styles, removed) {
  if (!removed.length) return recipe
  if (recipe.kind === 'festival' && removed.includes(`festival/${recipe.festival}`)) return null
  const left = visibleStyles(styles, removed)
  const fix = (r) => {
    if (r.style === 'photo') return r
    const own = left.find((s) => s.id === r.style)
    if (own?.comps.some((c) => c.id === r.comp)) return r
    const s = own || (recipe.kind !== 'song' && left.find((x) => !x.hidden))
    return s ? { ...r, style: s.id, comp: s.comps[0].id } : null
  }
  const main = fix(recipe)
  if (!main || !recipe.two) return main
  const two = fix(recipe.two)
  return two && { ...main, two }
}

// ───── Session store ─────
let state = { items: [], removed: load('wallRemoved', []) || [] }
const subs = new Set()
const set = (patch) => { state = { ...state, ...patch }; subs.forEach((f) => f()) }
const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }
const firebase = () => import('../services/firebase.js').then((m) => m.getFirebase())

const toItem = (d) => ({ ...d.data(), id: d.id, createdAt: d.data().createdAt?.toMillis?.() || 0 })
let itemsJob = null
let removedJob = null

/** The uploaded list, from the server (an offline guess must never empty anyone's cache). */
export function loadItems(force = false) {
  if (force) itemsJob = null
  itemsJob ||= firebase().then(async ({ db, F }) => {
    const snap = await F.getDocsFromServer(F.collection(db, 'wallLibrary'))
    const items = snap.docs.map(toItem).sort((a, b) => b.createdAt - a.createdAt)
    set({ items })
    purge(items.map((i) => i.id)).catch(() => {})
    return items
  }).catch((e) => { itemsJob = null; throw e })
  return itemsJob
}
export function loadRemoved(force = false) {
  if (force) removedJob = null
  removedJob ||= firebase().then(async ({ db, F }) => {
    const snap = await F.getDocFromServer(F.doc(db, 'siteConfig', 'wallpapers'))
    const removed = snap.data()?.removed || []
    save('wallRemoved', removed)
    set({ removed })
    return removed
  }).catch((e) => { removedJob = null; throw e })
  return removedJob
}

export function useRemoved() {
  useEffect(() => { loadRemoved().catch(() => {}) }, []) // unreachable: keep the last known list
  return useSyncExternalStore(subscribe, () => state.removed, () => state.removed)
}
export function useLibraryItems() {
  useEffect(() => { loadItems().catch(() => {}) }, []) // unreachable: the section stays hidden
  return useSyncExternalStore(subscribe, () => state.items, () => state.items)
}

// ───── Downloaded files (their own small database) ─────
let cache = null
const openCache = () => {
  cache ||= new Promise((res, rej) => {
    const q = indexedDB.open('skyhaze-library', 1)
    q.onupgradeneeded = () => q.result.createObjectStore('files')
    q.onsuccess = () => res(q.result); q.onerror = () => { cache = null; rej(q.error) }
  })
  return cache
}
const run = async (mode, fn) => { const d = await openCache(); return new Promise((res, rej) => { const tx = d.transaction('files', mode); const r = fn(tx.objectStore('files')); tx.oncomplete = () => res(r?.result); tx.onerror = tx.onabort = () => rej(tx.error) }) }
async function purge(keep) {
  const keys = await run('readonly', (o) => o.getAllKeys())
  await Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => run('readwrite', (o) => o.delete(k))))
}

/** The whole file: from this device if it was opened before, else its parts from Firestore. */
export async function loadFile(item, onProgress) {
  const had = await run('readonly', (o) => o.get(item.id)).catch(() => null)
  if (had) return had
  const { db, F } = await firebase()
  const chunks = []
  for (let n = 0; n < item.parts; n++) {
    const snap = await F.getDoc(F.doc(db, 'wallLibrary', item.id, 'parts', String(n)))
    if (!snap.exists()) throw new Error('This wallpaper is no longer available.')
    chunks.push(snap.data().data.toUint8Array())
    onProgress?.((n + 1) / item.parts)
  }
  const blob = new Blob(chunks, { type: item.type })
  if (blob.size !== item.bytes) throw new Error('This wallpaper didn’t download completely.')
  await run('readwrite', (o) => o.put(blob, item.id)).catch(() => {}) // no room or private mode: just don't keep it
  return blob
}

// ───── Admin ─────
const stopped = () => Object.assign(new Error('Upload cancelled.'), { name: 'AbortError' })
const unlessAborted = (job, signal) => new Promise((res, rej) => {
  if (signal?.aborted) { rej(stopped()); return }
  const stop = () => rej(stopped())
  signal?.addEventListener('abort', stop, { once: true })
  job.then(res, rej).finally(() => signal?.removeEventListener('abort', stop))
})

/** Parts first, the listing last: a half upload is never shown. On failure or cancel the parts are removed. */
export async function uploadWall({ db, F }, { file, name, poster, w, h, seconds }, { onProgress, signal } = {}) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const ref = F.doc(F.collection(db, 'wallLibrary'))
  const parts = partCount(bytes.length)
  const part = (n) => F.doc(db, 'wallLibrary', ref.id, 'parts', String(n))
  let sent = 0
  try {
    while (sent < parts) {
      const n = sent++
      await unlessAborted(F.setDoc(part(n), { data: F.Bytes.fromUint8Array(bytes.subarray(n * PART_BYTES, (n + 1) * PART_BYTES)) }), signal)
      onProgress?.(sent / (parts + 1))
    }
    await unlessAborted(F.setDoc(ref, { kind: TYPES[file.type], name: cleanName(name), type: file.type, bytes: bytes.length, parts, poster, w, h, seconds, createdAt: F.serverTimestamp() }), signal)
    onProgress?.(1)
  } catch (e) {
    const undo = Promise.allSettled([F.deleteDoc(ref), ...Array.from({ length: sent }, (_, n) => F.deleteDoc(part(n)))])
    await Promise.race([undo, new Promise((r) => setTimeout(r, 8000))]) // offline: the deletes stay queued
    throw e
  }
  return ref.id
}

/** Really gone from the server: every part, then the listing (so a failed delete can be tried again). */
export async function deleteWall({ db, F }, item) {
  await Promise.all(Array.from({ length: item.parts }, (_, n) => F.deleteDoc(F.doc(db, 'wallLibrary', item.id, 'parts', String(n)))))
  await F.deleteDoc(F.doc(db, 'wallLibrary', item.id))
  await run('readwrite', (o) => o.delete(item.id)).catch(() => {})
  set({ items: state.items.filter((i) => i.id !== item.id) })
}

export async function setRemoved({ db, F }, key, gone) {
  await F.setDoc(F.doc(db, 'siteConfig', 'wallpapers'), { removed: gone ? F.arrayUnion(key) : F.arrayRemove(key) }, { merge: true })
  const removed = [...state.removed.filter((k) => k !== key), ...(gone ? [key] : [])]
  save('wallRemoved', removed)
  set({ removed })
}
