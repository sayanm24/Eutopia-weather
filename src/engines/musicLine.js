// The one personal line on the Home music card.
//
// It reads the moment (from the same music profile as everything else: rain, storm, fog, golden hour,
// night, heat, cold, festival…) and, when it knows the listener, the artist that fits:
//   1. the artist they play most in *this* weather situation (on-device taste, utils/musicTaste.js),
//   2. else one of their Spotify top artists (last ~4 weeks),
//   3. else their most-played artist overall,
//   4. else a weather-only line.
// Each situation has a few lines; the pick and the artist rotate every hour, so it doesn't repeat all day.
import { mainArtist, playsIn, topArtists } from '../utils/musicTaste.js'
import { GROUP } from './musicMood.js'

// {a} artist · {f} feels-like · {fest} festival · {sky} sky word
const LINES = {
  storm: {
    a: ['Thunder’s rolling in. Turn {a} up and let it roar with the sky.', 'The sky’s going all out tonight, and {a} can keep up.'],
    w: ['The sky’s putting on a show. Here’s the soundtrack.', 'Lightning outside, goosebumps inside. Press play.'],
  },
  rain: {
    a: ['Rain on the window and {a} in your ears: nothing better.', 'Every raindrop sounds better with {a} playing.', 'The sky’s pouring, so let {a} pour out too.'],
    w: ['Let the rain set the tempo. These three were made for wet windows.', 'Rain outside, warmth inside. Stay in and press play.'],
  },
  soon: {
    a: ['Rain’s on its way. Get {a} playing before the first drop.', 'The clouds are gathering. Perfect timing for some {a}.'],
    w: ['You can almost smell the rain. Here’s the warm-up.', 'Rain is coming. The songs got here first.'],
  },
  fog: {
    a: ['The world’s gone soft and quiet. {a} fills the space just right.'],
    w: ['Everything’s blurry at the edges today. Let the music stay clear.'],
  },
  festival: {
    a: ['It’s {fest} week! Celebrate loud, and save a song for {a}.'],
    w: ['It’s {fest} week, so the songs are dressed up for it.'],
  },
  golden: {
    a: ['The sun’s going down slowly. {a} for the last of the gold.', 'Golden light and {a}. Some evenings write themselves.'],
    w: ['Golden hour never lasts. These songs make it feel longer.'],
  },
  starry: {
    a: ['Clear sky, quiet streets. {a} sounds even better on a night like this.', 'The stars are out, and so is your favourite: {a}.'],
    w: ['Not a cloud tonight. Look up, then press play.', 'A sky full of stars deserves a little music.'],
  },
  night: {
    a: ['The day’s done. Let {a} carry you the rest of the way.', 'Lights low, {a} on. That’s the whole plan.'],
    w: ['Lights low, volume soft. Tonight’s three are just for you.'],
  },
  late: {
    a: ['Still awake? {a} is the best company after midnight.', 'Everyone’s asleep, so it’s just you and {a}.'],
    w: ['The city’s asleep. These songs are just for you and the quiet.'],
  },
  evening: {
    a: ['Evening’s settling in. Time to come home to {a}.', 'Kick off your shoes. {a} has been waiting all day.'],
    w: ['Kick off your shoes. The evening playlist’s ready.', 'The day’s winding down. Let the music take over.'],
  },
  morning: {
    a: ['Good morning! Start it your way, with {a}.', 'Fresh day, first coffee, {a}. Good things start here.'],
    w: ['New day, clear head. Here’s something to get you moving.', 'Good morning! The sky picked these to start your day.'],
  },
  hot: {
    a: ['It feels like {f} out there. Stay cool with {a}.'],
    w: ['Too hot to hurry. Slow songs, cold water, some shade.'],
  },
  cold: {
    a: ['It feels like {f} and chilly. Wrap yourself up in {a}.', 'Cold hands, warm heart. {a} takes care of the rest.'],
    w: ['Cold outside? These songs feel like a warm blanket.'],
  },
  day: {
    a: ['{a} for a {sky} afternoon. Some things just fit.', 'A {sky} sky and {a} on repeat. Not a bad day.'],
    w: ['A {sky} afternoon. Let the weather pick the songs.'],
  },
}

const SKY_WORD = { sun: 'sunny', cloud: 'cloudy', fog: 'misty', snow: 'snowy', rain: 'rainy', storm: 'stormy' }

function situation(profile, feels, festivalName) {
  const [kind] = profile.bucket.split(':')
  if (festivalName) return 'festival'
  if (kind === 'storm') return 'storm'
  if (kind === 'rain') return 'rain'
  if (/on the way/i.test(profile.title || '')) return 'soon'
  if (profile.env === 'fog') return 'fog'
  if (profile.daypart === 'golden') return 'golden'
  if (profile.daypart === 'late') return 'late'
  if (profile.daypart === 'night') return GROUP[profile.env] === 'sun' ? 'starry' : 'night'
  if (feels != null && feels >= 35) return 'hot'
  if (feels != null && feels <= 12) return 'cold'
  if (profile.daypart === 'evening') return 'evening'
  if (profile.daypart === 'early' || profile.daypart === 'morning') return 'morning'
  return 'day'
}

/**
 * @param profile        buildMusicProfile() result
 * @param feels          feels-like °C (or null)
 * @param festivalName   the festival's display name, if one is on
 * @param spotifyArtists Spotify top artist names, or null
 * @returns { line, because } — `because` is a short note on where the artist came from (or null)
 */
export function personalLine({ profile, feels = null, festivalName = null, spotifyArtists = null, now = Date.now() }) {
  const hour = Math.floor(now / 3600e3)
  const sit = situation(profile, feels, festivalName)
  const here = topArtists(profile.bucket, 3)
  const overall = topArtists('*', 3, 2)
  const spotify = (spotifyArtists || []).slice(0, 5).map((n) => ({ name: mainArtist(n) }))

  let pool = []
  let because = null
  if (here.length && playsIn(profile.bucket) >= 3) {
    pool = here
    because = (a) => `You play ${a} most in weather like this`
  } else if (spotify.length) {
    pool = spotify
    because = (a) => `${a} is one of your top artists on Spotify right now`
  } else if (overall.length) {
    pool = overall
    because = (a) => `${a} is your most-played artist on EUTOPIA`
  }

  const artist = pool.length ? pool[hour % pool.length].name : null
  const set = LINES[sit]
  const options = artist ? set.a : set.w
  const fill = (s) => s
    .replace('{a}', artist || '')
    .replace('{f}', feels != null ? `${Math.round(feels)}°` : 'warm')
    .replace('{fest}', festivalName || '')
    .replace('{sky}', SKY_WORD[GROUP[profile.env]] || 'quiet')
  return { line: fill(options[hour % options.length]), because: artist ? because(artist) : null, artist }
}
