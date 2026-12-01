import { Play, ArrowRight, ListMusic } from 'lucide-react'
import { classifyForecast } from '../../engines/weatherClassifier.js'
import { resolveTheme } from '../../engines/weatherThemeEngine.js'
import { useForecastExplorer } from '../../hooks/useForecastExplorer.jsx'
import { buildMusicProfile } from '../../engines/musicMood.js'
import * as fmt from '../../utils/format.js'
import { load } from '../../utils/storage.js'

/** Music mood for the selected day: today follows the live sky; other days follow their forecast conditions. */
export default function SoundOfTheSky({ resolved, onOpenMusic }) {
  const { day, isToday, tzFor, data } = useForecastExplorer()
  const dayName = isToday ? 'Today' : fmt.dayLong(day?.dt, tzFor(day))
  const theme = isToday || !day ? resolved : resolveTheme(classifyForecast(day).env, false)
  const mood = theme.music
  // Same engine as the Music page: that day's sky, local time and season (midday for future days).
  const at = isToday || !day ? Date.now() / 1000 : day.dt + 13 * 3600
  const languages = load('musicLangs', null) || undefined
  const profile = buildMusicProfile({
    env: theme.id, current: isToday ? data.current : null, sun: isToday ? data.current : day,
    tzOffset: tzFor(day), at, location: data.location, languages, hourly: isToday ? data.hourly : null,
  })

  return (
    <section className="panel glass mood sky-sound" aria-labelledby="sound-title">
      <header className="panel-head">
        <h2 id="sound-title">Sound of the sky</h2>
        <span className="panel-note">{dayName} · {theme.label}</span>
      </header>
      <div className="sky-sound-body">
        <div className="mood">
          <h3>{mood.title}</h3>
          <p>{mood.blurb}</p>
          <ul className="chips">{profile.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
        <ul className="sky-mixes" aria-label="Recommended mixes">
          {profile.mixes.map((m) => (
            <li key={m.id}><ListMusic size={14} aria-hidden="true" /><span>{m.name}</span></li>
          ))}
        </ul>
      </div>
      <button
        className="btn btn-accent"
        onClick={() => onOpenMusic(isToday ? null : { music: mood, envId: theme.id, at, label: `${dayName}’s forecast · ${theme.label}` })}
      >
        <Play size={15} aria-hidden="true" /> Listen to {isToday ? 'today’s' : `${dayName}’s`} mix <ArrowRight size={15} aria-hidden="true" />
      </button>
    </section>
  )
}
