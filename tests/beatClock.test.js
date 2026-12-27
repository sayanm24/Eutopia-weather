import test from 'node:test'
import assert from 'node:assert/strict'
import { BeatClock, beatFor } from '../src/music/beatClock.js'
import { feeling, pick } from '../server/beat.js'
import { modeOf } from '../src/music/modes.js'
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
test('follows a song that changes speed, beat by beat, and carries on past its ends', () => {
  const beats = []; for (let x = 1.2, i = 0; i < 60; i++) { beats.push(x); x += i < 30 ? 0.5 : 0.8 }
  const { c, go } = make(); c.song({ bpm: 120, source: 'known', beats }); c.setRunning(true)
  c.sync(beats[10]); go(0.25); assert.equal(c.beat().n, 10); assert.ok(Math.abs(c.beat().phase - 0.5) < 1e-6)
  c.sync(beats[40]); go(0.4); assert.equal(c.beat().n, 40); assert.ok(Math.abs(c.beat().phase - 0.5) < 1e-6)
  c.sync(0.2); assert.ok(c.beat().phase >= 0 && c.beat().phase < 1); c.sync(500); assert.ok(Number.isFinite(c.beat().n))
})
test('the analysed copy with the closest length wins; another cut keeps only its tempo', () => {
  const id = (n) => String(n).repeat(36).slice(0, 36); const copy = (bpm, length) => ({ 0: { rhythm: { bpm }, metadata: { audio_properties: { length } } } })
  const low = { [id(1)]: copy(94, 190), [id(2)]: copy(95, 261.4), mbid_mapping: {} }
  assert.deepEqual([pick(low, 262).bpm, pick(low, 262).exact], [95, true]); assert.equal(pick(low, 240).exact, false); assert.equal(pick({}, 200), null)
  assert.equal(feeling({}), null)
})
test('a found tempo is used, without one it stays an estimate', () => {
  assert.equal(beatFor({ id: 'x' }, 90, { bpm: 94, beats: null }).source, 'known'); assert.equal(beatFor({ id: 'x' }, 90).source, 'estimate')
})
test('never more than three swells a second; an estimate has no hits', () => {
  const { c, go } = make(); c.setRunning(true)
  for (const bpm of [60, 120, 174, 180, 200, 240]) { c.song({ bpm, source: 'known' }); assert.ok(bpm / 60 / c.step <= 3) }
  c.song({ bpm: 170, source: 'estimate' }); let max = 0; let jump = 0; let p = c.level(); for (let k = 0; k < 600; k++) { go(1 / 60); const l = c.level(); max = Math.max(max, l); jump = Math.max(jump, Math.abs(l - p)); p = l }
  assert.ok(max <= 0.61 && jump < 0.1, `${max} ${jump}`) // soft, never a flash
})
test('the song decides its mode, whatever the weather', () => {
  const m = (title, artist = '', clues) => modeOf({ title, artist }, clues).id
  const is = { rage: [['Psychosocial', 'Slipknot'], ['Arjan Vailly (From "Animal")', 'Bhupinder Babbal'], ['Close Eyes', 'DVRST'], ['Some Phonk 2', 'x']], romantic: [['Mangal Rang (From "Ramayana")', 'A.R. Rahman, Arijit Singh'], ['Tum Hi Ho', 'Arijit Singh'], ['Kesariya | Brahmastra | Love Song', 'T-Series']], sad: [['Channa Mereya', 'Arijit Singh'], ['Someone Like You', 'Adele']], party: [['Kala Chashma', 'Badshah'], ['Levels', 'Avicii'], ['Tum Hi Ho (DJ Remix)', 'Arijit Singh']], chill: [['Sunset Lover', 'Petit Biscuit'], ['Kesariya lofi', 'x']], epic: [['Believer', 'Imagine Dragons'], ['Zinda', 'Siddharth Mahadevan']], devotional: [['Hanuman Chalisa', 'Hariharan'], ['Shiv Tandav Stotram', 'x']], happy: [['Ilahi', 'Arijit Singh']], dreamy: [['After Dark', 'Mr.Kitty'], ['Raabta (slowed + reverb)', 'x']] }
  for (const [id, list] of Object.entries(is)) for (const [t, a] of list) assert.equal(m(t, a), id, t)
  assert.equal(m('Qwerty', 'Nobody', { tags: ['Heavy metal', 'rock', 'Metal music'] }), 'rage'); assert.equal(modeOf({ title: 'Qwerty' }).sure, false)
  assert.equal(m('Qwerty', 'Nobody', { ears: { aggressive: 0.9, party: 0.4, relaxed: 0.2, happy: 0.2, sad: 0.1 } }), 'rage')
})
