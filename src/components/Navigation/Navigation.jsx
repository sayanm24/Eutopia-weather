import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Home, CalendarDays, Map, Music2, Settings, Wallpaper } from 'lucide-react'
import FestiveLogo from '../Festive/FestiveLogo.jsx'
import { isFestive } from '../../festive.js'

export const VIEWS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'forecast', label: 'Forecast', icon: CalendarDays },
  { id: 'map', label: 'Weather Map', short: 'Map', icon: Map },
  { id: 'music', label: 'Music', icon: Music2 },
  { id: 'wallpapers', label: 'Wallpapers', icon: Wallpaper },
]

export function Logo() {
  return (
    <span className="logo" aria-label="SkyHaze">
      {/* Same artwork as the Android app icon (resources/app-icon-source.png) */}
      {isFestive() ? <FestiveLogo /> : <img src="/logo-96.png" width="26" height="26" alt="" aria-hidden="true" />}
      <span>SKYHAZE</span>
    </span>
  )
}

/** True once the page has scrolled, so the top bar can turn solid over the content beneath it. */
function useScrolled(threshold = 8) {
  const [scrolled, setScrolled] = useState(() => window.scrollY > threshold)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > threshold)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [threshold])
  return scrolled
}

export default function Navigation({ view, onChange, search, account, settingsInMenu }) {
  const scrolled = useScrolled()
  return (
    <>
      <header className={`topbar${scrolled ? ' is-scrolled' : ''}${view === 'settings' ? ' on-settings' : ''}`}>
        <button className="logo-btn" onClick={() => onChange('home')} aria-label="SkyHaze home"><Logo /></button>
        <nav className="nav-desktop" aria-label="Main">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'active' : ''} onClick={() => onChange(v.id)} aria-current={view === v.id ? 'page' : undefined}>
              {view === v.id && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
              <span>{v.label}</span>
            </button>
          ))}
        </nav>
        <div className="topbar-end">
          <div className="topbar-search">{search}</div>
          {/* Signed-in users find Settings in the profile menu; without an account it has its own button. */}
          {!settingsInMenu && <button className={`icon-btn gear-btn${view === 'settings' ? ' is-on' : ''}`} onClick={() => onChange('settings')} aria-label="Settings" aria-current={view === 'settings' ? 'page' : undefined}><Settings size={20} strokeWidth={1.7} aria-hidden="true" /></button>}
          {account}
        </div>
      </header>

      <nav className="nav-mobile" aria-label="Main">
        {VIEWS.map(({ id, label, short, icon: Icon }) => (
          <button key={id} className={view === id ? 'active' : ''} onClick={() => onChange(id)} aria-current={view === id ? 'page' : undefined}>
            <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
            <span>{short || label}</span>
          </button>
        ))}
      </nav>
    </>
  )
}
