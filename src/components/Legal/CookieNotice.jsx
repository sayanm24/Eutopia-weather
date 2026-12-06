import { useState } from 'react'
import { Cookie } from 'lucide-react'
import { COOKIES_VERSION } from '../../legal.js'
import { load, save } from '../../utils/storage.js'
import { Link } from '../../utils/route.jsx'

/**
 * Cookie notice (website only). EUTOPIA sets no cookies of its own and has no ads or analytics, so there is
 * nothing optional to switch off: the notice says what is stored and links to /cookies. Dismissed per device
 * ('eutopia.cookieNotice', not synced to the account); shown again when COOKIES_VERSION changes.
 */
export default function CookieNotice() {
  const [seen, setSeen] = useState(() => load('cookieNotice') === COOKIES_VERSION)
  if (seen) return null
  const close = () => { save('cookieNotice', COOKIES_VERSION); setSeen(true) }
  return (
    <section className="cookie-notice glass-strong" role="region" aria-label="Cookies">
      <Cookie size={20} className="cookie-icon" aria-hidden="true" />
      <p>
        EUTOPIA sets no cookies of its own and shows no ads. It keeps your sign-in and settings in this browser,
        and YouTube, Google and Spotify may set their own cookies when you play music or sign in.{' '}
        <Link to="/cookies">Cookie Policy</Link>
      </p>
      <button type="button" className="btn btn-accent" onClick={close}>Got it</button>
    </section>
  )
}
