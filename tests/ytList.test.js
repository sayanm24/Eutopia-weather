import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlaylist, playlistTracks, skippedText } from '../src/utils/ytList.js'
test('reads every kind of playlist link', () => {
  for (const l of ['https://www.youtube.com/playlist?list=PLabc_123-xyz', 'https://music.youtube.com/playlist?list=PLabc_123-xyz&si=1', 'youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc_123-xyz', 'https://youtu.be/dQw4w9WgXcQ?list=PLabc_123-xyz', 'https://music.youtube.com/browse/VLPLabc_123-xyz', ' PLabc_123-xyz ']) assert.equal(parsePlaylist(l).id, 'PLabc_123-xyz', l)
  for (const l of ['', 'hello there', 'https://evil.com/?list=PLabc_123-xyz', 'https://youtube.com.evil.com/?list=PLabc', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://music.youtube.com/watch?v=a&list=RDAMVMabc', 'https://www.youtube.com/playlist?list=LL']) assert.ok(parsePlaylist(l).error, l)
})
test('leaves out private, deleted and blocked videos and says so', () => {
  const it = (id, title = 'x', st) => ({ contentDetails: { videoId: id }, snippet: { title }, status: st })
  const v = (id, o = {}) => ({ id, snippet: { title: `T ${id}`, channelTitle: 'Arijit - Topic' }, status: { embeddable: true }, contentDetails: { duration: 'PT3M5S' }, ...o })
  const r = playlistTracks([it('a'), it('a'), it('b', 'Private video'), it('c', 'Deleted video'), it('d'), it('e'), it('f')], [v('a'), v('d', { status: { embeddable: false } }), v('e', { contentDetails: { regionRestriction: { blocked: ['IN'] } } }), v('f', { contentDetails: { regionRestriction: { allowed: ['US'] } } })])
  assert.deepEqual(r.skipped, { private: 1, deleted: 1, blocked: 3 }); assert.equal(r.tracks.length, 1); assert.equal(r.tracks[0].artist, 'Arijit'); assert.equal(r.tracks[0].duration, 185)
  assert.match(skippedText(r.skipped), /5 videos were left out/); assert.equal(skippedText({}), '')
})
