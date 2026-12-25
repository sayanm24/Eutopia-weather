import { useLayoutEffect, useRef } from 'react'
import { ArrowUp, Download, Mail, Smartphone } from 'lucide-react'
import { isNative } from '../../native.js'
import { Link } from '../../utils/route.jsx'
import { LEGAL } from '../../legal.js'
import { openFeedback } from './FeedbackDialog.jsx'
import { WordmarkSnow } from '../Festive/FestiveLogo.jsx'
import { isFestive } from '../../festive.js'

const PAGES = [['home', 'Home'], ['forecast', 'Forecast'], ['map', 'Weather Map'], ['music', 'Music'], ['wallpapers', 'Wallpapers'], ['settings', 'Settings']]

/**
 * Site footer (bug #58): big EUTOPIA WEATHER name, page links, feedback, legal, contact, data credits.
 * The credits are required by the data licences (Open-Meteo CC BY 4.0, OpenStreetMap ODbL, RainViewer).
 */
export default function SiteFooter({ onNavigate }) {
  const top = () => window.scrollTo({ top: 0, behavior: 'smooth' })
  // One line, always exactly the footer's width (#63/#67). The name is drawn as SVG text and the drawing is
  // scaled to the box, so phone font size and font loading can't push it off screen. The viewBox is fitted to
  // the text's real size (again once Sora 800 has loaded).
  const textRef = useRef(null)
  useLayoutEffect(() => {
    const t = textRef.current
    if (!t) return
    const fit = () => {
      try {
        const b = t.getBBox()
        if (b.width > 0) t.ownerSVGElement.setAttribute('viewBox', `${b.x} ${b.y} ${b.width} ${b.height}`)
      } catch { /* not laid out yet */ }
    }
    // Reading the size lays out the whole page, so it waits until the footer is nearly in view.
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      fit()
      document.fonts?.ready.then(fit)
      document.fonts?.addEventListener?.('loadingdone', fit)
    }, { rootMargin: '600px' })
    io.observe(t.ownerSVGElement)
    return () => { io.disconnect(); document.fonts?.removeEventListener?.('loadingdone', fit) }
  }, [])
  return (
    <footer className="site-footer">
      <div className="sf-top">
        <h2 className="sf-name">
          <svg viewBox="0 -74 1060 76" role="img" aria-label="SkyHaze">
            <text ref={textRef} x="0" y="0">SKYHAZE</text>
            {isFestive() && <WordmarkSnow />}
          </svg>
        </h2>
        <nav className="sf-links" aria-label="Footer">
          {PAGES.map(([id, label]) => <button key={id} type="button" onClick={() => onNavigate(id)}>{label}</button>)}
          <button type="button" onClick={openFeedback}>Feedback</button>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/cookies">Cookies</Link>
        </nav>
      </div>
      <div className="sf-bottom">
        <p>
          © {new Date().getFullYear()} SkyHaze by Eutopia Ventures. Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>
          {' '}· Radar by <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer</a>
          {' '}· Maps © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
        </p>
        <div className="sf-actions">
          <a className="sf-mail" href={`mailto:${LEGAL.contact}`}><Mail size={15} aria-hidden="true" /><span>{LEGAL.contact}</span></a>
          <button type="button" className="sf-up" onClick={top} aria-label="Back to top"><ArrowUp size={18} /></button>
        </div>
      </div>
      {/* #72: website only: the signed release APK (public/download/EUTOPIA.apk, copied by npm run app:release). */}
      {!isNative && (
        <div className="sf-app">
          <p><Smartphone size={18} aria-hidden="true" /> Download our Android app. It still carries our old name, EUTOPIA.</p>
          <a className="sf-app-btn" href="/download/EUTOPIA.apk" download="EUTOPIA.apk">
            <Download size={16} aria-hidden="true" /> Download for Android
          </a>
        </div>
      )}
    </footer>
  )
}
