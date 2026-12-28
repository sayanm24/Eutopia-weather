// Weather alerts by web push.
//   GET  /api/alerts/status  is the feature set up, and the public key browsers need to subscribe
//   POST /api/alerts/run     one round, called every ~15 min by a free outside scheduler with
//                            Authorization: Bearer <ALERTS_SECRET>. Nothing else can start it.
// Environment: FIREBASE_SERVICE_ACCOUNT (JSON or base64), FCM_VAPID_KEY (public), ALERTS_SECRET, WEATHERAPI_KEY (optional).
// Subscriptions: push/{id} = { uid, token, area, lat, lon (rounded to ~11 km), tz, choices…, due, state }. `state` is ours.
import { timingSafeEqual } from 'node:crypto'
import { accessToken, parseServiceAccount, plain, wrap } from './google.js'
import { decide, nextCheck, noted } from '../src/alerts/decide.js'
import { cleanPolicy } from '../src/alerts/policy.js'

const MIN = 60e3; const HOUR = 60 * MIN
const MAX_SUBS = 400 // looked at in one round; the rest stay due for the next
const MAX_AREAS = 80
const STALE = 90 * 24 * HOUR // no visit for three months: the subscription goes
const THUNDER_WA = new Set([1087, 1273, 1276, 1279, 1282])

export const sameSecret = (given, wanted) => {
  const a = Buffer.from(String(given || '')); const b = Buffer.from(String(wanted || ''))
  return b.length >= 16 && a.length === b.length && timingSafeEqual(a, b)
}

/** Open-Meteo's hourly rain and chance describe the hour that ends at that time; ours describe the hour that starts. */
export function fromOpenMeteo(j) {
  const h = j?.hourly
  if (!h?.time) return null
  return h.time.slice(0, -1).map((t, i) => ({
    t: t * 1000, rain: h.precipitation[i + 1] ?? 0, chance: h.precipitation_probability[i + 1] ?? 0,
    storm: h.weather_code[i] >= 95 && (h.precipitation_probability[i + 1] ?? 0) >= 40, temp: h.temperature_2m[i], feels: h.apparent_temperature[i],
    nowRain: (j.current?.precipitation || 0) > 0.05,
  })).filter((x) => x.temp != null)
}
export function fromWeatherApi(j) {
  const list = (j?.forecast?.forecastday || []).flatMap((d) => d.hour || [])
  if (!list.length) return null
  return list.map((h) => ({
    t: h.time_epoch * 1000, rain: h.precip_mm || 0, chance: h.chance_of_rain || 0, storm: THUNDER_WA.has(h.condition?.code) && (h.chance_of_rain || 0) >= 40,
    temp: h.temp_c, feels: h.feelslike_c, nowRain: (j.current?.precip_mm || 0) > 0.05,
  }))
}

async function weatherFor(areas, env, fetchFn) {
  const get = async (url) => { try { const r = await fetchFn(url, { signal: AbortSignal.timeout(12000) }); return r.ok ? await r.json() : null } catch { return null } }
  const lat = areas.map((a) => a.lat).join(','); const lon = areas.map((a) => a.lon).join(',')
  const list = (x) => (Array.isArray(x) ? x : x ? [x] : [])
  const [om, air, wa] = await Promise.all([
    get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,apparent_temperature,precipitation,precipitation_probability,weather_code&current=precipitation,cloud_cover,is_day&forecast_days=2&timeformat=unixtime&timezone=GMT`).then(list),
    get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi&timeformat=unixtime`).then(list),
    // WeatherAPI is asked one place at a time, a few together.
    (async () => {
      const out = []
      if (!env.WEATHERAPI_KEY) return out
      for (let i = 0; i < areas.length; i += 10) out.push(...await Promise.all(areas.slice(i, i + 10).map((a) => get(`https://api.weatherapi.com/v1/forecast.json?key=${env.WEATHERAPI_KEY}&q=${a.lat},${a.lon}&days=2&aqi=no&alerts=no`))))
      return out
    })(),
  ])
  return areas.map((a, i) => ({
    om: fromOpenMeteo(om[i]), wa: fromWeatherApi(wa[i]), aqi: air[i]?.current?.us_aqi ?? null,
    isNight: om[i]?.current?.is_day === 0, clear: (om[i]?.current?.cloud_cover ?? 100) <= 20,
  }))
}

/** One round. `db` and `send` are passed in, so tests run the whole round without Google. */
export async function runRound({ db, send, env = {}, now = Date.now(), fetchFn = fetch, pick }) {
  if (!(await db.lock(now))) return { skipped: 'A round ran less than 4 minutes ago.' }
  const open = db.open ? await db.open() : 'all' // admin panel → Features → New SkyHaze: alerts belong to it
  if (open === 'off') return { skipped: 'New SkyHaze is switched off.' }
  let subs = await db.due(now, MAX_SUBS)
  if (open === 'admins') { const ok = await Promise.all(subs.map((s) => db.isAdmin(s.uid))); subs = subs.filter((_, i) => ok[i]) }
  const policy = db.policy ? await db.policy() : null // admin panel → Alerts: the same language, tone and kinds for everyone
  if (policy) subs = subs.map((s) => ({ ...s, ...policy }))
  const areas = new Map()
  for (const s of subs) if (Number.isFinite(s.lat) && Number.isFinite(s.lon) && (areas.has(s.area) || areas.size < MAX_AREAS)) areas.set(s.area, { lat: s.lat, lon: s.lon })
  const keys = [...areas.keys()]
  const weather = new Map()
  for (let i = 0; i < keys.length; i += 40) {
    const part = keys.slice(i, i + 40)
    ;(await weatherFor(part.map((k) => areas.get(k)), env, fetchFn)).forEach((w, j) => weather.set(part[j], w))
  }
  const out = { looked: subs.length, areas: keys.length, sent: 0, removed: 0, failed: 0 }
  const one = async (s) => {
    try {
      if (now - (s.updatedAt || 0) > STALE) { await db.remove(s.id); out.removed++; return }
      const w = weather.get(s.area)
      if (!w || (!w.om && !w.wa)) { if (!w && areas.size < MAX_AREAS) { await db.remove(s.id); out.removed++ } return } // no weather this time: still due next round
      const a = decide(s, w, s.state || {}, now, pick)
      if (a) {
        // Noted first: if the write fails nothing is sent, so an alert can't repeat every round.
        await db.save(s.id, { state: noted(s.state || {}, a, s.tz, now), due: now + 14 * MIN })
        const r = await send(s.token, a, now)
        if (r === 'gone') { await db.remove(s.id); out.removed++ } else if (r === 'ok') out.sent++; else out.failed++
      } else await db.save(s.id, { due: nextCheck(s, w, now) })
    } catch { out.failed++ }
  }
  for (let i = 0; i < subs.length; i += 20) await Promise.all(subs.slice(i, i + 20).map(one))
  return out
}

/** Firestore over REST, as the service account. */
export function firestore(key, fetchFn = fetch) {
  const base = `https://firestore.googleapis.com/v1/projects/${key.project_id}/databases/(default)/documents`
  const call = async (path, init = {}) => fetchFn(base + path, {
    ...init, headers: { authorization: `Bearer ${await accessToken(key, 'https://www.googleapis.com/auth/datastore', fetchFn)}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(12000),
  })
  return {
    async lock(now) {
      const r = await call('/pushMeta/run')
      const doc = r.ok ? await r.json() : null
      if (!r.ok && r.status !== 404) throw new Error(`Firestore ${r.status}`)
      if (doc && now - (plain(doc.fields?.at) || 0) < 4 * MIN) return false
      // Only one of two rounds started together gets past this.
      const only = doc ? `currentDocument.updateTime=${encodeURIComponent(doc.updateTime)}` : 'currentDocument.exists=false'
      return (await call(`/pushMeta/run?${only}`, { method: 'PATCH', body: JSON.stringify({ fields: { at: wrap(now) } }) })).ok
    },
    async open() {
      const r = await call('/siteConfig/features')
      const v = r.ok ? plain((await r.json()).fields?.newSite) : null
      return ['off', 'admins', 'all'].includes(v) ? v : 'admins'
    },
    async policy() {
      const r = await call('/siteConfig/alerts')
      if (!r.ok && r.status !== 404) throw new Error(`Firestore ${r.status}`) // never guess: an alert an admin switched off must stay off
      return cleanPolicy(r.ok ? plain({ mapValue: { fields: (await r.json()).fields } }) : null)
    },
    async isAdmin(uid) {
      const r = await call(`/admins/${encodeURIComponent(uid)}`)
      return r.ok && plain((await r.json()).fields?.role) === 'admin'
    },
    async due(now, limit) {
      const r = await call(':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'push' }], where: { fieldFilter: { field: { fieldPath: 'due' }, op: 'LESS_THAN_OR_EQUAL', value: wrap(now) } }, orderBy: [{ field: { fieldPath: 'due' } }], limit } }) })
      if (!r.ok) throw new Error(`Firestore ${r.status}`)
      return (await r.json()).filter((x) => x.document).map(({ document: d }) => ({ ...plain({ mapValue: { fields: d.fields } }), id: d.name.split('/').at(-1) }))
    },
    async save(id, data) {
      const mask = Object.keys(data).map((k) => `updateMask.fieldPaths=${k}`).join('&')
      const r = await call(`/push/${id}?${mask}&currentDocument.exists=true`, { method: 'PATCH', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, wrap(v)])) }) })
      if (!r.ok) throw new Error(`Firestore ${r.status}`)
    },
    async remove(id) { await call(`/push/${id}`, { method: 'DELETE' }) },
  }
}

export function fcm(key, fetchFn = fetch) {
  return async (token, a, now) => {
    const ttl = Math.max(60, Math.round((a.expires - now) / 1000)) // an alert that arrives late is dropped by the push service
    const r = await fetchFn(`https://fcm.googleapis.com/v1/projects/${key.project_id}/messages:send`, {
      method: 'POST', signal: AbortSignal.timeout(12000),
      headers: { authorization: `Bearer ${await accessToken(key, 'https://www.googleapis.com/auth/firebase.messaging', fetchFn)}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token, data: { title: a.title, body: a.body, kind: a.kind, serious: a.serious ? '1' : '', expires: String(a.expires) }, android: { priority: 'HIGH', ttl: `${ttl}s`, collapse_key: a.kind }, webpush: { headers: { TTL: String(ttl), Urgency: a.serious ? 'high' : 'normal', Topic: a.kind } } } }),
    })
    if (r.ok) return 'ok'
    const err = JSON.stringify(await r.json().catch(() => ({})))
    return r.status === 404 || /UNREGISTERED|not a valid FCM registration token|SENDER_ID_MISMATCH/i.test(err) ? 'gone' : 'failed'
  }
}

export function createAlertsHandler(env = {}, inject = {}) {
  const key = parseServiceAccount(env.FIREBASE_SERVICE_ACCOUNT)
  const ready = Boolean(key && env.FCM_VAPID_KEY && (env.ALERTS_SECRET || '').length >= 16)
  const misses = new Map() // address → wrong secrets lately
  return async (req, res, next) => {
    const path = (req.url || '').split('?')[0]
    if (!path.startsWith('/api/alerts/')) { next?.(); return false }
    const json = (code, body, cache = 'no-store') => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': cache }); res.end(JSON.stringify(body)); return true }
    if (path === '/api/alerts/status') {
      if (req.method !== 'GET') return json(405, { message: 'Use GET.' })
      return json(200, { ready, vapidKey: ready ? env.FCM_VAPID_KEY : null }, 'public, max-age=300')
    }
    if (path === '/api/alerts/run') {
      if (req.method !== 'POST') return json(405, { message: 'Use POST.' })
      const who = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0]
      const m = misses.get(who)
      if (m && m.n >= 10 && Date.now() - m.at < 15 * MIN) return json(429, { message: 'Too many tries.' })
      if (!sameSecret(String(req.headers.authorization || '').replace(/^Bearer /, ''), env.ALERTS_SECRET)) {
        if (misses.size > 1000) misses.clear()
        misses.set(who, { n: m && Date.now() - m.at < 15 * MIN ? m.n + 1 : 1, at: Date.now() })
        return json(401, { message: 'Not allowed.' })
      }
      if (!ready) return json(503, { message: 'Alerts aren’t set up yet.' })
      try { return json(200, await runRound({ db: inject.db || firestore(key), send: inject.send || fcm(key), env })) } catch (err) { console.error('alerts round:', err.message); return json(502, { message: 'The round failed. The next one tries again.' }) }
    }
    return json(404, { message: 'Unknown alerts route.' })
  }
}
