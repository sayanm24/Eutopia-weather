// The one place that decides when the device's position is refreshed (master prompt §2.1).
//
// Before this, three handlers (app open, a 30-min timer, `online`) each started their own GPS watch and
// cancelled one another; a fix was applied only when its 20 s window ended, and failures were silent.
// Now every trigger calls request(): one refresh runs at a time, the first acceptable fix is reported at once,
// better ones refine it, a timeout is retried once with a longer window, and every outcome has a visible phase.
//
// No React and no browser globals in here, so tests/location.test.js can drive it with a fake clock.

export const FRESH_MS = 2 * 60 * 1000 // a successful refresh younger than this is good enough
export const LOCK_MS = 1500 // visibilitychange + pageshow + focus arrive together: only the first counts
const FIRST_WINDOW = 20000
const RETRY_WINDOW = 45000

const RAD = Math.PI / 180
/** Metres between two points (small-distance formula; good to well under 1 % at city scale). */
export function metresBetween(a, b) {
  const x = (b.lon - a.lon) * Math.cos(((a.lat + b.lat) / 2) * RAD)
  return Math.hypot(x, b.lat - a.lat) * 111320
}

/**
 * What an automatic fix may do to the place on screen: 'replace' | 'keep' | 'suggest'.
 * - A precise fix always wins, unless it is the same spot (within ~300 m).
 * - A rough fix (network / IP, often one point for a whole city, bug #75) never quietly replaces a precise or
 *   chosen place. If it is clearly elsewhere, beyond both accuracy circles, the user is asked instead.
 */
export function decideFix(cur, next) {
  if (!cur) return 'replace'
  const d = metresBetween(cur, next)
  // The user dragged the pin to the right spot: the same device answer again must not undo that.
  if (cur.adjusted && metresBetween(cur.adjusted, next) < Math.max(1000, next.accuracy || 0)) return 'keep'
  if (cur.isGeo && next.isGeo && d < 1100 && (cur.accuracy == null || (cur.approx && !next.approx))) return 'replace'
  if (!next.approx) return cur.isGeo && !cur.approx && d < 330 ? 'keep' : 'replace'
  const reach = (cur.accuracy || 500) + (next.accuracy || 20000)
  if (cur.isGeo && cur.approx) return d > Math.max(2000, reach * 0.5) ? 'replace' : 'keep'
  return d > reach + 3000 ? 'suggest' : 'keep'
}

export class LocationCoordinator {
  /**
   * watch(handlers) → stop       starts one refining GPS watch (services/deviceLocation.js)
   * onFix(loc), onPhase(state)   state: { phase: 'idle'|'updating'|'done'|'failed'|'offline', reason, at, approx, retrying }
   * canRun() → bool              false while the user has pinned a city or picked one for this visit
   */
  constructor({ watch, onFix, onPhase, canRun = () => true, online = () => true, now = Date.now, last = 0, setTimer = setTimeout, clearTimer = clearTimeout }) {
    Object.assign(this, { watch, onFix, onPhase, canRun, online, now, last, setTimer, clearTimer })
    this.running = null
    this.lastTrigger = -Infinity
    this.waitingOnline = false
  }

  /** Any "the app is in front of the user again" event. Returns true if a refresh was started. */
  request({ force = false } = {}) {
    const t = this.now()
    if (!this.canRun()) return false
    if (this.running) {
      // A phone may freeze the page mid-watch; one that outlived its window will never answer.
      if (t - this.running.at < this.running.window + 5000 && !force) return false
      this.cancel()
    }
    if (!force && t - this.lastTrigger < LOCK_MS) return false
    if (!force && t - this.last < FRESH_MS) return false
    if (!this.online() && !force) { this.waitingOnline = true; this.onPhase({ phase: 'offline', at: this.last }); return false }
    this.lastTrigger = t
    this.waitingOnline = false
    this.run(1)
    return true
  }

  run(attempt) {
    const windowMs = attempt === 1 ? FIRST_WINDOW : RETRY_WINDOW
    const me = { at: this.now(), window: windowMs, stop: () => {}, got: false }
    this.running = me
    this.onPhase({ phase: 'updating', at: this.last, retrying: attempt > 1 })
    const alive = () => this.running === me
    const success = (loc, final) => {
      this.last = this.now()
      this.onFix(loc, { final })
      this.onPhase({ phase: 'done', at: this.last, approx: loc.approx })
    }
    const stop = this.watch({
      windowMs,
      onFix: (loc) => { if (alive()) { me.got = true; success(loc, false) } },
      onDone: (best) => { if (alive()) { this.running = null; success(best, true) } },
      onFail: (kind) => {
        if (!alive()) return
        this.running = null
        if ((kind === 'timeout' || kind === 'unavailable') && attempt === 1) {
          // Let a same-tick failure finish unwinding before starting the longer attempt.
          this.running = { at: this.now(), window: windowMs, stop: () => this.clearTimer(timer) }
          const holder = this.running
          const timer = this.setTimer(() => { if (this.running === holder) this.run(2) }, 400)
          this.onPhase({ phase: 'updating', at: this.last, retrying: true })
          return
        }
        this.onPhase({ phase: 'failed', reason: kind, at: this.last })
      },
    })
    if (alive()) me.stop = stop || me.stop
  }

  cancel() {
    this.running?.stop()
    this.running = null
  }
}
