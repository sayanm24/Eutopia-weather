// Beats found once are kept for everyone in Firestore (songBeats/{hash of the song's name and length}), so most plays never
// ask an outside database. Only the server can read or write them. Without FIREBASE_SERVICE_ACCOUNT, or when Firestore
// is away, everything still works, only without this memory.
import { createHash } from 'node:crypto'
import { accessToken, parseServiceAccount, plain, wrap } from './google.js'

const DAY = 864e5
/** How long an answer counts: exact beats never change; a tempo or an empty answer may get better. */
const fresh = (v, now) => now - (v.at || 0) < (v.beat?.exact ? 3650 : v.beat ? 90 : 14) * DAY
export const songId = ({ title, artist, dur }) => createHash('sha256').update(`${title}|${artist}|${Math.round(dur / 3)}`.toLowerCase()).digest('hex').slice(0, 32)

export function beatStore(env = {}, fetchFn = fetch) {
  const key = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT)
  if (!key) return null
  const call = async (song, init = {}) => fetchFn(`https://firestore.googleapis.com/v1/projects/${key.project_id}/databases/(default)/documents/songBeats/${songId(song)}`, {
    ...init, signal: AbortSignal.timeout(2500),
    headers: { authorization: `Bearer ${await accessToken(key, 'https://www.googleapis.com/auth/datastore', fetchFn)}`, 'content-type': 'application/json' },
  })
  return {
    /** { beat } (beat may be null = nobody knows this song), or null when nothing is kept. */
    async get(song, now = Date.now()) {
      try {
        const r = await call(song)
        if (!r.ok) return null
        const v = plain({ mapValue: { fields: (await r.json()).fields } })
        return fresh(v, now) ? { beat: v.beat || null } : null
      } catch { return null }
    },
    async put(song, beat, now = Date.now()) {
      try { await call(song, { method: 'PATCH', body: JSON.stringify({ fields: { title: wrap(song.title), artist: wrap(song.artist), beat: wrap(beat), at: wrap(now) } }) }) } catch { /* looked up again next time */ }
    },
  }
}
