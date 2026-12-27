// How weather alerts go out, for everyone: language, tone and which kinds. Admins set it (admin panel → Alerts,
// siteConfig/alerts); the server applies it to every subscription. People only turn alerts on or off.
import { DEFAULTS } from './decide.js'

const CHOICES = { lang: ['hinglish', 'english', 'hindi'], tone: ['funny', 'flirty', 'simple'] }
const SWITCHES = ['rain', 'morning', 'extras', 'serious', 'seriousNight']

/** Only known choices with valid values; anything else falls back to its default. */
export const cleanPolicy = (d) => Object.fromEntries([
  ...Object.entries(CHOICES).map(([k, list]) => [k, list.includes(d?.[k]) ? d[k] : DEFAULTS[k]]),
  ...SWITCHES.map((k) => [k, typeof d?.[k] === 'boolean' ? d[k] : DEFAULTS[k]]),
])

const ref = ({ db, F }) => F.doc(db, 'siteConfig', 'alerts')
export async function loadPolicy(f) {
  const s = await f.F.getDoc(ref(f))
  return { ...cleanPolicy(s.data()), name: s.data()?.name || null, at: s.data()?.updatedAt?.toDate?.() || null }
}
/** Writes just what changed on top of what is stored now, so two admins don't undo each other. */
export async function savePolicy(f, patch, who) {
  const next = cleanPolicy({ ...(await loadPolicy(f)), ...patch })
  const name = (who.name || who.email || 'Admin').slice(0, 80)
  await f.F.setDoc(ref(f), { ...next, by: who.uid, name, updatedAt: f.F.serverTimestamp() })
  return { ...next, name, at: new Date() }
}
