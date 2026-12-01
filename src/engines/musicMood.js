// Weather → music profile.
//
// Instead of one fixed keyword per sky, the live conditions become musical targets:
//   energy (0–1), valence / happiness (0–1), tempo range and texture,
// built from the sky type, rain intensity, feels-like temperature, local time of day, weekday and season
// (with India's monsoon calendar). Mixes carry tags for the full-track library and per-language queries
// for YouTube. Tracks are then ranked against the targets (see services/musicApi.js) and the listener's
// own history (utils/musicTaste.js).

const BASE = { // energy, valence
  sunny: [0.72, 0.82], golden: [0.45, 0.72], 'partly-cloudy': [0.6, 0.7], cloudy: [0.5, 0.55],
  overcast: [0.36, 0.4], 'light-rain': [0.36, 0.48], 'heavy-rain': [0.3, 0.36], 'thunder-rain': [0.58, 0.3],
  'thunder-dry': [0.55, 0.34], fog: [0.26, 0.42], snow: [0.32, 0.6], idle: [0.5, 0.55],
}

export const GROUP = {
  sunny: 'sun', golden: 'sun', 'partly-cloudy': 'cloud', cloudy: 'cloud', overcast: 'cloud',
  'light-rain': 'rain', 'heavy-rain': 'rain', 'thunder-rain': 'storm', 'thunder-dry': 'storm',
  fog: 'fog', snow: 'snow', idle: 'cloud',
}

// Full-track mixes per sky. `tags` drive Jamendo's tag search; `q` is the free-text search for Audius.
const MIXES = {
  sunny: [
    { name: 'Sunshine Pop', tags: ['pop', 'happy'], q: 'feel good pop' },
    { name: 'Feel-good Funk', tags: ['funk', 'groove'], q: 'funk groove' },
    { name: 'Summer Acoustic', tags: ['acoustic', 'happy'], q: 'happy acoustic' },
  ],
  golden: [
    { name: 'Golden Hour', tags: ['chillout', 'indie'], q: 'golden hour chill' },
    { name: 'Sunset Soul', tags: ['soul', 'rnb'], q: 'sunset soul' },
    { name: 'Warm Acoustic', tags: ['acoustic', 'folk'], q: 'warm acoustic' },
  ],
  cloud: [
    { name: 'Light & Shade', tags: ['indie', 'folk'], q: 'indie folk' },
    { name: 'Easy Breeze', tags: ['pop', 'acoustic'], q: 'soft pop acoustic' },
    { name: 'Cloud Drift', tags: ['dreampop', 'chillout'], q: 'dream pop' },
  ],
  overcast: [
    { name: 'Grey Matter', tags: ['indie', 'melancholic'], q: 'melancholy indie' },
    { name: 'Muted Tones', tags: ['ambient', 'piano'], q: 'ambient piano' },
    { name: 'Low Sky', tags: ['dreampop', 'shoegaze'], q: 'shoegaze dream' },
  ],
  'light-rain': [
    { name: 'Lo-fi Drizzle', tags: ['lofi', 'chillhop'], q: 'lofi rain' },
    { name: 'Acoustic Rain', tags: ['acoustic', 'singersongwriter'], q: 'acoustic rainy day' },
    { name: 'Window Seat Jazz', tags: ['jazz', 'piano'], q: 'jazz piano rain' },
  ],
  'heavy-rain': [
    { name: 'Downpour Downtempo', tags: ['downtempo', 'triphop'], q: 'trip hop downtempo' },
    { name: 'Storm Shelter Lo-fi', tags: ['lofi', 'ambient'], q: 'lofi rain sleep' },
    { name: 'Deep Rain Ambient', tags: ['ambient', 'relaxation'], q: 'rain ambient' },
  ],
  storm: [
    { name: 'Storm Cinema', tags: ['soundtrack', 'epic'], q: 'cinematic epic' },
    { name: 'Dark Electronic', tags: ['electronic', 'darkambient'], q: 'dark electronic' },
    { name: 'Thunder Rock', tags: ['rock', 'alternative'], q: 'alternative rock' },
  ],
  fog: [
    { name: 'Into the Mist', tags: ['ambient', 'atmospheric'], q: 'atmospheric ambient' },
    { name: 'Neoclassical', tags: ['neoclassical', 'piano'], q: 'neoclassical piano' },
    { name: 'Hushed Folk', tags: ['folk', 'acoustic'], q: 'quiet folk' },
  ],
  snow: [
    { name: 'Snowfall Piano', tags: ['piano', 'classical'], q: 'snow piano' },
    { name: 'Fireside Acoustic', tags: ['acoustic', 'folk'], q: 'cozy acoustic' },
    { name: 'Winter Ambient', tags: ['ambient', 'chillout'], q: 'winter ambient' },
  ],
}
const NIGHT_MIX = { name: 'Night Drive', tags: ['synthwave', 'electronic'], q: 'night drive synthwave' }
const LATE_MIX = { name: 'Midnight Lo-fi', tags: ['lofi', 'chillout'], q: 'midnight lofi' }
const INDIAN_MIX = { name: 'Indian Instrumental', tags: ['world', 'indian'], q: 'indian instrumental sitar flute' }
const MONSOON_MIX = { name: 'Monsoon Ragas', tags: ['world', 'indian'], q: 'monsoon raga' }

export const LANGUAGES = [
  { id: 'hi', label: 'Hindi', yt: 'bollywood hindi' },
  { id: 'en', label: 'English', yt: 'english' },
  { id: 'bn', label: 'Bengali', yt: 'bengali' },
  { id: 'pa', label: 'Punjabi', yt: 'punjabi' },
  { id: 'ta', label: 'Tamil', yt: 'tamil' },
  { id: 'te', label: 'Telugu', yt: 'telugu' },
  { id: 'mr', label: 'Marathi', yt: 'marathi' },
  { id: 'ml', label: 'Malayalam', yt: 'malayalam' },
  { id: 'kn', label: 'Kannada', yt: 'kannada' },
  { id: 'gu', label: 'Gujarati', yt: 'gujarati' },
]

// The mood words people actually search for, per situation.
function ytMood({ env, daypart, season, hot }) {
  const g = GROUP[env]
  if (env === 'heavy-rain') return season === 'monsoon' ? 'monsoon barish songs' : 'rain songs'
  if (env === 'light-rain') return season === 'monsoon' ? 'barish romantic songs' : 'rainy day romantic songs'
  if (g === 'storm') return 'intense emotional songs'
  if (env === 'golden') return 'sunset romantic songs'
  if (env === 'fog') return 'soulful slow songs'
  if (env === 'snow' || season === 'winter') return daypart === 'night' || daypart === 'late' ? 'ghazal sufi songs' : 'winter romantic songs'
  if (env === 'overcast') return 'sad emotional songs'
  if (daypart === 'late' || daypart === 'night') return 'late night lofi songs'
  if (daypart === 'early' || daypart === 'morning') return 'morning feel good songs'
  if (env === 'sunny') return hot ? 'chill summer songs' : 'happy upbeat songs'
  return 'soft romantic songs'
}

const clamp = (v) => Math.max(0, Math.min(1, v))

function daypartOf(h) {
  if (h < 5) return 'late'
  if (h < 8) return 'early'
  if (h < 12) return 'morning'
  if (h < 17) return 'afternoon'
  if (h < 20) return 'evening'
  return 'night'
}
const DAYPART_LABEL = { late: 'Late night', early: 'Early morning', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' }

function seasonOf(month, lat, india) {
  if (india) return month >= 5 && month <= 8 ? 'monsoon' : month >= 9 && month <= 10 ? 'post-monsoon' : month === 11 || month <= 1 ? 'winter' : 'summer'
  const north = lat == null || lat >= 0
  const m = north ? month : (month + 6) % 12
  return m <= 1 || m === 11 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'
}
const SEASON_LABEL = { monsoon: 'Monsoon', 'post-monsoon': 'Post-monsoon', winter: 'Winter', summer: 'Summer', spring: 'Spring', autumn: 'Autumn' }

// Audius mood labels by energy/valence quadrant.
function moodsFor(energy, valence) {
  if (energy < 0.45 && valence >= 0.5) return ['Peaceful', 'Easygoing', 'Tender', 'Romantic']
  if (energy < 0.45) return ['Melancholy', 'Yearning', 'Sentimental', 'Brooding', 'Peaceful']
  if (valence >= 0.55) return ['Upbeat', 'Excited', 'Energizing', 'Empowering', 'Easygoing']
  if (energy >= 0.6) return ['Fiery', 'Stirring', 'Defiant', 'Brooding', 'Serious']
  return ['Cool', 'Sophisticated', 'Sensual', 'Easygoing']
}

function speedFor(e) {
  if (e < 0.3) return ['verylow', 'low']
  if (e < 0.48) return ['low', 'medium']
  if (e < 0.66) return ['medium']
  if (e < 0.82) return ['medium', 'high']
  return ['high', 'veryhigh']
}

const isIndia = (loc) => loc?.country === 'IN' || /india/i.test(loc?.country || '') ||
  (loc && loc.lat > 6 && loc.lat < 37 && loc.lon > 68 && loc.lon < 98)

/**
 * @param env       environment id (sunny, light-rain, …)
 * @param current   live conditions ({ feelsLike, temp, precip1h, windSpeed }) — omit for a forecast day
 * @param tzOffset  location's UTC offset in seconds (time of day / season are the location's, not the device's)
 * @param at        unix seconds to describe (now, or a forecast day)
 * @param location  { lat, lon, country }
 * @param languages selected song languages for YouTube
 * @param upcoming  optional { rainSoon: bool } from the hourly forecast
 */
export function buildMusicProfile({ env = 'idle', current = null, tzOffset = 0, at = Date.now() / 1000, location = null, languages = ['en'], upcoming = null } = {}) {
  const local = new Date((at + tzOffset) * 1000)
  const hour = local.getUTCHours()
  const daypart = daypartOf(hour)
  const weekend = [0, 6].includes(local.getUTCDay())
  const india = isIndia(location)
  const season = seasonOf(local.getUTCMonth(), location?.lat, india)
  const feels = current?.feelsLike ?? current?.temp ?? null
  const hot = feels != null && feels >= 33
  const cold = feels != null && feels <= 8
  const rain = current?.precip1h ?? 0

  let [energy, valence] = BASE[env] || BASE.idle
  energy += { late: -0.25, early: -0.1, morning: 0.05, afternoon: 0, evening: -0.05, night: -0.15 }[daypart]
  valence += { early: 0.08, morning: 0.06 }[daypart] || 0
  if (weekend) { energy += 0.05; valence += 0.04 }
  if (hot) energy -= 0.1
  if (cold) { energy -= 0.05; valence -= 0.03 }
  if (rain >= 7) energy -= 0.05
  if ((current?.windSpeed ?? 0) >= 12) energy += 0.05
  energy = clamp(energy); valence = clamp(valence)

  // Full-track mixes: the sky's three, with the night and Indian variants swapped in where they fit.
  const key = MIXES[env] ? env : GROUP[env] === 'storm' ? 'storm' : 'cloud'
  let mixes = [...MIXES[key]]
  if (daypart === 'late') mixes[2] = LATE_MIX
  else if (daypart === 'night' && GROUP[env] !== 'rain') mixes[2] = NIGHT_MIX
  if (india) mixes.push(season === 'monsoon' && GROUP[env] === 'rain' ? MONSOON_MIX : INDIAN_MIX)
  mixes = mixes.map((m) => ({ ...m, id: `lib:${m.name}`, kind: 'library' }))

  // Song mixes on YouTube, one per selected language.
  const mood = ytMood({ env, daypart, season, hot })
  const ytMixes = LANGUAGES.filter((l) => languages.includes(l.id)).map((l) => ({
    id: `yt:${l.id}`, kind: 'youtube', lang: l.id, name: `${l.label} · ${mood.replace(/ songs$/, '')}`,
    q: `${l.yt} ${mood}`,
  }))

  const reasons = [
    feels != null ? `Feels ${Math.round(feels)}°C` : null,
    rain > 0 ? `${rain >= 7 ? 'Heavy' : rain >= 2 ? 'Steady' : 'Light'} rain` : null,
    DAYPART_LABEL[daypart],
    SEASON_LABEL[season],
    weekend ? 'Weekend' : null,
    upcoming?.rainSoon && GROUP[env] !== 'rain' ? 'Rain on the way' : null,
  ].filter(Boolean)

  const bpm = Math.round(60 + energy * 80)
  return {
    env, daypart, season, india, energy, valence, reasons,
    speed: speedFor(energy), moods: moodsFor(energy, valence), bpm: [bpm - 18, bpm + 18],
    bucket: `${GROUP[env] || 'cloud'}:${daypart === 'late' ? 'night' : daypart === 'early' ? 'morning' : daypart}`,
    mixes, ytMixes,
  }
}

/** True if any of the next `hours` hourly slots expects rain (probability ≥ 60 %). */
export function rainSoon(hourly = [], nowSec = Date.now() / 1000, hours = 2) {
  return hourly.some((h) => h.dt > nowSec && h.dt <= nowSec + hours * 3600 && (h.pop ?? 0) >= 60)
}
