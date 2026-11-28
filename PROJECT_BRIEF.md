# EUTOPIA — project brief

Immersive live-adaptive weather app. React 18 + Vite, framer-motion, Recharts, MapLibre GL.
Rule: every value shown comes from a live API; nothing is synthesised. Keys stay server-side (`server/routes.js` proxy).

## Data sources (all keyless except OpenWeather / WeatherAPI.com)
- Open-Meteo forecast (point + multi-location grids, pressure levels, models), marine, air quality
- RainViewer radar + infrared satellite tiles
- OpenFreeMap vector styles (liberty, dark) · Esri World Imagery · AWS Terrarium DEM

## Done
- Forecast page: interactive dashboard (`src/components/Forecast/`, `useForecastExplorer`)
- Settings redesign (sidebar / sticky tab strip), banners cleaned up

- Weather Map rebuilt (Windy-style, `src/components/WeatherMap/`): 3D globe/flat, Satellite/Hybrid/Map/Dark,
  3D terrain, 23 layers (wind/temp at 6 altitudes, rain, CAPE, clouds, pressure + isobars, waves, AQ, radar),
  7 forecast models, animated particles, timeline + play, legend, cursor readout, point meteogram + model comparison.
  Open-Meteo bills per location (10 vars = 1 call) → layers fetched in bundles, ~110-point grids, 429 auto-retry.

## Known limits
- RainViewer's infrared satellite feed is currently empty → layer shown as unavailable.
- Grids are coarse (~1–2° regional, ~22° global) and interpolated; not Windy's native model resolution.
- Not built (need paid keys): webcams, airport METAR, station obs, route planner.

## Next step
None pending. Optional: commit; finer grids would need a paid Open-Meteo plan or a server-side cache.
