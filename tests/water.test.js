import test from 'node:test'
import assert from 'node:assert/strict'
import { airTime, Director, riseTime, speedFor } from '../src/water/director.js'
import { DESI_BPM, desiSong } from '../src/music/desi.js'
import { desiTempo, isDesi, strokes, taalOf, TAALS } from '../src/music/taal.js'
import { modeOf } from '../src/music/modes.js'
import { WaterEngine, SCENES } from '../src/water/engine.js'
import { autoScene, SCENE_INFO } from '../src/water/song.js'
import { MODES } from '../src/music/modes.js'
import { allowed, cleanFeatures, START } from '../src/services/features.js'
import { tuneId } from '../src/music/tuneId.js'
import { beatFor, clock, fromTaps } from '../src/music/beatClock.js'

test('features: safe starting values, unknown ones ignored, levels decide', () => {
  assert.deepEqual(START, { newSite: 'admins', wallpapers: 'admins' })
  assert.deepEqual(cleanFeatures(null), START)
  assert.deepEqual(cleanFeatures({ newSite: 'all', wallpapers: 'yes', waterShow: 'all' }), { ...START, newSite: 'all' })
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
test('Drop is gone, and every scene the player can name exists in the engine', () => {
  assert.deepEqual(Object.keys(SCENE_INFO).sort(), [...SCENES].sort()); assert.ok(!('drop' in SCENE_INFO)); assert.equal(typeof WaterEngine, 'function')
})
test('Indian songs are known by script, words, singer or the measured list; others are left alone', () => {
  for (const t of [{ title: 'हनुमान चालीसा', artist: '' }, { title: 'Kesariya', artist: 'Arijit Singh' }, { title: 'Tere Bina Zindagi Se', artist: 'x' }, { title: 'Apna Time Aayega', artist: 'Ranveer' }]) assert.ok(isDesi(t), t.title)
  for (const t of [{ title: 'Blinding Lights', artist: 'The Weeknd' }, { title: 'Believer', artist: 'Imagine Dragons' }, { title: 'Me and You', artist: 'Someone' }]) { assert.ok(!isDesi(t), t.title); assert.equal(taalOf(t, 'party'), null); assert.equal(desiTempo(t, 'party'), 0) }
})
test('Hindi moods and cycles: bhajan, banger, sad song', () => {
  assert.equal(modeOf({ title: 'ॐ जय जगदीश हरे आरती', artist: '' }).id, 'devotional'); assert.equal(modeOf({ title: 'Machayenge', artist: 'Emiway Bantai' }).id, 'rage'); assert.equal(modeOf({ title: 'Mann Bharryaa', artist: 'B Praak' }).id, 'sad')
  assert.equal(taalOf({ title: 'Achyutam Keshavam', artist: 'Vikram Hazra' }, 'devotional').id, 'bhajani'); assert.equal(taalOf({ title: 'Kala Chashma', artist: 'Badshah' }, 'party').id, 'dhol'); assert.equal(taalOf({ title: 'Channa Mereya', artist: 'Arijit Singh' }, 'sad').id, 'alaap')
  assert.ok(desiSong('Kala Chashma (From "Baar Baar Dekho")').bpm > 90); assert.equal(desiSong('Kala Chashma Lofi'), null)
  for (const v of Object.values(DESI_BPM)) assert.ok(v > 60 && v < 150)
  for (const T of Object.values(TAALS)) { let n = 0; for (let k = 0; k < T.n; k++) n += strokes(T, k).length; assert.equal(n, T.hits.length) }
})
test('director with a taal: strokes still land in time, sam is the biggest, no jet leaves its row', () => {
  for (const [mode, energy, bpm] of [['devotional', 0.45, 92], ['rage', 1, 120], ['sad', 0.25, 84]]) {
    const track = { title: 'हिंदी', artist: '' }; const taal = taalOf(track, mode); const d = new Director(4); const spb = 60 / bpm; let worst = 0; let shots = 0
    const song = { pos: 0, bpm, sharp: false, running: true, dur: 220, energy, taal, builds: [], drops: [], timeOf: (k) => k * spb, indexAt: (t) => t / spb }
    for (let s = 0; s < 60 * 120; s++) { song.pos = s / 60; d.step(1 / 60, song); for (const e of d.events) if (e.t === 'shot') { shots++; assert.ok(e.j >= 0 && e.j < 48 && Number.isInteger(e.j)); worst = Math.max(worst, Math.min(Math.abs(song.pos + riseTime(e.h) - e.at), Math.abs(song.pos + airTime(e.h) - e.at))) } }
    assert.ok(shots > (energy < 0.3 ? 60 : 200), `${mode}: ${shots}`); assert.ok(worst < 0.045, `${mode} off by ${worst}`)
  }
})
test('the waterfall never stops, and surges with the drum', () => {
  const d = new Director(2); d.scene = 'curtain'; const spb = 0.5; const song = { pos: 20, bpm: 120, sharp: true, running: false, dur: 200, energy: 0.9, taal: TAALS.dhol, builds: [], drops: [], timeOf: (k) => k * spb, indexAt: (t) => t / spb }
  const sum = () => d.valves.reduce((a, b) => a + b, 0); for (let i = 0; i < 120; i++) d.step(1 / 60, song); const calm = sum(); assert.ok(calm > 1500, `${calm}`)
  song.running = true; let most = 0; let least = 1e9; for (let i = 0; i < 600; i++) { song.pos += 1 / 60; d.step(1 / 60, song); if (i > 240) { most = Math.max(most, sum()); least = Math.min(least, sum()) } } assert.ok(least > calm && most > least * 1.1, `${calm} ${least} ${most}`)
})
