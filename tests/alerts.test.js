import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { LANGS, LINES, SIMPLE } from '../src/alerts/lines.js'
import { fact } from '../src/alerts/facts.js'
import { decide, local, nextCheck, noted, quiet, word } from '../src/alerts/decide.js'
import { createAlertsHandler, fromOpenMeteo, fromWeatherApi, runRound, sameSecret } from '../server/alerts.js'
import { cleanPolicy } from '../src/alerts/policy.js'

const H = 3600e3
const tz = 'Asia/Kolkata'
const at = (h, m = 0, d = 10) => Date.UTC(2026, 6, d, h, m) - 5.5 * H // local Indian time
const hours = (from, f = () => ({})) => Array.from({ length: 30 }, (_, i) => ({ t: from - (from % H) + i * H - 0.5 * H, rain: 0, chance: 5, storm: false, temp: 28, feels: 30, ...f(i) }))
const sub = (x) => ({ lang: 'english', tone: 'funny', rain: true, extras: true, morning: true, serious: true, seriousNight: true, units: 'metric', tz, ...x })
const rainSoon = (now) => hours(now, (i) => (i === 2 ? { rain: 2, chance: 80 } : {}))

test('copy: at least 15 lines each, every line holds the fact, none repeats', () => {
  const all = new Set()
  for (const { id } of LANGS) for (const tone of ['funny', 'flirty']) {
    const lines = Object.values(LINES[id][tone]).flat()
    assert.ok(lines.length >= 15, `${id} ${tone} ${lines.length}`)
    assert.deepEqual(Object.keys(LINES[id][tone]).sort(), ['cold', 'heat', 'morning', 'night', 'rain'])
    for (const l of lines) { assert.equal(l.split('{f}').length, 2, l); assert.ok(!all.has(l), l); all.add(l); assert.ok(!/[—–]/.test(l), l) }
  }
  for (const { id } of LANGS) for (const k of ['rain', 'heat', 'cold', 'night', 'morning', 'storm', 'extreme', 'air']) assert.ok(SIMPLE[id][k].includes('{f}'))
  assert.equal(all.size, 114)
})
test('both forecasts say rain: likely; one: chance of; around the hour', () => {
  const now = at(16, 5)
  const two = decide(sub({ tone: 'simple' }), { om: rainSoon(now), wa: rainSoon(now) }, {}, now)
  assert.match(two.body, /^Rain likely around 5 PM\./)
  assert.match(decide(sub({ tone: 'simple' }), { om: rainSoon(now), wa: hours(now) }, {}, now).body, /^Chance of rain around 5 PM\./)
  assert.match(decide(sub({ tone: 'simple' }), { om: null, wa: rainSoon(now) }, {}, now).body, /^Chance of rain/)
  assert.equal(decide(sub(), { om: hours(now), wa: hours(now) }, {}, now), null)
  assert.equal(decide(sub(), { om: rainSoon(now).map((h) => ({ ...h, nowRain: true })), wa: null }, {}, now), null) // already raining
  assert.equal(fact('hindi', { kind: 'rain', hour: 17, agree: true }), 'शाम 5 बजे के आसपास बारिश के पूरे आसार')
})
test('storms, extreme heat and bad air are serious and plain in every voice', () => {
  const now = at(13)
  const weather = [{ om: hours(now, (i) => (i === 1 ? { storm: true, chance: 70, rain: 4 } : {})) }, { om: hours(now, (i) => (i === 2 ? { feels: 46, temp: 41 } : {})) }, { om: hours(now), aqi: 320 }]
  for (const w of weather) for (const { id } of LANGS) for (const tone of ['funny', 'flirty']) {
    const a = decide(sub({ lang: id, tone }), w, {}, now)
    assert.ok(a.serious && !a.playful && a.line === null)
    assert.ok(a.body.endsWith(SIMPLE[id][a.kind].split('{f}')[1]))
  }
  assert.match(decide(sub(), weather[2], {}, now).body, /dangerous now \(US AQI 320\)/)
  assert.equal(decide(sub({ serious: false, rain: false, extras: false }), weather[0], {}, now), null)
})
test('night: nothing playful from 10 PM to 7 AM, storms only if wanted', () => {
  for (const h of [22, 23, 0, 3, 6]) {
    const now = at(h, 10)
    assert.ok(quiet(local(now, tz).hour))
    assert.equal(decide(sub(), { om: rainSoon(now), wa: rainSoon(now), isNight: true, clear: true }, {}, now), null)
    const storm = { om: hours(now, () => ({ storm: true, chance: 80 })) }
    assert.equal(decide(sub(), storm, {}, now).kind, 'storm')
    assert.equal(decide(sub({ seriousNight: false }), storm, {}, now), null)
  }
})
test('a rainy month: at most 2 playful a day, 4 h between rain alerts, no line twice in 14 days', () => {
  let state = {}; const said = new Map(); const perDay = {}
  let lastRain = 0
  for (let d = 1; d <= 30; d++) for (let q = 0; q < 96; q++) {
    const now = at(Math.floor(q / 4), (q % 4) * 15, d)
    const a = decide(sub({ lang: 'hinglish' }), { om: rainSoon(now), wa: rainSoon(now), isNight: q > 72, clear: true }, state, now)
    if (!a) continue
    assert.ok(!quiet(local(now, tz).hour))
    if (a.kind === 'rain') { assert.ok(now - lastRain >= 4 * H); lastRain = now }
    if (a.playful) {
      perDay[d] = (perDay[d] || 0) + 1
      assert.ok(!said.has(a.line) || now - said.get(a.line) >= 14 * 24 * H, a.line); said.set(a.line, now)
    }
    state = noted(state, a, tz, now)
  }
  assert.ok(Math.max(...Object.values(perDay)) <= 2); assert.ok(said.size >= 10)
  assert.ok(Object.keys(state.lines).length <= 30)
})
test('quiet weather is looked at rarely, building rain often', () => {
  const now = at(12)
  assert.ok(nextCheck(sub(), { om: hours(now) }, now) - now > 50 * 60e3)
  assert.ok(nextCheck(sub(), { om: rainSoon(now) }, now) - now < 15 * 60e3)
  assert.equal(local(nextCheck(sub({ seriousNight: false }), { om: hours(at(23)) }, at(23)), tz).hour, 7)
})
test('the two forecast formats line up on the hour', () => {
  const t = Math.floor(at(16) / 1000)
  const om = fromOpenMeteo({ current: { precipitation: 0 }, hourly: { time: [t, t + 3600, t + 7200], temperature_2m: [30, 29, 28], apparent_temperature: [34, 33, 31], precipitation: [0, 0, 3], precipitation_probability: [0, 10, 90], weather_code: [1, 1, 61] } })
  assert.deepEqual([om[1].t, om[1].rain, om[1].chance], [(t + 3600) * 1000, 3, 90])
  const wa = fromWeatherApi({ current: {}, forecast: { forecastday: [{ hour: [{ time_epoch: t + 3600, precip_mm: 3, chance_of_rain: 88, temp_c: 29, feelslike_c: 33, condition: { code: 1276 } }] }] } })
  assert.equal(wa[0].storm, true)
  assert.equal(fromOpenMeteo(null), null); assert.equal(fromWeatherApi({}), null)
})

const fakeDb = (docs, ok = true) => ({ docs, lock: async () => ok, due: async (now, n) => docs.filter((d) => d.due <= now).slice(0, n).map((d) => ({ ...d })), save: async (id, x) => { Object.assign(docs.find((d) => d.id === id), x) }, remove: async (id) => { docs.splice(docs.findIndex((d) => d.id === id), 1) } })
test('a round groups people by area, never repeats, and removes dead subscriptions', async () => {
  const now = at(16, 5)
  const docs = ['a', 'b', 'c', 'old'].map((id, i) => ({ ...sub(), id, token: id, lat: i < 2 ? 22.5 : 19.1, lon: i < 2 ? 88.4 : 72.9, area: i < 2 ? '22.5,88.4' : '19.1,72.9', due: 0, updatedAt: id === 'old' ? now - 100 * 24 * H : now }))
  const calls = []
  const t0 = Math.floor(now / 1000 / 3600) * 3600
  const one = { current: { precipitation: 0, is_day: 1, cloud_cover: 80 }, hourly: { time: Array.from({ length: 30 }, (_, i) => t0 + i * 3600), temperature_2m: Array(30).fill(28), apparent_temperature: Array(30).fill(30), precipitation: Array(30).fill(0).map((_, i) => (i === 2 ? 3 : 0)), precipitation_probability: Array(30).fill(0).map((_, i) => (i === 2 ? 90 : 0)), weather_code: Array(30).fill(3) } }
  const fetchFn = async (u) => { calls.push(u); return { ok: true, json: async () => (/air-quality/.test(u) ? [{ current: { us_aqi: 60 } }, { current: { us_aqi: 60 } }] : [one, one]) } }
  const sent = []
  const go = (n) => runRound({ db: fakeDb(docs), send: async (token, a) => { sent.push([token, a.kind]); return token === 'c' ? 'gone' : 'ok' }, now: n, fetchFn })
  assert.deepEqual(await go(now), { looked: 4, areas: 2, sent: 2, removed: 2, failed: 0 })
  assert.equal(calls.length, 2) // one weather and one air call for everyone
  assert.deepEqual(docs.map((d) => d.id), ['a', 'b'])
  await go(now + 15 * 60e3)
  assert.equal(sent.length, 3) // the first round's three; nothing again
  assert.match((await runRound({ db: fakeDb(docs, false), send: async () => 'ok', now })).skipped, /4 minutes/)
})
test('the admins’ choices win over what a subscription holds', async () => {
  const now = at(12); const sent = []
  const h = rainSoon(now)
  const om = { current: { precipitation: 0, cloud_cover: 50, is_day: 1 }, hourly: { time: h.map((x) => x.t / 1000), precipitation: [0, ...h.map((x) => x.rain)], precipitation_probability: [0, ...h.map((x) => x.chance)], weather_code: h.map(() => 1), temperature_2m: h.map((x) => x.temp), apparent_temperature: h.map((x) => x.feels) } }
  const fetchFn = async (u) => ({ ok: true, json: async () => (/air-quality/.test(u) ? { current: { us_aqi: 60 } } : om) })
  const go = (policy) => runRound({ db: { ...fakeDb([{ id: 'a', token: 'a', uid: 'u', lat: 22.6, lon: 88.4, area: '22.6,88.4', due: 0, updatedAt: now, ...sub() }]), policy: async () => cleanPolicy(policy) }, send: async (_, a) => { sent.push(a); return 'ok' }, now, fetchFn })
  await go({ rain: false }); assert.equal(sent.length, 0)
  await go({ lang: 'hindi', tone: 'nonsense' }); assert.equal(sent.length, 1); assert.match(sent[0].body, /[\u0900-\u097F]/)
})
test('only the secret starts a round', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })
  const env = { FIREBASE_SERVICE_ACCOUNT: Buffer.from(JSON.stringify({ private_key: privateKey, client_email: 'x@y', project_id: 'p' })).toString('base64'), FCM_VAPID_KEY: 'pub', ALERTS_SECRET: 'a-long-enough-secret' }
  const call = async (h, url, method = 'POST', auth, ip = '1.1.1.1') => { const res = { writeHead(c) { this.code = c; return this }, end(b) { this.body = JSON.parse(b) } }; const hit = await h({ url, method, headers: { authorization: auth, 'x-forwarded-for': ip } }, res); return hit ? res : null }
  const h = createAlertsHandler(env, { db: fakeDb([]), send: async () => 'ok' })
  assert.equal((await call(h, '/api/alerts/run')).code, 401)
  assert.equal((await call(h, '/api/alerts/run', 'GET', 'Bearer a-long-enough-secret')).code, 405)
  assert.equal((await call(h, '/api/alerts/run?secret=a-long-enough-secret')).code, 401)
  assert.equal((await call(h, '/api/alerts/run', 'POST', 'Bearer a-long-enough-secret')).code, 200)
  for (let i = 0; i < 12; i++) await call(h, '/api/alerts/run', 'POST', 'Bearer no', '2.2.2.2')
  assert.equal((await call(h, '/api/alerts/run', 'POST', 'Bearer no', '2.2.2.2')).code, 429)
  assert.deepEqual((await call(h, '/api/alerts/status', 'GET')).body, { ready: true, vapidKey: 'pub' })
  assert.deepEqual((await call(createAlertsHandler({}), '/api/alerts/status', 'GET')).body, { ready: false, vapidKey: null })
  assert.equal(await call(h, '/api/music/status', 'GET'), null)
  assert.ok(!sameSecret('', '')); assert.ok(!sameSecret('short', 'short'))
})
test('lines read well when they start with or quote the fact', () => {
  assert.equal(word({ kind: 'night', temp: '21°' }, { lang: 'english', tone: 'flirty' }, {}, 0, () => 0).body, 'Clear sky tonight, 21°. The moon showed up on time. Your turn.')
})
