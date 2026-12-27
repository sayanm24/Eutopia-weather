import test from 'node:test'
import assert from 'node:assert/strict'
import { available, checkFile, cleanName, fileNameOf, isRemoved, MAX_BYTES, PART_BYTES, partCount, visibleStyles } from '../src/wallpapers/library.js'

const styles = [
  { id: 'a', comps: [{ id: 'x' }, { id: 'y' }] }, { id: 'b', comps: [{ id: 'z' }] },
  { id: 'song', hidden: true, comps: [{ id: 's' }] }, { id: 'photo', hidden: true, comps: [{ id: 'photo' }] },
]

test('library: file checks and parts', () => {
  assert.equal(checkFile({ type: 'image/png', size: 10 }), '')
  assert.equal(checkFile({ type: 'video/mp4', size: 10, seconds: 60 }), '')
  for (const bad of [{ type: 'image/gif', size: 10 }, { type: 'image/png', size: 0 }, { type: 'image/png', size: MAX_BYTES + 1 }, { type: 'video/webm', size: 10, seconds: 61 }, { type: 'video/mp4', size: 10 }]) assert.notEqual(checkFile(bad), '')
  assert.equal(partCount(PART_BYTES), 1); assert.equal(partCount(PART_BYTES + 1), 2); assert.equal(partCount(MAX_BYTES), 18)
  assert.equal(cleanName('  Rain   night '), 'Rain night'); assert.equal(cleanName('x'.repeat(90)).length, 60)
  assert.equal(fileNameOf({ name: 'Rain / night!', type: 'video/mp4' }), 'Rain-night.mp4')
})
test('library: removed built-ins are hidden or swapped', () => {
  const gone = ['a/x', 'b/z', 'song/s', 'festival/holi']
  assert.deepEqual(visibleStyles(styles, gone).map((s) => [s.id, s.comps.length]), [['a', 1], ['photo', 1]])
  assert.equal(isRemoved({ style: 'a', comp: 'x' }, gone), true)
  assert.equal(isRemoved({ style: 'a', comp: 'y', two: { style: 'b', comp: 'z' } }, gone), true)
  assert.equal(isRemoved({ kind: 'festival', festival: 'holi', style: 'a', comp: 'y' }, gone), true)
  assert.equal(isRemoved({ style: 'photo', comp: 'photo' }, gone), false)
  assert.equal(available({ style: 'a', comp: 'x' }, styles, gone).comp, 'y')
  assert.equal(available({ style: 'b', comp: 'z' }, styles, gone).style, 'a')
  assert.equal(available({ kind: 'song', style: 'song', comp: 's' }, styles, gone), null)
  assert.equal(available({ kind: 'festival', festival: 'holi', style: 'a', comp: 'y' }, styles, gone), null)
  assert.equal(available({ style: 'a', comp: 'y' }, styles, ['a/x', 'a/y', 'b/z']), null)
})
