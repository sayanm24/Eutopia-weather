import test from 'node:test'
import assert from 'node:assert/strict'
import { pickVersion } from '../src/version.js'

test('new or old SkyHaze: off, admins only, everyone', () => {
  const v = (level, admin, x = {}) => pickVersion({ level, admin, asUser: false, path: '/', ...x })
  assert.deepEqual([v('off', false), v('off', true)], ['old', 'old'])
  assert.deepEqual([v('admins', false), v('admins', true)], ['old', 'new'])
  assert.deepEqual([v('all', false), v('all', true)], ['new', 'new'])
  assert.equal(v('admins', true, { asUser: true }), 'old')
  assert.equal(v('all', true, { asUser: true }), 'new')
  assert.equal(v('off', true, { path: '/admin/features' }), 'new') // so Off can be undone
  assert.equal(v('admins', false, { path: '/admin' }), 'old')
  assert.equal(v('off', true, { path: '/administer' }), 'old')
})
