import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Eye, FlaskConical, Settings, WifiOff, TriangleAlert, RotateCw, Search, LocateFixed, Loader2, CloudOff } from 'lucide-react'
import Atmosphere from './components/WeatherAnimations/Atmosphere.jsx'
import Navigation, { Logo } from './components/Navigation/Navigation.jsx'
import LocationSearch from './components/LocationSearch/LocationSearch.jsx'
import LocationStatus from './components/Location/LocationStatus.jsx'
import FavouritesBar from './components/LocationSearch/FavouritesBar.jsx'
import WeatherDashboard, { DashboardSkeleton } from './components/WeatherDashboard/WeatherDashboard.jsx'
import { MiniPlayer } from './components/MusicPlayer/parts.jsx'
import AccountMenu from './components/Account/AccountMenu.jsx'
import { useAuth } from './hooks/useAuth.jsx'
import { useFeatures } from './hooks/useFeatures.jsx'
import { navigate } from './utils/route.jsx'
import { useSettings } from './hooks/useSettings.jsx'
import { useLocation } from './hooks/useLocation.js'
import { useWeather } from './hooks/useWeather.js'
import { useSky } from './sky/useSky.js'
import { classifyCurrent } from './engines/weatherClassifier.js'
import { resolveTheme, applyPalette } from './engines/weatherThemeEngine.js'
import * as fmt from './utils/format.js'
import { coordLabel } from './utils/location.js'
import SiteFooter from './components/Feedback/SiteFooter.jsx'
import FeaturedFeedback from './components/Feedback/FeaturedFeedback.jsx'
import FeedbackDialog from './components/Feedback/FeedbackDialog.jsx'

// The 3D weather map (MapLibre GL) is only needed on the map view, so it loads on demand.
const AdjustMap = lazy(() => import('./components/Location/AdjustMap.jsx'))
const WeatherMap = lazy(() => import('./components/WeatherMap/WeatherMap.jsx'))
// The interactive forecast (and its chart library) also loads on demand.
const ForecastView = lazy(() => import('./components/WeatherDashboard/ForecastView.jsx'))

const WallpapersPage = lazy(() => import('./components/Wallpapers/WallpapersPage.jsx'))
const MusicView = lazy(() => import('./components/MusicPlayer/MusicView.jsx'))
const SettingsView = lazy(() => import('./components/Settings/SettingsView.jsx'))
const FirstChoice = lazy(() => import('./components/Wallpapers/FirstChoice.jsx')) // switched off: admin panel → Features → Wallpaper questions

function Welcome({ geo, onSearch, onLocate }) {
  const locating = geo.status === 'locating'
  return (
    <div className="view center-state">
      <Logo />
      <h1>Experience the weather,<br />don’t just forecast it.</h1>
      {locating
        ? <p><Loader2 size={16} className="spin" aria-hidden="true" /> Waiting for your location — your browser may ask for permission.</p>
        : <p>{geo.message || 'Choose a place to step into its sky.'}</p>}
      <div className="center-actions">
        <button className="btn btn-accent" onClick={onSearch}><Search size={15} aria-hidden="true" /> Search for a city</button>
        {!locating && <button className="btn btn-ghost" onClick={onLocate}><LocateFixed size={15} aria-hidden="true" /> Use my location</button>}
      </div>
    </div>
  )
}

function ErrorState({ error, onRetry, onSearch }) {
  return (
    <div className="view center-state" role="alert">
      <CloudOff size={40} strokeWidth={1.2} aria-hidden="true" />
      <h1>Live weather is unavailable</h1>
      <p>{error?.message || 'Something went wrong while loading the weather.'}</p>
      <div className="center-actions">
        <button className="btn btn-accent" onClick={onRetry}><RotateCw size={15} aria-hidden="true" /> Try again</button>
        <button className="btn btn-ghost" onClick={onSearch}><Search size={15} aria-hidden="true" /> Choose another city</button>
      </div>
    </div>
  )
}

export default function App({ initialView = 'home' }) {
  const { settings, sim, setSim } = useSettings()
  const { user, sync, enabled } = useAuth()
  const { can, asUser, viewAsUser } = useFeatures()
  const walls = can('wallpapers')
  const {
    location, setLocation, locate, geo, recents, favourites, isFavourite, toggleFavourite, removeFavourite,
    pinned, togglePin, adjust, suggestion, acceptSuggestion, dismissSuggestion,
  } = useLocation()
  const [adjusting, setAdjusting] = useState(false)
  const weather = useWeather(location, settings.refreshMin)
  const { data } = weather
  const [asked, setView] = useState(initialView)
  const view = asked === 'wallpapers' && !walls ? 'home' : asked // hidden until the admin check has passed
  const [settingsFocus, setSettingsFocus] = useState(null)
  const [wallFocus, setWallFocus] = useState(null)
  const [searchFocus, setSearchFocus] = useState(0) // bump to focus the search bar

  // Re-run classification every minute so sunrise / sunset / nightfall arrive on time.
  const [minute, setMinute] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setMinute((m) => m + 1), 60000)
    return () => clearInterval(id)
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const live = useMemo(() => (data ? classifyCurrent(data.current) : null), [data, minute])
  // While a new city loads, hold the previous sky instead of snapping to a blank one.
  const lastLive = useRef(null)
  if (live) lastLive.current = live
  const sky = live || (weather.status === 'loading' ? lastLive.current : null)

  const simulated = Boolean(sim.env)
  const envId = simulated ? sim.env : sky?.env || 'idle'
  const isNight = simulated
    ? sim.time === 'night' || (sim.time === 'auto' && Boolean(sky?.isNight))
    : Boolean(sky?.isNight)
  const resolved = useMemo(() => resolveTheme(envId, isNight), [envId, isNight])
  useEffect(() => { applyPalette(resolved) }, [resolved])

  const { state: skyNow, aq, scrubbing } = useSky({ data, env: simulated ? sim.env : sky?.baseEnv || 'idle', sim: simulated ? sim : null, location })

  // A forecast day's music mood, when the user opens Music from the Forecast page; null follows the live sky.
  const [musicMood, setMusicMood] = useState(null)
  const changeView = (v) => { setView(v); setMusicMood(null); window.scrollTo({ top: 0 }) }
  // A Home tile (metric, hour or day) opens Forecast at the matching section, with that item selected.
  const [forecastFocus, setForecastFocus] = useState(null)
  const openForecast = (focus) => { changeView('forecast'); setForecastFocus(focus) }
  const openSearch = () => { window.scrollTo({ top: 0 }); setSearchFocus((n) => n + 1) }
  // Android app back button (nativeSetup.js): from any other page, back goes to Home first.
  const viewRef = useRef(view)
  viewRef.current = view
  useEffect(() => {
    const onBack = (e) => { if (e.defaultPrevented) return; /* a full screen or dialog just closed */ if (viewRef.current !== 'home') { e.preventDefault(); changeView('home') } }
    window.addEventListener('eutopia:back', onBack)
    return () => window.removeEventListener('eutopia:back', onBack)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const weatherView = (render) => {
    if (!location) return <Welcome geo={geo} onSearch={openSearch} onLocate={locate} />
    if (data && live) return render()
    if (weather.status === 'error') return <ErrorState error={weather.error} onRetry={weather.refresh} onSearch={openSearch} />
    return <DashboardSkeleton />
  }

  let content
  if (view === 'home') {
    content = weatherView(() => (
      <WeatherDashboard
        onOpenAlerts={() => { changeView('settings'); setSettingsFocus('set-alerts') }}
        data={data} live={live} resolved={resolved} simulated={simulated}
        units={settings.units} h12={settings.h12}
        refreshing={weather.refreshing} onRefresh={weather.refresh} onOpenMusic={() => changeView('music')} onOpenForecast={openForecast}
        aq={aq} sky={skyNow} onOpenWalls={walls ? (pick) => { changeView('wallpapers'); setWallFocus({ recipe: pick.recipe }) } : null}
        alerts={can('notifications')}
        locationStatus={(
          <LocationStatus location={location} geo={geo} pinned={pinned} onRetry={locate} onTogglePin={() => togglePin(data.location)} onAdjust={() => setAdjusting(true)} />
        )}
        isFavourite={isFavourite(data.location)} onToggleFavourite={() => toggleFavourite(data.location)}
      />
    ))
  } else if (view === 'forecast') {
    content = weatherView(() => (
      <Suspense fallback={<DashboardSkeleton />}>
        <ForecastView data={data} units={settings.units} h12={settings.h12} focus={forecastFocus} onFocusDone={() => setForecastFocus(null)} />
      </Suspense>
    ))
  } else if (view === 'map') {
    content = (
      <Suspense fallback={<div className="wmap"><div className="skeleton sk-panel" style={{ height: '100%' }} /></div>}>
        <WeatherMap
          location={data?.location || location} h12={settings.h12}
          onOpenForecast={(lat, lon) => { setLocation({ lat, lon, name: null, isCoords: true, label: coordLabel(lat, lon) }); changeView('forecast') }}
        />
      </Suspense>
    )
  } else if (view === 'music') {
    content = <Suspense fallback={<div className="view"><div className="skeleton" style={{ height: 380, borderRadius: 26 }} /></div>}><MusicView sky={skyNow} resolved={resolved} simulated={simulated} override={musicMood} data={data} /></Suspense>
  } else if (view === 'wallpapers') {
    content = (
      <Suspense fallback={<div className="view walls"><div className="wall-grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton wall-skel" />)}</div></div>}>
        <WallpapersPage data={data} env={simulated ? sim.env : sky?.baseEnv} location={location} aqi={aq?.now?.usAqi} focus={wallFocus} onFocusDone={() => setWallFocus(null)} />
      </Suspense>
    )
  } else {
    content = (
      <Suspense fallback={<div className="view"><div className="skeleton" style={{ height: 380, borderRadius: 26 }} /></div>}><SettingsView data={data} liveLabel={live?.label} location={location} geo={geo} onLocate={locate} onSearch={openSearch} focus={settingsFocus} onFocused={() => setSettingsFocus(null)} /></Suspense>
    )
  }

  const updatedAt = data ? fmt.time(Math.floor(data.fetchedAt / 1000), data.tzOffset, settings.h12) : null

  return (
    <div className="app">
      <Atmosphere waiting={!weather.data && !weather.error} state={skyNow} scrubbing={scrubbing} paused={view === 'map'} />
      <Navigation
        view={view} onChange={changeView} walls={walls}
        account={enabled ? <AccountMenu onSettings={() => changeView('settings')} onAlerts={can('notifications') ? () => { changeView('settings'); setSettingsFocus('set-alerts') } : null} />
          : <button className="btn btn-ghost nav-settings" onClick={() => changeView('settings')}><Settings size={16} aria-hidden="true" /> Settings</button>}
        search={(
          <LocationSearch
            onSelect={setLocation} onLocate={locate} geo={geo}
            recents={recents} favourites={favourites}
            currentLabel={data?.location.name} near={data?.location} busy={weather.status === 'loading'} focusSignal={searchFocus}
          />
        )}
      />

      <main className={view === 'map' ? 'main-map' : undefined}>
        <div className="banners" aria-live="polite">
          {asUser && (
            <div className="banner">
              <Eye size={15} aria-hidden="true" />
              <span><strong>Viewing as a normal user.</strong> This is what people without admin rights see.</span>
              <button className="btn btn-ghost" onClick={() => { viewAsUser(false); if (enabled) navigate('/admin/features') }}>Back to admin</button>
            </div>
          )}
          {simulated && (
            <div className="banner banner-sim">
              <FlaskConical size={15} aria-hidden="true" />
              <span><strong>Simulated environment — {resolved.label}.</strong> This is a preview, not the live weather.</span>
              <button className="btn btn-ghost" onClick={() => setSim({ env: null, time: 'day' })}>Return to live</button>
            </div>
          )}
          {suggestion && (
            <div className="banner">
              <LocateFixed size={15} aria-hidden="true" />
              <span>You seem to be somewhere else now (rough position{suggestion.accuracy ? `, ±${Math.max(1, Math.round(suggestion.accuracy / 1000))} km` : ''}). Show the weather there?</span>
              <button className="btn btn-ghost" onClick={acceptSuggestion}>Switch</button>
              <button className="btn btn-ghost" onClick={dismissSuggestion}>Stay here</button>
            </div>
          )}
          {!weather.online && (
            <div className="banner">
              <WifiOff size={15} aria-hidden="true" />
              <span>You’re offline.{updatedAt ? ` Showing the last live update from ${updatedAt}.` : ''} It will refresh when you reconnect.</span>
            </div>
          )}
          {weather.online && data && weather.error && (
            <div className="banner">
              <TriangleAlert size={15} aria-hidden="true" />
              <span>Couldn’t refresh: {weather.error.message} Showing data from {updatedAt}.</span>
              <button className="btn btn-ghost" onClick={weather.refresh}><RotateCw size={13} aria-hidden="true" /> Retry</button>
            </div>
          )}
        </div>

        {(view === 'home' || view === 'forecast') && (
          <FavouritesBar favourites={favourites} current={data?.location || location} onSelect={setLocation} onRemove={removeFavourite} />
        )}

        {/* The new page never waits for the old one to leave: that wait could get stuck and show nothing (#83). */}
        <div key={view} className="page-in">{content}</div>
        {view === 'home' && <FeaturedFeedback />}
        {view !== 'map' && <SiteFooter onNavigate={changeView} />}
      </main>
      {adjusting && location && (
        <Suspense fallback={null}>
          <AdjustMap location={location} onClose={() => setAdjusting(false)} onSave={(lat, lon) => { adjust(lat, lon); setAdjusting(false) }} />
        </Suspense>
      )}
      {walls && can('wallQuestions') && user && sync === 'saved' && view === 'home' && data && !simulated && <Suspense fallback={null}><FirstChoice data={data} env={sky?.baseEnv} location={location} aqi={aq?.now?.usAqi} onDone={() => changeView('wallpapers')} /></Suspense>}
      <FeedbackDialog city={data?.location?.name || ''} />

      {view !== 'music' && view !== 'map' && <MiniPlayer onOpen={() => changeView('music')} />}
    </div>
  )
}
