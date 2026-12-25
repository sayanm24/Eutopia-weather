import test from 'node:test'
import assert from 'node:assert/strict'
import { BeatClock, fromTaps } from '../src/music/beatClock.js'
const make = () => { let t = 0; const c = new BeatClock(() => t); return { c, go: (s) => { t += s } } }

test('follows the position through pause, seek, buffering and speed', () => {
  const { c, go } = make(); c.song({ bpm: 120, source: 'known' }); c.sync(10); c.setRunning(true)
  go(1); assert.equal(c.beat().n, 22)
  c.setRunning(false); go(30); c.setRunning(true); assert.ok(Math.abs(c.position() - 11) < 1e-9) // paused or buffering
  c.sync(60.25); assert.equal(c.beat().n, 120); assert.ok(Math.abs(c.beat().phase - 0.5) < 1e-9) // seek taken at once
  c.setRate(1.5); go(2); assert.ok(Math.abs(c.position() - 63.25) < 1e-9)
})
test('late position reports do not shake the beat, and drift is corrected', () => {
  const { c, go } = make(); c.song({ bpm: 100, source: 'known' }); c.sync(0); c.setRunning(true)
  let worst = 0; let real = 0; let prev = 0
  for (let i = 0; i < 400; i++) { go(0.5); real += 0.5005; c.sync(real - (i % 3) * 0.03); const p = c.position(); assert.ok(p > prev); prev = p; if (i > 20) worst = Math.max(worst, Math.abs(p - real)) }
  assert.ok(worst < 0.08, `worst ${worst}`)
})
test('tapping finds tempo and first beat, forgives one missed tap, refuses noise', () => {
  const beat = 60 / 128; const at = [0, 1, 2, 3, 5, 6, 7].map((n, i) => 30.2 + n * beat + (i % 2 ? 0.012 : -0.012))
  const r = fromTaps(at); assert.ok(Math.abs(r.bpm - 128) < 1.2, r.bpm)
  const ph = (((30.2 - r.offset) / (60 / r.bpm)) % 1 + 1) % 1; assert.ok(Math.min(ph, 1 - ph) < 0.35)
  assert.equal(fromTaps([1, 1.5, 2]), null); assert.equal(fromTaps([1, 1.3, 2.4, 2.6, 4.1]), null)
})
test('never more than three swells a second; an estimate has no hits', () => {
  const { c, go } = make(); c.setRunning(true)
  for (const bpm of [60, 120, 174, 180, 200, 240]) { c.song({ bpm, source: 'known' }); assert.ok(bpm / 60 / c.step <= 3) }
  c.song({ bpm: 180, source: 'estimate' }); let max = 0; let p = c.level(); for (let i = 0; i < 600; i++) { go(1 / 60); const l = c.level(); max = Math.max(max, Math.abs(l - p)); p = l } assert.ok(max < 0.02)
})
