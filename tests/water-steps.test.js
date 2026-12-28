import test from 'node:test'
import assert from 'node:assert/strict'
import { afterError, slower, startLevel } from '../src/water/steps.js'

test('a slow phone keeps live water: every step ends at Medium, not at the film', () => {
  const s = { level: 'ultra', res: 1, tight: false }; const seen = []
  for (let i = 0; i < 20; i++) {
    const n = slower({ ...s, fps: 14 }); if (!n) break
    if (n.level) s.res = 1
    Object.assign(s, n); seen.push(Object.keys(n)[0])
  }
  assert.deepEqual(s, { level: 'medium', res: 0.5, tight: true })
  assert.deepEqual(seen, ['tight', 'res', 'level', 'res', 'level', 'res', 'res'])
})
test('a frame rate the app caps costs no quality', () => {
  assert.equal(slower({ level: 'ultra', res: 1, tight: true, fps: 30, before: 30 }), null)
  assert.ok(slower({ level: 'ultra', res: 1, tight: true, fps: 20, before: 20 }))
})
test('only a slideshow or repeated failure ends in the film', () => {
  assert.deepEqual(slower({ level: 'medium', res: 0.5, tight: true, fps: 5 }), { level: 'lite' })
  assert.deepEqual([1, 2, 3, 4].map((n) => afterError('high', n)), ['high', 'medium', 'medium', 'lite'])
})
test('the Android app never plays the film: not when chosen Lite, not when very slow', () => {
  assert.equal(startLevel('lite', { auto: false, canLive: false, film: false }), 'medium')
  assert.deepEqual(slower({ level: 'medium', res: 0.5, tight: true, fps: 5, film: false }), { res: 0.36 })
  assert.equal(slower({ level: 'medium', res: 0.36, tight: true, fps: 5, film: false }), null)
})
test('start: Auto tries live water, a chosen Lite is respected, an old "lite" note is not', () => {
  assert.equal(startLevel('lite', { auto: true, canLive: true }), 'medium')
  assert.equal(startLevel('lite', { auto: true, canLive: false }), 'lite')
  assert.equal(startLevel('lite', { auto: false, canLive: true }), 'lite')
  assert.equal(startLevel('high', { auto: true, h: { level: 'lite' } }), 'medium')
  assert.equal(startLevel('ultra', { auto: false, h: { level: 'medium' } }), 'ultra')
})
