#!/usr/bin/env node
// Copies play history out of Firestore for analysis, without names. READ ONLY: the only Firestore call here is a
// query inside a read-only transaction, which Firestore itself refuses to write in.
//
//   PowerShell:  $env:SKYHAZE_SERVICE_ACCOUNT = "C:\private\skyhaze-reader.json"; node scripts/export-listening.mjs
//   Try it first with made-up listeners:  node scripts/export-listening.mjs --sample
//
// The file is a service-account key kept OUTSIDE this folder. Give that account only the role "Cloud Datastore Viewer".
// Options: --tz Asia/Kolkata (used only to work out morning/evening), --out <folder inside listening-data/>.
import { createSign } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { anonymise } from './lib/listening.mjs'
import { sampleDocs } from './lib/sample.mjs'

const root = realpathSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'))
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined }
const stop = (msg) => { console.error(`\n${msg}\n`); process.exit(1) }

function serviceAccount() {
  const file = process.env.SKYHAZE_SERVICE_ACCOUNT || process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!file) stop('Set SKYHAZE_SERVICE_ACCOUNT to the full path of your service-account file, or run with --sample.')
  if (!existsSync(file)) stop('No file at the path in SKYHAZE_SERVICE_ACCOUNT.')
  const full = realpathSync(file)
  if (!path.relative(root, full).startsWith('..') && !path.isAbsolute(path.relative(root, full))) stop('That key file is inside the project folder. Move it somewhere outside first, so it can never be committed.')
  const key = JSON.parse(readFileSync(full, 'utf8'))
  if (!key.private_key || !key.client_email || !key.project_id) stop('That file isn’t a service-account key.')
  return key
}

async function accessToken(key) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 900 })}`
  const assertion = `${body}.${createSign('RSA-SHA256').update(body).sign(key.private_key, 'base64url')}`
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })
  if (!r.ok) stop(`Google refused the key (${r.status}). Check that the service account still exists.`)
  return (await r.json()).access_token
}

const plain = (v) => {
  if (!v) return null
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('booleanValue' in v) return v.booleanValue
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain)
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, plain(x)]))
  return null
}

async function* dayDocs(key) {
  const token = await accessToken(key)
  const url = `https://firestore.googleapis.com/v1/projects/${key.project_id}/databases/(default)/documents:runQuery`
  let after = null
  for (;;) {
    const r = await fetch(url, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        newTransaction: { readOnly: {} },
        structuredQuery: {
          from: [{ collectionId: 'days', allDescendants: true }], select: { fields: [{ fieldPath: 'date' }, { fieldPath: 'plays' }] },
          orderBy: [{ field: { fieldPath: '__name__' } }], limit: 300, ...(after ? { startAt: { values: [{ referenceValue: after }], before: false } } : {}),
        },
      }),
    })
    if (!r.ok) stop(`Firestore refused to read (${r.status}). The account needs the role "Cloud Datastore Viewer".`)
    const docs = (await r.json()).map((x) => x.document).filter(Boolean)
    for (const d of docs) yield { uid: d.name.split('/').at(-3), date: d.name.split('/').at(-1), plays: plain(d.fields?.plays) || [] }
    if (docs.length < 300) return
    after = docs.at(-1).name
  }
}

const sample = process.argv.includes('--sample')
const docs = []
if (sample) docs.push(...sampleDocs())
else for await (const d of dayDocs(serviceAccount())) { docs.push(d); if (docs.length % 300 === 0) process.stdout.write(`\r${docs.length} days read`) }
const plays = anonymise(docs, arg('tz'))
const dir = path.join(root, 'listening-data')
mkdirSync(dir, { recursive: true })
const file = path.join(dir, sample ? 'sample-plays.jsonl' : 'plays.jsonl')
writeFileSync(file, plays.map((p) => JSON.stringify(p)).join('\n') + '\n')

console.log(`\n${sample ? 'SAMPLE: these listeners and songs are made up.\n' : ''}${plays.length} plays from ${new Set(plays.map((p) => p.u)).size} listeners saved to ${path.relative(root, file)} (gitignored).`)
console.log('Firestore was only read; nothing was changed.\n\nPlease look at these rows. There should be no name, email, place, date or clock time:\n')
for (const p of plays.filter((_, i) => i % Math.max(1, Math.floor(plays.length / 6)) === 0).slice(0, 6)) console.log('  ' + JSON.stringify(p))
console.log(`\nNext: node scripts/analyse-listening.mjs${sample ? ' --sample' : ''}\n`)
