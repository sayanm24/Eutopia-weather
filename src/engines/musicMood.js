// Weather → music profile.
//
// The live conditions become musical *targets* rather than keywords:
//   energy 0–1 · valence (happiness) 0–1 · tempo range (BPM) · acoustic 0 (electronic) … 1 (acoustic)
// built from the sky, how hard it is raining, feels-like temperature, local time of day (with golden hour
// from the real sunset time), weekday, season (India's monsoon / winter calendar), festival weeks, and
// what the hourly forecast says is about to happen. The targets pick the mood words for per-language
// Spotify and YouTube searches and describe the moment; results are then ranked by relevance, the
// listener's on-device history (utils/musicTaste.js) and variety rules (services/musicApi.js).

const BASE = { // energy, valence, acoustic
  sunny: [0.62, 0.74, 0.5], golden: [0.45, 0.68, 0.65], 'partly-cloudy': [0.56, 0.66, 0.55], cloudy: [0.48, 0.55, 0.55],
  overcast: [0.38, 0.4, 0.6], 'light-rain': [0.36, 0.42, 0.7], 'heavy-rain': [0.32, 0.34, 0.5], 'thunder-rain': [0.6, 0.3, 0.3],
  'thunder-dry': [0.56, 0.34, 0.35], fog: [0.26, 0.42, 0.7], snow: [0.32, 0.6, 0.75], idle: [0.5, 0.55, 0.5],
}

export const GROUP = {
  sunny: 'sun', golden: 'sun', 'partly-cloudy': 'cloud', cloudy: 'cloud', overcast: 'cloud',
  'light-rain': 'rain', 'heavy-rain': 'rain', 'thunder-rain': 'storm', 'thunder-dry': 'storm',
  fog: 'fog', snow: 'snow', idle: 'cloud',
}

// Mood mixes per sky, searched on Spotify: `q` is a title search, `tags[0]` a Spotify genre fallback.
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
  drizzle: [
    { name: 'Soft Rain Songs', tags: ['acoustic', 'pop'], q: 'soft rain songs' },
    { name: 'Acoustic Rain', tags: ['acoustic', 'singersongwriter'], q: 'acoustic rainy day' },
    { name: 'Window Seat Jazz', tags: ['jazz', 'piano'], q: 'jazz piano rain' },
  ],
  steady: [
    { name: 'Acoustic Rain', tags: ['acoustic', 'singersongwriter'], q: 'acoustic rainy day' },
    { name: 'Soft Rain Songs', tags: ['acoustic', 'pop'], q: 'soft rain songs' },
    { name: 'Downpour Downtempo', tags: ['downtempo', 'triphop'], q: 'trip hop downtempo' },
  ],
  downpour: [
    { name: 'Downpour Downtempo', tags: ['downtempo', 'triphop'], q: 'trip hop downtempo' },
    { name: 'Deep Rain Cinema', tags: ['soundtrack', 'ambient'], q: 'cinematic rain' },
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
// Dry skies after dark and in the early hours: the time of day leads, the sky flavours it.
const TIME_MIXES = {
  evening: [
    { name: 'Evening Chill', tags: ['chillout', 'indie'], q: 'evening chill' },
    { name: 'Sunset Soul', tags: ['soul', 'rnb'], q: 'sunset soul' },
    { name: 'Unwind Acoustic', tags: ['acoustic', 'singersongwriter'], q: 'acoustic evening' },
  ],
  night: [
    { name: 'Night Drive', tags: ['synthwave', 'electronic'], q: 'night drive' },
    { name: 'Late Night Jazz', tags: ['jazz', 'piano'], q: 'late night jazz' },
    { name: 'Slow Love', tags: ['rnb', 'soul'], q: 'slow romantic' },
  ],
  late: [
    { name: 'Midnight Slow Songs', tags: ['pop', 'rnb'], q: 'midnight slow songs' },
    { name: 'Sleepy Piano', tags: ['piano', 'ambient'], q: 'sleep piano' },
    { name: 'After Hours', tags: ['downtempo', 'chillout'], q: 'after hours chill' },
  ],
  morning: [
    { name: 'Morning Coffee', tags: ['acoustic', 'folk'], q: 'morning coffee acoustic' },
    { name: 'Rise & Shine', tags: ['pop', 'happy'], q: 'good morning' },
    { name: 'Fresh Start Indie', tags: ['indie', 'pop'], q: 'feel good indie' },
  ],
}
const STARRY_MIX = { name: 'Starry Sky', tags: ['ambient', 'dreampop'], q: 'stars dream pop' }
const NIGHT_MIX ={ name: 'Night Drive', tags: ['synthwave', 'electronic'], q: 'night drive synthwave' }
const LATE_MIX = { name: 'Midnight Slow Songs', tags: ['pop', 'rnb'], q: 'midnight slow songs' }
const WARM_MIX = { name: 'Warm Acoustic Morning', tags: ['acoustic', 'folk'], q: 'warm acoustic morning' }
const HEAT_MIX = { name: 'Heatwave Chill', tags: ['chillout', 'lounge'], q: 'summer chill lounge' }
const PRE_RAIN_MIX = { name: 'Before the Rain', tags: ['chillout', 'acoustic'], q: 'rain coming chill' }
const INDIAN_MIX = { name: 'Indian Instrumental', tags: ['world', 'indian'], q: 'indian instrumental sitar flute' }
const MONSOON_MIX = { name: 'Monsoon Ragas', tags: ['world', 'indian'], q: 'monsoon raga' }
const GHAZAL_MIX = { name: 'Ghazal & Sufi', tags: ['world', 'indian'], q: 'sufi ghazal instrumental' }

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
const INDIC = new Set(['hi', 'bn', 'pa', 'ta', 'te', 'mr', 'ml', 'kn', 'gu'])
// Ghazal / Sufi is a Hindustani-Urdu-Punjabi tradition; elsewhere the closest search is a soulful melody.
const GHAZAL_LANGS = new Set(['hi', 'pa', 'bn', 'mr', 'gu'])

// ── Festival weeks (India + global) ──
// Lunar festivals move every year: these are the published dates; extend the table each year.
// `days` is the window around the date, in days. `q` is the YouTube mood; `byLang` overrides it.
const FESTIVALS = [
  { id: 'holi', name: 'Holi', india: true, dates: ['2025-03-14', '2026-03-04', '2027-03-22'], days: [-3, 1], q: 'holi songs' },
  { id: 'eid', name: 'Eid', india: true, dates: ['2025-03-31', '2026-03-20', '2027-03-10'], days: [-2, 2], q: 'eid mubarak songs', byLang: { en: 'eid nasheed' } },
  { id: 'ganesh', name: 'Ganesh Chaturthi', india: true, dates: ['2025-08-27', '2026-09-14', '2027-09-04'], days: [-1, 9], q: 'ganpati songs' },
  { id: 'navratri', name: 'Navratri', india: true, dates: ['2025-09-22', '2026-10-11', '2027-09-30'], days: [0, 8], q: 'navratri garba songs' },
  // Durga Puja: Shashthi to Vijaya Dashami (dates below are Dashami).
  { id: 'durga', name: 'Durga Puja', india: true, dates: ['2025-10-02', '2026-10-20', '2027-10-09'], days: [-4, 0], q: 'durga puja songs', prefer: ['bn'] },
  { id: 'diwali', name: 'Diwali', india: true, dates: ['2025-10-20', '2026-11-08', '2027-10-29'], days: [-3, 2], q: 'diwali songs' },
  { id: 'lohri', name: 'Lohri & Sankranti', india: true, md: '01-13', days: [-1, 2], q: 'lohri songs',
    byLang: { ta: 'pongal songs', te: 'sankranti songs', kn: 'sankranti songs', ml: 'pongal songs', gu: 'uttarayan songs', mr: 'sankranti songs', bn: 'poush sankranti songs' } },
  { id: 'christmas', name: 'Christmas', india: false, md: '12-25', days: [-4, 1], q: 'christmas songs' },
  { id: 'newyear', name: 'New Year', india: false, md: '12-31', days: [-1, 1], q: 'new year party songs' },
]

function festivalsOn(local, india, languages) {
  const y = local.getUTCFullYear()
  const today = Date.UTC(y, local.getUTCMonth(), local.getUTCDate())
  const active = FESTIVALS.filter((f) => {
    if (f.india && !india && !languages.some((l) => INDIC.has(l))) return false
    const dates = f.md ? [`${y - 1}-${f.md}`, `${y}-${f.md}`] : f.dates
    return dates.some((d) => {
      const diff = Math.round((today - Date.parse(`${d}T00:00:00Z`)) / 86400e3)
      return diff >= f.days[0] && diff <= f.days[1]
    })
  })
  // Navratri and Durga Puja overlap: a Bengali listener gets Durga Puja first.
  return active.sort((a, b) => (b.prefer?.some((l) => languages.includes(l)) ? 1 : 0) - (a.prefer?.some((l) => languages.includes(l)) ? 1 : 0))
}

// ── Time, season, rain ──
const clamp = (v) => Math.max(0, Math.min(1, v))
const lerp = (a, b, t) => a + (b - a) * t

function daypartOf(hour, at, sun) {
  // Golden hour from the real sunset: 75 min before to 15 min after.
  if (sun?.sunset && at >= sun.sunset - 75 * 60 && at <= sun.sunset + 15 * 60) return 'golden'
  if (hour < 5) return 'late'
  if (hour < 8) return 'early'
  if (hour < 12) return 'morning'
  if (hour < 17) return 'afternoon'
  if (hour < 20) return 'evening'
  if (hour < 23) return 'night'
  return 'late'
}
const DAYPART = { // energy Δ, valence Δ, label
  late: [-0.2, -0.05, 'Late night'], early: [-0.08, 0.06, 'Early morning'], morning: [0.08, 0.08, 'Morning'],
  afternoon: [0, 0, 'Afternoon'], golden: [-0.08, 0.05, 'Golden hour'], evening: [-0.04, 0, 'Evening'], night: [-0.08, -0.03, 'Night'],
}
const EVENINGISH = new Set(['golden', 'evening', 'night', 'late'])

// Ghazal / Sufi evenings: an Indian winter evening that actually *feels* wintry (cool, misty or grey),
// not every December evening. Golden hour and after-midnight keep their own moods.
const ghazalTime = ({ season, india, daypart, env, cool }) =>
  india && (season === 'winter' || env === 'snow') && (daypart === 'evening' || daypart === 'night') &&
  (cool || env === 'fog' || env === 'overcast' || env === 'snow')

function seasonOf(month, lat, india) {
  if (india) return month >= 5 && month <= 8 ? 'monsoon' : month >= 9 && month <= 10 ? 'post-monsoon' : month === 11 || month <= 1 ? 'winter' : 'summer'
  const north = lat == null || lat >= 0
  const m = north ? month : (month + 6) % 12
  return m <= 1 || m === 11 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'
}
const SEASON_LABEL = { monsoon: 'Monsoon', 'post-monsoon': 'Post-monsoon', winter: 'Winter', summer: 'Summer', spring: 'Spring', autumn: 'Autumn' }

/** drizzle < 1 mm/h · steady 1–4 · downpour ≥ 4 · storm = thunder. */
function rainLevel(env, mm) {
  const g = GROUP[env]
  if (g === 'storm' && env !== 'thunder-dry') return 'storm'
  if (g !== 'rain' && !(mm > 0.1)) return null
  if (mm >= 4 || (env === 'heavy-rain' && !(mm > 0))) return 'downpour'
  if (mm >= 1) return 'steady'
  return 'drizzle'
}
const RAIN_LABEL = { drizzle: 'Drizzle', steady: 'Steady rain', downpour: 'Downpour', storm: 'Thunderstorm' }

/** First rainy hour in the next 3 h (≥ 60 % chance or ≥ 0.5 mm), or null. */
export function upcomingRain(hourly = [], nowSec = Date.now() / 1000) {
  const h = hourly.find((s) => s.dt > nowSec && s.dt <= nowSec + 3 * 3600 && ((s.pop ?? 0) >= 60 || (s.precip ?? 0) >= 0.5))
  if (!h) return null
  const code = h.cond?.provider === 'wmo' ? h.cond.code : null
  return {
    inHours: Math.max(1, Math.round((h.dt - nowSec) / 3600)),
    level: code >= 95 ? 'storm' : (h.precip ?? 0) >= 4 ? 'downpour' : (h.precip ?? 0) >= 1 ? 'steady' : 'drizzle',
  }
}
const RAIN_TARGET = { drizzle: BASE['light-rain'], steady: BASE['light-rain'], downpour: BASE['heavy-rain'], storm: BASE['thunder-rain'] }

// The mood words people actually search for on YouTube, per situation.
function ytMood({ env, rain, daypart, season, hot, cold, cool, india, soon }) {
  if (rain === 'drizzle') return season === 'monsoon' ? 'barish romantic songs' : 'rainy day soft songs'
  if (rain === 'steady') return season === 'monsoon' ? 'barish romantic songs' : 'rainy day romantic songs'
  if (rain === 'downpour') return season === 'monsoon' ? 'monsoon barish songs' : 'rain songs'
  if (rain === 'storm') return season === 'monsoon' ? 'intense barish songs' : 'intense emotional songs'
  if (soon) return season === 'monsoon' ? 'barish songs' : 'rainy day songs'
  if (env === 'thunder-dry') return 'intense emotional songs'
  if (ghazalTime({ season, india, daypart, env, cool })) return 'ghazal sufi songs'
  if (daypart === 'golden') return 'sunset romantic songs'
  if (cold && (daypart === 'early' || daypart === 'morning')) return 'acoustic morning songs'
  if (env === 'fog') return 'soulful slow songs'
  // Singular "song": "late night ... songs" finds only hour-long jukeboxes, which the length filter drops (bug #21).
  // No lo-fi at all: the listener wants the original songs (bug #25).
  if (daypart === 'late' || daypart === 'night') return 'slow romantic song'
  if (env === 'snow' || (season === 'winter' && cool)) return 'winter romantic songs'
  if (env === 'overcast') return 'sad emotional songs'
  if (daypart === 'evening') return 'evening chill songs'
  if (daypart === 'early' || daypart === 'morning') return 'morning feel good songs'
  if (hot) return 'chill summer songs'
  if (env === 'sunny') return 'happy upbeat songs'
  return 'soft romantic songs'
}
const ytQuery = (lang, mood) => `${lang.yt} ${mood === 'ghazal sufi songs' && !GHAZAL_LANGS.has(lang.id) ? 'soulful melody songs' : mood}`

// ── Spotify searches ──
// Spotify's track search matches song/artist/album names and supports a `genre:` filter, so each mix is a
// short title keyword (in the song's language where it differs, e.g. rain = baarish / brishti / mazhai)
// narrowed by the language's Spotify genre, with looser fallbacks if that comes back thin.
const SP_LANG = {
  hi: { genre: 'filmi', rain: 'baarish' }, en: { genre: null, rain: 'rain' }, bn: { genre: 'bengali', rain: 'brishti' },
  pa: { genre: 'punjabi', rain: 'barsaat' }, ta: { genre: 'kollywood', rain: 'mazhai' }, te: { genre: 'tollywood', rain: 'vaana' },
  mr: { genre: 'marathi', rain: 'paus' }, ml: { genre: 'malayalam', rain: 'mazha' }, kn: { genre: 'sandalwood', rain: 'male' },
  gu: { genre: 'gujarati', rain: 'varsad' },
}
const FEST_WORD = { holi: 'holi', eid: 'eid', ganesh: 'ganpati', navratri: 'garba', durga: 'durga', diwali: 'diwali', lohri: 'lohri', christmas: 'christmas', newyear: 'party' }

function spKeyword(mood, langId) {
  if (/barish|rain/.test(mood)) return SP_LANG[langId].rain
  if (/ghazal/.test(mood)) return GHAZAL_LANGS.has(langId) ? 'ghazal' : langId === 'en' ? 'acoustic' : 'melody'
  if (/lofi/.test(mood)) return 'lofi'
  if (/evening|chill/.test(mood)) return langId === 'en' ? 'chill' : 'sukoon'
  if (/sunset/.test(mood)) return 'sunset'
  if (/sad|intense/.test(mood)) return 'sad'
  if (/morning|acoustic/.test(mood)) return 'morning'
  if (/happy|upbeat|summer/.test(mood)) return 'happy'
  return 'love'
}
// English has no language genre, and a bare "love" / "lofi" search from India returns Hindi film songs and
// devotional lo-fi (bug #30): English searches use Western genres instead (and the US catalogue order, musicApi).
const SP_EN = {
  lofi: ['genre:"lo-fi beats"', 'lofi genre:"chillhop"', 'genre:"lo-fi"', 'lofi chill beats'],
  love: ['love genre:"pop"', 'romantic genre:"pop"', 'love genre:"singer-songwriter"', 'love song'],
}
// The language's own word for its songs, so a keyword fallback stays in that language ("bangla lofi").
const LANG_WORD = { hi: 'hindi', bn: 'bangla', pa: 'punjabi', ta: 'tamil', te: 'telugu', mr: 'marathi', ml: 'malayalam', kn: 'kannada', gu: 'gujarati' }
function spQueries(word, lang) {
  const g = SP_LANG[lang.id].genre
  if (!g) return SP_EN[word] || [`${word} genre:"pop"`, `${word} genre:"singer-songwriter"`, `${word} pop`]
  // Language genre first; then the language's own songs of any mood before a loose keyword search, which
  // can drift into Hindi (bug #30).
  return [`${word} genre:"${g}"`, `${LANG_WORD[lang.id] || lang.label.toLowerCase()} ${word}`, `genre:"${g}"`]
}

// A title + one line for the situation, most specific first. null → the caller keeps the sky's own copy.
function describe({ env, rain, soon, daypart, season, india, festival, feels, hot, veryHot, cold, cool, weekend }) {
  const f = feels != null ? `${Math.round(feels)}°` : ''
  const monsoon = season === 'monsoon'
  const evening = EVENINGISH.has(daypart)
  if (festival) return { title: `${festival.name} week`, blurb: `Festive songs for ${festival.name}, tuned to the sky outside.` }
  if (rain === 'storm') return { title: 'Thunder & drama', blurb: 'A storm overhead: deep, cinematic, dramatic music to match it.' }
  if (rain === 'downpour') return { title: monsoon ? 'Monsoon downpour' : 'Deep in the downpour', blurb: `Heavy rain${monsoon ? ' and barish classics' : ''}: deeper, slower music that lets the rain fill the room.` }
  if (rain === 'steady') return { title: evening ? 'Rain on the window' : 'Steady rain', blurb: `${monsoon ? 'Barish songs' : 'Romantic, acoustic songs'} for rain that isn't going anywhere.` }
  if (rain === 'drizzle') return { title: 'Drizzle & soft songs', blurb: 'Light rain calls for soft, gentle songs and mashups.' }
  if (soon) return { title: soon.level === 'storm' ? 'Storm on the way' : 'Rain on the way', blurb: `${soon.level === 'storm' ? 'A storm' : 'Rain'} is due in about ${soon.inHours} h, so the music is already turning toward it.` }
  if (veryHot && !evening) return { title: 'Too hot to hurry', blurb: `Feels like ${f}: slower, lighter songs for the heat.` }
  if (cold && (daypart === 'early' || daypart === 'morning')) return { title: 'Warm hands, warm strings', blurb: `A ${f} morning: warm acoustic music to ease into the day.` }
  if (ghazalTime({ season, india, daypart, env, cool })) return { title: 'Ghazal weather', blurb: `A ${f} winter ${daypart === 'night' ? 'night' : 'evening'}: ghazals, Sufi and soulful slow songs.` }
  if (daypart === 'golden') return { title: 'Golden hour', blurb: 'The sun is going down: warm, romantic songs for the last light.' }
  if (daypart === 'late') return { title: 'After midnight', blurb: 'Quiet hours: slow, soft songs.' }
  if (env === 'fog') return { title: 'Lost in the mist', blurb: 'Soft, atmospheric music for a muffled world.' }
  const sky = GROUP[env]
  if (daypart === 'evening') {
    if (sky === 'sun') return { title: 'Clear evening', blurb: `A clear ${f} evening: easy, warm songs as the day lets go.` }
    if (env === 'overcast') return { title: 'Grey evening', blurb: 'A heavy, grey sky: slow, emotional songs.' }
    return { title: 'Cloudy evening', blurb: `Clouds drifting over a ${f} evening: soft, dreamy songs.` }
  }
  if (daypart === 'night') {
    if (hot) return { title: 'Warm night', blurb: `A warm ${f} night: mellow, easy songs.` }
    if (sky === 'sun') return { title: 'Starry night', blurb: `Clear skies tonight, feels ${f}: calm late-night songs.` }
    return { title: 'Night mode', blurb: 'Clouds overhead and the day winding down: mellow, late-evening songs.' }
  }
  if (GROUP[env] === 'sun' && weekend && (daypart === 'morning' || daypart === 'early')) return { title: 'Weekend sunshine', blurb: 'A bright weekend morning: upbeat, happy songs at 100–120 BPM.' }
  if (GROUP[env] === 'sun' && hot) return { title: 'Sunny & warm', blurb: `Feels like ${f}: bright but easy-going songs, nothing too fast.` }
  if (daypart === 'early' || daypart === 'morning') return { title: 'Morning lift', blurb: 'Feel-good songs to start the day.' }
  return null
}

/** Plain-words version of the targets, e.g. "Calm · 70–90 BPM · Acoustic". */
export function describeTargets({ energy, acoustic, bpm }) {
  const e = energy < 0.3 ? 'Calm' : energy < 0.5 ? 'Mellow' : energy < 0.7 ? 'Lively' : 'Energetic'
  const a = acoustic >= 0.62 ? 'Acoustic' : acoustic <= 0.38 ? 'Electronic' : 'Mixed sound'
  return `${e} · ${bpm[0]}–${bpm[1]} BPM · ${a}`
}

const isIndia = (loc) => loc?.country === 'IN' || /india/i.test(loc?.country || '') ||
  (loc && loc.lat > 6 && loc.lat < 37 && loc.lon > 68 && loc.lon < 98)

/**
 * @param env       environment id (sunny, light-rain, …)
 * @param current   live conditions ({ feelsLike, temp, precip1h, windSpeed, sunrise, sunset }) — omit for a forecast day
 * @param sun       { sunrise, sunset } unix seconds (defaults to current's)
 * @param tzOffset  location's UTC offset in seconds (time of day / season are the location's, not the device's)
 * @param at        unix seconds to describe (now, or a forecast day)
 * @param location  { lat, lon, country }
 * @param languages listener's song languages (YouTube queries, library ranking, festivals)
 * @param hourly    hourly forecast slots, to react to rain that hasn't arrived yet
 */
export function buildMusicProfile({ env = 'idle', current = null, sun = null, tzOffset = 0, at = Date.now() / 1000, location = null, languages = ['en'], hourly = null } = {}) {
  const local = new Date((at + tzOffset) * 1000)
  const daypart = daypartOf(local.getUTCHours(), at, sun || current)
  const weekend = [0, 6].includes(local.getUTCDay())
  const india = isIndia(location)
  const indic = languages.some((l) => INDIC.has(l))
  const season = seasonOf(local.getUTCMonth(), location?.lat, india)
  const festival = festivalsOn(local, india, languages)[0] || null
  const feels = current?.feelsLike ?? current?.temp ?? null
  const hot = feels != null && feels >= 33
  const veryHot = feels != null && feels >= 37
  const cold = feels != null && feels <= 12
  const cool = feels != null && feels <= 20
  const rain = rainLevel(env, current?.precip1h ?? 0)
  const soon = !rain && hourly ? upcomingRain(hourly, at) : null

  let [energy, valence, acoustic] = BASE[env] || BASE.idle
  const [de, dv] = DAYPART[daypart]
  energy += de; valence += dv
  if (daypart === 'late' || daypart === 'night') acoustic -= 0.08 // lo-fi and synth suit the small hours
  if (weekend && daypart !== 'late') { energy += 0.05; valence += 0.04 }
  // Heat: slower and lighter. Cold: warm, acoustic.
  if (veryHot) { energy -= 0.15; valence += 0.02; acoustic += 0.05 } else if (hot) energy -= 0.08
  if (cold) { energy -= 0.05; acoustic += feels <= 5 ? 0.25 : 0.18; valence -= 0.02 }
  if (rain === 'drizzle') { energy -= 0.05; acoustic -= 0.05 } // soft lo-fi
  if (rain === 'downpour') { valence -= 0.05; acoustic -= 0.1 } // deeper, cinematic
  if ((current?.windSpeed ?? 0) >= 12) energy += 0.05
  const ghazal = ghazalTime({ season, india: india || indic, daypart, env, cool })
  if (ghazal) { acoustic += 0.15; energy -= 0.12 } // ghazal / sufi evenings
  if (festival && daypart !== 'late') { energy += 0.08; valence += 0.1 }
  // Rain on the way: lean toward the rain's mood before the sky changes (more the closer it is).
  if (soon) {
    const w = soon.inHours <= 1 ? 0.45 : soon.inHours <= 2 ? 0.3 : 0.15
    const [re, rv, ra] = RAIN_TARGET[soon.level]
    energy = lerp(energy, re, w); valence = lerp(valence, rv, w); acoustic = lerp(acoustic, ra, w)
  }
  energy = clamp(energy); valence = clamp(valence); acoustic = clamp(acoustic)
  const centre = Math.round(60 + energy * 65)
  const bpm = [centre - 10, centre + 10]

  // Full-track mixes: the situation's three, then night / temperature / India / season variants.
  const key = rain && rain !== 'storm' ? rain : MIXES[env] ? env : GROUP[env] === 'storm' ? 'storm' : 'cloud'
  // Dry sun/cloud skies: the time of day picks the set (no "Sunshine Pop" at 9 pm); rain, storm, fog,
  // snow and overcast keep their own sets.
  const timeKey = daypart === 'early' ? 'morning' : daypart
  const dryCalm = !rain && ['sun', 'cloud'].includes(GROUP[env]) && env !== 'overcast'
  const mixes = dryCalm && TIME_MIXES[timeKey] ? [...TIME_MIXES[timeKey]] : [...MIXES[key]]
  if (dryCalm && (daypart === 'night' || daypart === 'late') && GROUP[env] === 'sun') mixes.unshift(STARRY_MIX)
  else if (daypart === 'late' && !rain && !dryCalm) mixes[2] = LATE_MIX
  else if (daypart === 'night' && !rain && !dryCalm) mixes[2] = NIGHT_MIX
  if (cold && (daypart === 'early' || daypart === 'morning')) mixes.unshift(WARM_MIX)
  if (veryHot && !rain && (daypart === 'afternoon' || daypart === 'morning')) mixes.unshift(HEAT_MIX)
  if (soon && soon.inHours <= 2) mixes.unshift(PRE_RAIN_MIX)
  if (india || indic) {
    if (season === 'monsoon' && (rain || soon)) mixes.push(MONSOON_MIX)
    else if (ghazal) mixes.push(GHAZAL_MIX)
    else mixes.push(INDIAN_MIX)
  }
  const moodMixes = [...new Map(mixes.map((m) => [m.name, m])).values()].slice(0, 5)
    .map((m) => ({ id: `sp:mood:${m.name}`, kind: 'spotify', name: m.name, queries: [m.q, `genre:"${m.tags[0]}"`], standInQ: `${m.name} songs` }))

  // Songs on YouTube, one mix per language; festival weeks add a festival mix per language up front.
  const mood = ytMood({ env, rain, daypart, season, hot, cold, cool, india: india || indic, soon })
  const langs = LANGUAGES.filter((l) => languages.includes(l.id))
  const ytMixes = [
    ...(festival ? langs.map((l) => ({
      id: `yt:fest:${l.id}`, kind: 'youtube', lang: l.id, festival: festival.id,
      name: `${festival.name} · ${l.label}`, q: `${l.yt} ${festival.byLang?.[l.id] || festival.q}`,
    })) : []),
    ...langs.map((l) => ({
      id: `yt:${l.id}`, kind: 'youtube', lang: l.id, name: `${l.label} · ${ytQuery(l, mood).slice(l.yt.length + 1).replace(/ songs?$/, '')}`,
      q: ytQuery(l, mood), standInQ: `${l.yt} hit songs`,
    })),
    ...langs.map((l) => ({
      id: `yt:mash:${l.id}`, kind: 'youtube', lang: l.id, mashup: true, name: `${l.label} · mashup`,
      q: `${ytQuery(l, mood).replace(/ songs?$/, '')} mashup`,
    })),
  ]
  // The same situations on Spotify: festival + per-language mixes first, then the English mood mixes.
  const lofiTime = daypart === 'late' || daypart === 'night' || rain === 'drizzle' || rain === 'steady' || env === 'fog' || (env === 'overcast' && EVENINGISH.has(daypart))
  const spotifyMixes = [
    ...(festival ? langs.map((l) => ({
      id: `sp:fest:${l.id}`, kind: 'spotify', lang: l.id, name: `${festival.name} · ${l.label}`, queries: spQueries(FEST_WORD[festival.id], l),
      standInQ: `${l.yt} ${festival.byLang?.[l.id] || festival.q}`,
    })) : []),
    ...langs.map((l) => {
      const word = spKeyword(mood, l.id)
      // English: the same picks as the YouTube English card (weather × time × place mood search), found on
      // YouTube and played on Spotify — Spotify's own search can't tell English songs from Hindi ones (bug #31).
      if (l.id === 'en') {
        return { id: 'sp:en', kind: 'spotify', lang: 'en', name: `English · ${ytQuery(l, mood).slice(l.yt.length + 1).replace(/ songs?$/, '')}`, ytQ: ytQuery(l, mood), queries: spQueries(word, l), standInQ: `${l.yt} hit songs` }
      }
      return { id: `sp:${l.id}`, kind: 'spotify', lang: l.id, name: `${l.label} · ${word}`, queries: spQueries(word, l), standInQ: ytQuery(l, mood) }
    }),
    // Lo-fi on Spotify only (YouTube stays original songs), when the moment suits it: late, night, light rain,
    // fog or a grey evening — then in every chosen language (bug #29).
    ...(lofiTime ? langs : []).map((l) => ({ id: `sp:lofi:${l.id}`, kind: 'spotify', lang: l.id, lofi: true, name: `${l.label} · lofi`, queries: spQueries('lofi', l), standInQ: ytQuery(l, mood) })),
    ...moodMixes,
  ]

  const reasons = [
    feels != null ? `Feels ${Math.round(feels)}°C` : null,
    rain ? RAIN_LABEL[rain] : null,
    soon ? `${soon.level === 'storm' ? 'Storm' : 'Rain'} in ~${soon.inHours} h` : null,
    DAYPART[daypart][2],
    festival ? `${festival.name} week` : SEASON_LABEL[season],
    weekend ? 'Weekend' : null,
  ].filter(Boolean)

  // Learning bucket: the weather situation × broad time of day.
  const part = { late: 'night', early: 'morning', golden: 'evening' }[daypart] || daypart
  const headline = describe({ env, rain, soon, daypart, season, india: india || indic, festival, feels, hot, veryHot, cold, cool, weekend })
  return {
    ...headline,
    env, daypart, season, india, festival: festival?.id || null, reasons, languages,
    energy, valence, acoustic, bpm,
    // For you's English half: the English card's search (same rhythm/mood as the rest), in English words.
    enQ: ytQuery(LANGUAGES.find((l) => l.id === 'en'), mood).replace(/\bbarish\b/g, 'rainy'),
    moodWords: mood.replace(/ songs?$/, ''), // e.g. "late night lofi": For you searches pair it with the listener's artists
    targets: { energy, valence, acoustic, bpm },
    bucket: `${rain ? (rain === 'storm' ? 'storm' : 'rain') : GROUP[env] || 'cloud'}:${part}`,
    mixes: moodMixes, spotifyMixes, ytMixes,
  }
}
