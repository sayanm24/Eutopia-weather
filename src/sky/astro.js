// Sun and moon for any place and moment, from published low-precision formulas (Meeus / the Astronomical Almanac).
// Good to about 0.1° for the sun and 0.5° for the moon: far finer than anything the sky can show.
const RAD = Math.PI / 180
const DAY = 86400
const { sin, cos, tan, asin, atan2, acos } = Math

const days = (sec) => sec / DAY - 10957.5 // days since J2000.0
const OBLIQ = RAD * 23.4393

const rightAsc = (l, b) => atan2(sin(l) * cos(OBLIQ) - tan(b) * sin(OBLIQ), cos(l))
const declin = (l, b) => asin(sin(b) * cos(OBLIQ) + cos(b) * sin(OBLIQ) * sin(l))
const sidereal = (d, lonRad) => RAD * (280.46062 + 360.98564737 * d) + lonRad
const wrap = (a) => atan2(sin(a), cos(a))

function sunCoords(d) {
  const M = RAD * (357.5291 + 0.98560028 * d)
  const L = M + RAD * (1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M)) + RAD * 102.9372 + Math.PI
  return { ra: rightAsc(L, 0), dec: declin(L, 0), lon: L }
}

function moonCoords(d) {
  const L = RAD * (218.316 + 13.176396 * d)
  const M = RAD * (134.963 + 13.064993 * d)
  const F = RAD * (93.272 + 13.22935 * d)
  const D = RAD * (297.85 + 12.190749 * d)
  const Ms = RAD * (357.529 + 0.98560028 * d)
  // The four largest periodic terms after the ellipse (evection, variation, annual equation, reduction).
  const l = L + RAD * (6.289 * sin(M) + 1.274 * sin(2 * D - M) + 0.658 * sin(2 * D) + 0.214 * sin(2 * M) - 0.186 * sin(Ms) - 0.114 * sin(2 * F))
  const b = RAD * (5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F) + 0.173 * sin(2 * D - F))
  return { ra: rightAsc(l, b), dec: declin(l, b), lon: l, dist: 385001 - 20905 * cos(M) }
}

function horizontal(c, d, lat, lon) {
  const phi = lat * RAD
  const H = wrap(sidereal(d, lon * RAD) - c.ra)
  const alt = asin(sin(phi) * sin(c.dec) + cos(phi) * cos(c.dec) * cos(H))
  const az = atan2(sin(H), cos(H) * sin(phi) - tan(c.dec) * cos(phi)) + Math.PI // from north, clockwise
  return { alt: alt / RAD, az: ((az / RAD) + 360) % 360, hour: H / RAD / 15 } // hour angle: 0 = highest point
}
// Air bends light near the horizon, so the disc is seen about half a degree above its true place.
const refract = (alt) => (alt < -1 ? alt : alt + 1.02 / tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60)

/** Sun at `sec` (unix): { alt, az } in degrees, hour angle in hours, declination. */
export function sunAt(sec, lat, lon) {
  const d = days(sec)
  const c = sunCoords(d)
  const h = horizontal(c, d, lat, lon)
  return { ...h, alt: refract(h.alt), dec: c.dec / RAD }
}

/** Moon at `sec`: position plus phase (0 new · 0.25 first quarter · 0.5 full · 0.75 last quarter) and lit fraction. */
export function moonAt(sec, lat, lon) {
  const d = days(sec)
  const m = moonCoords(d)
  const s = sunCoords(d)
  const h = horizontal(m, d, lat, lon)
  const parallax = asin(6378 / m.dist) / RAD * cos(h.alt * RAD)
  const phase = (((m.lon - s.lon) / (2 * Math.PI)) % 1 + 1) % 1
  // How the lit side is turned: the bright limb points at the sun, so it tilts through the night.
  const sh = horizontal(s, d, lat, lon)
  const angle = atan2(sin((sh.az - h.az) * RAD) * cos(sh.alt * RAD),
    sin(sh.alt * RAD) * cos(h.alt * RAD) - cos(sh.alt * RAD) * sin(h.alt * RAD) * cos((sh.az - h.az) * RAD))
  return { ...h, alt: refract(h.alt - parallax), dec: m.dec / RAD, phase, lit: (1 - cos(phase * 2 * Math.PI)) / 2, limb: angle }
}

export const PHASES = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent']
export const phaseName = (p) => PHASES[Math.floor(((p + 0.0625) % 1) * 8)]

/**
 * Rise, set and highest point within one local day: { rise, set, noon, maxAlt, always: 'up' | 'down' | null }.
 * Times are unix seconds, or null when it doesn't happen that day (polar day/night; the moon skips a rise or a
 * set about once a month). `dayStart` is the city's local midnight.
 */
export function dayTimes(body, dayStart, lat, lon, length = DAY) {
  const f = body === 'moon' ? moonAt : sunAt
  const h0 = body === 'moon' ? 0.2 : -0.27 // upper edge on the horizon (refraction is already in alt)
  const step = 600
  let rise = null
  let set = null
  let noon = dayStart
  let maxAlt = -90
  let minAlt = 90
  let prev = f(dayStart, lat, lon).alt
  const cross = (a, b, up) => {
    for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if ((f(m, lat, lon).alt > h0) === up) b = m; else a = m }
    return (a + b) / 2
  }
  for (let t = dayStart + step; t <= dayStart + length; t += step) {
    const alt = f(t, lat, lon).alt
    if (prev <= h0 && alt > h0 && rise == null) rise = cross(t - step, t, true)
    if (prev > h0 && alt <= h0 && set == null) set = cross(t - step, t, false)
    if (alt > maxAlt) { maxAlt = alt; noon = t }
    minAlt = Math.min(minAlt, alt)
    prev = alt
  }
  return { rise, set, noon, maxAlt, always: rise == null && set == null ? (minAlt > h0 ? 'up' : maxAlt <= h0 ? 'down' : null) : null }
}

export const localMidnight = (sec, tzOffset) => Math.floor((sec + tzOffset) / DAY) * DAY - tzOffset

/** Name of the moment, from the sun's height and whether it is climbing. */
export function skyMoment(alt, rising) {
  if (alt < -12) return 'night'
  if (alt < -5) return rising ? 'blue-dawn' : 'blue-dusk'
  if (alt < -0.8) return rising ? 'dawn' : 'dusk'
  if (alt < 4) return rising ? 'sunrise' : 'sunset'
  if (alt < 11) return rising ? 'morning' : 'golden'
  return 'day'
}

// How many hours of hour angle the sun needs from its highest point to the horizon on this day.
export function halfArc(dec, lat) {
  const x = -tan(lat * RAD) * tan(dec * RAD)
  return x <= -1 ? 12 : x >= 1 ? 0 : acos(x) / RAD / 15
}
