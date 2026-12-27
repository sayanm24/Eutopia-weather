// Safe localStorage helpers (storage can throw in private mode or when blocked).
// Every save is announced to subscribers: the account sync uploads local changes, and hooks pick up
// values that arrive from the cloud (`from: 'cloud'`) so open screens update without a reload.
const PREFIX = 'eutopia.'
const subscribers = new Set()

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function save(key, value, { from = 'local' } = {}) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch { /* ignore */ }
  subscribers.forEach((fn) => { try { fn(key, value, from) } catch { /* a bad listener must not break saving */ } })
}

/** fn(key, value, from) after every save; returns an unsubscribe function. */
export function onSaved(fn) {
  subscribers.add(fn)
  return () => subscribers.delete(fn)
}

export function clearAll() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k))
  } catch { /* ignore */ }
}
