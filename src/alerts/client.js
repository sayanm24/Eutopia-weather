// Turning weather alerts on and off in this browser or in the Android app (its own receiver: SkyAlertsPlugin.java). Permission is asked only from a tap on "Turn on alerts".
import { getFirebase } from '../services/firebase.js'
import { apiUrl, isNative, SkyAlerts } from '../native.js'
import { load, onSaved, save } from '../utils/storage.js'
import { DEFAULTS } from './decide.js'
import { limit } from './limit.js'

const KEY = 'alerts' // { on, id, lang, tone, rain, extras, morning, serious, seriousNight, lat, lon, place, at }
// The voice is no longer a choice: the default always wins over one saved earlier.
export const alertPrefs = () => ({ ...DEFAULTS, on: false, ...load(KEY, {}) })
export const onAlertPrefs = (fn) => onSaved((k) => { if (k === KEY) fn(alertPrefs()) })

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

let status = null
const server = () => (status ||= limit(fetch(apiUrl('/api/alerts/status')).then((r) => (r.ok ? r.json() : null)), 8000).catch(() => null).then((s) => { if (!s) status = null; return s }))

// The words people see, with a short code at the end so a report says which step failed.
const failed = (text) => (err) => { console.warn('alerts:', err?.code || err); throw new Error(`${text} (${String(err?.code || 'error').replace(/^.*\//, '')})`) }

/** 'app' (an app build without the receiver) | 'iphone' (needs the Home Screen first) | 'unsupported' | 'later' (not set up) | 'signin' | 'denied' | 'ready' */
export async function alertsState(signedIn) {
  let blocked
  if (isNative) {
    const s = await limit(SkyAlerts.state(), 4000).catch((e) => (e?.code === 'timeout' ? {} : null)) // slow is not missing: the tap finds out
    if (!s) return 'app'
    blocked = s.permission === 'denied'
  } else if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return isIos() && !isInstalled() ? 'iphone' : 'unsupported'
  const s = await server()
  if (isNative ? s?.ready === false : !s?.ready) return 'later' // the app needs nothing from this answer, so no answer doesn't stop it
  if (!signedIn) return 'signin'
  return (isNative ? blocked : Notification.permission === 'denied') ? 'denied' : 'ready'
}

const area = (v) => Math.round(v * 10) / 10 // about 11 km: enough for weather, not an address
async function hash(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(b)].slice(0, 16).map((x) => x.toString(16).padStart(2, '0')).join('')
}

async function pushToken(vapidKey) {
  if (isNative) return (await SkyAlerts.token()).token
  const reg = (await navigator.serviceWorker.getRegistration('/')) || await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const [{ getApp }, { getMessaging, getToken }] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
  await getFirebase() // makes the app
  return getToken(getMessaging(getApp()), { vapidKey, serviceWorkerRegistration: reg })
}

/** Saves the choices for this browser. The place is rounded before it leaves the device. */
async function store(p) {
  const { auth, db, F } = await limit(getFirebase(), 15000).catch(failed('Your account couldn’t be reached. Check your connection and try again.'))
  const u = auth.currentUser
  if (!u) throw new Error('Sign in to get alerts.')
  const s = await server()
  if (isNative ? s?.ready === false : !s?.ready) throw new Error('Alerts aren’t available yet.')
  const token = await limit(pushToken(s?.vapidKey), isNative ? 45000 : 25000).catch(failed('Alerts couldn’t be turned on right now. Please try again in a little while.'))
  if (!token) throw new Error('This browser didn’t give a push address. Try again.')
  const id = await hash(`${token}|${u.uid}`)
  if (p.id && p.id !== id) F.deleteDoc(F.doc(db, 'push', p.id)).catch(() => {}) // the browser changed its address
  const lat = area(p.lat); const lon = area(p.lon)
  await limit(F.setDoc(F.doc(db, 'push', id), {
    uid: u.uid, token, lat, lon, area: `${lat},${lon}`, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
    lang: p.lang, tone: p.tone, units: load('settings', null)?.units === 'imperial' ? 'imperial' : 'metric',
    rain: p.rain, extras: p.extras, morning: p.morning, serious: p.serious, seriousNight: p.seriousNight, due: 0, updatedAt: F.serverTimestamp(),
  }, { merge: true }), 15000).catch((err) => {
    if (err?.code === 'timeout' && !p.id) F.deleteDoc(F.doc(db, 'push', id)).catch(() => {}) // a late save must not send alerts while the switch says off
    return failed('Your alerts couldn’t be saved right now. Please try again in a little while.')(err)
  })
  return id
}

/** Call straight from the tap: the browser only shows its question then. */
export async function turnOn(place) {
  const answer = isNative ? (await SkyAlerts.ask()).permission : await Notification.requestPermission()
  if (answer !== 'granted') throw new Error((isNative ? answer : Notification.permission) === 'denied' ? 'blocked' : 'Alerts stay off. You can turn them on any time.')
  const p = { ...alertPrefs(), ...place, on: true }
  p.id = await store(p)
  p.at = Date.now()
  save(KEY, p)
  if (isNative) showExample('Alerts are on', `You’ll hear from the sky over ${p.place || 'your place'} here.`).catch(() => {})
  return p
}

let timer = 0
/** Change choices; the server copy follows a moment later. onError tells the screen if that fails. */
export function change(patch, onError) {
  const p = { ...alertPrefs(), ...patch }
  save(KEY, p)
  clearTimeout(timer)
  if (p.on) timer = setTimeout(() => { store(p).then((id) => save(KEY, { ...alertPrefs(), id, at: Date.now() }), (e) => onError?.(e.message)) }, 700)
  return p
}

export async function turnOff() {
  clearTimeout(timer)
  const p = alertPrefs()
  save(KEY, { ...p, on: false, id: null })
  if (!p.id) return
  try {
    const { db, F } = await getFirebase()
    await F.deleteDoc(F.doc(db, 'push', p.id))
  } finally {
    if (isNative) { await SkyAlerts.forget().catch(() => {}); return }
    const [{ getApp }, { getMessaging, deleteToken }] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
    await deleteToken(getMessaging(getApp())).catch(() => {})
  }
}

/** Once a day when the site opens: keeps the push address fresh, and turns off quietly if permission was taken back. */
export async function refreshAlerts() {
  const p = alertPrefs()
  if (!p.on || (!isNative && !('Notification' in window))) return
  const allowed = isNative ? (await SkyAlerts.state().catch(() => null))?.permission : Notification.permission
  if (!allowed) return
  if (allowed !== 'granted') { await turnOff().catch(() => {}); return }
  // Android can change the push address at any time: a new one is stored at once.
  const moved = isNative && await (async () => { const { auth } = await getFirebase(); return p.id !== await hash(`${await pushToken()}|${auth.currentUser?.uid}`) })().catch(() => false)
  if (!moved && Date.now() - (p.at || 0) < 20 * 3600e3) return
  try { const id = await store(p); save(KEY, { ...alertPrefs(), id, at: Date.now() }) } catch { /* next time */ }
}

/** One example on this device, so people know what they'll get. */
export async function showExample(title, body) {
  if (isNative) { await SkyAlerts.show({ title, body, kind: 'example' }); return }
  const reg = await navigator.serviceWorker.getRegistration('/')
  await reg?.showNotification(title, { body, icon: '/icon-192.png', badge: '/badge-96.png', tag: 'sky-example' })
}

/** Account deletion: every browser's subscription of this account. */
export async function forgetAll({ db, F }, uid) {
  const snap = await F.getDocs(F.query(F.collection(db, 'push'), F.where('uid', '==', uid)))
  await Promise.all(snap.docs.map((d) => F.deleteDoc(d.ref)))
}
