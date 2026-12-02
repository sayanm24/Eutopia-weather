# EUTOPIA — project brief

Immersive live-adaptive weather app. React 18 + Vite, framer-motion, Recharts, MapLibre GL.
Rule: every value shown comes from a live API; nothing is synthesised. Keys stay server-side (`server/routes.js` proxy).

## Data sources (all keyless except OpenWeather / WeatherAPI.com)
- Open-Meteo forecast (point + multi-location grids, pressure levels, models), marine, air quality
- RainViewer radar + infrared satellite tiles
- Place search: OSM Photon (autocomplete, every village/area/PIN/landmark, biased to user's location) +
  Nominatim (native-script queries only, ≤1 req/s); reverse-geocode names GPS fixes / map taps.
  Fallbacks: WeatherAPI.com → Open-Meteo geocoding → OpenWeather. Code: `src/services/placesApi.js`
- Music: "Play with" Spotify (Premium) or YouTube (free), choice in `hooks/useMusicService.js`.
  YouTube: `server/music.js` /api/music/youtube (key server-side, cached 24 h, daily unit guard, 1.5–9 min songs),
  official embedded player in a persistent floating dock. Spotify: `services/spotify.js`, browser-side PKCE login
  (SPOTIFY_CLIENT_ID, public; /api/music/status hands it out; callback /spotify/callback handled in main.jsx
  before render), search ≤10/request (paged), Web Playback SDK on desktop, Spotify Connect to the listener's app
  on phones (`usePlayer` gives Spotify the rest of the queue and follows its state). 2026 Dev Mode: owner needs
  Premium, ≤5 listeners added by email, GET /me has no `product` → Premium detected by playback refusal
  (account_error / 403) → auto-switch to YouTube. Other people's playlist items unreadable; no audio features.
  Jamendo + Audius removed 2026-12-02.
  Picks: `engines/musicMood.js` turns sky, rain tier (drizzle/steady/downpour/storm), feels-like, daypart
  (golden hour from real sunset), weekend, India season (monsoon / winter ghazal), festival weeks (lunar dates
  table 2025–27 — extend yearly) and rain due in ≤3 h into targets {energy, valence, acoustic, BPM} (shown in
  words + choose mood words), per-language YouTube queries and Spotify queries (`keyword genre:"filmi"` etc.,
  rain word per language). Ranking (`services/musicApi.js`): source relevance + on-device taste + session
  no-repeat + 3 "New" discovery slots. Languages asked once. Learning per weather×daypart (`utils/musicTaste.js`;
  skip <30 s = −, ≥70 % or like = +; like on Spotify also saves to their library). Home card = same profile.
- Accounts (optional, 2026-12-03): Firebase Auth (email+password with verification/reset, Google popup →
  redirect fallback) + Firestore `users/{uid}` {settings, favourites, musicLangs, musicService, liked, updatedAt}.
  Config = public `VITE_FIREBASE_*` (build-time; empty → sign-in hidden); SDK lazy-loaded (`services/firebase.js`).
  `hooks/useAuth.jsx` (provider, dialog state), `services/userSync.js` (on sign-in cloud wins, missing keys
  uploaded, likes merged; then `save()` → debounced setDoc mergeFields). `utils/storage.js` `onSaved` pub/sub;
  hooks apply `from:'cloud'` values live. UI: `components/Account/` (topbar avatar menu, AuthDialog, delete
  account). Rules in `firestore.rules` (own doc only, whitelisted keys). Skip/play taste stays on device.
- OpenFreeMap vector styles (liberty, dark) · Esri World Imagery · AWS Terrarium DEM

## Done
- Forecast page: interactive dashboard (`src/components/Forecast/`, `useForecastExplorer`)
- Settings redesign (sidebar / sticky tab strip), banners cleaned up. Changes preview live; persisted only via the sticky Save bar (Save / Discard / Defaults, beforeunload warning) — `useSettings` keeps `saved` vs `settings`.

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
Deploy: live on Vercel (https://eutopia-weather.vercel.app): `vercel.json` rewrites /api/* → `api/handler.js` (same handlers as server/index.js) and SPA fallback (covers /spotify/callback). Keys = Vercel env vars. `render.yaml` kept as an alternative.
Accounts need the Firebase project's VITE_FIREBASE_* in `.env` + Vercel env, rules published, domains authorized. Cache is in-memory (resets on restart); a paid `OPEN_METEO_API_KEY` raises grid size to 2000 points.
