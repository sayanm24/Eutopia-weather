// Tiny IndexedDB store for things too big for localStorage: thumbnails and Create projects (photos never leave it).
let db = null
function open() {
  db ||= new Promise((res, rej) => {
    const q = indexedDB.open('skyhaze', 1)
    q.onupgradeneeded = () => { q.result.createObjectStore('thumbs'); q.result.createObjectStore('projects') }
    q.onsuccess = () => res(q.result); q.onerror = () => { db = null; rej(q.error) }
  })
  return db
}
const run = async (name, mode, fn) => { const d = await open(); return new Promise((res, rej) => { const tx = d.transaction(name, mode); const r = fn(tx.objectStore(name)); tx.oncomplete = () => res(r?.result); tx.onerror = tx.onabort = () => rej(tx.error) }) }
export const idbGet = (s, k) => run(s, 'readonly', (o) => o.get(k))
export const idbSet = (s, k, v) => run(s, 'readwrite', (o) => o.put(v, k))
export const idbDel = (s, k) => run(s, 'readwrite', (o) => o.delete(k))
export const idbKeys = (s) => run(s, 'readonly', (o) => o.getAllKeys())
export const idbClear = (s) => run(s, 'readwrite', (o) => o.clear())
