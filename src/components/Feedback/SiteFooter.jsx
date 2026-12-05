import { ArrowUp, Mail } from 'lucide-react'
import { Link } from '../../utils/route.jsx'
import { LEGAL } from '../../legal.js'
import { openFeedback } from './FeedbackDialog.jsx'

const PAGES = [['home', 'Home'], ['forecast', 'Forecast'], ['map', 'Weather Map'], ['music', 'Music'], ['settings', 'Settings']]

/**
 * Site footer (bug #58): big EUTOPIA WEATHER name, page links, feedback, legal, contact, data credits.
 * The credits are required by the data licences (Open-Meteo CC BY 4.0, OpenStreetMap ODbL, RainViewer).
 */
export default function SiteFooter({ onNavigate }) {
  const top = () => window.scrollTo({ top: 0, behavior: 'smooth' })
  return (
    <footer className="site-footer">
      <div className="sf-top">
        <h2 className="sf-name" aria-label="EUTOPIA Weather">EUTOPIA WEATHER</h2>
        <nav className="sf-links" aria-label="Footer">
          {PAGES.map(([id, label]) => <button key={id} type="button" onClick={() => onNavigate(id)}>{label}</button>)}
          <button type="button" onClick={openFeedback}>Feedback</button>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </div>
      <div className="sf-bottom">
        <p>
          © {new Date().getFullYear()} EUTOPIA Weather. Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>
          {' '}· Radar by <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer</a>
          {' '}· Maps © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
        </p>
        <div className="sf-actions">
          <a className="sf-mail" href={`mailto:${LEGAL.contact}`}><Mail size={15} aria-hidden="true" /> {LEGAL.contact}</a>
          <button type="button" className="sf-up" onClick={top} aria-label="Back to top"><ArrowUp size={18} /></button>
        </div>
      </div>
    </footer>
  )
}
