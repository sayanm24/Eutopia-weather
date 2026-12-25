// What each card says. build(ctx) returns, for every id, the reading, its drawing, and what the detail view explains.
import * as fmt from '../../utils/format.js'
import { MEANING, aqiBand, bestHour, goOut, rainAhead, wear } from '../../engines/dailyLife.js'
import { dayTimes, moonAt, phaseName } from '../../sky/astro.js'
import { Air, Barometer, Compass, Cover, Cups, Feels, Festive, Gauge, GoOut, Golden, Hanger, Moon, RainTubes, Ridges, Sock, Tank, Thermo, Uv, Window, uvColour } from './faces.jsx'
import SkyArc from './SkyArc.jsx'

const has = (v) => typeof v === 'number' && Number.isFinite(v)

/** Order, default size (s one cell · w two cells wide · l two by two) and which start on the board. */
export const CARDS = [
  ['arc', 'Sky Arc', 'w', 1], ['feels', 'Feels like', 's', 1], ['humidity', 'Humidity', 's', 1],
  ['nextrain', 'Next hours rain', 'w', 1], ['wind', 'Wind', 's', 1], ['air', 'Air quality', 's', 1],
  ['goout', 'Go-Out Score', 'w', 1], ['wear', 'What to wear', 's', 1], ['uv', 'UV index', 's', 1],
  ['golden', 'Golden hour', 's', 1], ['moon', 'Moon', 's', 1], ['pressure', 'Pressure', 's', 1], ['visibility', 'Visibility', 's', 1],
  ['festival', 'Next festival', 's', 1], ['pop', 'Chance of rain', 's', 1],
  ['temperature', 'Temperature', 's', 1], ['direction', 'Direction', 's', 0], ['gust', 'Gusts', 's', 0], ['cloud', 'Cloud cover', 's', 1], ['precip', 'Rain today', 's', 0],
].map(([id, label, size, on]) => ({ id, label, size, on: Boolean(on) }))
export const cardInfo = Object.fromEntries(CARDS.map((c) => [c.id, c]))

export function span(sec) {
  const m = Math.max(0, Math.round(sec / 60)); const h = Math.floor(m / 60)
  return h ? `${h} h ${m % 60} min` : `${m} min`
}

/** Golden hour today or next: { on, from, to, evening } in unix seconds, or null (polar day or night). */
export function goldenNext(now, day, lat, lon) {
  for (const d of [day, day + 86400]) {
    const t = dayTimes('sun', d, lat, lon)
    // The hour after sunrise and before sunset; shorter where days are short.
    const len = t.rise && t.set ? Math.min(3600, (t.set - t.rise) / 4) : 3600
    for (const [from, to, evening] of [t.rise && [t.rise, t.rise + len, false], t.set && [t.set - len, t.set, true]].filter(Boolean)) if (to > now) return { on: from <= now, from, to, evening }
  }
  return null
}

export function build(c) {
  const { current: cur, hourly, now, tz, units, h12, isNight, aq, lat, lon, day, sun, festival, today } = c
  const t = (s) => fmt.time(s, tz, h12)
  const hr = (s) => fmt.hour(s, tz, h12)
  const next = hourly.filter((h) => h.dt > now - 3600).slice(0, 24)
  const rows = (key, f = (v) => v, second) => next.map((h) => ({ dt: h.dt, v: has(h[key]) ? f(h[key]) : null, w: second && has(h[second]) ? f(h[second]) : null }))
  const T = (v) => fmt.tempNum(v, units); const tu = '°'
  const wU = fmt.UNIT.wind?.(units) || ''; const no = 'Not reported for this place right now.'
  const here = next[0]
  const w = fmt.wind(cur.windSpeed, units); const g = fmt.wind(cur.windGust, units); const vis = fmt.distance(cur.visibility, units); const pr = fmt.pressure(cur.pressure, units)
  const before = [...hourly].reverse().find((h) => h.dt <= now - 2.5 * 3600)?.pressure ?? c.pressureBefore ?? null
  const dp = has(before) && has(cur.pressure) ? cur.pressure - before : null
  const rain = rainAhead({ current: cur, hourly }, now, 12)
  const out = {}

  out.arc = { wide: true, note: null, art: <SkyArc day={day} lat={lat} lon={lon} now={now} time={t} />, meaning: 'The bright line is the sun’s height through the day here, the dotted one is the moon’s. Drag along it to see the sky at any time. Let go and it returns to now.', stats: c.sunTimes.always ? [['Today', c.sunTimes.always === 'up' ? 'The sun doesn’t set' : 'The sun doesn’t rise']] : [['Sunrise', c.sunTimes.rise ? t(c.sunTimes.rise) : 'None today'], ['Highest', t(c.sunTimes.noon)], ['Sunset', c.sunTimes.set ? t(c.sunTimes.set) : 'None today'], ['Daylight', c.sunTimes.rise && c.sunTimes.set ? span(c.sunTimes.set - c.sunTimes.rise) : '—']] }

  out.temperature = { value: fmt.temp(cur.temp, units), unit: tu, note: today ? `${fmt.tempText(today.min, units)} to ${fmt.tempText(today.max, units)} today` : null, art: has(cur.temp) && <Thermo value={cur.temp} min={today?.min} max={today?.max} />, meaning: 'Measured in the shade, two metres above the ground. In direct sun it feels several degrees hotter.', chart: { rows: rows('temp', T), unit: tu, colour: '#ffb088', label: 'Temperature' } }
  const d = has(cur.feelsLike) ? fmt.temp(cur.feelsLike, units) - fmt.temp(cur.temp, units) : null
  out.feels = { value: fmt.temp(cur.feelsLike, units), unit: tu, note: d == null ? null : Math.abs(d) < 1 ? 'Same as the air' : `${Math.abs(d)}° ${d > 0 ? 'warmer' : 'colder'} than the air`, art: has(cur.feelsLike) && <Feels air={cur.temp} feels={cur.feelsLike} />, meaning: has(cur.feelsLike) ? MEANING.feels(cur) : no, chart: { rows: rows('feelsLike', T, 'temp'), unit: tu, colour: '#ffb088', label: 'Feels like', second: true, secondLabel: 'air' } }
  out.humidity = { value: has(cur.humidity) ? Math.round(cur.humidity) : null, unit: '%', note: has(here?.dewPoint) ? `Dew point ${fmt.tempText(here.dewPoint, units)}` : null, art: has(cur.humidity) && <Tank value={cur.humidity} />, meaning: has(cur.humidity) ? `${MEANING.humidity(cur.humidity)}${has(here?.dewPoint) ? ` ${MEANING.dew(here.dewPoint)}` : ''}` : no, chart: { rows: rows('humidity'), unit: '%', colour: '#7fd0e8', label: 'Humidity', floor: 0, ceil: 100 } }
  out.wind = { value: w.value, unit: w.unit, note: has(cur.windDeg) ? `From the ${fmt.compass(cur.windDeg)}` : null, art: has(cur.windSpeed) && <Cups speed={cur.windSpeed} />, meaning: has(cur.windSpeed) ? MEANING.wind(cur.windSpeed) : no, chart: { rows: rows('windSpeed', (v) => fmt.windNum(v, units), 'windGust'), unit: ` ${wU || w.unit}`, colour: '#a9dcc6', label: 'Wind', floor: 0, second: true, secondLabel: 'gusts' } }
  out.direction = { value: has(cur.windDeg) ? fmt.compass(cur.windDeg) : null, unit: '', note: has(cur.windDeg) ? `${Math.round(cur.windDeg)}°, towards the ${fmt.compass((cur.windDeg + 180) % 360)}` : null, art: has(cur.windDeg) && <Compass deg={cur.windDeg} sway={Math.min(16, 2 + Math.max(0, (cur.windGust ?? 0) - (cur.windSpeed ?? 0)) * 1.6)} />, meaning: 'The red end points to where the wind comes from. Weather usually arrives from that side.', chart: { rows: rows('windSpeed', (v) => fmt.windNum(v, units)), unit: ` ${w.unit}`, colour: '#a9dcc6', label: 'Wind', floor: 0 } }
  out.gust = { value: g.value, unit: g.unit, note: has(cur.windGust) && has(cur.windSpeed) ? (cur.windGust > cur.windSpeed * 1.8 && cur.windGust > 5 ? 'Comes in sudden pushes' : 'Fairly steady') : null, art: has(cur.windGust) && <Sock gust={cur.windGust} />, meaning: 'A gust is a short push much stronger than the average wind. It matters most on two-wheelers and near trees.', chart: { rows: rows('windGust', (v) => fmt.windNum(v, units), 'windSpeed'), unit: ` ${w.unit}`, colour: '#f0a27c', label: 'Gusts', floor: 0, second: true, secondLabel: 'wind' } }
  const uvPeak = next.filter((h) => has(h.uv) && h.dt < day + 86400).reduce((a, h) => (!a || h.uv > a.uv ? h : a), null)
  out.uv = { value: has(cur.uv) ? Math.round(cur.uv) : null, unit: '', note: has(cur.uv) ? (isNight ? 'No sun now' : fmt.uvLabel(cur.uv)) : null, art: has(cur.uv) && <Uv value={cur.uv} />, meaning: has(cur.uv) ? (uvPeak && uvPeak.uv > cur.uv + 1 ? `${MEANING.uv(cur.uv)} It climbs to ${Math.round(uvPeak.uv)} around ${t(uvPeak.dt)}.` : MEANING.uv(cur.uv)) : no, chart: { rows: rows('uv'), unit: '', bars: true, floor: 0, ceil: 8, colour: has(cur.uv) ? uvColour(uvPeak?.uv ?? cur.uv) : '#e9c53f', label: 'UV index' } }
  out.visibility = { value: vis.value, unit: vis.unit, note: has(cur.visibility) ? (cur.visibility >= 10000 ? 'Clear to the horizon' : cur.visibility >= 4000 ? 'Light haze' : cur.visibility >= 1000 ? 'Hazy' : 'Foggy') : null, art: has(cur.visibility) && <Ridges metres={cur.visibility} />, meaning: has(cur.visibility) ? MEANING.visibility(cur.visibility) : no, chart: { rows: rows('visibility', (v) => fmt.distanceNum(v, units)), unit: ` ${vis.unit}`, colour: '#c5d7e4', label: 'Visibility', floor: 0 } }
  out.pressure = { value: pr.value, unit: pr.unit, note: dp == null ? null : Math.abs(dp) < 1 ? 'Steady' : `${dp > 0 ? 'Rising' : 'Falling'}, ${fmt.pressureDelta(dp, units)}`, art: has(cur.pressure) && <Barometer hpa={cur.pressure} before={before} />, meaning: has(cur.pressure) ? `${MEANING.pressure(dp)} The brass hand shows where it stood three hours ago.` : no, chart: { rows: rows('pressure', (v) => fmt.pressureNum(v, units)), unit: ` ${pr.unit}`, colour: '#e6c88a', label: 'Pressure', digits: units === 'imperial' ? 2 : 0 } }
  out.cloud = { value: has(cur.cloudPct) ? Math.round(cur.cloudPct) : null, unit: '%', note: has(cur.cloudPct) ? MEANING.cloud(cur.cloudPct).replace(/\.$/, '') : null, art: has(cur.cloudPct) && <Cover pct={cur.cloudPct} night={isNight} />, meaning: 'How much of the sky is covered. High thin cloud counts too, so a bright day can still read 80%.', chart: { rows: rows('cloudPct'), unit: '%', colour: '#cdd8e2', label: 'Cloud cover', floor: 0, ceil: 100 } }
  const total = today?.precip
  out.precip = { value: has(total) ? total.toFixed(1) : null, unit: 'mm', note: cur.precip1h > 0 ? 'Raining now' : has(total) && total < 0.1 ? 'A dry day' : 'Total for the day', art: has(total) && <Gauge total={total} now={cur.precip1h ?? 0} />, meaning: 'One millimetre is one litre of water on every square metre. Above 15 mm in a day, expect puddles; above 60, waterlogging.', chart: { rows: rows('precip'), unit: ' mm', digits: 1, bars: true, floor: 0, ceil: 2, colour: '#7fc4ea', label: 'Rain each hour' } }
  const popMax = next.slice(0, 12).filter((h) => has(h.pop)).reduce((a, h) => (!a || h.pop > a.pop ? h : a), null)
  out.pop = { value: popMax ? Math.round(popMax.pop) : null, unit: '%', note: popMax ? (popMax.pop < 15 ? 'Next 12 hours' : `Most likely at ${t(popMax.dt)}`) : null, art: popMax && <Window pct={popMax.pop} />, meaning: '40% means that on four of ten days like this one it rained here at that hour. It says nothing about how hard.', chart: { rows: rows('pop'), unit: '%', bars: true, floor: 0, ceil: 100, colour: '#7fc4ea', label: 'Chance of rain' } }

  const m = moonAt(now, lat, lon); const mt = c.moonTimes
  const toFull = ((0.5 - m.phase + 1) % 1) * 29.53
  out.moon = { value: phaseName(m.phase), text: true, note: `${Math.round(m.lit * 100)}% lit`, art: <Moon phase={m.phase} flip={lat < 0 ? 1 : 0} />, meaning: `${toFull < 0.8 || toFull > 28.8 ? 'It’s full tonight.' : `${toFull > 26 ? 'Just past full. Next full moon' : 'Full moon'} in ${Math.round(toFull)} day${Math.round(toFull) === 1 ? '' : 's'}.`} ${m.alt > 0 ? (isNight ? 'It’s up now.' : 'It’s up now, though daylight may hide it.') : 'It’s below the horizon now.'}`, stats: [['Moonrise', mt.rise ? t(mt.rise) : 'None today'], ['Moonset', mt.set ? t(mt.set) : 'None today'], ['Height now', `${Math.round(m.alt)}°`]] }
  const q = aq?.now?.usAqi; const band = has(q) ? aqiBand(q) : null
  out.air = { value: has(q) ? Math.round(q) : null, unit: '', note: band?.label, noteColour: band?.colour, art: band && <Air index={q} pm={aq.now.pm25} colour={band.colour} />, meaning: band ? band.text : 'Air quality isn’t available for this place right now.', source: 'Open-Meteo, modelled by CAMS. US AQI scale.', stats: band ? [['PM2.5', has(aq.now.pm25) ? `${Math.round(aq.now.pm25)} µg/m³` : '—'], ['PM10', has(aq.now.pm10) ? `${Math.round(aq.now.pm10)} µg/m³` : '—'], ['Ozone', has(aq.now.ozone) ? `${Math.round(aq.now.ozone)} µg/m³` : '—']] : null, chart: band && { rows: aq.hours.filter((h) => h.dt > now - 3600).slice(0, 24).map((h) => ({ dt: h.dt, v: h.usAqi })), unit: '', bars: true, floor: 0, ceil: 100, colour: band.colour, label: 'Air quality index' } }
  out.nextrain = { wide: true, value: rain.now ? (rain.stop ? `Until about ${t(rain.stop)}` : 'Raining for hours') : rain.start ? `From about ${t(rain.start)}` : 'Dry for 12 hours', text: true, note: rain.total >= 0.1 ? `${rain.total.toFixed(1)} mm in the next 12 hours` : null, art: <RainTubes hours={rain.hours} label={(s, i) => (i ? hr(s) : 'Now')} />, meaning: rain.peak ? `Heaviest around ${t(rain.peak.dt)}, about ${rain.peak.precip.toFixed(1)} mm in the hour.` : 'No hour in the next twelve shows real rain.', chart: out.precip.chart }
  const gh = goldenNext(now, day, lat, lon)
  out.golden = { value: !gh ? 'None today' : gh.on ? 'It’s golden now' : span(gh.from - now), text: true, note: !gh ? null : gh.on ? `Until ${t(gh.to)}` : `${gh.evening ? 'Evening' : 'Morning'}, ${t(gh.from)}`, art: <Golden alt={sun.alt} />, meaning: gh ? 'The sun is low, so light is soft and warm. The best hour for photos and for being outside.' : 'The sun stays too high or too low here at this time of year.', stats: gh ? [['Starts', t(gh.from)], ['Ends', t(gh.to)], ['Clouds then', has(c.cloudAt(gh.from)) ? `${Math.round(c.cloudAt(gh.from))}%` : '—']] : null }
  const we = wear({ current: cur, hourly }, now, { isNight, deg: (v) => fmt.tempText(v, units) })
  out.wear = { value: we?.label ?? null, text: true, note: we?.add.length ? `+ ${we.add.join(', ')}` : null, art: we && <Hanger top={we.top} add={we.add} />, meaning: we?.text ?? no, chart: out.feels.chart }
  const go = goOut({ current: cur, hourly }, now, { aqi: q ?? null, isNight })
  const best = go && bestHour({ hourly }, now, day + 86400 + 6 * 3600, { aqi: q ?? null })
  out.goout = { wide: true, value: null, text: true, art: go ? <GoOut list={go.list} /> : null, aria: go?.list.map((s) => `${s.label} ${s.score} out of 10, ${s.why}`).join('. '), meaning: go ? `${go.text}${best && best.score > go.list[0].score ? ` For a walk, ${t(best.dt)} looks best.` : ''}` : no, source: 'Worked out from feels-like temperature, rain, wind, air quality, visibility and daylight.' }
  out.festival = { value: festival ? (festival.days === 0 ? 'Today' : festival.days === 1 ? 'Tomorrow' : `${festival.days} days`) : null, text: true, note: festival?.name, art: festival && <Festive id={festival.id} />, meaning: festival ? `${festival.name} is on ${fmt.dateLong(festival.date / 1000, 0)}.${festival.moon ? ' The date depends on the moon, so it can shift by a day.' : ''} Festival wallpapers appear in the Wallpapers tab when it’s close.` : 'No festival dates to show.', stats: c.festivals?.slice(1, 4).map((f) => [f.name, `${f.days} days`]) }
  return out
}
