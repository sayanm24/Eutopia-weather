import test from 'node:test'
import assert from 'node:assert/strict'
import { skyRate } from '../src/sky/share.js'

test('the sky is held while the water show is on screen, and runs at its own rate otherwise', () => {
  assert.equal(skyRate({ show: true, full: false, tight: false }), -1)
  assert.equal(skyRate({ show: true, full: true, tight: true }), -1)
  assert.equal(skyRate({ show: false, full: false, tight: true }), 0)
})
