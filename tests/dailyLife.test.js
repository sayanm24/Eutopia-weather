import test from 'node:test'
import assert from 'node:assert/strict'
import { goOut, notices, rainAhead, usefulLine, wear } from '../src/engines/dailyLife.js'

const now = 1_800_000_000
const hours = (f = () => ({})) => Array.from({ length: 24 }, (_, i) => ({ dt: now + i * 3600, temp: 24, feelsLike: 25, precip: 0, pop: 0, uv: 3, windSpeed: 3, windGust: 5, visibility: 9000, isDay: true, ...f(i) }))
const cur = { temp: 24, feelsLike: 25, windSpeed: 3, precip1h: 0, cloudPct: 20, visibility: 9000, env: 'sunny' }

test('dry day: no warnings, high scores, plans', () => {
  const d = { current: cur, hourly: hours() }
  assert.deepEqual(notices(d, now), [])
  assert.match(usefulLine(d, now), /No rain/)
  assert.ok(goOut(d, now).list.every((x) => x.score >= 9))
})
test('rain later is announced with its hour, and lowers cricket more than walking', () => {
  const d = { current: cur, hourly: hours((i) => (i >= 2 && i < 5 ? { precip: 3, pop: 90 } : {})) }
  const r = rainAhead(d, now)
  assert.equal(r.start, now + 7200); assert.equal(r.stop, now + 5 * 3600)
  assert.match(usefulLine(d, now, { t: (x) => `T${(x - now) / 3600}` }), /T2/)
  const g = goOut(d, now).list
  assert.ok(g.find((x) => x.id === 'cricket').score < g.find((x) => x.id === 'walk').score)
  assert.ok(wear(d, now).add.includes('umbrella'))
})
test('danger comes first; unknown values never raise an alarm', () => {
  const d = { current: cur, hourly: hours((i) => (i === 3 ? { cond: { code: 95 }, precip: 9, pop: 95, windGust: 20 } : {})) }
  assert.equal(notices(d, now)[0].level, 3)
  const blank = { current: { temp: null, env: 'sunny' }, hourly: hours(() => ({ feelsLike: null, windGust: null, visibility: null, uv: null, precip: null, pop: null })) }
  assert.deepEqual(notices(blank, now), [])
  assert.equal(goOut(blank, now), null)
  assert.equal(wear(blank, now), null)
})
test('bad air and heat pull the scores down', () => {
  const d = { current: { ...cur, feelsLike: 44 }, hourly: hours(() => ({ feelsLike: 44 })) }
  assert.ok(goOut(d, now, { aqi: 260 }).best.score <= 2)
  assert.equal(notices(d, now)[0].id, 'heat')
})
