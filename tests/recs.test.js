import '../scripts/lib/nostorage.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { missText, songInfo, songKey } from '../src/recs/clean.js'
import { contextOf, emptyModel, learnPlay, playValue, scoreSong, whySong } from '../src/recs/model.js'
import { anonymise, compare, identify, patternsFrom, summary } from '../scripts/lib/listening.mjs'
import { sampleDocs } from '../scripts/lib/sample.mjs'

const key = (title, artist) => songKey({ title, artist })
const play = (m, title, artist, ok, bucket = 'rain:evening', secs = ok ? 200 : 15) => learnPlay(m, { title, artist }, playValue({ skip: !ok, secs }), contextOf(bucket))

test('one song has one name, however it is written', () => {
  const k = key('Perfect', 'Ed Sheeran')
  for (const [t, a] of [['Ed Sheeran - Perfect (Official Music Video)', 'Ed Sheeran'], ['Perfect', 'Ed Sheeran, Beyoncé'], ['Perfect - Remastered 2020', 'Ed Sheeran'], ['Perfect (feat. Someone)', 'Ed Sheeran - Topic'], ['Perfect | Lyrical Video', 'EdSheeranVEVO'.replace('Ed', 'Ed ')]]) assert.equal(key(t, a), k, t)
  assert.equal(key('Kesariya (From "Brahmastra")', 'Pritam, Arijit Singh'), key('Kesariya - Full Video Song', 'Pritam'))
  assert.notEqual(key('Perfect (Slowed + Reverb)', 'Ed Sheeran'), k)
  assert.notEqual(key('Perfect (Live)', 'Ed Sheeran'), k)
  assert.equal(songInfo('Tum Hi Ho | Aashiqui 2', 'T-Series').artist, '')
  assert.equal(songInfo('Full Volume', 'X').title, 'Full Volume')
  assert.equal(songInfo('Sad Song', 'X').title, 'Sad Song')
  assert.equal(songInfo('আমারো পরানো যাহা চায়', 'শ্রাবণী সেন').title, 'আমারো পরানো যাহা চায়')
  assert.ok(songInfo('(Official Video)', 'X').title)
})
test('a skip in the first seconds counts most, and one skip never bans an artist', () => {
  assert.ok(playValue({ skip: true, secs: 3 }) < playValue({ skip: true, secs: 25 }))
  const m = emptyModel()
  for (const t of ['A', 'B', 'C']) play(m, t, 'Mira', true)
  const before = scoreSong(m, { title: 'New', artist: 'Mira' })
  play(m, 'D', 'Mira', false, 'rain:evening', 3)
  const after = scoreSong(m, { title: 'New', artist: 'Mira' })
  assert.ok(after < before); assert.ok(after > 0)
  assert.ok(scoreSong(m, { title: 'D', artist: 'Mira' }) < after)
  const one = play(emptyModel(), 'X', 'Zed', false, 'rain:evening', 3)
  assert.ok(scoreSong(one, { title: 'Other', artist: 'Zed' }) > -0.8)
})
test('weather matters, and reasons only say what happened', () => {
  const m = emptyModel()
  for (let i = 0; i < 5; i++) { play(m, `R${i}`, 'Megh', true, 'rain:evening'); play(m, `S${i}`, 'Megh', false, 'sun:morning') }
  const t = { title: 'Next', artist: 'Megh' }
  assert.ok(scoreSong(m, t, contextOf('rain:evening')) > scoreSong(m, t, contextOf('sun:morning')))
  const n = emptyModel(); for (let i = 0; i < 3; i++) play(n, `R${i}`, 'Megh', true)
  assert.equal(whySong(n, t, 'rain:evening'), 'Because you finish Megh songs on rainy evenings')
  assert.equal(whySong(n, t, 'sun:morning'), 'Because you often finish Megh songs')
  assert.equal(whySong(n, { title: 'Q', artist: 'Nobody' }, 'rain:evening'), null)
  assert.equal(whySong(emptyModel(), t, 'rain:evening'), null)
})
test('the export holds nothing that points to a person', () => {
  const docs = [{ uid: 'uid-SECRET', date: '2026-12-05', plays: [{ t: 'Song', a: 'Singer', s: 187, skip: false, src: 'youtube', at: Date.UTC(2026, 11, 5, 13, 37, 41), w: 'rain:evening', email: 'a@b.c' }, { t: 'Off', a: 'S', s: 9, skip: true, at: 5, x: 1 }] }]
  const [p, ...more] = anonymise(docs)
  assert.equal(more.length, 0) // personalisation off: left out
  assert.deepEqual(Object.keys(p).sort(), ['artist', 'block', 'day', 'finished', 'lang', 'n', 'secs', 'skip', 'src', 'title', 'u', 'w'])
  assert.ok(!JSON.stringify(p).match(/SECRET|a@b/))
  assert.ok(!JSON.stringify({ ...p, u: '' }).match(/2026|13|37/)) // the random listener id may hold any digits
  assert.equal(p.block, 'evening'); assert.equal(p.day, 'weekend')
  assert.notEqual(anonymise(docs)[0].u, p.u)
})
test('patterns need at least 3 listeners', () => {
  const rows = (n) => identify(Array.from({ length: n }, (_, u) => ['One', 'Two'].map((t, i) => ({ u: `L${u}`, n: i, title: t, artist: 'Duo', src: 'youtube', secs: 200, skip: false, finished: true, block: 'evening' }))).flat()
    .concat(Array.from({ length: 6 }, (_, u) => ({ u: `Z${u}`, n: 0, title: `Z${u}`, artist: `Z${u}`, secs: 200, finished: true, block: 'night' }))))
  assert.deepEqual([patternsFrom(rows(2)).songs, patternsFrom(rows(2)).popular], [{}, {}])
  assert.ok(patternsFrom(rows(3)).songs['one|duo'])
  assert.ok(!JSON.stringify(patternsFrom(rows(3))).includes('L0'))
})
test('the comparison runs, is repeatable, and too little history keeps the current engine', () => {
  const rows = identify(anonymise(sampleDocs()))
  const s = summary(rows); assert.ok(s.songs < s.rawSongs / 3); assert.equal(s.listeners, 24)
  const c = compare(rows); assert.ok(c.n > 100 && c.current.mrr > 0 && c.new.mrr > 0)
  assert.equal(compare(identify(anonymise(sampleDocs({ listeners: 3 })))).better, false)
})
test('private-looking searches are never counted', () => {
  assert.equal(missText('  Tumi  Robe Nirobe '), 'tumi robe nirobe')
  for (const q of ['me@mail.com', '98300 12345', 'https://x.y', 'a']) assert.equal(missText(q), null)
})
