import { useEffect } from 'react'
import { CloudOff } from 'lucide-react'
import { ForecastExplorerProvider, useForecastExplorer } from '../../hooks/useForecastExplorer.jsx'
import ForecastHeader from '../Forecast/ForecastHeader.jsx'
import WeatherMetricsGrid from '../Forecast/WeatherMetricsGrid.jsx'
import HourlyForecastTimeline from '../Forecast/HourlyForecastTimeline.jsx'
import SevenDayForecast from '../Forecast/SevenDayForecast.jsx'
import TemperatureRangeChart from '../Forecast/TemperatureRangeChart.jsx'
import SelectedDayDetails from '../Forecast/SelectedDayDetails.jsx'
import WeatherInsights from '../Forecast/WeatherInsights.jsx'

function ForecastPage({ focus, onFocusDone }) {
  const { data, days, setMetric, setRange, selectDay, selectHour } = useForecastExplorer()

  // Arriving from a Home tile: select what was tapped, then bring its section into view.
  useEffect(() => {
    if (!focus || !days.length) return
    let target = null
    if (focus.type === 'metric') {
      target = `.mcard[data-metric="${focus.id}"]`
    } else if (focus.type === 'hour') {
      const hours = days.flatMap((d) => d.hours || [])
      const near = hours.reduce((b, h) => (!b || Math.abs(h.dt - focus.dt) < Math.abs(b.dt - focus.dt) ? h : b), null)
      if (near) selectHour(near.dt)
      target = '#hourly-title'
    } else if (focus.type === 'day') {
      const sameDay = days.findIndex((d) => Math.abs(d.dt - focus.dt) < 12 * 3600)
      selectDay(sameDay >= 0 ? sameDay : focus.index)
      target = '.day-details'
    }
    // Wait for the selection to render (and the page-top scroll from the tab switch) before scrolling.
    const id = setTimeout(() => {
      const el = target && document.querySelector(target)
      ;(focus.type === 'metric' ? el : el?.closest('section') || el)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      onFocusDone?.()
    }, 120)
    return () => clearTimeout(id)
  }, [focus, days.length]) // eslint-disable-line react-hooks/exhaustive-deps


  const openInsights = (metric) => {
    setMetric(metric)
    setRange('day')
    requestAnimationFrame(() => document.getElementById('weather-insights')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  return (
    <div className="view forecast">
      <ForecastHeader />
      <WeatherMetricsGrid onOpenInsights={openInsights} focusMetric={focus?.type === 'metric' ? focus.id : null} />

      {days.length === 0 ? (
        <section className="panel glass">
          <p className="empty"><CloudOff size={16} aria-hidden="true" />
            The hourly and daily forecast couldn’t be loaded, so no forecast is shown. Current conditions above are live.
          </p>
        </section>
      ) : (
        <>
          <HourlyForecastTimeline />
          <div className="forecast-split">
            <SevenDayForecast />
            <TemperatureRangeChart />
          </div>
          <SelectedDayDetails />
          <WeatherInsights />
        </>
      )}

      {data.sources.forecast && (
        <p className="fineprint">
          Current conditions: {data.sources.current} · Forecast: {data.sources.week || data.sources.forecast}
 · Air quality: Open-Meteo · Times are local to {data.location.name}.
        </p>
      )}
    </div>
  )
}

/** Interactive forecast: every section follows the selected day, hour and metric held in shared state. */
export default function ForecastView({ data, units, h12, focus, onFocusDone }) {
  return (
    <ForecastExplorerProvider data={data} units={units} h12={h12}>
      <ForecastPage focus={focus} onFocusDone={onFocusDone} />
    </ForecastExplorerProvider>
  )
}
