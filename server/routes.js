// Single source of truth for secret-bearing proxy routes.
// Used by the Vite dev/preview server (vite.config.js) and the production server (server/index.js).
// The browser only ever calls /api/ow/... — the key is appended here, on the server.

export function proxyRoutes(env = {}) {
  const owKey = env.OPENWEATHER_API_KEY || env.VITE_OPENWEATHER_API_KEY || ''

  const waKey = env.WEATHERAPI_KEY || env.VITE_WEATHERAPI_KEY || ''

  const withParam = (path, prefix, name, value) => {
    const rest = path.slice(prefix.length) || '/'
    if (!value) return rest
    return `${rest}${rest.includes('?') ? '&' : '?'}${name}=${encodeURIComponent(value)}`
  }

  return [
    {
      prefix: '/api/ow',
      target: 'https://api.openweathermap.org',
      rewrite: (path) => withParam(path, '/api/ow', 'appid', owKey),
    },
    {
      prefix: '/api/wa',
      target: 'https://api.weatherapi.com',
      rewrite: (path) => withParam(path, '/api/wa', 'key', waKey),
    },
  ]
}

// The Android app (Capacitor) runs its page at https://app.eutopia-weather.vercel.app (older builds: https://localhost) inside the phone and calls the live
// site's /api/*. Only the app's own origins get CORS access; other websites still can't use these routes.
const APP_ORIGINS = new Set(['https://app.eutopia-weather.vercel.app', 'https://localhost', 'capacitor://localhost', 'http://localhost'])

/** Adds CORS headers for the app. Returns true when it answered a preflight (OPTIONS) request itself. */
export function applyCors(req, res) {
  const origin = req.headers.origin
  if (!origin || !APP_ORIGINS.has(origin)) return false
  res.setHeader('access-control-allow-origin', origin)
  res.setHeader('vary', 'Origin')
  if (req.method !== 'OPTIONS') return false
  res.writeHead(204, {
    'access-control-allow-methods': 'GET, OPTIONS',
    'access-control-allow-headers': req.headers['access-control-request-headers'] || 'content-type',
    'access-control-max-age': '86400',
  }).end()
  return true
}
