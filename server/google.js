// Signs in to Google as a service account (no SDK): a short-lived token for one scope, kept until it nears its end.
import { createSign } from 'node:crypto'

/** The key from an environment variable: the JSON itself, or the JSON in base64. null when missing or not a key. */
export function parseServiceAccount(text) {
  if (!text) return null
  try {
    const raw = text.trim()
    const key = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
    return key.private_key && key.client_email && key.project_id ? key : null
  } catch { return null }
}

const kept = new Map()
export async function accessToken(key, scope, fetchFn = fetch) {
  const id = `${key.client_email}|${scope}`
  const hit = kept.get(id)
  if (hit && hit.until > Date.now()) return hit.token
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`
  const assertion = `${body}.${createSign('RSA-SHA256').update(body).sign(key.private_key, 'base64url')}`
  const r = await fetchFn('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })
  if (!r.ok) throw new Error(`Google refused the service account (${r.status})`)
  const { access_token: token, expires_in: life = 3600 } = await r.json()
  kept.set(id, { token, until: Date.now() + (life - 300) * 1000 })
  return token
}

/** Firestore REST values ↔ plain values. */
export function plain(v) {
  if (!v) return null
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('booleanValue' in v) return v.booleanValue
  if ('timestampValue' in v) return Date.parse(v.timestampValue)
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain)
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)]))
  return null
}
export function wrap(v) {
  if (v == null) return { nullValue: null }
  if (typeof v === 'string') return { stringValue: v }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(wrap) } }
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wrap(x)])) } }
}
