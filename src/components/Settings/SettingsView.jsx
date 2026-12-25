import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  SlidersHorizontal, MonitorSmartphone, Volume2, Clapperboard, ShieldCheck, Info, UserRound,
  LocateFixed, Search, MapPin, Navigation2, Trash2, Play, Radio, RotateCcw, Save, Check, Image as ImageIcon, Bell,
} from 'lucide-react'
import { useSettings } from '../../hooks/useSettings.jsx'
import { ENVIRONMENTS, THEMES } from '../../engines/weatherThemeEngine.js'
import { playThunder, unlockThunder } from '../../audio/thunder.js'
import { clearAll } from '../../utils/storage.js'
import { blockedSongs, unblock } from '../../utils/musicTaste.js'
import { LEVELS, LEVEL_INFO } from '../../sky/quality.js'
import { prefs as wallStore, usePrefs } from '../../wallpapers/store.js'
import { openFeedback } from '../Feedback/FeedbackDialog.jsx'
import WeatherGlyph from '../WeatherCards/WeatherGlyph.jsx'
import { placeName } from '../../utils/format.js'
import pkg from '../../../package.json'
import AccountSettings from '../Account/AccountSettings.jsx'

const AlertsSettings = lazy(() => import('./AlertsSettings.jsx'))

/** Songs marked "Not for me", with a way back. */
function BlockedSongs({ Row }) {
  const [list, setList] = useState(blockedSongs)
  const [open, setOpen] = useState(false)
  if (!list.length) return null
  return (
    <>
      <Row title="Songs marked Not for me" hint={`${list.length} ${list.length === 1 ? 'song is' : 'songs are'} left out of your mixes.`}>
        <button className="btn btn-ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
      </Row>
      {open && (
        <ul className="blocked-list">
          {list.map((s) => <li key={s.key}><span>{s.t}{s.a ? `, ${s.a}` : ''}</span><button className="btn btn-ghost" onClick={() => { unblock(s.key); setList(blockedSongs()) }}>Bring back</button></li>)}
        </ul>
      )}
    </>
  )
}

const SECTIONS = [
  { id: 'set-general', label: 'General', icon: SlidersHorizontal },
  { id: 'set-display', label: 'Display & motion', icon: MonitorSmartphone },
  { id: 'set-walls', label: 'Wallpapers', icon: ImageIcon },
  { id: 'set-alerts', label: 'Alerts', icon: Bell },
  { id: 'set-sound', label: 'Sound', icon: Volume2 },
  { id: 'set-preview', label: 'Scene preview', icon: Clapperboard },
  { id: 'set-account', label: 'Account', icon: UserRound },
  { id: 'set-privacy', label: 'Privacy & data', icon: ShieldCheck },
  { id: 'set-about', label: 'About', icon: Info },
]

const sceneName = (id) => (id === 'golden' ? 'Golden hour' : THEMES[id].label)
const SHORT_NAMES = { 'thunder-rain': 'Storm & rain', 'thunder-dry': 'Dry storm' }

function Segmented({ label, value, options, onChange }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={value === o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Switch({ on, onChange, label, disabled }) {
  return (
    <button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onChange}>
      <span />
    </button>
  )
}

function Row({ title, hint, children, stack = false }) {
  return (
    <div className={`set-row${stack ? ' stack' : ''}`}>
      <div className="set-label"><h3>{title}</h3>{hint && <p>{hint}</p>}</div>
      {children && <div className="set-control">{children}</div>}
    </div>
  )
}

function Section({ id, icon: Icon, title, desc, children }) {
  return (
    <section id={id} className="set-section" aria-labelledby={`${id}-title`}>
      <header className="set-section-head">
        <h2 id={`${id}-title`}><Icon size={16} strokeWidth={1.7} aria-hidden="true" />{title}</h2>
        {desc && <p>{desc}</p>}
      </header>
      <div className="set-card glass">{children}</div>
    </section>
  )
}

/**
 * The y position (viewport px) just below whatever is pinned to the top: the top bar, plus the
 * section tabs on narrow screens where they stick horizontally above the content.
 */
function pinnedBottom(nav) {
  const topbar = document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0
  const tabsPinned = nav && getComputedStyle(nav).display === 'flex'
  return tabsPinned ? Math.max(topbar, nav.getBoundingClientRect().bottom) : topbar
}

/** Tracks which section is under the pinned bars, so the navigation highlights what is actually on screen. */
function useActiveSection(navRef) {
  const [active, setActive] = useState(SECTIONS[0].id)
  const lockUntil = useRef(0) // after a click, keep the chosen tab while the smooth scroll runs
  const chosenRef = useRef(null)

  useEffect(() => {
    let frame = 0
    const compute = () => {
      frame = 0
      if (Date.now() < lockUntil.current) return
      const line = pinnedBottom(navRef.current) + 24
      let current = SECTIONS[0].id
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id)
        if (el && el.getBoundingClientRect().top <= line) current = s.id
      }
      // The last sections may never reach the line; at the very bottom the last one is in view.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = SECTIONS[SECTIONS.length - 1].id
      setActive(current)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(compute) }
    // When a tab-triggered scroll finishes, release the lock. Keep the tapped section if it is on screen
    // (near the page bottom it may not reach the top line); otherwise settle on what is actually in view.
    const settle = () => {
      if (!lockUntil.current) return
      lockUntil.current = 0
      const chosen = chosenRef.current && document.getElementById(chosenRef.current)?.getBoundingClientRect()
      if (chosen && chosen.top < window.innerHeight && chosen.bottom > pinnedBottom(navRef.current)) return
      schedule()
    }
    compute()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('scrollend', settle)
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('scrollend', settle)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [navRef])

  const select = (id) => {
    lockUntil.current = Date.now() + 1500 // fallback for browsers without the scrollend event
    chosenRef.current = id
    setActive(id)
    const el = document.getElementById(id)
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY - pinnedBottom(navRef.current) - 12
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }

  // Keep the active tab visible in the horizontally scrolling tab strip (scrolls the strip only, never the page).
  useEffect(() => {
    const nav = navRef.current
    const btn = nav?.querySelector('[aria-current="true"]')
    if (!nav || !btn || nav.scrollWidth <= nav.clientWidth) return
    nav.scrollTo({ left: btn.offsetLeft - nav.clientWidth / 2 + btn.offsetWidth / 2, behavior: 'smooth' })
  }, [active, navRef])

  return [active, select]
}

export default function SettingsView({ data, liveLabel, location, geo, onLocate, onSearch, onWallChoices, focus = null, onFocused }) {
  const { settings, update, sim, setSim, prefersReduced, level } = useSettings()
  const wallPrefs = usePrefs()
  const navRef = useRef(null)
  const [active, go] = useActiveSection(navRef)
  const [confirmClear, setConfirmClear] = useState(false)
  useEffect(() => { if (focus) { go(focus); onFocused?.() } }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleThunder = () => {
    const on = !settings.thunderSound
    if (on) unlockThunder() // this click is the user gesture that unlocks audio
    update({ thunderSound: on })
  }

  const place = location ? placeName(data?.location || location) || 'Current location' : null
  const reduced = settings.motion === 'reduced' || prefersReduced

  return (
    <div className="view settings">
      <header className="view-head">
        <h1>Settings</h1>
        <p>Choose how EUTOPIA measures, looks, sounds and updates.</p>
      </header>

      <div className="set-layout">
        <nav className="set-nav glass" aria-label="Settings sections" ref={navRef}>
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} className={active === id ? 'active' : ''} aria-current={active === id ? 'true' : undefined} onClick={() => go(id)}
              aria-label={label} title={label}>
              <Icon size={15} strokeWidth={1.7} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="set-sections">
          <Section id="set-general" icon={SlidersHorizontal} title="General" desc="Your location, units and how often the weather updates.">
            <div className="set-row set-location">
              <span className="set-loc-icon" aria-hidden="true">
                {location?.isGeo ? <Navigation2 size={16} /> : <MapPin size={16} />}
              </span>
              <div className="set-label">
                <h3>{place || 'No location selected'}</h3>
                <p>{geo.status === 'locating' ? 'Finding your location…' : geo.message || (location?.isGeo
                  ? `Using your device location${location.accuracy ? ` · accurate to ±${location.accuracy < 1000 ? `${location.accuracy} m` : `${(location.accuracy / 1000).toFixed(1)} km`}` : ''}`
                  : place ? 'Selected manually' : 'Search for a city or use your device location')}</p>
              </div>
              <div className="set-control">
                <button className="btn btn-ghost" onClick={onLocate} disabled={geo.status === 'locating'}>
                  <LocateFixed size={14} aria-hidden="true" /> {geo.status === 'locating' ? 'Locating…' : 'Use my location'}
                </button>
                <button className="btn btn-ghost" onClick={onSearch}><Search size={14} aria-hidden="true" /> Change</button>
              </div>
            </div>
            <Row title="Units" hint="Temperature, wind speed, visibility and pressure.">
              <Segmented label="Units" value={settings.units} onChange={(units) => update({ units })}
                options={[{ value: 'metric', label: 'Metric · °C' }, { value: 'imperial', label: 'Imperial · °F' }]} />
            </Row>
            <Row title="Time format">
              <Segmented label="Time format" value={settings.h12} onChange={(h12) => update({ h12 })}
                options={[{ value: false, label: '24-hour' }, { value: true, label: '12-hour' }]} />
            </Row>
            <Row title="Auto-refresh" hint="How often the weather updates while EUTOPIA is open.">
              <Segmented label="Auto-refresh interval" value={settings.refreshMin} onChange={(refreshMin) => update({ refreshMin })}
                options={[5, 10, 15, 30, 60].map((m) => ({ value: m, label: `${m} min` }))} />
            </Row>
          </Section>

          <Section id="set-display" icon={MonitorSmartphone} title="Display & motion" desc="Balance visual richness against battery and comfort.">
            <Row title="Animation quality" hint={settings.quality === 'auto' ? `${LEVEL_INFO.auto[1]}. Now: ${LEVEL_INFO[level][0]}.` : `${LEVEL_INFO[settings.quality]?.[1]}.`}>
              <Segmented label="Animation quality" value={settings.quality} onChange={(quality) => update({ quality })}
                options={['auto', ...LEVELS].map((value) => ({ value, label: LEVEL_INFO[value][0] }))} />
            </Row>
            <Row title="Tilt" hint="The sky shifts a little as you tilt your phone. Off until you turn it on.">
              <Switch on={settings.tilt} label="Tilt" onChange={async () => {
                // iPhones ask once before a page may read the motion sensor.
                const ask = window.DeviceOrientationEvent?.requestPermission
                if (!settings.tilt && ask && (await ask().catch(() => 'denied')) !== 'granted') return
                update({ tilt: !settings.tilt })
              }} />
            </Row>
            <Row title="Move with the music" hint="Sky, wallpapers and the player pulse gently with the song.">
              <Switch on={settings.pulse} label="Move with the music" onChange={() => update({ pulse: !settings.pulse })} />
            </Row>
            <Row title="Reduce motion" hint={prefersReduced ? 'On because your device asks for reduced motion.' : 'Pauses rain, snow, drifting clouds and lightning.'}>
              <Switch on={reduced} disabled={prefersReduced} label="Reduce motion"
                onChange={() => update({ motion: settings.motion === 'reduced' ? 'auto' : 'reduced' })} />
            </Row>
          </Section>

          <Section id="set-walls" icon={ImageIcon} title="Wallpapers" desc="What the Wallpapers tab makes for you.">
            <Row title="Your choices" hint="Styles, moods, colours, places and screen size.">
              <button className="btn btn-ghost" onClick={onWallChoices}>Change choices</button>
            </Row>
            {[['weather', 'Follow the weather'], ['time', 'Follow the time of day'], ['music', 'Follow your music'], ['festival', 'Festival wallpapers']].map(([k, title]) => (
              <Row key={k} title={title}><Switch on={Boolean(wallPrefs.follow?.[k])} label={title} onChange={() => wallStore.set({ ...wallPrefs, follow: { ...wallPrefs.follow, [k]: !wallPrefs.follow?.[k] } })} /></Row>
            ))}
          </Section>

          <Section id="set-alerts" icon={Bell} title="Alerts" desc="Rain, storms, heat and air, before they reach you.">
            <Suspense fallback={<div className="alert-intro" style={{ minHeight: 320 }} />}><AlertsSettings Row={Row} Switch={Switch} Segmented={Segmented} location={location} /></Suspense>
          </Section>

          <Section id="set-sound" icon={Volume2} title="Sound" desc="Ambient audio that follows the weather.">
            <Row title="Thunder" hint="A distant rumble after each lightning strike during storms.">
              <Switch on={settings.thunderSound} onChange={toggleThunder} label="Thunder sound" />
            </Row>
            <Row title="Volume">
              <label className="volume">
                <Volume2 size={16} aria-hidden="true" />
                <input type="range" min="0" max="1" step="0.05" value={settings.thunderVolume} disabled={!settings.thunderSound}
                  onChange={(e) => update({ thunderVolume: Number(e.target.value) })} aria-label="Thunder volume"
                  style={{ '--fill': `${settings.thunderVolume * 100}%` }} />
              </label>
              <button className="btn btn-ghost" disabled={!settings.thunderSound}
                onClick={() => { unlockThunder(); setTimeout(() => playThunder(settings.thunderVolume), 60) }}>
                <Play size={13} aria-hidden="true" /> Preview
              </button>
            </Row>
          </Section>

          <Section id="set-preview" icon={Clapperboard} title="Scene preview"
            desc="See how EUTOPIA looks in other weather. Only the scenery changes; every reading stays live.">
            <div className="set-row stack">
              <div className="set-label">
                <h3>Scene</h3>
                <p>{sim.env ? <>Previewing <strong>{sceneName(sim.env)}</strong>. Live weather is {liveLabel ? liveLabel.toLowerCase() : 'unavailable'}.</> : `Showing the live sky${liveLabel ? ` · ${liveLabel}` : ''}.`}</p>
              </div>
              <div className="scene-grid" role="radiogroup" aria-label="Scene">
                <button role="radio" aria-checked={!sim.env} className={!sim.env ? 'active live' : 'live'} onClick={() => setSim({ env: null, time: 'day' })}>
                  <Radio size={16} strokeWidth={1.6} aria-hidden="true" /><span>Live</span>
                </button>
                {ENVIRONMENTS.map((id) => (
                  <button key={id} role="radio" aria-checked={sim.env === id} className={sim.env === id ? 'active' : ''}
                    onClick={() => setSim((s) => ({ ...s, env: id }))} title={sceneName(id)} aria-label={sceneName(id)}>
                    <WeatherGlyph env={id} size={16} /><span>{SHORT_NAMES[id] || sceneName(id)}</span>
                  </button>
                ))}
              </div>
            </div>
            <Row title="Time of day" hint="Used while previewing a scene.">
              <Segmented label="Preview time of day" value={sim.time} onChange={(time) => setSim((s) => ({ ...s, time }))}
                options={[{ value: 'day', label: 'Day' }, { value: 'night', label: 'Night' }, { value: 'auto', label: 'Match live' }]} />
              {sim.env && (
                <button className="btn btn-ghost" onClick={() => setSim({ env: null, time: 'day' })}><RotateCcw size={13} aria-hidden="true" /> Back to live</button>
              )}
            </Row>
          </Section>

          <Section id="set-account" icon={UserRound} title="Account" desc="Your sign-in and password.">
            <AccountSettings Row={Row} />
          </Section>

          <Section id="set-privacy" icon={ShieldCheck} title="Privacy & data" desc="Everything EUTOPIA remembers stays in this browser.">
            <Row title="Device location" hint="Used only to look up the weather where you are. Your places and preferences are saved in this browser, not in an account." />
            <Row title="Learn from my listening" hint="Songs you finish, skip and like shape your picks. Off means nothing is learned and no For you mix is made.">
              <Switch on={settings.personal} label="Learn from my listening" onChange={() => update({ personal: !settings.personal })} />
            </Row>
            <Row title="Count searches that find nothing" hint="Only the words are counted, never who searched. It shows us which songs are missing.">
              <Switch on={settings.countMisses} label="Count searches that find nothing" onChange={() => update({ countMisses: !settings.countMisses })} />
            </Row>
            <BlockedSongs Row={Row} />
            <Row title="Saved data" hint="Your location, recent searches, favourites and preferences.">
              {confirmClear ? (
                <>
                  <span className="set-confirm">Clear everything and reload?</span>
                  <button className="btn btn-ghost" onClick={() => setConfirmClear(false)}>Cancel</button>
                  <button className="btn btn-danger" onClick={() => { clearAll(); window.location.reload() }}>
                    <Trash2 size={14} aria-hidden="true" /> Clear
                  </button>
                </>
              ) : (
                <button className="btn btn-ghost" onClick={() => setConfirmClear(true)}><Trash2 size={14} aria-hidden="true" /> Clear saved data</button>
              )}
            </Row>
          </Section>

          <Section id="set-about" icon={Info} title="About">
            <Row title="EUTOPIA" hint="Experience the weather, don’t just forecast it.">
              <span className="set-version">Version {pkg.version}</span>
            </Row>
            <Row title="Feedback" hint="Tell us what you like and what should be better.">
              <button className="btn btn-ghost" onClick={openFeedback}>Send feedback</button>
            </Row>
            <Row title="Weather data" hint="OpenWeather · Open-Meteo (CC BY 4.0) · RainViewer radar · Map © OpenStreetMap contributors · Music: Spotify, YouTube" />
          </Section>
        </div>
      </div>

      <SaveBar />
    </div>
  )
}

/** Changes preview at once; Save keeps them (on this device, and in the account when signed in), Discard goes back to the last saved settings. */
function SaveBar() {
  const { dirty, saveSettings, discardSettings, resetSettings } = useSettings()
  const [justSaved, setJustSaved] = useState(false)
  useEffect(() => {
    if (!justSaved) return
    const id = setTimeout(() => setJustSaved(false), 2500)
    return () => clearTimeout(id)
  }, [justSaved])
  useEffect(() => { if (dirty) setJustSaved(false) }, [dirty])

  return (
    <div className={`set-savebar glass-strong${dirty ? ' dirty' : ''}`} role="region" aria-label="Save settings">
      <p aria-live="polite">
        {dirty ? 'You have unsaved changes.' : justSaved ? <><Check size={15} aria-hidden="true" /> Settings saved.</> : 'All changes saved.'}
      </p>
      <div className="set-savebar-actions">
        <button type="button" className="btn btn-ghost" onClick={resetSettings} title="Back to EUTOPIA’s default settings (press Save to keep)">
          <RotateCcw size={14} aria-hidden="true" /> Defaults
        </button>
        <button type="button" className="btn btn-ghost" onClick={discardSettings} disabled={!dirty}>Discard</button>
        <button type="button" className="btn btn-accent" onClick={() => { saveSettings(); setJustSaved(true) }} disabled={!dirty}>
          <Save size={14} aria-hidden="true" /> Save settings
        </button>
      </div>
    </div>
  )
}
