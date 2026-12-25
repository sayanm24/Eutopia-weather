// Wallpaper choices and My Walls. Both are small JSON (recipes, never images), kept on the device and synced.
import { useSyncExternalStore } from 'react'
import { load, onSaved, save } from '../utils/storage.js'
import { recipeKey } from './recipe.js'

const MAX_SAVED = 60
const MAX_RECENT = 12
export const EMPTY_PREFS = { done: false, styles: [], colours: [], moods: [], follow: { weather: true, time: true, music: false, festival: true }, screens: { live: true, home: 'live', lock: 'live' }, two: null }
const EMPTY_WALLS = { saved: [], recent: [], taste: {} }

function store(key, empty) {
  const fill = (v) => ({ ...empty, ...(v && typeof v === 'object' ? v : {}) })
  let value = fill(load(key, null))
  const subs = new Set()
  const tell = () => subs.forEach((f) => f())
  onSaved((k, v, from) => { if (k === key && from === 'cloud') { value = fill(v); tell() } })
  return {
    get: () => value,
    set: (patch) => { value = { ...value, ...(typeof patch === 'function' ? patch(value) : patch) }; save(key, value); tell() },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f) },
  }
}
export const prefs = store('wallPrefs', EMPTY_PREFS)
export const walls = store('walls', EMPTY_WALLS)
export const usePrefs = () => useSyncExternalStore(prefs.subscribe, prefs.get)
export const useWalls = () => useSyncExternalStore(walls.subscribe, walls.get)

export const isSaved = (r) => walls.get().saved.some((w) => w.id === recipeKey(r))
export const isLikedWall = (r) => Boolean(walls.get().saved.find((w) => w.id === recipeKey(r))?.liked)

/** Learns from likes (+1), saves (+0.5) and skips (-0.6) for the style, the picture and the colours. */
export function learn(recipe, by) {
  walls.set((s) => {
    const taste = { ...s.taste }
    for (const k of [`s:${recipe.style}`, `c:${recipe.style}/${recipe.comp}`, `p:${recipe.palette}`]) taste[k] = Math.round(Math.max(-6, Math.min(6, (taste[k] || 0) * 0.98 + by)) * 100) / 100
    return { taste }
  })
}
export function saveWall(recipe, patch = {}) {
  const id = recipeKey(recipe)
  walls.set((s) => {
    const old = s.saved.find((w) => w.id === id)
    const next = { id, at: Date.now(), liked: false, ...old, ...patch, recipe }
    // Past the limit the oldest wall that isn't liked makes room.
    const rest = s.saved.filter((w) => w.id !== id)
    while (rest.length >= MAX_SAVED) { const i = rest.map((w) => w.liked).lastIndexOf(false); rest.splice(i < 0 ? rest.length - 1 : i, 1) }
    return { saved: [next, ...rest] }
  })
  return id
}
export function toggleLikeWall(recipe) {
  const liked = !isLikedWall(recipe)
  saveWall(recipe, { liked })
  learn(recipe, liked ? 1 : -1)
  return liked
}
/** Replaces a saved wall by its edited version. */
export function replaceWall(id, recipe) {
  const next = recipeKey(recipe)
  walls.set((s) => ({ saved: s.saved.filter((w) => w.id !== next || w.id === id).map((w) => (w.id === id ? { ...w, id: next, recipe, at: Date.now() } : w)) }))
  return next
}
export const removeWall = (id) => walls.set((s) => ({ saved: s.saved.filter((w) => w.id !== id), recent: s.recent.filter((w) => w.id !== id) }))
export function addRecent(recipe) {
  const id = recipeKey(recipe)
  walls.set((s) => ({ recent: [{ id, at: Date.now(), recipe }, ...s.recent.filter((w) => w.id !== id)].slice(0, MAX_RECENT) }))
}
