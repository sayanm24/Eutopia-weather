// Reads and summarises what the admin panel shows. Only admins can run these reads (firestore.rules → isAdmin()).
import { dayKey } from '../../services/tracking.js'

const toDate = (v) => (v?.toDate ? v.toDate() : v ? new Date(v) : null)
export const daysAgo = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d }

/** Every user document + every day document in the last `range` days. */
export async function loadOverview({ db, F }, range) {
  const since = dayKey(daysAgo(range - 1))
  const usersP = F.getDocs(F.collection(db, 'users'))
  let daySnap
  try {
    daySnap = await F.getDocs(F.query(F.collectionGroup(db, 'days'), F.where('date', '>=', since)))
  } catch (err) {
    // Needs a collection-group index on days.date (firestore.indexes.json). Until it exists, read all and filter here.
    if (err?.code !== 'failed-precondition') throw err
    daySnap = await F.getDocs(F.collectionGroup(db, 'days'))
  }
  const users = (await usersP).docs.map((d) => {
    const u = d.data()
    return {
      uid: d.id, email: u.email || '', name: u.name || '', provider: u.provider || '',
      createdAt: toDate(u.createdAt), lastSeen: toDate(u.lastSeen), acceptedTermsAt: toDate(u.acceptedTermsAt),
      liked: u.liked || {}, musicService: u.musicService || '', deletedAt: toDate(u.deletedAt),
    }
  })
  // Deleted accounts (bug #57) are anonymous: numbered in the order they were deleted ("Deleted user #3").
  users.filter((u) => u.deletedAt).sort((a, b) => a.deletedAt - b.deletedAt).forEach((u, i) => { u.deletedNo = i + 1 })
  const days = daySnap.docs
    .map((d) => ({ uid: d.ref.parent.parent.id, ...d.data(), date: d.data().date || d.id }))
    .filter((d) => d.date >= since)
  return { users, days, since }
}

/** How the admin panel names a user: deleted accounts have no name or email left. */
export const userLabel = (u) => (!u ? '' : u.deletedAt ? `Deleted user #${u.deletedNo}` : u.name || u.email || u.uid)

/** All days of one user (their whole history). */
export async function loadUserDays({ db, F }, uid) {
  const snap = await F.getDocs(F.collection(db, 'users', uid, 'days'))
  return snap.docs.map((d) => ({ uid, ...d.data(), date: d.data().date || d.id })).sort((a, b) => a.date.localeCompare(b.date))
}

/** Dates from `range - 1` days ago to today, as yyyy-mm-dd. */
export const dateAxis = (range) => Array.from({ length: range }, (_, i) => dayKey(daysAgo(range - 1 - i)))

export const EMPTY_USER = { app: 0, music: 0, plays: 0, skips: 0, activeDays: 0, yt: 0, sp: 0 }
/** Where a play happened. Every play is saved with src; anything without it came from YouTube. */
export const srcOf = (p) => (p.src === 'spotify' ? 'spotify' : 'youtube')

export function perUser(days) {
  const m = new Map()
  for (const d of days) {
    const u = m.get(d.uid) || { ...EMPTY_USER }
    u.app += d.appSeconds || 0
    u.music += d.musicSeconds || 0
    for (const p of d.plays || []) {
      u.plays += 1
      if (p.skip) u.skips += 1
      if (srcOf(p) === 'spotify') u.sp += 1; else u.yt += 1
    }
    u.activeDays += 1
    m.set(d.uid, u)
  }
  return m
}

export function daily(days, users, range) {
  const axis = dateAxis(range)
  const rows = new Map(axis.map((date) => [date, { date, active: 0, appMin: 0, musicMin: 0, signups: 0 }]))
  for (const d of days) {
    const r = rows.get(d.date)
    if (!r) continue
    if ((d.appSeconds || 0) + (d.musicSeconds || 0) > 0 || d.plays?.length) r.active += 1
    r.appMin += (d.appSeconds || 0) / 60
    r.musicMin += (d.musicSeconds || 0) / 60
  }
  for (const u of users) {
    const r = u.createdAt && rows.get(dayKey(u.createdAt))
    if (r) r.signups += 1
  }
  return [...rows.values()].map((r) => ({
    ...r, appMin: Math.round(r.appMin), musicMin: Math.round(r.musicMin),
    avgAppMin: r.active ? Math.round(r.appMin / r.active) : 0,
  }))
}

export function hours(days) {
  const out = Array.from({ length: 24 }, (_, h) => ({ hour: h, minutes: 0 }))
  for (const d of days) for (const [h, s] of Object.entries(d.musicByHour || {})) if (out[h]) out[h].minutes += s / 60
  return out.map((r) => ({ ...r, minutes: Math.round(r.minutes) }))
}

/** Songs and artists ranked by plays; skips counted separately. yt / sp = songs started on each service.
 *  source ('youtube' | 'spotify') keeps only plays from that service. */
export function songs(days, source) {
  const s = new Map()
  const a = new Map()
  let yt = 0
  let sp = 0
  const plays = []
  for (const d of days) {
    for (const p of d.plays || []) {
      const from = srcOf(p)
      if (source && from !== source) continue
      plays.push({ ...p, src: from, uid: d.uid })
      if (from === 'spotify') sp += 1; else yt += 1
      const key = `${p.t}\u0000${p.a}`
      const row = s.get(key) || { title: p.t, artist: p.a, plays: 0, skips: 0, seconds: 0, yt: 0, sp: 0, listeners: new Set() }
      if (p.skip) row.skips += 1; else row.plays += 1
      if (from === 'spotify') row.sp += 1; else row.yt += 1
      row.seconds += p.s || 0
      row.listeners.add(d.uid)
      s.set(key, row)
      const ar = a.get(p.a) || { artist: p.a, plays: 0, skips: 0, yt: 0, sp: 0, listeners: new Set() }
      if (p.skip) ar.skips += 1; else ar.plays += 1
      if (from === 'spotify') ar.sp += 1; else ar.yt += 1
      ar.listeners.add(d.uid)
      a.set(p.a, ar)
    }
  }
  const list = [...s.values()].map((r) => ({ ...r, listeners: r.listeners.size }))
  const artists = [...a.values()].map((r) => ({ ...r, listeners: r.listeners.size }))
  return {
    top: [...list].sort((x, y) => y.plays - x.plays || y.seconds - x.seconds).filter((r) => r.plays),
    skipped: [...list].sort((x, y) => y.skips - x.skips).filter((r) => r.skips),
    artists: artists.sort((x, y) => y.plays - x.plays).filter((r) => r.plays),
    total: plays.length,
    skips: plays.filter((p) => p.skip).length,
    sources: { youtube: yt, spotify: sp },
    recent: plays.sort((x, y) => (y.at || 0) - (x.at || 0)),
  }
}

export const fmtMinutes = (sec) => {
  const m = Math.round((sec || 0) / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  return `${h} h ${m % 60} min`
}
export const fmtDate = (d) => (d ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const fmtDateTime = (d) => (d ? d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
export const shortDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
