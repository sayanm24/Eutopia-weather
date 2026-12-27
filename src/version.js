// Which SkyHaze a person gets: the new one (src/) or the one before it (src-old/). Set in the admin panel → Features.
import { allowed } from './services/features.js'

/** What is known right now. `admin` stays false until Firestore has confirmed it. */
export const site = { level: 'admins', admin: false, running: null }

/** Admins always get the new admin panel: the switch lives there, so Off can be undone. */
export function pickVersion({ level, admin, asUser, path }) {
  if (admin && /^\/admin(\/|$)/.test(path)) return 'new'
  return allowed(level, admin && !asUser) ? 'new' : 'old'
}
