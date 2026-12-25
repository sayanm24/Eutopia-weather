import test from 'node:test'
import assert from 'node:assert/strict'
import { festivalsOn, musicFestivals, upcomingFestivals } from '../src/engines/festivals.js'
import { autoSky, forYou, momentOf, moodFrom, songMood, songRecipe, timeAt, WEIGHTS } from '../src/wallpapers/suggest.js'
import { recipeKey, stateOf } from '../src/wallpapers/recipe.js'
import cinematic from '../src/wallpapers/styles/cinematic/index.js'
import dreamy from '../src/wallpapers/styles/dreamy/index.js'
import folk from '../src/wallpapers/styles/folk/index.js'
import song from '../src/wallpapers/styles/song/index.js'

const styles = [cinematic, dreamy, folk, song]
const ctx = { sec: Date.parse('2026-12-28T15:00+05:30') / 1000, lat: 22.57, lon: 88.36, tz: 19800, place: 'Kolkata', env: 'sunny', current: { windSpeed: 3, windDeg: 0 } }
const prefs = { styles: ['folk'], colours: ['warm'], moods: ['chill'], follow: { weather: true, time: true }, screens: { live: true, home: 'live', lock: 'live' } }
const local = (d) => new Date(`${d}T12:00:00Z`)

test('festival windows: published dates only, and new ones never change the music', () => {
  assert.deepEqual(festivalsOn(local('2027-02-11')).map((f) => f.id), ['saraswati'])
  assert.deepEqual(musicFestivals(local('2027-02-11'), true, ['bn']), [])
  assert.equal(musicFestivals(local('2026-12-25'), true, ['hi'])[0].id, 'christmas')
  assert.deepEqual(festivalsOn(local('2027-01-01')).map((f) => f.id), ['newyear'])
  assert.equal(festivalsOn(local('2026-10-18'), { languages: ['bn'] })[0].id, 'durga')
  assert.equal(festivalsOn(local('2028-03-11')).length, 0) // no published date in the table → nothing is claimed
  const next = upcomingFestivals(local('2026-12-26'))
  assert.deepEqual(next.map((f) => [f.id, f.days]), [['newyear', 5], ['lohri', 18], ['saraswati', 47]])
})

test('For You: weights add up, no picture twice, never alike side by side, festival kept a place, same day same list', () => {
  assert.ok(Math.abs(Object.values(WEIGHTS).reduce((a, b) => a + b) - 1) < 1e-9)
  for (let turn = 0; turn < 30; turn++) {
    const list = forYou({ styles, prefs, ctx, mood: 'chill', festival: { id: 'newyear', name: 'New Year' }, turn })
    assert.equal(list.length, 10)
    assert.equal(list.filter((x) => x.festival).length, 1)
    const own = list.filter((x) => !x.festival)
    assert.equal(new Set(own.map((x) => x.recipe.style + x.recipe.comp)).size, own.length)
    assert.ok(list.every((x) => x.why.length > 5 && x.recipe.style !== 'song'))
    assert.ok(own.some((x) => x.why === 'Something new for you'))
    for (let i = 2; i < own.length; i++) assert.ok(!(own[i].recipe.style === own[i - 1].recipe.style && own[i].recipe.style === own[i - 2].recipe.style))
  }
  const a = forYou({ styles, prefs, ctx }); const b = forYou({ styles, prefs, ctx })
  assert.deepEqual(a.map((x) => recipeKey(x.recipe)), b.map((x) => recipeKey(x.recipe)))
})

test('For You: likes and skips move the list', () => {
  const none = { ...prefs, styles: [], colours: [], moods: [] }
  const count = (taste) => { let n = 0; for (let turn = 0; turn < 20; turn++) n += forYou({ styles, prefs: none, taste, ctx, count: 5, turn }).filter((x) => x.recipe.style === 'dreamy').length; return n }
  assert.ok(count({ 's:dreamy': 4 }) > count({}))
  assert.ok(count({ 's:dreamy': -5 }) < count({}))
})

test('recipes are deterministic and hold their own moment', () => {
  const r = songRecipe({ track: { id: 'x', title: 'Late lofi beats' }, prefs, ctx })
  assert.equal(recipeKey(r), recipeKey(songRecipe({ track: { id: 'x', title: 'Late lofi beats' }, prefs, ctx })))
  assert.ok(r.mood.energy < 0.4 && r.mood.bpm < 95)
  const m = momentOf(ctx, { time: 'night' })
  assert.ok(stateOf({ moment: m }).night > 0.95)
  assert.ok(stateOf({ moment: momentOf(ctx, { time: 'day' }) }).sunAlt > 30)
  const g = stateOf({ moment: momentOf(ctx, { time: 'golden' }) }).sunAlt
  assert.ok(g > 3 && g < 14, `golden ${g}`)
})

test('Auto Sky covers five times and the weathers; polar places still get times', () => {
  const s = autoSky({ style: 'dreamy', comp: 'hill', prefs, ctx })
  assert.equal(new Set(s.times.map((x) => recipeKey(x.recipe))).size, 5)
  assert.ok(s.weathers.length >= 5)
  assert.ok(Number.isFinite(timeAt('golden', { ...ctx, lat: 78, lon: 15, tz: 3600 })))
})

test('moods', () => {
  assert.equal(moodFrom({ energy: 0.9, valence: 0.8 }), 'party')
  assert.equal(moodFrom({ energy: 0.3, valence: 0.2 }), 'sad')
  assert.ok(songMood({ title: 'DJ Remix party' }).bpm > 110)
})
