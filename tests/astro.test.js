import test from 'node:test'
import assert from 'node:assert/strict'
import { dayTimes, localMidnight, moonAt, phaseName, skyMoment, sunAt } from '../src/sky/astro.js'
import { screenBody } from '../src/sky/state.js'

const sec = (iso) => Date.parse(iso) / 1000
const near = (a, b, min, msg) => assert.ok(Math.abs(a - b) <= min * 60, `${msg}: off by ${((a - b) / 60).toFixed(1)} min`)
const day = (iso, tz) => localMidnight(sec(iso), tz * 3600)

// Published sunrise / sunset times (timeanddate, NOAA calculator), local clock.
test('sunrise and sunset match published times', () => {
  const cases = [
    ['Kolkata', 22.5726, 88.3639, 5.5, '2026-12-25', '06:13', '16:58'],
    ['Mumbai', 19.076, 72.8777, 5.5, '2026-12-25', '07:09', '18:06'],
    ['New York', 40.7128, -74.006, -5, '2026-12-25', '07:18', '16:33'],
    ['Sydney', -33.8688, 151.2093, 11, '2026-12-25', '05:43', '20:07'],
    ['London', 51.5074, -0.1278, 1, '2026-06-21', '04:43', '21:21'],
  ]
  for (const [name, lat, lon, tz, d, up, down] of cases) {
    const off = `${tz < 0 ? '-' : '+'}${String(Math.floor(Math.abs(tz))).padStart(2, '0')}:${tz % 1 ? '30' : '00'}`
    const t = dayTimes('sun', day(`${d}T12:00:00${off}`, tz), lat, lon)
    near(t.rise, sec(`${d}T${up}:00${off}`), 3, `${name} sunrise`)
    near(t.set, sec(`${d}T${down}:00${off}`), 3, `${name} sunset`)
  }
})
test('Kolkata and Mumbai do not share a sunrise', () => {
  const d = day('2026-12-25T12:00:00+05:30', 5.5)
  assert.ok(dayTimes('sun', d, 19.076, 72.8777).rise - dayTimes('sun', d, 22.5726, 88.3639).rise > 45 * 60)
})
test('Tromsø: polar night in December, midnight sun in June', () => {
  assert.equal(dayTimes('sun', day('2026-12-25T12:00:00+01:00', 1), 69.6492, 18.9553).always, 'down')
  assert.equal(dayTimes('sun', day('2026-06-21T12:00:00+02:00', 2), 69.6492, 18.9553).always, 'up')
})
test('moon phases fall on published dates', () => {
  const at = (iso) => moonAt(sec(iso), 0, 0)
  assert.ok(at('2026-01-03T10:03:00Z').lit > 0.995, 'full moon 3 Jan 2026')
  assert.ok(at('2026-01-18T19:52:00Z').lit < 0.005, 'new moon 18 Jan 2026')
  assert.ok(Math.abs(at('2026-01-26T04:47:00Z').phase - 0.25) < 0.01, 'first quarter 26 Jan 2026')
  assert.equal(phaseName(0.99), 'New moon'); assert.equal(phaseName(0.5), 'Full moon')
})
test('the moon keeps its own time: up in daylight on some days', () => {
  let both = 0
  for (let i = 0; i < 30 * 24; i++) {
    const t = sec('2026-12-01T00:00:00Z') + i * 3600
    if (sunAt(t, 22.57, 88.36).alt > 5 && moonAt(t, 22.57, 88.36).alt > 5) both++
  }
  assert.ok(both > 60, `${both} hours`)
})
test('some days have no moonrise', () => {
  let none = 0
  for (let i = 0; i < 30; i++) if (dayTimes('moon', day('2026-12-01T12:00:00Z', 0) + i * 86400, 51.5, 0).rise == null) none++
  assert.ok(none >= 1 && none <= 2, `${none} days`)
})
test('the arc runs left to right in the north and right to left in the south', () => {
  const north = sunAt(sec('2026-12-25T08:00:00+05:30'), 22.57, 88.36)
  const south = sunAt(sec('2026-12-25T08:00:00+11:00'), -33.87, 151.2)
  assert.ok(screenBody(north, 22.57).x < 0.5); assert.ok(screenBody(south, -33.87).x > 0.5)
})
test('moments of the day in order', () => {
  assert.deepEqual([-20, -8, -3, 1, 8, 40].map((a) => skyMoment(a, true)), ['night', 'blue-dawn', 'dawn', 'sunrise', 'morning', 'day'])
})

test('on a phone the sun and moon stay in the open part of the sky, in the right order', async () => {
  const { phonePlace } = await import('../src/sky/engine.js')
  const spots = [[0.14, 0.02], [0.3, 0.5], [0.5, 0.8], [0.7, 0.5], [0.86, 0.02]].map(([x, y]) => phonePlace(x, y))
  for (const [x, y] of spots) { assert.ok(x > 0.65 && x < 0.9); assert.ok(y > 0.05 && y < 0.55) }
  assert.ok(spots[0][1] < spots[1][1] && spots[1][1] < spots[2][1])
  assert.ok(phonePlace(0.9, -0.2)[1] < 0) // well below the horizon stays below
})
