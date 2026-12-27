// Opens the new SkyHaze (start.jsx) or the one before it (src-old/start.jsx), as set in the admin panel → Features.
// Only one of the two is ever on the page; changing between them reloads it.
import { firebaseEnabled, getFirebase } from './services/firebase.js'
import { LEVELS } from './services/features.js'
import { pickVersion, site } from './version.js'

const LEVEL = 'skyhaze.level'; const LAST = 'skyhaze.version'; const ADMIN = 'skyhaze.admin'; const AS_USER = 'skyhaze.viewAsUser'; const SWAP = 'skyhaze.swap'
const get = (k, s = localStorage) => { try { return s.getItem(k) } catch { return null } }
const put = (k, v, s = localStorage) => { try { if (v === null) s.removeItem(k); else s.setItem(k, v) } catch { /* storage is blocked */ } }
const within = (ms, p, other) => Promise.race([p, new Promise((r) => setTimeout(() => r(other), ms))])

const load = { new: () => import('./start.jsx'), old: () => import('../src-old/start.jsx') }
const wanted = () => pickVersion({ ...site, asUser: get(AS_USER, sessionStorage) === '1', path: window.location.pathname })

// Local development only: ?version=new or old opens that one; ?as=admin is an admin without accounts.
const query = new URLSearchParams(window.location.search)
const forced = import.meta.env.DEV && ['new', 'old'].includes(query.get('version')) ? query.get('version') : null
const devAdmin = import.meta.env.DEV && !firebaseEnabled && query.get('as') === 'admin'

/** The switch itself, by plain fetch so nobody waits for the Firebase SDK. No answer: the last one this device got. */
async function readLevel() {
  if (!firebaseEnabled) return 'admins'
  const known = get(LEVEL)
  const last = LEVELS.includes(known) ? known : 'admins'
  try {
    const { VITE_FIREBASE_PROJECT_ID: id, VITE_FIREBASE_API_KEY: key } = import.meta.env
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${id}/databases/(default)/documents/siteConfig/features?key=${key}`, { cache: 'no-store', signal: AbortSignal.timeout?.(8000) })
    if (!r.ok && r.status !== 404 && r.status !== 403) return last
    const v = r.ok ? (await r.json()).fields?.newSite?.stringValue : null
    const level = LEVELS.includes(v) ? v : 'admins' // never set yet: admins only
    put(LEVEL, level)
    return level
  } catch { return last }
}

const verified = (u) => u.emailVerified || !u.providerData.some((p) => p.providerId === 'password')
/** true / false, or null when it can't be checked (offline). */
async function checkUser(f, u) {
  if (!u || !verified(u)) return false
  return (await import('./services/userSync.js')).checkAdmin(f, u.uid)
}
/** Only a device where an admin was signed in waits for this; everyone else opens at once. */
async function readAdmin() {
  if (devAdmin) return true
  if (!firebaseEnabled || get(ADMIN) !== '1') return false
  const yes = await within(8000, getFirebase().then(async (f) => { await f.auth.authStateReady(); return checkUser(f, f.auth.currentUser) }).catch(() => null), null)
  return yes !== false
}

// Going to or from the admin panel, or "View as normal user", can need the other version.
function follow() {
  const go = () => { if (!forced && wanted() !== site.running) window.location.reload() }
  const push = window.history.pushState
  window.history.pushState = function pushState(...a) { push.apply(this, a); go() }
  window.addEventListener('popstate', go)
}

// An admin signing in gets the new version, and signing out gives the old one back.
function watchAdmin() {
  if (!firebaseEnabled || forced) return
  getFirebase().then((f) => f.A.onAuthStateChanged(f.auth, async (u) => {
    const yes = await checkUser(f, u)
    if (yes === null || (f.auth.currentUser?.uid || null) !== (u?.uid || null)) return
    site.admin = yes
    put(ADMIN, yes ? '1' : null)
    backBar()
    if (wanted() === site.running) return
    const soon = 5000 - (Date.now() - Number(get(SWAP, sessionStorage))) // never two of these reloads in a row
    if (soon > 0) { await new Promise((r) => setTimeout(r, soon)); if (wanted() === site.running) return }
    put(SWAP, String(Date.now()), sessionStorage)
    await within(1500, f.F.waitForPendingWrites(f.db).catch(() => {}))
    window.location.reload()
  })).catch(() => {})
}

/** The old version has no "Back to admin" of its own. */
function backBar() {
  if (site.running !== 'old' || !site.admin || get(AS_USER, sessionStorage) !== '1' || document.getElementById('back-to-admin')) return
  const b = document.createElement('button')
  b.id = 'back-to-admin'; b.type = 'button'; b.textContent = 'Viewing as a normal user. Back to admin'
  b.style.cssText = 'position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;min-height:44px;padding:0 20px;border:0;border-radius:22px;background:#fff;color:#0b1226;font:500 14px Inter,system-ui,sans-serif;white-space:nowrap;box-shadow:0 6px 24px rgba(0,0,0,.35);cursor:pointer'
  b.onclick = () => { put(AS_USER, null, sessionStorage); window.location.assign('/admin/features') }
  document.body.append(b)
}

/** index.html carries the old name and icons; the new version puts its own in. */
function brand() {
  document.title = 'SkyHaze'
  const set = (sel, attr, v) => document.querySelector(sel)?.setAttribute(attr, v)
  set('link[rel="icon"]', 'sizes', '96x96'); set('link[rel="icon"]', 'href', '/favicon-96.png')
  set('link[rel="manifest"]', 'href', '/skyhaze.webmanifest')
  set('link[rel="apple-touch-icon"]', 'href', '/apple-touch-icon.png')
  set('meta[name="apple-mobile-web-app-title"]', 'content', 'SkyHaze')
  set('meta[name="description"]', 'content', 'SkyHaze: your sky, living on your phone. Live weather, and music that suits it.')
}

async function open() {
  const guess = forced || get(LAST)
  if (load[guess]) load[guess]().catch(() => {}) // the version from last time downloads while the switch is read
  const [level, admin] = await Promise.all([readLevel(), readAdmin()])
  Object.assign(site, { level, admin })
  const version = forced || wanted()
  put(LAST, version)
  // The other version's styles are already on the page: start clean. (Only when the choice was really kept.)
  if (!forced && load[guess] && guess !== version && get(LAST) === version) { window.location.reload(); return }
  site.running = version
  if (version === 'new') brand()
  follow()
  const { start } = await load[version]()
  start()
  watchAdmin()
  backBar()
}
open()
