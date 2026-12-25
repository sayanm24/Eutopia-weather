// Vercel Function: the same /api/* server routes as server/index.js (map grid cache, music, keyed proxies),
// for deployments on Vercel, where there is no long-running Node server. vercel.json rewrites every
// /api/* request here; keys come from the project's Environment Variables and never reach the browser.
// The grid cache is in memory, so it lasts as long as a warm function instance.
import { applyCors, proxyRoutes } from '../server/routes.js'
import { createGridHandler } from '../server/gridCache.js'
import { createMusicHandler } from '../server/music.js'
import { createAlertsHandler } from '../server/alerts.js'

const routes = proxyRoutes(process.env)
const grid = createGridHandler(process.env)
const music = createMusicHandler(process.env)
const alerts = createAlertsHandler(process.env)

export default async function handler(req, res) {
  // vercel.json sends /api/<path>?<query> here as /api/handler?__p=<path>&<query>: restore the original URL.
  const url = new URL(req.url, 'http://localhost')
  const p = url.searchParams.get('__p')
  if (p != null) {
    url.searchParams.delete('__p')
    const qs = url.searchParams.toString()
    req.url = `/api/${p.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`
  }
  if (applyCors(req, res)) return
  try {
    if (await grid(req, res)) return
    if (await music(req, res)) return
    if (await alerts(req, res)) return
    const route = routes.find((r) => req.url.startsWith(r.prefix + '/'))
    if (!route) { res.writeHead(404, { 'content-type': 'application/json' }).end('{"message":"Unknown API route"}'); return }
    if (req.method !== 'GET') { res.writeHead(405).end(); return }
    const upstream = await fetch(route.target + route.rewrite(req.url), { signal: AbortSignal.timeout(15000) })
    const body = Buffer.from(await upstream.arrayBuffer())
    res.writeHead(upstream.status, { 'content-type': upstream.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' })
    res.end(body)
  } catch {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' })
    res.end('{"message":"Upstream request failed"}')
  }
}
