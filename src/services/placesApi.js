// Worldwide place search over OpenStreetMap, keyless and CORS-enabled, called straight from the browser.
//
//   Photon (photon.komoot.io)       — search-as-you-type over every OSM place: cities, towns, villages,
//                                      hamlets, neighbourhoods, PIN/postcodes, stations, landmarks, streets.
//   Nominatim (openstreetmap.org)    — only for queries in non-Latin scripts (हिन्दी, বাংলা, தமிழ், …), which
//                                      Photon does not index for most places. Throttled to 1 request/second
//                                      per its usage policy, and only after typing pauses.
//
// Both answer per user (from the user's own IP), so load is spread out rather than concentrated on our server.
import { ApiError, getJson } from './http.js'

const PHOTON = 'https://photon.komoot.io'
const NOMINATIM = 'https://nominatim.openstreetmap.org'

// Lower = shown first. Real settlements and areas beat landmarks, which beat streets and shops.
const PLACE_RANK = {
  city: 0, town: 0, village: 0, municipality: 0, hamlet: 0.5, suburb: 0.5, borough: 0.5, quarter: 1,
  neighbourhood: 1, isolated_dwelling: 1.5, locality: 1, island: 1, islet: 1.5, county: 1, district: 1,
  state: 1, province: 1, region: 1, country: 1, postcode: 0.5, city_block: 2, square: 2.5,
}
const KIND = {
  station: 'Station', halt: 'Station', stop: 'Station', aerodrome: 'Airport', airport: 'Airport',
  university: 'University', college: 'College', hospital: 'Hospital', peak: 'Peak', volcano: 'Volcano',
  beach: 'Beach', bay: 'Bay', lake: 'Lake', reservoir: 'Lake', river: 'River', glacier: 'Glacier',
  national_park: 'Park', park: 'Park', nature_reserve: 'Reserve', stadium: 'Stadium', temple: 'Temple',
  place_of_worship: 'Place of worship', attraction: 'Attraction', viewpoint: 'Viewpoint', museum: 'Museum',
  postcode: 'PIN / postcode', suburb: 'Area', neighbourhood: 'Area', quarter: 'Area', hamlet: 'Hamlet',
  village: 'Village', town: 'Town', city: 'City', county: 'District', district: 'District', state: 'State',
  island: 'Island', residential: 'Area', commercial: 'Area', industrial: 'Area', mountain_range: 'Mountains',
}

function rank(key, value) {
  if (key === 'place') return PLACE_RANK[value] ?? 1.5
  if (key === 'boundary') return 1.5
  if (key === 'landuse' || key === 'natural' || key === 'aeroway' || key === 'railway' || key === 'leisure') return 2
  if (key === 'highway') return 6
  return 4 // amenity, shop, office, building, tourism, …
}

const uniq = (list) => list.filter((v, i) => v && list.indexOf(v) === i)

// "Gobardanga" → admin "Habra - I, West Bengal"; keeps the line short but enough to tell same-named places apart.
function adminLine(name, p) {
  const local = uniq([p.district, p.city, p.county].filter((v) => v && v !== name)).slice(0, 2)
  return uniq([...local, p.state !== name ? p.state : null]).join(', ') || null
}

function fromPhoton(f, i) {
  const p = f.properties || {}
  const [lon, lat] = f.geometry?.coordinates || []
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const name = p.name || p.postcode || p.city || p.state
  if (!name) return null
  return {
    name,
    admin: adminLine(name, p),
    country: (p.countrycode || '').toUpperCase() || null,
    countryName: p.country || null,
    lat: +lat.toFixed(5), lon: +lon.toFixed(5),
    kind: p.osm_key === 'building' || p.osm_key === 'highway' ? null : KIND[p.osm_value] || null,
    score: i * 0.6 + rank(p.osm_key, p.osm_value),
    weak: rank(p.osm_key, p.osm_value) >= 2,
  }
}

function fromNominatim(r, i) {
  const a = r.address || {}
  const name = r.name || a.village || a.town || a.city || r.display_name?.split(',')[0]
  if (!name) return null
  const local = a.city || a.town || a.village || a.suburb || a.county || a.state_district
  return {
    name,
    admin: uniq([local !== name ? local : null, a.state_district !== local ? a.state_district : null, a.state])
      .slice(0, 3).join(', ') || null,
    country: (a.country_code || '').toUpperCase() || null,
    countryName: a.country || null,
    lat: +(+r.lat).toFixed(5), lon: +(+r.lon).toFixed(5),
    kind: r.category === 'building' || r.category === 'highway' ? null : KIND[r.type] || null,
    score: i * 0.6 + rank(r.category, r.type),
  }
}

// Same name within ~2 km (a town, its station and its boundary) collapses into the best-ranked entry.
function dedupe(list) {
  const out = []
  for (const r of list) {
    // Same name nearby, or the same name in the same district (a city and its boundary's centre).
    const near = out.find((o) => o.name.toLowerCase() === r.name.toLowerCase() && (
      (Math.abs(o.lat - r.lat) < 0.02 && Math.abs(o.lon - r.lon) < 0.02) ||
      (o.admin === r.admin && Math.abs(o.lat - r.lat) < 0.2 && Math.abs(o.lon - r.lon) < 0.2)))
    if (!near) out.push(r)
  }
  return out
}

const fold = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// Fuzzy matching rescues typos ("kolkatta" → Kolkata) but also drags in unrelated shops and roads.
// Settlements always stay; anything else must at least start like the query.
function relevant(r, query) {
  if (!r.weak) return true
  const head = fold(query).split(/[s,]+/)[0].slice(0, 3)
  return !head || fold(r.name).includes(head)
}

const finish = (list, limit, query = '') =>
  dedupe(list.filter((r) => r && relevant(r, query)).sort((a, b) => a.score - b.score))
    .slice(0, limit).map(({ score, weak, ...r }) => r)

// Anything that is not Latin script (Devanagari, Bengali, Tamil, Arabic, CJK, Cyrillic, …).
export const isNonLatin = (q) => /[^\u0000-ɏḀ-ỿ\s\d.,'’\-()/&]/.test(q)

/**
 * Search every OSM place. `near` ({lat, lon}) biases results towards that point (the user's current
 * location), so "Andheri" means the Mumbai one for someone in Mumbai. Defaults to India's centre.
 */
export async function searchPlaces(query, { signal, near, limit = 8 } = {}) {
  const bias = near && Number.isFinite(+near.lat) && Number.isFinite(+near.lon) ? { lat: +near.lat, lon: +near.lon } : { lat: 22.5, lon: 79 }
  const lang = ['en', 'de', 'fr'].includes((navigator.language || 'en').slice(0, 2)) ? navigator.language.slice(0, 2) : 'en'
  const url = `${PHOTON}/api/?q=${encodeURIComponent(query)}&limit=20&lang=${lang}` +
    `&lat=${bias.lat.toFixed(2)}&lon=${bias.lon.toFixed(2)}&location_bias_scale=0.3`
  const d = await getJson(url, { signal, timeout: 8000 })
  const list = (d.features || []).map(fromPhoton)
  // A bare number is a PIN / postcode: the same digits exist in many countries, so the user's own
  // country (India by default) comes first.
  if (/^\d{3,6}$/.test(query.trim())) {
    const home = (near?.country || 'IN').toUpperCase()
    const local = list.filter((r) => r && r.country === home)
    if (local.length) return finish(local, limit)
  }
  return finish(list, limit, query)
}

let lastNominatim = 0
/** Nominatim free-text search, used for native-script names. Spaced at least 1.1 s apart. */
export async function searchPlacesNative(query, { signal, limit = 8 } = {}) {
  const wait = lastNominatim + 1100 - Date.now()
  if (wait > 0) {
    await new Promise((resolve, reject) => {
      const t = setTimeout(resolve, wait)
      signal?.addEventListener('abort', () => { clearTimeout(t); reject(new ApiError('aborted', 'Request cancelled')) }, { once: true })
    })
  }
  if (signal?.aborted) throw new ApiError('aborted', 'Request cancelled')
  lastNominatim = Date.now()
  const lang = (navigator.language || 'en').slice(0, 2)
  const url = `${NOMINATIM}/search?q=${encodeURIComponent(query)}&format=jsonv2&addressdetails=1&limit=10` +
    `&accept-language=${lang},en`
  const list = await getJson(url, { signal, timeout: 10000 })
  return finish((Array.isArray(list) ? list : []).map(fromNominatim), limit)
}

const reverseCache = new Map()
/** Name of the nearest settlement or area to a point (GPS fix, map tap). Null if nothing is close. */
export async function reversePlace(lat, lon, { signal } = {}) {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`
  if (reverseCache.has(key)) return reverseCache.get(key)
  const url = `${PHOTON}/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&radius=15&limit=1` +
    '&layer=city&layer=district&layer=locality'
  const d = await getJson(url, { signal, timeout: 6000 })
  const f = d.features?.[0]
  const place = f ? fromPhoton(f, 0) : null
  const result = place ? { name: place.name, admin: place.admin, country: place.country, countryName: place.countryName } : null
  if (reverseCache.size > 50) reverseCache.delete(reverseCache.keys().next().value)
  reverseCache.set(key, result)
  return result
}
