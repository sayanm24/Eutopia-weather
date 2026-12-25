// Decides what to send one subscriber now. Pure: the server job (server/alerts.js), the preview in Settings and the
// tests all use it. Times in ms; local time from the subscriber's own time zone.
import { LINES, SIMPLE } from './lines.js'
import { AIR_WORD, fact, title } from './facts.js'

const MIN = 60e3; const HOUR = 60 * MIN; const DAY = 24 * HOUR
export const PLAYFUL_PER_DAY = 2
export const SERIOUS = new Set(['storm', 'extreme', 'air'])
export const DEFAULTS = { lang: 'hinglish', tone: 'funny', rain: true, extras: true, morning: false, serious: true, seriousNight: true, units: 'metric' }

export function local(ms, tz) {
  let p
  try { p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms) } catch { return local(ms, 'Asia/Kolkata') }
  const g = (t) => p.find((x) => x.type === t).value
  return { hour: +g('hour'), minute: +g('minute'), day: `${g('year')}-${g('month')}-${g('day')}` }
}
export const quiet = (h) => h >= 22 || h < 7
/** The hour an event is "around": 4:40 is around 5 PM. */
const around = (ms, tz) => { const l = local(ms, tz); return (l.hour + (l.minute >= 30 ? 1 : 0)) % 24 }

/**
 * What the sky will do. om / wa = hours [{ t, rain (mm), chance (%), storm (bool), feels, temp }] from Open-Meteo and
 * WeatherAPI (null when that source is missing). `agree` = both say so: only then "likely", otherwise "chance of".
 */
export function findEvents({ om, wa, aqi, isNight, clear }, now) {
  const next = (list, f, from, to) => (list || []).find((h) => h.t + HOUR > now + from && h.t < now + to && f(h))
  const wet = (h) => h.chance >= 60 && h.rain >= 0.2
  const both = (f, from, to) => {
    const a = next(om, f, from, to); const b = next(wa, f, from, to)
    const hit = a && b ? (a.t < b.t ? a : b) : a || b
    return hit && { t: Math.max(hit.t, now), agree: Boolean(a && b) }
  }
  const raining = [om, wa].some((l) => { const h = (l || []).find((x) => x.t <= now && x.t + HOUR > now); return h && h.nowRain })
  const hours = om || wa || []
  const day = hours.filter((h) => h.t + HOUR > now && h.t < now + 10 * HOUR)
  const hot = day.reduce((m, h) => (!m || h.feels > m.feels ? h : m), null)
  const cold = hours.filter((h) => h.t > now && h.t < now + 12 * HOUR).reduce((m, h) => (!m || h.temp < m.temp ? h : m), null)
  return {
    storm: both((h) => h.storm, 0, 2 * HOUR),
    rain: raining ? null : both(wet, 10 * MIN, 80 * MIN),
    rainToday: both(wet, 0, 14 * HOUR),
    extreme: hot && hot.feels >= 42 && hot.t < now + 4 * HOUR ? hot : null,
    heat: hot && hot.feels >= 36 && hot.feels < 42 ? hot : null,
    cold: cold && cold.temp <= 12 ? cold : null,
    air: aqi >= 151 ? aqi : null,
    night: isNight && clear,
    nowTemp: hours.find((h) => h.t + HOUR > now)?.temp ?? null,
    max: Math.max(...hours.filter((h) => h.t > now - HOUR && h.t < now + 12 * HOUR).map((h) => h.temp), -99),
  }
}

const deg = (c, units) => (units === 'imperial' ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°`)
/** Words for an alert. `used` = { line id: when } — a line isn't said again within 14 days. */
export function word(alert, sub, used = {}, now = Date.now(), pick = Math.random) {
  const lang = LINES[sub.lang] ? sub.lang : 'hinglish'
  const f = fact(lang, { ...alert, word: alert.aqi ? AIR_WORD[lang][alert.aqi > 300 ? 2 : alert.aqi > 200 ? 1 : 0] : undefined })
  const plain = () => ({ body: SIMPLE[lang][alert.kind].replace('{f}', f), id: null })
  let out = plain()
  if (!SERIOUS.has(alert.kind) && !alert.plain && sub.tone !== 'simple') {
    const list = LINES[lang][sub.tone]?.[alert.kind] || []
    const free = list.map((l, i) => ({ l, id: `${lang}.${sub.tone}.${alert.kind}.${i}` })).filter((x) => !(used[x.id] && now - used[x.id] < 14 * DAY))
    if (free.length) { const x = free[Math.floor(pick() * free.length) % free.length]; out = { body: x.l.replace('{f}', f), id: x.id } }
  }
  // A line that opens with the fact starts with a capital; one that quotes it mid-sentence doesn't need to.
  return { title: title(lang, alert.kind), ...out }
}

/**
 * The one alert to send now, or null. state = { at: { kind: last sent ms }, lines: { id: ms }, day, playful }.
 * Returns { kind, title, body, line, expires, playful, serious }.
 */
export function decide(sub, weather, state = {}, now = Date.now(), pick) {
  const s = { ...DEFAULTS, ...sub }
  const L = local(now, s.tz)
  const last = (k) => now - (state.at?.[k] || 0)
  const ev = findEvents(weather, now)
  const temp = (c) => deg(c, s.units)
  const list = []
  if (s.serious && (s.seriousNight || !quiet(L.hour))) {
    if (ev.storm && last('storm') > 5 * HOUR) list.push({ kind: 'storm', agree: ev.storm.agree, hour: around(ev.storm.t, s.tz), expires: ev.storm.t + HOUR })
    if (ev.extreme && last('extreme') > 20 * HOUR && !quiet(L.hour)) list.push({ kind: 'extreme', temp: temp(ev.extreme.feels), hour: around(ev.extreme.t, s.tz), expires: ev.extreme.t + 2 * HOUR })
    if (ev.air && last('air') > (ev.air > 200 ? 20 : 68) * HOUR /* a grey winter isn't news every day */ && !quiet(L.hour)) list.push({ kind: 'air', aqi: Math.round(ev.air), expires: now + 3 * HOUR })
  }
  if (!quiet(L.hour)) {
    const playfulLeft = PLAYFUL_PER_DAY - (state.day === L.day ? state.playful || 0 : 0)
    const spaced = last('any') > 45 * MIN
    // A storm warning already covers the rain that comes with it.
    if (s.rain && ev.rain && !ev.storm && last('rain') > 4 * HOUR && last('storm') > 3 * HOUR) list.push({ kind: 'rain', agree: ev.rain.agree, hour: around(ev.rain.t, s.tz), expires: ev.rain.t + 30 * MIN, plain: playfulLeft <= 0 })
    if (s.morning && L.hour >= 7 && L.hour < 9 && last('morning') > 20 * HOUR && ev.nowTemp != null) list.push({ kind: 'morning', now: temp(ev.nowTemp), max: temp(ev.max), rain: ev.rainToday ? 1 : null, agree: ev.rainToday?.agree, hour: ev.rainToday ? around(ev.rainToday.t, s.tz) : null, expires: now + 2 * HOUR, plain: playfulLeft <= 0 })
    if (s.extras && playfulLeft > 0 && spaced) {
      if (ev.heat && L.hour >= 9 && L.hour < 13 && last('heat') > 3 * DAY) list.push({ kind: 'heat', temp: temp(ev.heat.feels), expires: now + 4 * HOUR })
      if (ev.cold && L.hour >= 16 && L.hour < 21 && last('cold') > 3 * DAY) list.push({ kind: 'cold', temp: temp(ev.cold.temp), expires: now + 4 * HOUR })
      if (ev.night && L.hour >= 18 && L.hour < 22 && last('night') > 3 * DAY) list.push({ kind: 'night', temp: temp(ev.nowTemp), expires: now + 3 * HOUR })
    }
  }
  const a = list[0]
  if (!a) return null
  const w = word(a, s, state.lines, now, pick)
  const serious = SERIOUS.has(a.kind)
  return { kind: a.kind, title: w.title, body: w.body, line: w.id, expires: a.expires, serious, playful: Boolean(w.id) }
}

/** State after sending `a`. */
export function noted(state = {}, a, tz, now = Date.now()) {
  const { day } = local(now, tz)
  const lines = Object.fromEntries(Object.entries(state.lines || {}).filter(([, t]) => now - t < 14 * DAY))
  if (a.line) lines[a.line] = now
  return { at: { ...(state.at || {}), [a.kind]: now, any: now }, lines, day, playful: (state.day === day ? state.playful || 0 : 0) + (a.playful ? 1 : 0) }
}

/** When this subscriber is worth looking at again: often when something may be coming, rarely in quiet weather. */
export function nextCheck(sub, weather, now = Date.now()) {
  const s = { ...DEFAULTS, ...sub }
  const L = local(now, s.tz)
  const soon = [weather.om, weather.wa].some((l) => (l || []).some((h) => h.t < now + 4 * HOUR && h.t + HOUR > now && (h.storm || h.chance >= 35)))
  if (soon) return now + 14 * MIN
  if (quiet(L.hour)) { // nothing building at night: wake at 7, or every 2 h when serious alerts may come at night
    const toSeven = (((7 - L.hour + 24) % 24) * 60 - L.minute) * MIN
    return now + Math.max(14 * MIN, s.serious && s.seriousNight ? Math.min(2 * HOUR, toSeven) : toSeven)
  }
  return now + 58 * MIN
}
