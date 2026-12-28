import test from 'node:test'
import assert from 'node:assert/strict'
import { limit } from '../src/alerts/limit.js'

test('a step that never answers fails with a reason instead of waiting for ever', async () => {
  await assert.rejects(limit(new Promise(() => {}), 20), { code: 'timeout' })
  assert.equal(await limit(Promise.resolve('ok'), 20), 'ok')
  await assert.rejects(limit(Promise.reject(new Error('own error')), 20), /own error/)
})
