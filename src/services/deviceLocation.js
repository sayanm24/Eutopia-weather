// Device position, as precise as the device can give (bug #75).
//
// - Android app: the native @capacitor/geolocation plugin (Google's fused location provider, real GPS).
//   The Android web view's own navigator.geolocation often hands back a cell-tower / IP fix — for a whole
//   city that is one point (every Kolkata user got "Bara Bazar"). Reached through registerPlugin, so the web
//   build needs no package; if the plugin is missing from the APK we fall back to navigator.geolocation.
// - Browser: navigator.geolocation with high accuracy.
//
// Either way we WATCH for a short window instead of taking the first answer: the first fix is usually the
// rough network one, GPS refines it a few seconds later. Every better fix is reported as it arrives.
import { registerPlugin } from '@capacitor/core'
import { isNative } from '../native.js'

const NativeGeo = registerPlugin('Geolocation')

export const PRECISE_M = 2000 // worse than this = network / IP fix ("approximate")
const GOOD_M = 50 // stop early once the fix is this good
const WINDOW_MS = 20000 // keep refining for at most this long
const DESKTOP_PRECISE_M = 500 // a computer has no GPS: anything rougher is a Wi-Fi / IP fix

/** Browser on a computer (no touch pointer, not a phone/tablet UA, not the Android app). */
export const isDesktopWeb = () =>
  !isNative &&
  !(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) &&
  !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')

const toLoc = (coords) => {
  const accuracy = Math.round(coords.accuracy || 0) || null
  return {
    lat: +coords.latitude.toFixed(5),
    lon: +coords.longitude.toFixed(5),
    name: null,
    isGeo: true,
    accuracy,
    approx: !accuracy || accuracy > (isDesktopWeb() ? DESKTOP_PRECISE_M : PRECISE_M),
  }
}

// Plugin / browser errors → one of denied | off | timeout | unavailable.
function kindOf(err) {
  if (err?.code === 1) return 'denied'
  if (err?.code === 3) return 'timeout'
  const m = `${err?.code || ''} ${err?.message || ''}`.toLowerCase()
  if (m.includes('denied') || m.includes('0003')) return 'denied'
  if (m.includes('disabled') || m.includes('services') || m.includes('0007') || m.includes('0016')) return 'off'
  if (m.includes('timeout')) return 'timeout'
  return 'unavailable'
}

/** Android app: ask for (precise) permission. Returns 'precise' | 'approximate' | 'denied' | null (plugin missing). */
async function nativePermission() {
  try {
    let p = await NativeGeo.checkPermissions()
    if (p.location !== 'granted') p = await NativeGeo.requestPermissions({ permissions: ['location', 'coarseLocation'] })
    if (p.location === 'granted') return 'precise'
    if (p.coarseLocation === 'granted') return 'approximate'
    return 'denied'
  } catch (err) {
    if (`${err?.message || ''}`.toLowerCase().includes('not implemented')) return null
    return kindOf(err) === 'off' ? 'off' : null
  }
}

/**
 * Starts a short refining location watch.
 * onFix(loc)   — every fix better than the last (first one may be rough; later ones more precise)
 * onFail(kind) — nothing at all came back: 'denied' | 'off' | 'timeout' | 'unavailable' | 'unsupported'
 * onDone(best, info) — window over; info.permission = 'precise' | 'approximate' | null
 * Returns a stop() function.
 */
export function watchBestFix({ onFix, onFail, onDone, windowMs = WINDOW_MS } = {}) {
  let best = null
  let stopped = false
  let clear = () => {}
  let permission = null
  let timer = 0

  const finish = (failKind) => {
    if (stopped) return
    stopped = true
    clearTimeout(timer)
    clear()
    if (best) onDone?.(best, { permission })
    else onFail?.(failKind || 'timeout')
  }
  const take = (coords) => {
    if (stopped || !coords) return
    const loc = toLoc(coords)
    if (best && (loc.accuracy ?? Infinity) >= (best.accuracy ?? Infinity)) return
    best = loc
    onFix?.(loc)
    if (loc.accuracy && loc.accuracy <= GOOD_M) finish()
  }
  const opts = { enableHighAccuracy: true, timeout: windowMs, maximumAge: 0 }

  const webWatch = () => {
    if (!('geolocation' in navigator)) { finish('unsupported'); return }
    const id = navigator.geolocation.watchPosition(
      (pos) => take(pos.coords),
      // Denied ends it; "position unavailable" ends it only if nothing came yet; timeouts wait for the window.
      (err) => { if (err.code === 1 || (err.code === 2 && !best)) finish(kindOf(err)) },
      opts,
    )
    clear = () => navigator.geolocation.clearWatch(id)
  }

  const start = async () => {
    if (isNative) {
      permission = await nativePermission()
      if (stopped) return
      if (permission === 'denied' || permission === 'off') { finish(permission); return }
      if (permission) {
        try {
          const id = await NativeGeo.watchPosition(opts, (pos, err) => {
            if (err) { if (!best && kindOf(err) !== 'timeout') finish(kindOf(err)); return }
            take(pos?.coords)
          })
          if (stopped) { NativeGeo.clearWatch({ id }).catch(() => {}); return }
          clear = () => { NativeGeo.clearWatch({ id }).catch(() => {}) }
          return
        } catch { /* plugin missing or failed: use the web view below */ }
      }
    }
    webWatch()
  }

  timer = setTimeout(() => finish(), windowMs)
  start()
  return () => { if (!stopped) { stopped = true; clearTimeout(timer); clear() } }
}
