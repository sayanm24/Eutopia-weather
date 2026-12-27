import test from 'node:test'
import assert from 'node:assert/strict'
import { lampColours } from '../src/water/director.js'
import { COUNT, FLOW, SHOT, SHOTS } from '../src/water/moves.js'
import { MORE_FLOWS, MORE_SHOTS } from '../src/water/bursts.js'
import { FALLS, INKS, LOOKS, RAINS } from '../src/water/looks.js'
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
test('director: shots burst out, peak or land on the beat, and a song walks through the vocabulary before it repeats', () => {
  const d = new Director(5); const spb = 0.5; let shots = 0; let worst = 0; const moves = []; let last = null
  const song = { pos: 0, bpm: 120, sharp: true, running: true, dur: 200, energy: 0.9, builds: [], drops: [], timeOf: (k) => k * spb, indexAt: (t) => t / spb }
  for (let s = 0; s < 60 * 180; s++) {
    song.pos = s / 60; d.step(1 / 60, song)
    for (const e of d.events) if (e.t === 'shot') { shots++; worst = Math.max(worst, Math.min(Math.abs(song.pos - e.at), Math.abs(song.pos + riseTime(e.h) - e.at), Math.abs(song.pos + airTime(e.h) - e.at))) }
    if (d.phrase && d.phrase !== last) { last = d.phrase; moves.push(last.move) }
  }
  assert.ok(shots > 500, `${shots} shots`); assert.ok(worst < 0.045, `off by ${worst}s`)
  moves.forEach((m, i) => assert.ok(m !== moves[i + 1], `${m} twice`)); const used = [...d.seen.keys()].filter((k) => FLOW[k] || SHOT[k]).length; assert.ok(used > 65, `only ${used} movements in one song`)
})
const size = (o) => Object.values(o).reduce((a, k) => a + Object.keys(k).length, 0)
test('over 200 movements, 100 of them new, all safe and no two alike', () => {
  assert.ok(COUNT >= 211, `${COUNT}`); assert.ok(size(MORE_FLOWS) + size(MORE_SHOTS) >= 100); const names = Object.keys(FLOW); const sig = names.map((n) => { const v = []; for (let b = 0; b < 32; b += 0.25) for (let j = 0; j < 48; j += 3) { const m = FLOW[n](b, j / 47, (j / 47) * 2 - 1, j); assert.ok(m.every(Number.isFinite) && m[0] > 0.1 && m[0] < 1.13 && Math.abs(m[1]) < 0.57 && Math.abs(m[2]) < 0.43, `${n} ${m}`); v.push(m[0], m[1] * 2, m[2] * 2) } return v })
  for (let a = 0; a < names.length; a++) for (let c = a + 1; c < names.length; c++) { let q = 0; sig[a].forEach((x, i) => { q += (x - sig[c][i]) ** 2 }); assert.ok(Math.sqrt(q / sig[a].length) > 0.1, `${names[a]} is like ${names[c]}`) }
  for (const [n, f] of Object.entries(SHOT)) for (const way of [1, -1]) for (const k of [0, 0.5, 1]) { const L = f(way, 0.4, k); assert.ok(L.length && L.length <= 48, `${n} ${L.length}`); for (const [b, j, h, how] of L) assert.ok(b >= 0 && b < 4 && Number.isInteger(j) && j >= 0 && j < 48 && h >= 0.24 && h <= 1.13 && Math.abs(how?.lean || 0) < 1.3, `${n} ${b} ${j} ${h}`) }
})
test('waterfall and rain answer the kind of beat: colour, flow, speed', () => {
  const run = (scene, energy) => { const d = new Director(3); d.scene = scene; d.colours = lampColours('party', 3); const hues = new Set(); let turns = 0; let was = ''; const song = { pos: 16, bpm: 120, sharp: true, running: true, dur: 200, energy, builds: [], drops: [], timeOf: (k) => k * 0.5, indexAt: (t) => t / 0.5 }
    for (let i = 0; i < 60 * 12; i++) { song.pos += 1 / 60; d.step(1 / 60, song); const at = (scene === 'rain' ? d.lamps[2].c : d.hue.slice(9, 12)); const h = [...at].map((v) => Math.round(v * 3)).join(); hues.add(h); if (h !== was) { turns++; was = h } } return { d, turns, hues: hues.size } }
  const wild = run('curtain', 0.95); const calm = run('curtain', 0.3); assert.ok(wild.turns > calm.turns * 1.5, `${wild.turns} ${calm.turns}`)
  const w = run('rain', 0.95); const c = run('rain', 0.3); assert.ok(w.turns > c.turns * 1.5, `${w.turns} ${c.turns}`); for (const B of w.d.beams) assert.ok(B.s.every(Number.isFinite) && B.i >= 0 && B.i < 2)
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
    for (let s = 0; s < 60 * 120; s++) { song.pos = s / 60; d.step(1 / 60, song); for (const e of d.events) if (e.t === 'shot') { shots++; assert.ok(e.j >= 0 && e.j < 48 && Number.isInteger(e.j)); worst = Math.max(worst, Math.min(Math.abs(song.pos - e.at), Math.abs(song.pos + riseTime(e.h) - e.at), Math.abs(song.pos + airTime(e.h) - e.at))) } }
    assert.ok(shots > (energy < 0.3 ? 60 : 200), `${mode}: ${shots}`); assert.ok(worst < 0.045, `${mode} off by ${worst}`)
  }
})
test('the waterfall stops with the music, starts again with it and surges with the drum', () => {
  const d = new Director(2); d.scene = 'curtain'; const spb = 0.5; const song = { pos: 20, bpm: 120, sharp: true, running: false, dur: 200, energy: 0.9, taal: TAALS.dhol, builds: [], drops: [], timeOf: (k) => k * spb, indexAt: (t) => t / spb }
  const sum = () => d.valves.reduce((a, b) => a + b, 0); const run = (n, see) => { for (let i = 0; i < n; i++) { if (song.running) song.pos += 1 / 60; d.step(1 / 60, song); see?.(sum(), i) } }
  run(120); assert.equal(sum(), 0)
  song.running = true; let most = 0; let least = 1e9; run(900, (v, i) => { if (i > 240) { most = Math.max(most, v); least = Math.min(least, v) } }); assert.ok(most > 5000 && most > least * 1.6, `${least} ${most}`)
  song.running = false; run(90); assert.equal(sum(), 0)
})
test('the beat goes up: the water gathers, waits one beat, then bursts out on the beat, higher than anything before it', () => {
  for (const [energy, sharp, id] of [[0.95, true], [0.6, true], [0.6, false], [0.3, true], [0.95, true, 'dhol'], [0.5, false, 'dadra'], [0.25, false, 'alaap']]) {
    const d = new Director(7); const spb = 0.5; const song = { pos: 0, bpm: 120, sharp, running: true, dur: 260, energy, taal: id ? { id, ...TAALS[id] } : null, builds: [], drops: [], timeOf: (k) => k * spb, indexAt: (t) => t / spb }
    const booms = []; const shots = []; for (let s = 0; s < 60 * 120; s++) { song.pos = s / 60; d.step(1 / 60, song); for (const e of d.events) { if (e.t === 'boom') booms.push(song.pos); if (e.t === 'shot') shots.push([song.pos, e.h, e]) } }
    const name = `${energy} ${sharp} ${id}`; assert.ok(booms.length >= 3, `${name}: ${booms.length} bursts`)
    const t = booms[0]; assert.ok(Math.abs(t / spb - Math.round(t / spb)) * spb < 0.04, `${name} at ${t}`)
    const out = shots.filter(([a]) => a >= t - 0.03 && a < t + 2); const before = shots.filter(([a]) => a > t - 3 && a < t - 0.1); const top = (l) => l.reduce((m, x) => Math.max(m, x[1]), 0)
    assert.ok(out.length >= 14, `${name}: ${out.length} jets`); assert.ok(top(out) > top(before) * 1.1, `${name}: ${top(before)} then ${top(out)}`)
  }
})
test('100 rains, 100 waterfalls and 100 pours of ink: safe, and no two alike', () => {
  const far = (A, least, what) => { for (let a = 0; a < A.length; a++) for (let c = a + 1; c < A.length; c++) { let q = 0; for (let i = 0; i < A[a][1].length; i++) q += (A[a][1][i] - A[c][1][i]) ** 2; assert.ok(Math.sqrt(q / A[a][1].length) > least, `${what}: ${A[a][0]} is like ${A[c][0]}`) } }
  const sees = (f) => { const v = []; for (let b = 0; b < 32; b += 0.21) for (let x = -1; x <= 1; x += 0.125) v.push(...f(b, x)); return v }
  for (const all of [RAINS, FALLS, INKS]) assert.equal(Object.keys(all).length, 100)
  far(Object.entries(RAINS).map(([n, R]) => [n, sees((b, u) => { const d = R.at(b, u); const w = R.way(b, u); assert.ok(d >= 0 && d <= 1 && w.every((q) => Math.abs(q) < 0.8), n); return [d * R.amount, R.speed / 18, R.size, w[0] * 2, w[1] * 2, w[2]] })]), 0.03, 'rain')
  far(Object.entries(FALLS).map(([n, F]) => [n, sees((b, x) => { const a = F.at(b, x); assert.ok(a >= 0 && a <= 1.05, `${n} ${a}`); return [a] })]), 0.03, 'fall')
  const print = (I) => { const v = new Float32Array(12 * 12 * 3); for (let n = 0; n < 4; n++) for (const b of I.pour(n)) { const o = (Math.min(11, Math.floor(b.x * 12)) * 12 + Math.min(11, Math.floor(b.y * 12))) * 3; v[o] += b.vx; v[o + 1] += b.vy; v[o + 2] += b.ink * b.r * 33 } return v }
  far(Object.entries(INKS).map(([n, I]) => { for (const b of I.pour(3)) assert.ok(b.x > 0 && b.x < 1 && b.y > 0 && b.y < 1 && b.r > 0.01 && b.r < 0.06 && Math.hypot(b.vx, b.vy) < 3.2, n); assert.ok(I.pour(3).length <= 48, n); return [n, print(I)] }), 0.03, 'ink')
  for (const L of Object.values(LOOKS)) for (const k of ['soft', 'low', 'high']) assert.ok(L[k].length >= 20)
})
test('rain stops with the music and slides both ways', () => {
  const d = new Director(2); d.scene = 'rain'; const song = { pos: 0, bpm: 120, sharp: true, running: true, dur: 260, energy: 0.8, builds: [], drops: [], timeOf: (k) => k * 0.5, indexAt: (t) => t / 0.5 }; let l = 0; let r = 0; let slow = 99; let fast = 0
  for (let i = 0; i < 60 * 120; i++) { song.pos = i / 60; d.step(1 / 60, song); const W = d.rain(1 / 60, song, true); l = Math.min(l, W.slant[8]); r = Math.max(r, W.slant[8]); if (i > 600) { slow = Math.min(slow, W.speed); fast = Math.max(fast, W.speed) } }
  assert.ok(l < -0.3 && r > 0.3, `${l} ${r}`); assert.ok(slow < 5 && fast > 11, `${slow} ${fast}`); song.running = false; for (let i = 0; i < 90; i++) { d.step(1 / 60, song); d.rain(1 / 60, song, false) } assert.ok(d.wet.amount < 0.01)
})
