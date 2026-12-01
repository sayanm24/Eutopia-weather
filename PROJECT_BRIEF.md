# EUTOPIA — project brief

Immersive live-adaptive weather app. React 18 + Vite, framer-motion, Recharts, MapLibre GL.
Rule: every value shown comes from a live API; nothing is synthesised. Keys stay server-side (`server/routes.js` proxy).

## Data sources (all keyless except OpenWeather / WeatherAPI.com)
- Open-Meteo forecast (point + multi-location grids, pressure levels, models), marine, air quality
- RainViewer radar + infrared satellite tiles
- Place search: OSM Photon (autocomplete, every village/area/PIN/landmark, biased to user's location) +
  Nominatim (native-script queries only, ≤1 req/s); reverse-geocode names GPS fixes / map taps.
  Fallbacks: WeatherAPI.com → Open-Meteo geocoding → OpenWeather. Code: `src/services/placesApi.js`
- Music (`server/music.js`, /api/music/*, keys server-side): YouTube Data API (any song, official embedded
  player in a persistent floating dock; search cached 24 h, daily unit guard, 1.5–9 min songs only) +
  Jamendo (needs JAMENDO_CLIENT_ID) or Audius fallback (keyless) for full background-playable tracks.
  Picks: `engines/musicMood.js` (sky + rain + feels-like + local daypart + weekend + India monsoon season →
  energy/valence/tempo targets, mixes, per-language YouTube queries) ranked in `services/musicApi.js`;
  skips/completions/likes learned per weather situation on-device (`utils/musicTaste.js`).
- OpenFreeMap vector styles (liberty, dark) · Esri World Imagery · AWS Terrarium DEM

## Done
- Forecast page: interactive dashboard (`src/components/Forecast/`, `useForecastExplorer`)
- Settings redesign (sidebar / sticky tab strip), banners cleaned up

- Weather Map rebuilt (Windy-style, `src/components/WeatherMap/`): 3D globe/flat, Satellite/Hybrid/Map/Dark,
  3D terrain, 23 layers (wind/temp at 6 altitudes, rain, CAPE, clouds, pressure + isobars, waves, AQ, radar),
  7 forecast models, animated particles, timeline + play, legend, cursor readout, point meteogram + model comparison.
  Open-Meteo bills per location (10 vars = 1 call) → layers fetched in bundles, 429 auto-retry.
- Server grid cache (`server/gridCache.js`, `/api/grid`, wired into Vite dev/preview + `server/index.js`):
  grids snapped to a global lattice (0.25°–15°), per-point 1 h cache, only missing points fetched,
  rolling call budget coarsens the grid instead of failing. ~250–330 points per view. Client falls back to
  direct Open-Meteo (~110 points) when `/api/grid` is absent (static hosting).

## Known limits
- RainViewer's infrared satellite feed is currently empty → layer shown as unavailable.
- Jamendo (checked 2026-12-02): key valid, but its search index is down — search/tags/any `order=` return 0,
  `lang` 500s; only unranked field filters work. Audius fallback serves full tracks meanwhile; no code change needed.
- Grids are still coarse-ish (~0.5–3° regional, 15° global) and interpolated; not Windy's native model resolution.
- Not built (need paid keys): webcams, airport METAR, station obs, route planner.

- Map: 3D terrain removed; Windy-style 2D/3D toggle (remembered; 2D default on low-power). North-up, no tilt/rotate.
- Waves/swell: land mask (`WeatherMap/landMask.js`, world-atlas land-50m, lazy) → particles + colours on sea only,
  land grey; coastal gaps filled from nearest sea node. Server skips |lat|>85 points (marine API 400s on poles).
- Low-end phones: map pixelRatio ≤1.5, small tile cache, no fades/MSAA; particles 30 fps, ~1200, hidden while
  panning/hidden tab; no backdrop blur on map panels (touch); sky animation paused on map view.
- PWA: `public/manifest.webmanifest`, PNG icons, `public/sw.js` (prod only; caches app shell, never API data);
  prod server gzips text + caches /assets for a year. Grid fetches retry transient errors with backoff.

## Next step
None pending. Cache is in-memory (resets on restart); a paid `OPEN_METEO_API_KEY` raises grid size to 2000 points.
