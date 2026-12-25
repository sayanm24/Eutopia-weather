import { defineConfig, loadEnv } from 'vite'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { proxyRoutes } from './server/routes.js'
import { createGridHandler } from './server/gridCache.js'
import { createMusicHandler } from './server/music.js'
import { createAlertsHandler } from './server/alerts.js'

export default defineConfig(({ mode }) => {
  // Load every variable (no prefix filter) for the proxy only. Nothing here is exposed to client code.
  const env = loadEnv(mode, process.cwd(), '')
  const proxy = {}
  for (const r of proxyRoutes(env)) {
    proxy[r.prefix] = { target: r.target, changeOrigin: true, rewrite: r.rewrite }
  }
  // Cached, lattice-aligned map grids (/api/grid): the same handler as the production server.
  const grid = createGridHandler(env)
  // Music (/api/music/*): YouTube search (key server-side) + Spotify status. Spotify itself runs in the browser.
  const music = createMusicHandler(env)
  const alerts = createAlertsHandler(env) // /api/alerts/*: push alerts, run by an outside scheduler
  const gridCache = {
    name: 'eutopia-grid-cache',
    configureServer: (server) => { server.middlewares.use(grid); server.middlewares.use(music); server.middlewares.use(alerts) },
    configurePreviewServer: (server) => { server.middlewares.use(grid); server.middlewares.use(music); server.middlewares.use(alerts) },
  }
  return {
    plugins: [react(), gridCache],
    // A boolean only (never the key itself): lets the client skip WeatherAPI.com when no key is configured.
    define: {
      __WEATHERAPI_ENABLED__: JSON.stringify(Boolean(env.WEATHERAPI_KEY || env.VITE_WEATHERAPI_KEY)),
      // The app version (package.json): a new version asks for feedback again (bug #66).
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version),
    },
    // 127.0.0.1 (not ::1 only): Spotify login accepts only http://127.0.0.1 redirects in development.
    server: { proxy, host: '127.0.0.1' },
    preview: { proxy, host: '127.0.0.1' },
  }
})
