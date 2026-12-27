// Which features are open, and to whom. The two admins change them in the admin panel (siteConfig/features); everyone reads
// them once when the site opens. If they can't be read, the starting values below apply.
export const LEVELS = ['off', 'admins', 'all']
export const LEVEL_LABEL = { off: 'Off', admins: 'Admins only', all: 'Everyone' }
export const FEATURES = {
  wallpapers: { label: 'Wallpapers', hint: 'The Wallpapers tab and the wallpaper on Home.', start: 'admins' },
  wallQuestions: { label: 'Wallpaper questions', hint: 'The choices asked once after sign-in. Needs Wallpapers.', start: 'off' },
  waterShow: { label: 'Water music show', hint: 'Off, or not allowed: people keep the earlier music screen.', start: 'admins' },
  notifications: { label: 'Notifications', hint: 'Rain, storm, heat, air and morning alerts.', start: 'all' },
}
export const START = Object.fromEntries(Object.entries(FEATURES).map(([k, f]) => [k, f.start]))

/** Only known features with valid values; anything else falls back to its starting value. */
export function cleanFeatures(doc) {
  return Object.fromEntries(Object.keys(FEATURES).map((k) => [k, LEVELS.includes(doc?.[k]) ? doc[k] : START[k]]))
}
export const allowed = (level, admin) => level === 'all' || (level === 'admins' && admin === true)

const ref = ({ db, F }) => F.doc(db, 'siteConfig', 'features')
export async function loadFeatures(f) {
  const snap = await f.F.getDoc(ref(f))
  return snap.exists() ? snap.data() : null
}

/** Saves one change together with its line in the history (the rules refuse one without the other). */
export async function setFeature(f, current, feature, to, who) {
  const { db, F } = f
  const log = F.doc(F.collection(db, 'featureLog'))
  const states = cleanFeatures(current)
  const batch = F.writeBatch(db)
  batch.set(log, { by: who.uid, name: (who.name || who.email || 'Admin').slice(0, 80), feature, from: states[feature], to, at: F.serverTimestamp() })
  batch.set(ref(f), { ...states, [feature]: to, change: log.id, updatedAt: F.serverTimestamp() })
  await batch.commit()
  return { ...states, [feature]: to }
}
export async function featureHistory({ db, F }, max = 40) {
  const snap = await F.getDocs(F.query(F.collection(db, 'featureLog'), F.orderBy('at', 'desc'), F.limit(max)))
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), at: d.data().at?.toDate?.() || null }))
}
