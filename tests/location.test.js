import test from 'node:test'
import assert from 'node:assert/strict'
import { LocationCoordinator, decideFix } from '../src/services/locationCoordinator.js'

const KOL = { lat: 22.4989, lon: 88.3714, isGeo: true, accuracy: 20, approx: false }
const MUM = { lat: 19.0596, lon: 72.8295, isGeo: true, accuracy: 20, approx: false }

function rig(opts = {}) {
  const s = { t: 1e12, watches: [], fixes: [], phases: [], timers: [], net: true }
  s.c = new LocationCoordinator({
    now: () => s.t, online: () => s.net, last: s.t,
    watch: (h) => { const w = { ...h, stopped: false }; s.watches.push(w); return () => { w.stopped = true } },
    onFix: (l) => s.fixes.push(l), onPhase: (p) => s.phases.push(p),
    setTimer: (fn) => s.timers.push(fn), clearTimer: () => {}, ...opts,
  })
  s.phase = () => s.phases.at(-1)
  return s
}

test('reopen after 1 minute: still fresh, no refresh', () => {
  const s = rig(); s.t += 60e3
  assert.equal(s.c.request(), false); assert.equal(s.watches.length, 0)
})
for (const [name, ms] of [['5 minutes', 5 * 60e3], ['2 hours', 2 * 3600e3]]) {
  test(`reopen after ${name}: refreshes and applies the first fix at once`, () => {
    const s = rig(); s.t += ms
    assert.equal(s.c.request(), true)
    assert.equal(s.phase().phase, 'updating')
    s.watches[0].onFix(MUM)
    assert.deepEqual(s.fixes, [MUM]); assert.equal(s.phase().phase, 'done')
  })
}
test('visibilitychange + pageshow + focus together start one watch', () => {
  const s = rig(); s.t += 3600e3
  s.c.request(); s.c.request(); s.t += 200; s.c.request()
  assert.equal(s.watches.length, 1); assert.equal(s.watches[0].stopped, false)
})
test('a watch frozen with the page is replaced, not waited for', () => {
  const s = rig(); s.t += 3600e3; s.c.request(); s.t += 3600e3
  assert.equal(s.c.request(), true); assert.equal(s.watches[0].stopped, true); assert.equal(s.watches.length, 2)
})
test('timeout retries once with a longer window, then reports the reason', () => {
  const s = rig(); s.t += 3600e3; s.c.request()
  s.watches[0].onFail('timeout'); s.timers.shift()()
  assert.equal(s.watches.length, 2); assert.ok(s.watches[1].windowMs > s.watches[0].windowMs)
  s.watches[1].onFail('timeout')
  assert.equal(s.phase().phase, 'failed'); assert.equal(s.phase().reason, 'timeout')
  s.t += 5000; assert.equal(s.c.request(), true) // a failure doesn't count as fresh
})
test('permission denied is reported at once, without a retry', () => {
  const s = rig(); s.t += 3600e3; s.c.request(); s.watches[0].onFail('denied')
  assert.equal(s.phase().reason, 'denied'); assert.equal(s.timers.length, 0)
})
test('offline waits, then refreshes when online', () => {
  const s = rig(); s.t += 3600e3; s.net = false
  assert.equal(s.c.request(), false); assert.equal(s.phase().phase, 'offline')
  s.net = true; assert.equal(s.c.request(), true)
})
test('late answers from a cancelled watch are ignored', () => {
  const s = rig(); s.t += 3600e3; s.c.request(); s.c.cancel(); s.watches[0].onFix(MUM)
  assert.equal(s.fixes.length, 0)
})
test('fix rules: precise replaces, same spot keeps, far rough fix asks', () => {
  assert.equal(decideFix(null, MUM), 'replace')
  assert.equal(decideFix(KOL, MUM), 'replace')
  assert.equal(decideFix(KOL, { ...KOL, lat: KOL.lat + 0.001 }), 'keep')
  assert.equal(decideFix(KOL, { ...KOL, lat: 22.57, accuracy: 9000, approx: true }), 'keep')
  assert.equal(decideFix(KOL, { ...MUM, accuracy: 9000, approx: true }), 'suggest')
  assert.equal(decideFix({ ...KOL, accuracy: 9000, approx: true }, { ...MUM, accuracy: 9000, approx: true }), 'replace')
  assert.equal(decideFix({ ...KOL, accuracy: 9000, approx: true }, KOL), 'replace')
})
