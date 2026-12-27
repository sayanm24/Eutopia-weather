import { ArrowLeft } from 'lucide-react'
import { Logo } from '../Navigation/Navigation.jsx'
import { COOKIES_UPDATED, COOKIES_VERSION, LEGAL, TERMS_VERSION } from '../../legal.js'
import { Link } from '../../utils/route.jsx'
import { useFeatures } from '../../hooks/useFeatures.jsx'

const Mail = () => <a href={`mailto:${LEGAL.contact}`}>{LEGAL.contact}</a>

function Privacy() {
  const walls = useFeatures().can('wallpapers')
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="legal-meta">Last updated {LEGAL.updated} · Version {TERMS_VERSION}</p>

      <p>
        This policy explains what {LEGAL.operator} (“we”, “us”) collects when you use the {LEGAL.site} at {LEGAL.url},
        why, who can see it and how long it is kept. SkyHaze shows live weather and plays
        music that suits it. SkyHaze was called EUTOPIA until December 2026; your account, places and songs carry over.
        To use it you must sign in, and while you are signed in we keep a record of how you use the app,
        described in full under “What we record” below. We are the data fiduciary for this information under
        India’s Digital Personal Data Protection Act, 2023. We do not sell your data and we do not show ads.
        If anything here is unclear, write to us at <Mail />.
      </p>

      <h2 id="what-we-record">What we record</h2>
      <p>
        <strong>Every signed-in user’s activity is recorded. There is no setting to turn this off.</strong> It is
        stored in your account, one entry per day, and kept for as long as your account exists. We record:
      </p>
      <ul>
        <li><strong>Every song you play or skip:</strong> its title, artist, how many seconds you listened, whether you skipped it, whether it came from YouTube or Spotify, the time, the song’s length and language, where you started it (a mix, a search, a playlist or your liked songs), and the kind of weather at that moment (for example “rain, evening”; never your place).</li>
        <li><strong>When you listen:</strong> how many minutes of music you played in each hour of the day.</li>
        <li><strong>Time in the app:</strong> minutes the app was open and on screen each day (time in a hidden tab is not counted).</li>
        <li><strong>Music time:</strong> minutes of music played each day.</li>
        <li><strong>Your profile:</strong> email address, name, how you sign in (Google or email), when you created your account, when you were last active, and when you accepted these terms.</li>
      </ul>
      <p>
        <strong>Who sees it:</strong> SkyHaze’s administrators can view it, per user and in totals, in a private
        admin panel. We use it to understand how the app is used, to improve music picks and to run the service.
        It is not shared with anyone else, except the service providers below that store and process it for us.
      </p>
      <p>
        <strong>How long:</strong> linked to you until you delete your account. Deleting your account (account
        menu → Delete account) permanently removes your name, email address, favourite places, settings and song
        preferences, and your sign-in. The usage figures in this record (songs played and skipped, listening and
        app time) are kept in anonymous form, with nothing that identifies you, so our overall statistics stay
        accurate. If you sign up again later, even with the same email address, you start a new, separate
        account; it is never joined to the deleted one.
      </p>

      <h2 id="listening">How your listening shapes your picks</h2>
      <p>
        The songs you finish, repeat, like and skip, and your “More like this” and “Not for me” choices, are used to
        choose and order your music and to show a reason next to a song. This taste profile is kept on your device and
        in your account, so your devices agree. You can switch it off in Settings → Privacy &amp; data → Learn from my
        listening. Nothing new is learned then, nothing learned is used, and your later plays are left out of the
        shared patterns below. The activity record above continues.
      </p>
      <p>
        <strong>Shared patterns.</strong> We sometimes study the play history of all listeners together, without names,
        emails, places, dates or clock times, to find songs and artists that people enjoy together. Only patterns seen
        from at least 3 listeners are used on the website. They never show what one person played.
      </p>
      <p>
        <strong>Searches that find nothing.</strong> Only if you agree, we count the words of a music search that found
        nothing, so we know what is missing. The count holds the words, the language and the service. It does not hold
        who searched, when or where. Words that look like an email address, a phone number or a link are never counted.
        You can change this in Settings at any time.
      </p>

      <h2 id="alerts">Weather alerts</h2>
      <p>
        Only if you tap “Turn on alerts” and allow notifications, we store for each browser: its push address, an
        area rounded to about 11 km, your time zone, your alert choices, and which alerts were sent (so they don’t
        repeat). Our server uses the area to check the forecast, and Google Firebase Cloud Messaging and your browser’s
        maker deliver the alert. Turning alerts off, signing out or deleting your account deletes this. So does not
        opening SkyHaze for 90 days.
      </p>

      {walls && <>
      <h2 id="wallpapers">Wallpapers and photos</h2>
      <p>
        Wallpapers are drawn on your device. Your style choices and saved wallpapers are kept in your account so they
        follow you; a saved wallpaper is a small recipe (style, weather, colours, and sun and moon position), not a
        picture. Photos you open in Create are processed on your device and are never uploaded, and the location stored
        inside a photo is removed from anything you save or share. The optional depth effect downloads a model file from
        Hugging Face and jsDelivr, which see your internet address but not your photo.
      </p>
      </>}

      <h2 id="google">YouTube API Services and your Google account</h2>
      <p>
        SkyHaze uses YouTube API Services to find and play music. By using the music features you also agree to the{' '}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>, and Google
        handles data under the <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>.
      </p>
      <p>
        If you choose “Connect Google” (where available), Google asks you for read-only access to your YouTube playlists
        and liked videos. We use it only to show those lists and play them in YouTube’s player. The permission is kept in
        the memory of the open page. It is not saved, not sent to our server, not used for ads, not sold, and not given to
        any AI model. We can’t change anything in your account. “Disconnect and forget” ends the permission and clears what
        was read; you can also remove it on <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">Google’s permissions page</a>.
        SkyHaze’s use of information received from Google APIs follows the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
        including the Limited Use requirements.
      </p>

      <h2>Feedback you send us</h2>
      <p>
        If you send feedback, we store your rating, the topic, your message, your first name, the city you were
        viewing, whether you use the website or the Android app, and the date. Only we can read it. We show a
        message inside the app (with your first name, city, month and rating) only if you tick the box allowing
        it, and only if we choose to; we can take it down at any time, and you can ask us to. If you delete your
        account, your name and city are removed from your feedback and it is no longer shown.
      </p>

      <h2>Spotify access requests</h2>
      <p>
        If you ask for Spotify access, we store the name and email address of your Spotify account with your request,
        so we can add your account in Spotify’s developer dashboard (Spotify requires this). Only we can read it. We
        delete the request when you delete your account; you can also ask us to remove it.
      </p>

      <h2>Other information we keep in your account</h2>
      <ul>
        <li>Your settings, favourite places, preferred song languages, chosen music service, liked songs, taste profile, Home card layout{walls ? ', wallpaper choices and saved wallpapers' : ' and look preferences you saved'}, so they follow you to every device.</li>
      </ul>

      <h2>Information that stays on your device</h2>
      <ul>
        <li>Your location. If you allow it, your device’s position is used to show the weather where you are. It is sent to the weather, map and place-search services below to get that weather, but we do not store it in your account (places you save as favourites are stored, and alerts store a rounded area if you turn them on). SkyHaze checks your position again when you come back to the page.</li>
        <li>Photos you use in Create, YouTube playlists you add by link, beats you tapped, recent searches, volume and your Spotify login (Spotify tokens never leave your browser).</li>
      </ul>
      <p>SkyHaze sets no cookies of its own. The <Link to="/cookies">Cookie Policy</Link> lists everything kept on your device and the cookies YouTube, Google and Spotify may set.</p>

      <h2>Services that process data for us</h2>
      <ul>
        <li><strong>Google Firebase</strong>: sign-in, the database that holds your account and activity record, and delivery of weather alerts.</li>
        <li><strong>Vercel</strong>: hosts the website and the server that fetches weather and music for you.</li>
        <li><strong>Weather, map and place data</strong>: Open-Meteo, OpenWeather, WeatherAPI.com, RainViewer, OpenStreetMap (Photon and Nominatim), BigDataCloud, OpenFreeMap and Esri receive the places or coordinates you look at, never your name or email.</li>
        <li><strong>Song beats</strong>: to move the player’s light with the music, our server asks MusicBrainz and AcousticBrainz about the title, artist and length of the song playing. Nothing about you is sent.</li>
        <li><strong>YouTube (Google) and Spotify</strong>: play your music under their own terms and privacy policies. Spotify only if you choose to connect your Spotify account.</li>
        <li><strong>Apple (iTunes Search)</strong>: receives the words you type in the music search, to suggest song names. Never your name, email or location.</li>
      </ul>

      <h2>Your rights</h2>
      <p>Under the Digital Personal Data Protection Act, 2023 you may:</p>
      <ul>
        <li>ask for a summary of the personal data we hold about you and how it is used;</li>
        <li>ask us to correct or complete it;</li>
        <li>erase it: delete your account in the app at any time, or ask us to do it (anonymous usage figures are kept, as described above);</li>
        <li>withdraw your consent: alerts, search counts, personal picks and Google access can each be switched off on their own. Because the activity record is part of how the service works, withdrawing consent means deleting your account;</li>
        <li>nominate someone to exercise these rights for you in case of death or incapacity;</li>
        <li>raise a grievance with us, and if you are not satisfied with our answer, with the Data Protection Board of India.</li>
      </ul>

      <h2 id="grievance">Grievance officer and contact</h2>
      <p>
        For any question, request or complaint about your data, write to our grievance contact at <Mail /> with the
        email address of your account. We will acknowledge your message and respond as quickly as we can, and in
        any case within the time the law requires.
      </p>

      <h2>Age</h2>
      <p>SkyHaze is only for people aged 18 or over. We do not knowingly collect data from anyone younger; if you believe a child has an account, tell us and we will delete it.</p>

      <h2>Security</h2>
      <p>All traffic is encrypted (HTTPS). Database rules allow each user to read and write only their own account; only administrators can read other users’ data, and nobody can make themselves an administrator from the app.</p>

      <h2>Changes</h2>
      <p>If we change this policy in a meaningful way we update the version above and ask you to accept it again before you continue using SkyHaze.</p>
    </>
  )
}

function Cookies() {
  return (
    <>
      <h1>Cookie Policy</h1>
      <p className="legal-meta">Last updated {COOKIES_UPDATED} · Version {COOKIES_VERSION}</p>

      <p>
        Cookies are small files a website saves in your browser. Browsers also offer similar storage (local
        storage, session storage and IndexedDB) that works the same way. This page lists everything the{' '}
        {LEGAL.site} at {LEGAL.url} and our Android app keep on your device, and the cookies other services may set.
      </p>

      <h2>In short</h2>
      <ul>
        <li><strong>SkyHaze sets no cookies of its own.</strong></li>
        <li>We use no advertising cookies, and no analytics or marketing cookies from anyone.</li>
        <li>We keep your sign-in, settings and music data in your browser’s storage so the app works.</li>
        <li>YouTube, Google and Spotify may set their own cookies when you play music or sign in with them.</li>
      </ul>
      <p>
        Your activity (songs played and skipped, listening and app time) is recorded in your account, not
        through cookies. The <Link to="/privacy#what-we-record">Privacy Policy</Link> explains that record.
      </p>

      <h2>What SkyHaze stores on your device</h2>
      <p>All of this is needed for the app to work. None of it is used for ads or shared with anyone.</p>
      <ul>
        <li><strong>Sign-in (IndexedDB, by Google Firebase):</strong> keeps you signed in between visits. Removed when you sign out.</li>
        <li><strong>Settings and places (local storage, “eutopia.”):</strong> your settings, favourite and last-viewed places, recent searches, song languages, chosen music service, volume and player position. Settings, favourites, song languages and music service are also saved in your account so they follow you to other devices.</li>
        <li><strong>Music (local storage):</strong> the taste profile that tunes music picks, YouTube playlists you added by link, beats you tapped, and recent YouTube search results (kept up to 3 days) so the app does not search again.</li>
        <li><strong>Spotify login (local and session storage):</strong> only if you connect Spotify. Your Spotify tokens, top artists and playlists stay in your browser and are never sent to our server.</li>
        {useFeatures().can('wallpapers') ? <li><strong>Wallpapers (local storage):</strong> your choices and saved wallpaper recipes. If you use the depth effect in Create, your browser also keeps the model file so it isn’t downloaded again.</li> : <li><strong>Look preferences (local storage):</strong> choices about how SkyHaze looks, if you saved any.</li>}
        <li><strong>Alerts (local storage and IndexedDB, only if you turn them on):</strong> your choices and the browser’s push address.</li>
        <li><strong>Google access:</strong> if you connect Google, the permission stays in the page’s memory and is gone when you close it.</li>
        <li><strong>Cookie notice:</strong> remembers that you have seen the notice, so it is not shown again on this device.</li>
        <li><strong>App files (service worker cache, website only):</strong> a copy of the app’s own files so it opens faster and can be installed. It holds no personal data.</li>
      </ul>
      <p>
        These stay until you sign out, delete your account (which clears them on the device you use), or clear
        them in your browser.
      </p>

      <h2>Cookies set by other services</h2>
      <p>These services run under their own cookie and privacy policies. We do not read or control their cookies.</p>
      <ul>
        <li>
          <strong>YouTube (Google):</strong> music on SkyHaze plays in YouTube’s own player. When the player loads,
          YouTube may set cookies (for example YSC and VISITOR_INFO1_LIVE) to run playback, remember player
          preferences and protect against abuse. See <a href="https://policies.google.com/technologies/cookies" target="_blank" rel="noreferrer">How Google uses cookies</a>.
        </li>
        <li>
          <strong>Google sign-in:</strong> if you sign in with Google, Google’s sign-in window uses Google’s cookies.
          See <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google’s Privacy Policy</a>.
        </li>
        <li>
          <strong>Spotify:</strong> only if you connect Spotify. Its login page and player use Spotify’s cookies.
          See <a href="https://www.spotify.com/legal/cookies-policy/" target="_blank" rel="noreferrer">Spotify’s Cookie Policy</a>.
        </li>
      </ul>
      <p>Weather, map and place services receive the places you look at (see the Privacy Policy) but are not given any cookies by us.</p>

      <h2>Your choices</h2>
      <p>
        You can block or delete cookies and site data in your browser’s settings. Because SkyHaze only stores what
        it needs to work, blocking it has these effects:
      </p>
      <ul>
        <li>clearing SkyHaze’s site data signs you out and resets this device’s settings (those saved in your account come back when you sign in again);</li>
        <li>blocking third-party cookies can stop the YouTube player or Google sign-in from working;</li>
        <li>in the Android app, clearing the app’s storage or uninstalling it removes everything listed above.</li>
      </ul>

      <h2>Changes and contact</h2>
      <p>
        If we start using a new kind of cookie or storage we will update this page and its version, and show the
        cookie notice again. Questions: <Mail />.
      </p>
    </>
  )
}

function Terms() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p className="legal-meta">Last updated {LEGAL.updated} · Version {TERMS_VERSION}</p>

      <p>
        These terms are an agreement between you and {LEGAL.operator}, which runs the {LEGAL.site} at {LEGAL.url}.
        By creating an account or using SkyHaze you accept them, and the <Link to="/privacy">Privacy Policy</Link>,
        which forms part of them. If you do not agree, do not use SkyHaze.
      </p>

      <h2>1. Who can use SkyHaze</h2>
      <p>You must be at least 18 years old and able to enter into a binding contract under Indian law. You need an account to use the app; you are responsible for keeping your sign-in details safe and for what happens under your account. Give us a real email address.</p>

      <h2>2. Your activity is recorded</h2>
      <p>
        While you are signed in we record the songs you play and skip, when and how long you listen, and how long
        you use the app, and keep this linked to you until you delete your account (after which only anonymous figures remain). This is part of the service and cannot be
        switched off. You can switch off its use for your music picks in Settings. The full list is in the Privacy Policy under <Link to="/privacy#what-we-record">“What we record”</Link>.
      </p>

      <h2>3. The service</h2>
      <p>SkyHaze shows weather data from third-party providers, and plays music through YouTube or, if you connect it, your own Spotify Premium account. Forecasts, warnings and alerts can be wrong, late or missing, and an alert may not reach you. <strong>Do not rely on SkyHaze for decisions where safety, health or property is at stake</strong>. Follow official warnings from the India Meteorological Department and local authorities. We may change, pause or stop any feature at any time.</p>

      <h2>4. Music</h2>
      <p>Songs are played by YouTube’s and Spotify’s own players, under their terms of service. We do not host, copy or sell music. Spotify playback needs your own Spotify Premium account. By playing YouTube music you also agree to the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms of Service</a>.</p>

      <h2>5. Acceptable use</h2>
      <p>Do not misuse SkyHaze: no attempts to break, overload, scrape or reverse-engineer it or its server, to get around its limits or security, to access other people’s accounts or data, or to use it for anything unlawful. We may suspend or delete accounts that do.</p>

      <h2>6. Our content</h2>
      <p>The SkyHaze name, design and code belong to {LEGAL.operator}. Weather, map and music content belongs to its providers. You may use the app for your own personal, non-commercial use. Wallpapers you make here are yours to use and share for the same purposes. Only use photos in Create that are yours or that you have permission to use.</p>

      <h2>7. Ending your account</h2>
      <p>You can delete your account at any time from the account menu; your personal details and sign-in are deleted with it, and your activity record is kept only as anonymous usage figures. Signing up again creates a new account. We may suspend or close an account that breaks these terms, or close the service, with notice where reasonably possible.</p>

      <h2>8. No warranty, limited liability</h2>
      <p>SkyHaze is provided free of charge, “as is” and “as available”, without warranties of any kind. To the fullest extent the law allows, {LEGAL.operator} is not liable for any indirect or consequential loss, or for any loss arising from reliance on weather information, interruptions, or third-party services. Nothing in these terms limits liability that cannot be limited under Indian law.</p>

      <h2>9. Changes to these terms</h2>
      <p>When we change these terms in a meaningful way we update the version above and ask you to accept the new version before you continue.</p>

      <h2>10. Law and disputes</h2>
      <p>These terms are governed by the laws of India, and the courts of India have jurisdiction. Please contact us first: most problems can be solved quickly.</p>

      <h2>11. Contact and grievances</h2>
      <p>Questions, complaints and grievances: <Mail />.</p>
    </>
  )
}

/** /terms, /privacy and /cookies — readable without signing in. */
export default function LegalPage({ page }) {
  return (
    <div className="legal">
      <header className="legal-top">
        <Link to="/" className="legal-back"><ArrowLeft size={16} aria-hidden="true" /> Back to SkyHaze</Link>
        <Logo />
      </header>
      <article className="legal-body glass-strong">
        {page === 'terms' ? <Terms /> : page === 'cookies' ? <Cookies /> : <Privacy />}
        <nav className="legal-nav">
          {page !== 'privacy' && <Link to="/privacy">Read the Privacy Policy</Link>}
          {page !== 'terms' && <Link to="/terms">Read the Terms of Service</Link>}
          {page !== 'cookies' && <Link to="/cookies">Read the Cookie Policy</Link>}
        </nav>
      </article>
    </div>
  )
}
