// What the water show gives up when a device can't keep pace, or its graphics fail. The filmed loop (LiteWater) can't
// follow the song, so it is the very last resort: only where live water really can't run (#88).
const DOWN = { ultra: 'high', high: 'medium', medium: 'medium' }
const ORDER = ['lite', 'medium', 'high', 'ultra']
const FLOOR = { ultra: [0.72], high: [0.72], medium: [0.72, 0.5] }
export const TRIES = 4
// film = this place may show the filmed loop at all. The Android app never does (#89).

/** The level to start with. h = what this device kept smooth last time. canLive: the chip can draw live water at all. */
export function startLevel(level, { auto, h, canLive, film = true }) {
  if (level === 'lite') return !film || (auto && canLive) ? 'medium' : 'lite'
  if (!auto || !h || ORDER.indexOf(h.level) < 0 || ORDER.indexOf(h.level) >= ORDER.indexOf(level)) return level
  return h.level === 'lite' ? 'medium' : h.level
}

/** Too slow: { tight } the sky rests, { res } a smaller picture, { level } the next level, or null = stay as it is.
 *  before = pictures a second at the last step: no gain at 27 or more means the app or phone caps the rate, not the chip. */
export function slower({ level, res, tight, fps, before, film = true }) {
  if (before && fps >= 27 && fps < before * 1.12) return null
  if (!tight) return { tight: true }
  const r = FLOOR[level].find((x) => x < res - 0.01)
  if (r) return { res: r }
  if (level !== 'medium') return { level: DOWN[level] }
  if (!film) return fps < 14 && res > 0.4 ? { res: 0.36 } : null
  return fps < 8 ? { level: 'lite' } : null
}

/** The engine failed (n-th time in a row): try again lighter, and only then the film. */
export const afterError = (level, n) => (n >= TRIES ? 'lite' : n === 1 ? level : DOWN[level])
