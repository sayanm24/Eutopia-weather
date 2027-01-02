import { useEffect, useMemo, useState } from 'react'
import { ResponsiveContainer, ComposedChart, LineChart, Line, Area, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts'
import { X, Loader2, CalendarDays, MapPin } from 'lucide-react'
import { fetchPoint } from '../../services/mapDataApi.js'
import { describe } from '../../engines/weatherClassifier.js'
import { coordLabel } from '../../utils/location.js'
import * as fmt from '../../utils/format.js'
import { TIP_TRIGGER, useTapTip } from '../Forecast/Charts/useTapTip.js'

const AXIS = 'rgba(255,255,255,0.55)'
const GRID = 'rgba(255,255,255,0.08)'
// Validated categorical slots (blue, orange, aqua) for the three compared models.
const MODEL_COLORS = ['#3987e5', '#d95926', '#199e70']
const MODEL_NAMES = { ecmwf_ifs025: 'ECMWF', gfs_seamless: 'GFS', icon_seamless: 'ICON' }

function Tip({ active, payload, label, tz, h12, rows }) {
  if (!active || !payload?.length) return null
  return (
    <div className="chart-tip">
      <p className="chart-tip-time">{fmt.dayShort(label, tz)} · {fmt.time(label, tz, h12)}</p>
      <ul>
        {rows.map((r) => {
          const v = payload[0].payload[r.key]
          return (
            <li key={r.key}><i style={{ background: r.color }} aria-hidden="true" /><span>{r.name}</span>
              <strong>{v == null ? '—' : `${Number(v).toFixed(r.dp ?? 0)}${r.unit}`}</strong></li>
          )
        })}
      </ul>
    </div>
  )
}

/** Forecast for a clicked map point: values at the timeline hour, meteogram, and a 3-model comparison. */
export default function PointForecast({ point, model, units, h12, time, layerValue, layerLabel, onClose, onOpenForecast }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })
  const tip = useTapTip()
  useEffect(() => {
    const ctrl = new AbortController()
    setState({ status: 'loading', data: null, error: null })
    fetchPoint(point.lat, point.lng, model, { signal: ctrl.signal })
      .then((data) => setState({ status: 'ready', data, error: null }))
      .catch((error) => { if (error.kind !== 'aborted') setState({ status: 'error', data: null, error }) })
    return () => ctrl.abort()
  }, [point.lat, point.lng, model])

  const T = fmt.UNIT.temp(units); const W = fmt.UNIT.wind(units)
  const parsed = useMemo(() => {
    const d = state.data
    if (!d) return null
    const h = d.main.hourly; const tz = d.main.utc_offset_seconds ?? 0
    const rows = h.time.map((dt, i) => ({
      dt,
      temp: fmt.tempNum(h.temperature_2m[i], units),
      feels: fmt.tempNum(h.apparent_temperature?.[i], units),
      precip: h.precipitation?.[i] ?? null,
      pop: h.precipitation_probability?.[i] ?? null,
      wind: fmt.windNum(h.wind_speed_10m?.[i], units),
      gust: fmt.windNum(h.wind_gusts_10m?.[i], units),
      dir: h.wind_direction_10m?.[i] ?? null,
      cloud: h.cloud_cover?.[i] ?? null,
      pressure: h.pressure_msl?.[i] ?? null,
      humidity: h.relative_humidity_2m?.[i] ?? null,
      code: h.weather_code?.[i] ?? null,
    }))
    let compare = null
    if (d.compare?.hourly) {
      const c = d.compare.hourly
      compare = c.time.map((dt, i) => {
        const row = { dt }
        d.models.forEach((m) => { row[m] = fmt.tempNum(c[`temperature_2m_${m}`]?.[i], units) })
        return row
      })
    }
    return { rows, compare, tz, elevation: d.main.elevation }
  }, [state.data, units])

  const now = parsed?.rows.reduce((best, r) => (Math.abs(r.dt - time) < Math.abs(best.dt - time) ? r : best), parsed.rows[0])
  const ticks = parsed ? parsed.rows.filter((r) => Math.round(((r.dt + parsed.tz) % 86400) / 3600) === 0).map((r) => r.dt) : []
  const xProps = parsed ? {
    dataKey: 'dt', ticks, tickFormatter: (v) => fmt.dayShort(v, parsed.tz), stroke: AXIS, tick: { fill: AXIS, fontSize: 10.5 }, tickLine: false, axisLine: { stroke: GRID },
  } : {}
  const yProps = { stroke: AXIS, tick: { fill: AXIS, fontSize: 10.5 }, tickLine: false, axisLine: false, width: 32 }

  return (
    <aside className="wm-point glass-strong" aria-label="Point forecast">
      <header>
        <div>
          <h2><MapPin size={15} aria-hidden="true" /> {coordLabel(point.lat, point.lng)}</h2>
          <p>{parsed?.elevation != null ? `Elevation ${Math.round(parsed.elevation)} m · ` : ''}local time</p>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Close point forecast"><X size={18} /></button>
      </header>

      {layerValue && <p className="wm-point-layer">{layerLabel} here: <strong>{layerValue.value} {layerValue.unit}</strong></p>}

      {state.status === 'loading' && <p className="empty"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading forecast…</p>}
      {state.status === 'error' && <p className="empty">{state.error?.message || 'Forecast unavailable for this point.'}</p>}

      {parsed && now && (
        <>
          <dl className="wm-point-now">
            <div><dt>{fmt.dayShort(now.dt, parsed.tz)} {fmt.time(now.dt, parsed.tz, h12)}</dt><dd className="big">{now.temp != null ? `${Math.round(now.temp)}${T}` : '—'}</dd><dd>{describe({ provider: 'wmo', code: now.code })}</dd></div>
            <div><dt>Feels like</dt><dd>{now.feels != null ? `${Math.round(now.feels)}°` : '—'}</dd></div>
            <div><dt>Wind</dt><dd>{now.wind != null ? `${Math.round(now.wind)} ${W} ${fmt.compass(now.dir)}` : '—'}</dd></div>
            <div><dt>Gusts</dt><dd>{now.gust != null ? `${Math.round(now.gust)} ${W}` : '—'}</dd></div>
            <div><dt>Precipitation</dt><dd>{now.precip != null ? `${now.precip.toFixed(1)} mm` : '—'}{now.pop != null ? ` · ${now.pop}%` : ''}</dd></div>
            <div><dt>Clouds</dt><dd>{now.cloud != null ? `${Math.round(now.cloud)}%` : '—'}</dd></div>
            <div><dt>Pressure</dt><dd>{fmt.pressure(now.pressure, units).value} {fmt.pressure(now.pressure, units).unit}</dd></div>
            <div><dt>Humidity</dt><dd>{now.humidity != null ? `${Math.round(now.humidity)}%` : '—'}</dd></div>
          </dl>

          <h3>Temperature <small>({T})</small></h3>
          <ResponsiveContainer width="100%" height={110}>
            <ComposedChart data={parsed.rows} {...tip('temp')} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <defs><linearGradient id="wmT" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d95926" stopOpacity={0.3} /><stop offset="100%" stopColor="#d95926" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis {...xProps} hide /><YAxis {...yProps} domain={[(m) => Math.floor(m - 2), (m) => Math.ceil(m + 2)]} allowDecimals={false} />
              <Tooltip trigger={TIP_TRIGGER} content={<Tip tz={parsed.tz} h12={h12} rows={[{ key: 'temp', name: 'Temperature', unit: T, color: '#d95926' }, { key: 'feels', name: 'Feels like', unit: T, color: '#3987e5' }]} />} />
              <ReferenceLine x={now.dt} stroke="rgba(255,255,255,0.6)" />
              <Area dataKey="temp" type="monotone" stroke="#d95926" strokeWidth={2} fill="url(#wmT)" dot={false} isAnimationActive={false} />
              <Line dataKey="feels" type="monotone" stroke="#3987e5" strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>

          <h3>Precipitation <small>(mm)</small></h3>
          <ResponsiveContainer width="100%" height={70}>
            <ComposedChart data={parsed.rows} {...tip('precip')} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis {...xProps} hide /><YAxis {...yProps} domain={[0, (m) => Math.max(1, Math.ceil(m))]} allowDecimals={false} />
              <Tooltip trigger={TIP_TRIGGER} content={<Tip tz={parsed.tz} h12={h12} rows={[{ key: 'precip', name: 'Precipitation', unit: ' mm', color: '#199e70', dp: 1 }, { key: 'pop', name: 'Chance', unit: '%', color: '#3987e5' }]} />} />
              <ReferenceLine x={now.dt} stroke="rgba(255,255,255,0.6)" />
              <Bar dataKey="precip" fill="#199e70" radius={[3, 3, 0, 0]} maxBarSize={6} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>

          <h3>Wind & gusts <small>({W})</small></h3>
          <ResponsiveContainer width="100%" height={86}>
            <ComposedChart data={parsed.rows} {...tip('wind')} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis {...xProps} /><YAxis {...yProps} domain={[0, (m) => Math.ceil((m + 5) / 10) * 10]} allowDecimals={false} />
              <Tooltip trigger={TIP_TRIGGER} content={<Tip tz={parsed.tz} h12={h12} rows={[{ key: 'wind', name: 'Wind', unit: ` ${W}`, color: '#3987e5' }, { key: 'gust', name: 'Gusts', unit: ` ${W}`, color: '#d95926' }]} />} />
              <ReferenceLine x={now.dt} stroke="rgba(255,255,255,0.6)" />
              <Line dataKey="wind" type="monotone" stroke="#3987e5" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Line dataKey="gust" type="monotone" stroke="#d95926" strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>

          {parsed.compare && (
            <>
              <h3>Model comparison · temperature <small>({T})</small></h3>
              <div className="wchart-legend">
                {state.data.models.map((m, i) => <span key={m} className="wchart-key"><i style={{ background: MODEL_COLORS[i] }} aria-hidden="true" />{MODEL_NAMES[m]}</span>)}
              </div>
              <ResponsiveContainer width="100%" height={110}>
                <LineChart data={parsed.compare} {...tip('compare')} margin={{ top: 4, right: 6, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis {...xProps} /><YAxis {...yProps} domain={[(m) => Math.floor(m - 2), (m) => Math.ceil(m + 2)]} allowDecimals={false} />
                  <Tooltip trigger={TIP_TRIGGER} content={<Tip tz={parsed.tz} h12={h12} rows={state.data.models.map((m, i) => ({ key: m, name: MODEL_NAMES[m], unit: T, color: MODEL_COLORS[i] }))} />} />
                  {state.data.models.map((m, i) => <Line key={m} dataKey={m} type="monotone" stroke={MODEL_COLORS[i]} strokeWidth={1.8} dot={false} isAnimationActive={false} />)}
                </LineChart>
              </ResponsiveContainer>
              <p className="wm-note">Where the lines diverge, the models disagree and the forecast is less certain.</p>
            </>
          )}

          <button className="btn btn-accent wm-point-open" onClick={() => onOpenForecast(point.lat, point.lng)}>
            <CalendarDays size={15} aria-hidden="true" /> Full forecast for this place
          </button>
        </>
      )}
    </aside>
  )
}
