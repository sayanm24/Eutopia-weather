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
- Forecast dashboard (`components/Forecast/`, `useForecastExplorer`). Settings: sidebar/tab strip, live preview, sticky Save bar (`useSettings` saved vs settings).
- Weather Map (`components/WeatherMap/`): 2D/3D toggle, Satellite/Hybrid/Map/Dark, 23 layers, 7 models, particles,
  timeline, legend, readout, meteogram + model comparison. Layers fetched in bundles (Open-Meteo bills per location), 429 retry.
  Waves land mask (`landMask.js`, lazy). Low-end phones: pixelRatio ≤1.5, ~1200 particles at 30 fps, no blur on map panels.
- Server grid cache (`server/gridCache.js`, `/api/grid`): global lattice 0.25°–15°, 1 h per-point cache, call budget
  coarsens grid; ~250–330 points/view; client falls back to direct Open-Meteo (~110 points).
- PWA: manifest, icons, `public/sw.js` (prod, app shell only). Prod server gzips + caches /assets 1 y.
- Sign-in required + tracking + admin (built 2026-12-03):
  `src/Root.jsx` routes: /terms, /privacy (public, `components/Legal/LegalPage.jsx`) → sign-in screen
  (`Account/Gate.jsx` + `AuthForm.jsx`, no guest mode) → Welcome terms checkbox (re-asked when `TERMS_VERSION`
  in `src/legal.js` changes; termsVersion + acceptedTermsAt on users/{uid}) → /admin (lazy) or App.
  No VITE_FIREBASE_* → app opens without the gate (local dev). Tiny router `utils/route.jsx` (navigate/usePath/Link).
  Tracking `services/tracking.js`: users/{uid}/days/{yyyy-mm-dd} {appSeconds (visible tab), musicSeconds,
  musicByHour, plays[{t,a,s,skip,src,at}]}, 15 s tick, flush 60 s / hide / sign-out; hooked in `usePlayer`.
  Profile (email, name, provider, createdAt, lastSeen) written by `userSync.startSync`. Delete account removes days too.
  Admin `components/Admin/` (Overview, Users table+search+sort, user detail, Music, Time; Recharts; 7/30/90 d).
  Admins = `admins/{uid}` {role:"admin"} made by hand; `firestore.rules` isAdmin() reads all users/days.
  Collection-group index on days.date in `firestore.indexes.json` (without it admin reads all days, filters locally).

## Known limits
- RainViewer infrared feed empty → layer shown as unavailable. Grids coarse-ish and interpolated.
- Not built (need paid keys): webcams, METAR, station obs, route planner.
- Firestore free tier ≈ 20k writes/day → ~300–500 daily active users (≈1 write/min/active user).
- Legal text drafted by Claude, not a lawyer — have it reviewed.

## Next step
Publish new `firestore.rules`; add days.date collection-group index; create admins/{uid} docs; redeploy Vercel.
Deploy: https://eutopia-weather.vercel.app — `vercel.json` rewrites /api/* → `api/handler.js` + SPA fallback.
Keys = Vercel env vars; Firebase project eutopia-weather-eb639 (VITE_FIREBASE_* in `.env` + Vercel, domains authorized).
