import test from 'node:test'
import assert from 'node:assert/strict'
import { guessLevel } from '../src/sky/quality.js'

test('levels follow the device, and missing hints never mean Ultra on a phone', () => {
  assert.equal(guessLevel({ gl2: false }), 'lite')
  assert.equal(guessLevel({ gl2: true, name: 'Google SwiftShader', memory: 8, cores: 8 }), 'lite')
  assert.equal(guessLevel({ gl2: true, name: 'Adreno (TM) 308', memory: 2, cores: 4, phone: true }), 'lite')
  assert.equal(guessLevel({ gl2: true, name: 'Mali-G52', memory: 4, cores: 8, phone: true }), 'medium')
  assert.equal(guessLevel({ gl2: true, name: 'Adreno (TM) 740', memory: 8, cores: 8, phone: true }), 'high')
  assert.equal(guessLevel({ gl2: true, name: 'Apple GPU', phone: true }), 'high')
  assert.equal(guessLevel({ gl2: true, name: 'NVIDIA GeForce RTX 3050', memory: 8, cores: 12 }), 'ultra')
})
