import test from 'node:test'
import assert from 'node:assert/strict'
import { inNewYear } from '../src/newYear.js'

test('New Year loading screen: 1 to 31 January, local time', () => {
  assert.equal(inNewYear(new Date(2026, 11, 31, 23, 59)), false)
  assert.equal(inNewYear(new Date(2027, 0, 1, 0, 0)), true)
  assert.equal(inNewYear(new Date(2027, 0, 31, 23, 59)), true)
  assert.equal(inNewYear(new Date(2027, 1, 1, 0, 0)), false)
})
