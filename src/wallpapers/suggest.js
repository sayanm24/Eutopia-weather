// For You, Auto Sky, festival and song recipes. Pure functions: no React, no drawing, so the rules can be tested.
import { dayTimes, localMidnight } from '../sky/astro.js'
import { makeMoment, makeRecipe, rng } from './recipe.js'

export const WEIGHTS = { choices: 0.4, feedback: 0.25, now: 0.2, music: 0.15 }
export const MOODS = [['romantic', 'Romantic'], ['chill', 'Chill'], ['energetic', 'Energetic'], ['sad', 'Sad'], ['devotional', 'Devotional'], ['party', 'Party']]
export const TIMES = [['dawn', 'Dawn'], ['day', 'Day'], ['golden', 'Golden hour'], ['dusk', 'Dusk'], ['night', 'Night']]
export const WEATHERS = [['sunny', 'Clear'], ['partly-cloudy', 'Some clouds'], ['overcast', 'Overcast'], ['heavy-rain', 'Rain'], ['thunderstorm', 'Storm'], ['fog', 'Fog'], ['snow', 'Snow']]

/** The city's own dawn, midday, golden hour, dusk or late evening on the day of `sec`. */
export function timeAt(id, { sec, lat, lon, tz }) {
  const day = localMidnight(sec, tz)
  const t = dayTimes('sun', day, lat, lon)
  if (!t.rise || !t.set) return day + { dawn: 6, day: 12, golden: 16, dusk: 18.5, night: 21.5 }[id] * 3600 // midnight sun, polar night
  return { dawn: t.rise + 420, day: t.noon - 4200, golden: t.set - 2700, dusk: t.set + 900, night: t.set + 3 * 3600 }[id]
}

/** ctx = { sec, lat, lon, tz, place, env, current, aqi }. A chosen weather uses its typical look instead of live readings. */
export const momentOf = (ctx, { time = null, env = null } = {}) => makeMoment({ ...ctx, sec: time ? timeAt(time, ctx) : ctx.sec, env: env || ctx.env, live: !env })

const wet = (e) => /rain|drizzle|thunder|storm|shower/.test(e || '')
const partOf = (ctx) => { const t = dayTimes('sun', localMidnight(ctx.sec, ctx.tz), ctx.lat, ctx.lon); return !t.set ? 'day' : ctx.sec < t.rise - 1500 || ctx.sec > t.set + 2400 ? 'night' : ctx.sec > t.set - 5400 || ctx.sec < t.rise + 3600 ? 'low' : 'day' }

/** Which music mood the numbers point at (energy and brightness 0..1). */
export function moodFrom({ energy = 0.5, valence = 0.5, acoustic = 0.4 } = {}) {
  if (energy > 0.72) return valence > 0.6 ? 'party' : 'energetic'
  if (valence < 0.36) return 'sad'
  if (energy < 0.46) return acoustic > 0.5 && valence > 0.5 ? 'romantic' : 'chill'
  return valence > 0.62 ? 'energetic' : 'romantic'
}

function scoreOf(style, comp, palette, { prefs, taste, ctx, mood }) {
  const why = []
  const pick = prefs.styles.length ? (prefs.styles.includes(style.id) ? 1 : 0) : 0.5
  const col = prefs.colours.length ? (prefs.colours.includes(palette) ? 1 : palette === 'natural' && style.colours.some((c) => prefs.colours.includes(c)) ? 0.6 : 0.1) : 0.5
  const md = prefs.moods.length ? (style.moods.some((m) => prefs.moods.includes(m)) ? 1 : 0.2) : 0.5
  const choices = 0.5 * pick + 0.3 * col + 0.2 * md
  const raw = (taste[`s:${style.id}`] || 0) * 0.35 + (taste[`c:${style.id}/${comp.id}`] || 0) * 0.45 + (taste[`p:${palette}`] || 0) * 0.2
  const feedback = 0.5 + 0.5 * Math.tanh(raw)
  const part = partOf(ctx)
  const has = (t) => comp.tags.includes(t)
  let now = 0.4
  if (wet(ctx.env)) { now += has('rain') ? 0.5 : has('water') || has('city') ? 0.3 : 0 } else if (has('rain') && style.id === 'folk') now -= 0.25
  if (/fog|mist|haze/.test(ctx.env)) now += has('fog') ? 0.5 : 0.1
  if (/snow/.test(ctx.env)) now += has('snow') || has('warm') ? 0.4 : 0.1
  if (part === 'night') now += has('night') ? 0.35 : 0
  if (part === 'low') now += has('warm') || has('wide') || has('water') ? 0.3 : 0.05
  if (part === 'day') now += has('nature') || has('water') ? 0.2 : 0
  now = Math.min(1, now)
  const music = mood ? (style.moods.includes(mood) ? 1 : 0.25) : 0.5
  const parts = { choices, feedback, now, music }
  const score = Object.keys(WEIGHTS).reduce((s, k) => s + WEIGHTS[k] * parts[k], 0)
  // The reason names what really lifted this pick, strongest first, at most two.
  const place = ctx.place || 'your city'
  const sky = wet(ctx.env) ? 'it’s raining' : /fog|mist/.test(ctx.env) ? 'it’s misty' : /snow/.test(ctx.env) ? 'it’s snowing' : part === 'night' ? 'it’s night' : part === 'low' ? 'the light is golden' : 'it’s bright'
  if (now >= 0.65) why.push([now * WEIGHTS.now, `${sky} in ${place}`])
  if (raw > 0.4) why.push([feedback * WEIGHTS.feedback, `you liked ${style.name}`])
  else if (prefs.styles.includes(style.id)) why.push([choices * WEIGHTS.choices, `you chose ${style.name}`])
  if (palette !== 'natural' && prefs.colours.includes(palette)) why.push([col * 0.12, `you love ${palette} colours`])
  if (mood && music === 1) why.push([music * WEIGHTS.music, `you love ${mood} music`])
  why.sort((a, b) => b[0] - a[0])
  return { score, why: why.slice(0, 2).map((w) => w[1]) }
}

/**
 * The For You list: about four familiar picks to one new one, no picture twice, never two alike side by side,
 * and one place kept for a festival that is on. Same day and same `turn` → same list.
 */
export function forYou({ styles, prefs, taste = {}, ctx, mood = null, festival = null, count = 10, turn = 0 }) {
  const day = Math.floor((ctx.sec + ctx.tz) / 86400)
  const r = rng(day * 31 + turn * 977 + 7)
  const all = []
  for (const s of styles.filter((x) => !x.hidden)) for (const c of s.comps) {
    const own = prefs.colours.filter((p) => s.colours.includes(p))
    const palette = own.length && r() < 0.7 ? r.pick(own) : prefs.colours.length && r() < 0.45 ? r.pick(prefs.colours) : 'natural'
    const { score, why } = scoreOf(s, c, palette, { prefs, taste, ctx, mood })
    all.push({ s, c, palette, why, score: score + r.range(-0.04, 0.04) })
  }
  all.sort((a, b) => b.score - a.score)
  const out = []
  const want = Math.min(count, all.length)
  const alike = (a, b) => a && a.s.id === b.s.id && a.c.tags[0] === b.c.tags[0]
  while (out.length < want) {
    const fresh = out.length % 5 === 3
    // Something new comes from the lower half of the list, but never from what was skipped again and again.
    let pool = fresh ? all.slice(Math.floor(all.length / 2)).filter((x) => (taste[`c:${x.s.id}/${x.c.id}`] || 0) > -1 && (taste[`s:${x.s.id}`] || 0) > -2) : all
    if (!pool.length) pool = all
    const last = out[out.length - 1]
    const before = out[out.length - 2]
    const i = pool.findIndex((x) => !alike(last, x) && !(last?.s.id === x.s.id && before?.s.id === x.s.id))
    const p = pool[i < 0 ? 0 : i]
    all.splice(all.indexOf(p), 1)
    out.push({ ...p, fresh })
  }
  const list = out.map((p, i) => {
    // Most follow the sky as it is; every third shows the same place at its best hour.
    const time = i % 3 === 2 ? r.pick(['golden', 'dusk', 'night', 'dawn']) : null
    const why = p.fresh ? ['something new for you'] : p.why.filter((w) => !(time && w.startsWith('it’s')) && !(time && w.startsWith('the light')))
    return {
      recipe: makeRecipe({ style: p.s.id, comp: p.c.id, seed: 1 + Math.floor(r() * 9999), palette: p.palette, follow: { ...prefs.follow }, screens: { ...prefs.screens }, moment: momentOf(ctx, { time }) }),
      name: p.c.name, why: p.fresh ? 'Something new for you' : why.length ? `Because ${why.join(' and ')}` : time ? `${p.c.name} at its best hour` : 'Picked for the sky right now', score: p.score,
    }
  })
  const open = styles.filter((x) => !x.hidden)
  if (festival && open.length) list.splice(Math.min(1, list.length), 0, { recipe: festivalRecipe({ festival, styles: open, prefs, ctx, seed: 1 + (day % 997) }), name: festival.name, why: `For ${festival.name}`, festival: true })
  return list.slice(0, count)
}

const FEST_SCENE = {
  newyear: ['cinematic', 'city', 'night'], lohri: ['dreamy', 'rooftops', 'day'], saraswati: ['folk', 'pond', 'day'], holi: ['dreamy', 'hill', 'day'],
  eid: ['dreamy', 'rooftops', 'dusk'], boishakh: ['folk', 'suns', 'day'], independence: ['dreamy', 'coast', 'day'], ganesh: ['dreamy', 'lane', 'dusk'],
  navratri: ['folk', 'mandala', 'night'], durga: ['cinematic', 'paddy', 'day'], diwali: ['dreamy', 'lane', 'night'], christmas: ['dreamy', 'lane', 'night'],
}
/** A festival scene: its own light and motifs over one of the styles. */
export function festivalRecipe({ festival, styles, prefs, ctx, seed = 1, style = null, comp = null }) {
  const [s, c, time] = FEST_SCENE[festival.id] || ['dreamy', 'hill', 'dusk']
  const st = styles.find((x) => x.id === (style || s)) || styles[0]
  return makeRecipe({
    kind: 'festival', festival: festival.id, name: `${festival.name} sky`, style: st.id, comp: comp || (st.id === s && st.comps.some((x) => x.id === c) ? c : st.comps[0].id), seed, palette: 'natural',
    follow: { ...prefs.follow, time: false, weather: false, festival: true }, screens: { ...prefs.screens },
    moment: momentOf(ctx, { time, env: festival.id === 'christmas' ? 'snow' : 'partly-cloudy' }),
  })
}

/** Auto Sky: one recipe that follows the clock and the weather, with every version of it for the preview strip. */
export function autoSky({ style, comp, seed = 3, palette = 'natural', prefs, ctx }) {
  const base = makeRecipe({ kind: 'auto', name: 'Auto Sky', style, comp, seed, palette, follow: { weather: true, time: true, music: false, festival: false }, screens: { ...prefs.screens }, moment: momentOf(ctx) })
  return {
    recipe: base,
    times: TIMES.map(([id, label]) => ({ id, label, recipe: { ...base, moment: momentOf(ctx, { time: id }) } })),
    weathers: WEATHERS.filter(([id]) => id !== 'partly-cloudy').map(([id, label]) => ({ id, label, recipe: { ...base, moment: momentOf(ctx, { time: 'day', env: id }) } })),
  }
}

const HINTS = [
  [/lo-?fi|slowed|reverb|chill|relax|sleep/i, { energy: 0.26, valence: 0.45 }], [/sad|broken|judaa?i|alone|tanha|dard|bewafa/i, { energy: 0.3, valence: 0.2 }],
  [/party|dance|dj|remix|mashup|club|edm|garba/i, { energy: 0.88, valence: 0.8 }], [/bhajan|aarti|kirtan|mantra|nasheed|rabindra/i, { energy: 0.36, valence: 0.6 }],
  [/love|ishq|pyaar|romantic|dil|bhalobasha/i, { energy: 0.45, valence: 0.66 }], [/rock|metal|phonk|trap/i, { energy: 0.86, valence: 0.42 }],
]
/** A song's mood: the mix it came from, corrected by plain words in its title. It is an estimate, and shown as one. */
export function songMood(track, target = { energy: 0.5, valence: 0.55, bpm: [92, 112] }) {
  let { energy, valence } = target
  const hit = HINTS.find(([re]) => re.test(`${track?.title || ''} ${track?.mix || ''}`))
  if (hit) { energy = energy * 0.3 + hit[1].energy * 0.7; valence = valence * 0.3 + hit[1].valence * 0.7 }
  const bpm = track?.bpm || Math.round(hit ? 64 + energy * 66 : (target.bpm[0] + target.bpm[1]) / 2)
  return { energy: Math.round(energy * 100) / 100, valence: Math.round(valence * 100) / 100, bpm }
}
export function songRecipe({ track, target, prefs, ctx, comp }) {
  const mood = songMood(track, target)
  let seed = 7
  for (const ch of `${track?.id || ''}${track?.title || ''}`) seed = (seed * 31 + ch.charCodeAt(0)) % 99991
  return makeRecipe({
    kind: 'song', style: 'song', comp: comp || (mood.energy > 0.7 ? 'burst' : mood.valence < 0.38 ? 'tide' : mood.energy < 0.45 ? 'silk' : 'orbs'), seed: seed + 1, mood,
    name: 'Song Wallpaper', follow: { weather: false, time: false, music: true, festival: false }, screens: { ...prefs.screens }, moment: momentOf(ctx),
  })
}
