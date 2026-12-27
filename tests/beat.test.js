import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { findBeat, findTempo, merge } from '../server/beat.js'
import { beatStore } from '../server/beatStore.js'
import { createMusicHandler } from '../server/music.js'
import { BeatClock } from '../src/music/beatClock.js'
import { Director } from '../src/water/director.js'

const id = 'a'.repeat(8) + '-aaaa-aaaa-aaaa-' + 'a'.repeat(12)
const beats = Array.from({ length: 400 }, (_, i) => 0.3 + i * 0.5)
const song = { title: 'Kesariya', artist: 'Arijit Singh', dur: 200 }
const ok = (b) => ({ ok: true, status: 200, json: async () => b }); const busy = { ok: false, status: 503 }
const net = ({ mb = 'ok', dz = 'ok', len = 200, artist = 'Arijit Singh' } = {}) => async (u) => {
  if (u.includes('musicbrainz.org/ws')) return mb === 'busy' ? busy : ok({ recordings: mb === 'none' ? [] : [{ id, score: 100 }] })
  if (u.includes('/low-level?recording_ids')) return ok({ [id]: { 0: { rhythm: { bpm: 120 }, metadata: { audio_properties: { length: len } } } } })
  if (u.includes('/low-level?n=')) return ok({ rhythm: { beats_position: beats } })
  if (u.includes('high-level')) return ok({})
  if (dz === 'busy') return ok({ error: { code: 4 } })
  if (u.includes('/search')) return ok({ data: [{ id: 1, title: 'Kesariya', duration: 230, artist: { name: 'Someone' } }, { id: 2, title: 'Kesariya (From Film)', duration: 201, artist: { name: 'Arijit Singh' } }] })
  return ok({ bpm: u.endsWith('/2') ? 94 : 60 })
}

test('exact beats win, else the Deezer tempo, else the AcousticBrainz tempo', async () => {
  assert.equal((await findTempo(song, net())).bpm, 94) // the right artist, not the first hit
  const a = await findBeat(song, net()); assert.equal(a.beat.beats.length, 400); assert.equal(a.beat.bpm, 120); assert.equal(a.later, false)
  const b = await findBeat(song, net({ len: 230 })); assert.equal(b.beat.bpm, 94); assert.equal(b.later, false)
  const c = await findBeat(song, net({ mb: 'none' })); assert.equal(c.beat.bpm, 94)
  assert.equal(merge(null, { bpm: 120, exact: false }).bpm, 120)
})
test('a busy database is never an error', async () => {
  const a = await findBeat(song, net({ mb: 'busy' })); assert.equal(a.beat.bpm, 94); assert.equal(a.later, true)
  const b = await findBeat(song, net({ dz: 'busy' })); assert.equal(b.beat.exact, true); assert.equal(b.later, false)
  const real = globalThis.fetch; globalThis.fetch = async () => { throw new Error('down') }
  try {
    const h = createMusicHandler({}); const res = { writeHead(c) { this.code = c }, end(x) { this.body = JSON.parse(x) } }
    for (const q of ['&quick=1', '']) { await h({ url: `/api/music/beat?title=A&artist=B&dur=100${q}`, method: 'GET', headers: {} }, res); assert.equal(res.code, 200); assert.equal(res.body.beat, null); assert.ok(!res.body.full) }
  } finally { globalThis.fetch = real }
})
test('beats are kept for everyone', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
  const docs = {}
  const s = beatStore({ FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ private_key: privateKey, client_email: 'x@y', project_id: 'p' }) }, async (u, i = {}) => {
    if (u.includes('oauth2')) return ok({ access_token: 't' })
    if (i.method === 'PATCH') { docs[u] = JSON.parse(i.body); return ok({}) }
    return docs[u] ? ok(docs[u]) : { ok: false, status: 404 }
  })
  assert.equal(await s.get(song), null)
  await s.put(song, { bpm: 94.5, exact: false, beats: null, mood: null }); assert.equal((await s.get(song)).beat.bpm, 94.5)
  await s.put(song, null); assert.deepEqual(await s.get(song), { beat: null }); assert.equal(await s.get(song, Date.now() + 15 * 864e5), null)
  assert.equal(beatStore({}), null)
})
test('the show moves to better beats without stopping or bunching up', () => {
  let t = 0; const clock = new BeatClock(() => t); const d = new Director()
  clock.song({ bpm: 94, source: 'known' }); clock.sync(0); clock.setRunning(true)
  const feed = () => ({ pos: clock.position(), rev: clock.rev, bpm: clock.bpm, sharp: true, running: true, dur: 200, energy: 0.7, builds: [], drops: [], taal: null, timeOf: (k) => clock.timeOf(k), indexAt: (x) => clock.indexAt(x) })
  const planned = []; const plan = d.planBeat.bind(d); d.planBeat = (s, k) => { planned.push(s.timeOf(k)); return plan(s, k) }
  for (; t < 60; t += 1 / 60) { if (Math.abs(t - 30) < 1 / 120) clock.song({ bpm: 120, beats, source: 'known' }); d.step(1 / 60, feed()) }
  const gaps = planned.slice(1).map((x, i) => x - planned[i])
  assert.ok(Math.max(...gaps) < 1.3, `gap ${Math.max(...gaps)}`); assert.ok(Math.min(...gaps) > -0.01, `back ${Math.min(...gaps)}`)
})
