// Starting a song on the phone's Spotify app: how many requests a tap costs, and that old taps give up.
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

// native.js reads Vite's settings, which don't exist here: stand in for the website.
const stub = 'data:text/javascript,export const APP_SPOTIFY_CALLBACK="",isNative=false,SpotifyRemote=null'
registerHooks({ resolve: (id, ctx, next) => (id.endsWith('/native.js') ? { url: stub, shortCircuit: true } : next(id, ctx)) })

const store = new Map([['eutopia.spotify', JSON.stringify({ clientId: 'c', access: 'a', refresh: 'r', expiresAt: Date.now() + 3.6e6 })]])
const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) }
globalThis.localStorage = storage
globalThis.sessionStorage = storage
let calls = []
let gone = ''
globalThis.fetch = async (url, o = {}) => {
  const u = String(url)
  calls.push(`${o.method || 'GET'} ${u.replace(/.*\/v1/, '')}`)
  if (u.includes('/devices')) return new Response(JSON.stringify({ devices: [{ id: 'new', type: 'Smartphone' }] }), { status: 200 })
  if (gone && u.includes(gone)) return new Response(JSON.stringify({ error: { status: 404, message: 'Device not found' } }), { status: 404 })
  return new Response(null, { status: 204 })
}
const { connectPlay } = await import('../src/services/spotify.js')

test('a known device: the tap only sends play', async () => {
  calls = []
  assert.equal((await connectPlay(['spotify:track:1'], { hint: { id: 'known' } })).id, 'known')
  assert.deepEqual(calls, ['PUT /me/player/play?device_id=known'])
})
test('a device that is gone: looks it up again and plays', async () => {
  calls = []; gone = 'old'
  assert.equal((await connectPlay(['spotify:track:1'], { hint: { id: 'old' } })).id, 'new')
  assert.equal(calls.at(-1), 'PUT /me/player/play?device_id=new')
})
test('a newer tap took over: the old one does not play', async () => {
  calls = []
  assert.equal(await connectPlay(['spotify:track:1'], { current: () => false }), null)
  assert.ok(!calls.some((c) => c.startsWith('PUT')))
})
test('knows when the tapped song is really playing', async () => {
  const { hasStarted } = await import('../src/services/spotify.js')
  const want = { uri: 'u:new', title: 'New', before: 'u:old', since: 3000 }
  assert.equal(hasStarted({ uri: 'u:new', paused: false, position: 200 }, want), true)
  assert.equal(hasStarted({ uri: 'u:new', paused: true, position: 0 }, want), false)
  assert.equal(hasStarted({ uri: 'u:old', title: 'Old', paused: false, position: 90000 }, want), false)
  assert.equal(hasStarted({ uri: 'u:copy', title: 'New (From the film)', paused: false, position: 1200 }, want), true)
  assert.equal(hasStarted({ uri: 'u:laptop', title: 'Other', paused: false, position: 60000 }, want), false)
})
