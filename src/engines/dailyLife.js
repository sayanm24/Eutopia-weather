// Plain-language readings of the forecast: one useful sentence, notices, what to wear, how good it is to go out.
// Pure functions on real data. A missing value is never treated as zero: that part is simply left out.
import { GROUP } from './musicMood.js'

const has = (v) => typeof v === 'number' && Number.isFinite(v)
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const hoursAhead = (hourly, now, n) => (hourly || []).filter((h) => h.dt > now - 3600 && h.dt <= now + n * 3600)
const wetHour = (h) => (h.precip ?? 0) >= 0.2 && (h.pop == null || h.pop >= 40)

/** Rain in the next hours: { now, start, stop, peak, hours } with times in unix seconds; null fields when dry. */
export function rainAhead({ hourly, current }, now, n = 12) {
  const hours = hoursAhead(hourly, now, n)
  const raining = (current?.precip1h ?? 0) > 0.1 || GROUP[current?.env] === 'rain'
  const wet = hours.filter(wetHour)
  const start = raining ? now : wet[0]?.dt ?? null
  let stop = null
  if (start != null) stop = hours.find((h) => h.dt > start && !wetHour(h))?.dt ?? null
  const peak = wet.reduce((a, h) => (!a || h.precip > a.precip ? h : a), null)
  return { now: raining, start, stop, peak, hours, total: hours.reduce((s, h) => s + (h.precip ?? 0), 0) }
}

export const AQI = [[50, 'Good', 'The air is clean. Enjoy it.', '#4cbf73'], [100, 'Fair', 'Fine for most people.', '#d9b93b'], [150, 'Poor for some', 'Children, older people and anyone with asthma should take it easy outside.', '#ee9440'], [200, 'Unhealthy', 'Limit long exercise outside. A mask helps.', '#e2574c'], [300, 'Very unhealthy', 'Stay inside when you can and keep windows shut.', '#a65cc4'], [Infinity, 'Hazardous', 'Avoid going out. Keep windows shut and wear a good mask if you must.', '#8c3550']]
export const aqiBand = (v) => { const [, label, text, colour] = AQI.find(([max]) => v <= max); return { label, text, colour } }

/** Things worth warning about, from the forecast itself (these are not official warnings). Most serious first. */
export function notices({ current, hourly }, now, { aqi = null } = {}) {
  const next = hoursAhead(hourly, now, 12)
  const max = (k) => { const v = next.map((h) => h[k]).filter(has); return v.length ? Math.max(...v) : null }
  const at = (k) => next.reduce((a, h) => (has(h[k]) && (!a || h[k] > a[k]) ? h : a), null)?.dt
  const list = []
  const thunder = next.find((h) => GROUP[h.env] === 'storm' || [95, 96, 99].includes(h.cond?.code))
  if (thunder) list.push({ id: 'storm', level: 3, at: thunder.dt, title: 'Thunderstorm likely', text: 'Stay indoors while there is lightning. Keep away from trees and open ground.' })
  const heavy = next.find((h) => (h.precip ?? 0) >= 7.5)
  if (heavy) list.push({ id: 'rain', level: 3, at: heavy.dt, title: 'Heavy rain likely', text: 'Roads may flood. Leave early or wait it out.' })
  const heat = max('feelsLike')
  if (has(heat) && heat >= 41) list.push({ id: 'heat', level: heat >= 47 ? 3 : 2, at: at('feelsLike'), title: 'Very hot', heat, text: 'Drink water often and avoid the sun from noon to 4.' })
  const gust = max('windGust')
  if (has(gust) && gust >= 17) list.push({ id: 'gust', level: gust >= 25 ? 3 : 2, at: at('windGust'), title: 'Strong gusts', text: 'Tie down loose things on the balcony and take care on two-wheelers.' })
  if (has(aqi) && aqi > 200) list.push({ id: 'air', level: 2, title: 'Very bad air', text: aqiBand(aqi).text })
  const fog = next.find((h) => has(h.visibility) && h.visibility < 300)
  if (fog || (has(current?.visibility) && current.visibility < 300)) list.push({ id: 'fog', level: 2, at: fog?.dt, title: 'Dense fog', text: 'Drive slowly with low beam. Trains and flights may run late.' })
  const cold = next.map((h) => h.feelsLike).filter(has)
  if (cold.length && Math.min(...cold) <= -5) list.push({ id: 'cold', level: 2, title: 'Freezing', text: 'Cover your hands, ears and face. Watch for ice.' })
  return list.sort((a, b) => b.level - a.level)
}

/** One sentence that changes what you'd do. t(unix) formats a time in the city. */
export function usefulLine(data, now, { aqi = null, t = String, sunset = null, isNight = false } = {}) {
  const { current, hourly } = data
  const r = rainAhead(data, now, 12)
  const feels = current.feelsLike ?? current.temp
  if (GROUP[current.env] === 'storm') return 'There’s lightning around. Better to stay in for now.'
  if (r.now && r.stop) return `Rain should ease around ${t(r.stop)}.`
  if (r.now) return 'It’s going to stay wet for a while. Take an umbrella.'
  if (r.start) { const h = (r.start - now) / 3600; return h <= 1.2 ? 'Rain is close. Take an umbrella if you’re heading out.' : `Rain likely around ${t(r.start)}. Carry an umbrella.` }
  if (has(aqi) && aqi > 150) return `The air is ${aqiBand(aqi).label.toLowerCase()} today. A mask helps outside.`
  const uvNext = Math.max(0, ...hoursAhead(hourly, now, 4).map((h) => h.uv).filter(has))
  if (has(feels) && feels >= 38) return 'It’s draining out there. Stay in the shade and keep water with you.'
  if (!isNight && uvNext >= 8) return 'The sun is strong for the next few hours. Wear sunscreen and a cap.'
  const later = hoursAhead(hourly, now, 10); const low = later.filter((h) => has(h.temp)).reduce((a, h) => (!a || h.temp < a.temp ? h : a), null)
  if (low && has(current.temp) && current.temp - low.temp >= 7 && low.temp <= 20) return `It gets much cooler by ${t(low.dt)}. Carry a layer.`
  if (has(feels) && feels <= 8) return 'It’s properly cold. Cover your ears.'
  if (sunset && sunset > now && sunset - now < 5400) return `Sunset is at ${t(sunset)}. Look west.`
  if (has(current.windSpeed) && current.windSpeed >= 10) return 'It’s breezy. Good for kites, less so for umbrellas.'
  if (isNight) return has(current.cloudPct) && current.cloudPct < 25 ? 'Clear skies tonight. Step out and look up.' : 'A quiet night. No rain in sight.'
  return 'No rain for the next 12 hours. Make plans.'
}

export function wear({ current, hourly }, now, { isNight = false, deg = (v) => `${Math.round(v)}°` } = {}) {
  const f = current.feelsLike ?? current.temp
  if (!has(f)) return null
  const r = rainAhead({ hourly, current }, now, 8)
  const uv = Math.max(0, ...hoursAhead(hourly, now, 5).map((h) => h.uv).filter(has))
  const [top, label] = f >= 30 ? ['light', 'Light cotton'] : f >= 24 ? ['tee', 'T-shirt'] : f >= 18 ? ['shirt', 'Full sleeves'] : f >= 12 ? ['jacket', 'Light jacket'] : f >= 5 ? ['sweater', 'Warm jacket and sweater'] : ['coat', 'Heavy coat, gloves and a cap']
  const add = []
  if (r.now || r.start) add.push('umbrella')
  if (!isNight && uv >= 6) add.push('sunglasses')
  if (!isNight && uv >= 8) add.push('sunscreen')
  if (f < 12) add.push('scarf')
  return { top, label, add, text: `${label}${add.length ? `, plus ${add.length > 1 ? `${add.slice(0, -1).join(', ')} and ${add[add.length - 1]}` : add[0].replace(/^umbrella$/, 'an umbrella').replace(/^scarf$/, 'a scarf')}` : ''}. It feels like ${deg(f)} outside.`, feels: f }
}

const SPORTS = {
  walk: { label: 'Walk', lo: 14, hi: 29, wind: 10, dark: 0.92 },
  cricket: { label: 'Cricket', lo: 17, hi: 32, wind: 8, dark: 0.15, wet: true },
  bike: { label: 'Bike', lo: 14, hi: 32, wind: 7, dark: 0.75, wet: true },
}
/** 0–10 for walking, cricket and riding, with the one thing that holds each back. */
export function goOut({ current, hourly }, now, { aqi = null, isNight = false } = {}) {
  const f = current.feelsLike ?? current.temp
  if (!has(f)) return null
  const r = rainAhead({ hourly, current }, now, 3)
  const out = Object.entries(SPORTS).map(([id, s]) => {
    const p = [['', 1]]
    p.push([f > s.hi ? 'too hot' : 'too cold', clamp(1 - Math.max(0, f - s.hi, s.lo - f) / 13, 0.05)])
    p.push(['rain', r.now ? 0.12 : r.start ? (s.wet ? 0.4 : 0.55) : 1])
    if (has(current.windSpeed)) p.push(['windy', clamp(1 - Math.max(0, current.windSpeed - s.wind) / 12, 0.1)])
    if (has(aqi)) p.push(['bad air', clamp(1 - Math.max(0, aqi - 80) / 210, 0.1)])
    if (has(current.visibility) && id === 'bike') p.push(['fog', clamp(current.visibility / 2000, 0.1)])
    if (isNight) p.push(['dark', s.dark])
    if (GROUP[current.env] === 'storm') p.push(['lightning', 0.02])
    const score = Math.round(10 * p.reduce((a, [, v]) => a * v, 1))
    const worst = p.reduce((a, b) => (b[1] < a[1] ? b : a))
    return { id, label: s.label, score, why: worst[1] < 0.85 ? worst[0] : 'looks good' }
  })
  const best = out.reduce((a, b) => (b.score > a.score ? b : a))
  return { list: out, best, text: best.score >= 7 ? `Good time to go out. ${best.label} scores ${best.score} out of 10.` : best.score >= 4 ? `Manageable, but ${best.why}.` : `Better to stay in: ${best.why}.` }
}
/** Best hour today for going out, by walking score. */
export function bestHour({ hourly }, now, end, opts = {}) {
  const list = hoursAhead(hourly, now, 18).filter((h) => h.dt > now && h.dt < end).map((h) => ({ dt: h.dt, score: goOut({ current: { ...h, precip1h: h.precip }, hourly }, h.dt, { ...opts, isNight: h.isDay === false })?.list[0].score ?? 0 }))
  return list.reduce((a, b) => (!a || b.score > a.score ? b : a), null)
}

export const MEANING = {
  feels: (c) => { const d = (c.feelsLike ?? c.temp) - c.temp; return Math.abs(d) < 1.5 ? 'It feels just like the thermometer says.' : d > 0 ? 'Moist air slows sweat from drying, so it feels hotter than it is.' : 'Wind carries your warmth away, so it feels colder than it is.' },
  humidity: (v) => (v >= 80 ? 'Very humid. Clothes dry slowly and sweat stays on the skin.' : v >= 60 ? 'A little sticky.' : v >= 35 ? 'Comfortable.' : 'Dry air. Drink water and use a moisturiser.'),
  dew: (v) => (v >= 24 ? 'Heavy, sticky air. Even the night won’t feel fresh.' : v >= 18 ? 'You can feel the moisture.' : v >= 10 ? 'Fresh and comfortable.' : 'Crisp, dry air.'),
  wind: (v) => (v < 1.5 ? 'Almost still.' : v < 5.5 ? 'A gentle breeze.' : v < 11 ? 'Branches move. Hold on to your umbrella.' : v < 17 ? 'Hard to walk against at times.' : 'Dangerous for riding.'),
  uv: (v) => (v < 3 ? 'No protection needed.' : v < 6 ? 'Sunscreen helps if you’re out for long.' : v < 8 ? 'Wear sunscreen and a cap. Find shade at noon.' : v < 11 ? 'Skin burns in about 20 minutes. Cover up.' : 'Skin burns within minutes. Avoid the midday sun.'),
  visibility: (m) => (m >= 10000 ? 'You can see far, all the way to the horizon.' : m >= 4000 ? 'A light haze in the distance.' : m >= 1000 ? 'Hazy. Far buildings fade out.' : 'Foggy. Drive with low beam.'),
  pressure: (d) => (d == null ? 'Around 1013 is average at sea level.' : d <= -2.5 ? 'Falling quickly. The weather may turn soon.' : d <= -1 ? 'Slowly falling. Clouds may build.' : d >= 2 ? 'Rising. The weather is settling.' : 'Steady. No big change coming.'),
  cloud: (v) => (v < 15 ? 'Open sky.' : v < 45 ? 'Clouds with plenty of blue.' : v < 80 ? 'Mostly covered.' : 'The sky is fully covered.'),
}
