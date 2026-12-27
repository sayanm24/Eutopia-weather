import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { wrongLight } from '../src/sky/engine.js'

const src = fs.readFileSync(new URL('../src/sky/SkyFilm.jsx', import.meta.url), 'utf8')
const filmOf = new Function(`${src.match(/export (function filmOf[\s\S]*?\n})/)[1]}; return filmOf`)()
const sky = (o) => ({ snow: 0, rain: 0, storm: 0, fog: 0, cloud: 0, sunAlt: 40, ...o })

test('a picture the sun could never make is caught, real skies pass', () => {
  assert.equal(wrongLight({ mean: 0.82, lo: 0.4, hi: 0.95, sunAlt: -79 }), 'day at night') // the Redmi's grey-white night
  assert.equal(wrongLight({ mean: 0, lo: 0, hi: 0, sunAlt: 30 }), 'black')
  assert.equal(wrongLight({ mean: 1, lo: 1, hi: 1, sunAlt: 30 }), 'white')
  assert.equal(wrongLight({ mean: 0.7, lo: 0.1, hi: 1, sunAlt: 40 }), '')
  assert.equal(wrongLight({ mean: 0.12, lo: 0.02, hi: 0.5, sunAlt: -79 }), '')
  assert.equal(wrongLight({ mean: 0.7, lo: 0.1, hi: 1, sunAlt: -40, flash: 0.9 }), '') // lightning
})

test('every weather and time has its film and first picture', () => {
  assert.equal(filmOf(sky({ cloud: 0.98, sunAlt: -79 })), 'cloud-night')
  assert.equal(filmOf(sky({ storm: 0.8, cloud: 0.9 })), 'rain-day')
  assert.equal(filmOf(sky({ sunAlt: 2 })), 'clear-dusk')
  for (const w of ['clear', 'partly', 'cloud', 'rain', 'fog', 'snow']) for (const t of ['day', 'dusk', 'night']) for (const c of ['', '-w']) for (const x of ['mp4', 'webp']) {
    assert.ok(fs.existsSync(new URL(`../public/sky/${w}-${t}${c}.${x}`, import.meta.url)), `${w}-${t}${c}.${x}`)
  }
})
