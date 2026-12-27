import test from 'node:test'
import assert from 'node:assert/strict'
import { airTime, Director, riseTime, speedFor } from '../src/water/director.js'
import { autoScene, SCENE_INFO } from '../src/water/song.js'
import { MODES } from '../src/music/modes.js'
import { allowed, cleanFeatures, START } from '../src/services/features.js'
import { tuneId } from '../src/music/tuneId.js'
import { beatFor, clock, fromTaps } from '../src/music/beatClock.js'

test('features: safe starting values, unknown ones ignored, levels decide', () => {
  assert.deepEqual(START, { wallpapers: 'admins', wallQuestions: 'off', waterShow: 'admins', notifications: 'all' })
  assert.deepEqual(cleanFeatures(null), START)
  assert.deepEqual(cleanFeatures({ waterShow: 'all', wallpapers: 'yes', junk: 1 }), { ...START, waterShow: 'all' })
  assert.equal(allowed('admins', false), false); assert.equal(allowed('admins', true), true); assert.equal(allowed('all', false), true); assert.equal(allowed('off', true), false)
  assert.equal(allowed('admins', undefined), false)
})
test('song tunes: ids for both services, and a tune beats every other guess', () => {
  assert.equal(tuneId({ source: 'youtube', videoId: 'abcdefghi-_' }), 'yt_abcdefghi-_')
  assert.equal(tuneId({ source: 'spotify', uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC' }), 'sp_4uLU6hMCjMI75M1A2tKUQC')
  assert.equal(tuneId({ source: 'youtube' }), null); assert.equal(tuneId(null), null)
  assert.deepEqual(beatFor({ id: 'x', title: 'a' }, 90, { bpm: 100, offset: 1, conf: 1 }, { bpm: 128, first: 0.3 }), { bpm: 128, offset: 0.3, source: 'known' })
})
test('taps find the tempo; beat times and beat numbers agree', () => {
  const r = fromTaps(Array.from({ length: 12 }, (_, i) => 3.2 + i * 0.5 + (i % 2 ? 0.012 : -0.012)))
  assert.ok(Math.abs(r.bpm - 120) < 0.8, String(r.bpm))
  for (const s of [{ bpm: 100, offset: 0.7, source: 'known' }, { bpm: 100, offset: 0.5, beats: [0.5, 1.1, 1.72, 2.3, 2.9], source: 'known' }]) {
    clock.song(s)
    for (const k of [-2, 0, 1.5, 3, 9.25]) assert.ok(Math.abs(clock.indexAt(clock.timeOf(k)) - k) < 1e-6, `${k}`)
  }
  clock.song({ bpm: 0 })
})
test('water: a jet peaks after its rise time and falls back slower than it rose', () => {
  for (const h of [1, 3, 6]) { assert.ok(speedFor(h) > speedFor(h / 2)); assert.ok(riseTime(h) > riseTime(h / 2)); assert.ok(airTime(h) > riseTime(h) * 1.9) }
})
test('auto scene: every mood has one, rain brings the rain pool', () => {
  for (const m of Object.keys(MODES)) for (const env of ['', 'rain:evening', 'clear:day']) assert.ok(SCENE_INFO[autoScene(m, env)])
  assert.equal(autoScene('sad', 'rain:evening'), 'rain'); assert.equal(autoScene('party', 'rain:evening'), 'grand')
})
test('director: shots peak or land on the beat, colours change slowly, nothing repeats within a minute', () => {
  const d = new Director(5); const spb = 0.5; let shots = 0; let worst = 0; const said = []; let last = null
  const song = { pos: 0, bpm: 120, sharp: true, running: true, dur: 200, energy: 0.9, builds: [], drops: [], timeOf: (k) => k * spb, indexAt: (t) => t / spb }
  for (let s = 0; s < 60 * 150; s++) {
    song.pos = s / 60; d.step(1 / 60, song)
    for (const e of d.events) if (e.t === 'shot') { shots++; worst = Math.max(worst, Math.min(Math.abs(song.pos + riseTime(e.h) - e.at), Math.abs(song.pos + airTime(e.h) - e.at))) }
    const u = d.used[d.used.length - 1]; if (u && u !== last) { last = u; said.push([u[0], song.pos]) }
  }
  assert.ok(shots > 500, `${shots} shots`); assert.ok(worst < 0.045, `off by ${worst}s`)
  said.forEach(([k, t], i) => said.slice(i + 1).forEach(([k2, t2]) => assert.ok(k !== k2 || t2 - t >= 60, `${k} again after ${(t2 - t).toFixed(1)} s`)))
})
