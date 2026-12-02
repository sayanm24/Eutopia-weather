import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Heart, Loader2, RotateCw, Search, ShieldAlert, SkipForward, X } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../../hooks/useAuth.jsx'
import { Link } from '../../utils/route.jsx'
import { Logo } from '../Navigation/Navigation.jsx'
import { dayKey } from '../../services/tracking.js'
import {
  daily, fmtDate, fmtDateTime, fmtMinutes, hours, loadOverview, loadUserDays, perUser, shortDay, songs,
} from './adminData.js'

// /admin — only for accounts with an admins/{uid} document (role "admin"). Firestore rules enforce it;
// this screen only hides itself from everyone else.

const TABS = [['overview', 'Overview'], ['users', 'Users'], ['music', 'Music'], ['time', 'Time spent']]
const RANGES = [7, 30, 90]
const C1 = 'var(--accent)'
const C2 = '#7fd1b9'
const axis = { stroke: 'rgba(255,255,255,0.4)', fontSize: 11, tickLine: false, axisLine: false }
const tip = {
  contentStyle: { background: 'rgba(10,14,34,0.94)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, fontSize: 12 },
  labelStyle: { color: '#fff' },
  cursor: { fill: 'rgba(255,255,255,0.06)' },
}

function Stat({ label, value, note }) {
  return (
    <div className="adm-stat glass">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  )
}

function Panel({ title, note, children, wide }) {
  return (
    <section className={`panel glass adm-panel${wide ? ' wide' : ''}`}>
      <header className="panel-head"><h2>{title}</h2>{note && <span className="panel-note">{note}</span>}</header>
      {children}
    </section>
  )
}

function DayChart({ data, bars, height = 220 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" />
        <XAxis dataKey="date" tickFormatter={shortDay} {...axis} minTickGap={18} />
        <YAxis allowDecimals={false} {...axis} />
        <Tooltip {...tip} labelFormatter={shortDay} />
        {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {bars.map(([key, name, color]) => <Bar key={key} dataKey={key} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={22} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}

function HourChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={data} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.07)" />
        <XAxis dataKey="hour" tickFormatter={(h) => `${h}:00`} {...axis} interval={2} />
        <YAxis allowDecimals={false} {...axis} />
        <Tooltip {...tip} labelFormatter={(h) => `${h}:00 – ${h}:59`} formatter={(v) => [`${v} min`, 'Music']} />
        <Area type="monotone" dataKey="minutes" stroke={C1} fill={C1} fillOpacity={0.25} strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

function SongList({ rows, metric, empty = 'Nothing yet.', limit = 10 }) {
  if (!rows.length) return <p className="adm-empty">{empty}</p>
  return (
    <ol className="adm-songs">
      {rows.slice(0, limit).map((r, i) => (
        <li key={`${r.title || r.artist}-${i}`}>
          <span className="adm-rank">{i + 1}</span>
          <span className="adm-song"><strong>{r.title || r.artist}</strong>{r.title && <small>{r.artist}</small>}</span>
          <span className="adm-metric">{metric(r)}</span>
        </li>
      ))}
    </ol>
  )
}

function Overview({ data, range }) {
  const { users, days } = data
  const today = dayKey()
  const series = useMemo(() => daily(days, users, range), [days, users, range])
  const activeToday = new Set(days.filter((d) => d.date === today).map((d) => d.uid)).size
  const activeRange = new Set(days.map((d) => d.uid)).size
  const signups = series.reduce((a, r) => a + r.signups, 0)
  const app = days.reduce((a, d) => a + (d.appSeconds || 0), 0)
  const music = days.reduce((a, d) => a + (d.musicSeconds || 0), 0)
  return (
    <>
      <div className="adm-stats">
        <Stat label="Total users" value={users.length} />
        <Stat label="Active today" value={activeToday} />
        <Stat label={`Active, last ${range} days`} value={activeRange} />
        <Stat label={`New sign-ups, ${range} days`} value={signups} />
        <Stat label="Time in app" value={fmtMinutes(app)} note={`last ${range} days`} />
        <Stat label="Music played" value={fmtMinutes(music)} note={`last ${range} days`} />
      </div>
      <div className="adm-grid">
        <Panel title="Sign-ups per day"><DayChart data={series} bars={[['signups', 'Sign-ups', C1]]} /></Panel>
        <Panel title="Active users per day"><DayChart data={series} bars={[['active', 'Active users', C2]]} /></Panel>
      </div>
    </>
  )
}

function Users({ data, onOpen }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('lastSeen')
  const stats = useMemo(() => perUser(data.days), [data.days])
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = data.users
      .filter((u) => !term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term) || u.uid.toLowerCase().includes(term))
      .map((u) => ({ ...u, s: stats.get(u.uid) || { app: 0, music: 0, plays: 0, skips: 0, activeDays: 0 } }))
    const by = {
      lastSeen: (a, b) => (b.lastSeen || 0) - (a.lastSeen || 0),
      createdAt: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
      app: (a, b) => b.s.app - a.s.app,
      music: (a, b) => b.s.music - a.s.music,
      plays: (a, b) => b.s.plays - a.s.plays,
    }
    return list.sort(by[sort])
  }, [data.users, stats, q, sort])
  const th = (key, label) => (
    <th><button className={sort === key ? 'on' : ''} onClick={() => setSort(key)}>{label}</button></th>
  )
  return (
    <section className="panel glass adm-panel wide">
      <header className="panel-head adm-users-head">
        <h2>Users · {data.users.length}</h2>
        <label className="adm-search">
          <Search size={14} aria-hidden="true" />
          <input type="search" placeholder="Search name, email or UID" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </header>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>User</th>{th('createdAt', 'Joined')}{th('lastSeen', 'Last seen')}<th>Sign-in</th>
              {th('app', 'App time')}{th('music', 'Music')}{th('plays', 'Plays')}<th>Skip rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.uid} onClick={() => onOpen(u)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(u) }}>
                <td><strong>{u.name || '—'}</strong><small>{u.email}</small></td>
                <td>{fmtDate(u.createdAt)}</td>
                <td>{fmtDateTime(u.lastSeen)}</td>
                <td>{u.provider === 'google' ? 'Google' : u.provider ? 'Email' : '—'}</td>
                <td>{fmtMinutes(u.s.app)}</td>
                <td>{fmtMinutes(u.s.music)}</td>
                <td>{u.s.plays}</td>
                <td>{u.s.plays ? `${Math.round((u.s.skips / u.s.plays) * 100)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="adm-empty">No users match.</p>}
      </div>
      <p className="fineprint">Times and plays cover the selected period. Click a user for their full history.</p>
    </section>
  )
}

function UserDetail({ user, firebase, onClose }) {
  const [days, setDays] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    firebase().then((f) => loadUserDays(f, user.uid)).then((d) => { if (live) setDays(d) }).catch((e) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [user.uid, firebase])

  const m = useMemo(() => days && songs(days), [days])
  const h = useMemo(() => days && hours(days), [days])
  const series = useMemo(() => days && days.slice(-60).map((d) => ({
    date: d.date, appMin: Math.round((d.appSeconds || 0) / 60), musicMin: Math.round((d.musicSeconds || 0) / 60),
  })), [days])
  const liked = Object.values(user.liked || {}).sort((a, b) => (b.at || 0) - (a.at || 0))

  return (
    <div className="adm-detail">
      <header className="adm-detail-head">
        <button className="btn btn-ghost" onClick={onClose}><ArrowLeft size={14} aria-hidden="true" /> All users</button>
        <div>
          <h2>{user.name || user.email || user.uid}</h2>
          <p>{user.email} · {user.provider === 'google' ? 'Google' : 'Email'} · joined {fmtDate(user.createdAt)} · last seen {fmtDateTime(user.lastSeen)}</p>
          <p className="adm-uid">UID {user.uid} · terms accepted {fmtDateTime(user.acceptedTermsAt)}</p>
        </div>
      </header>
      {error && <p className="auth-error">{error}</p>}
      {!days && !error && <p className="adm-empty"><Loader2 size={15} className="spin" aria-hidden="true" /> Loading history…</p>}
      {days && (
        <>
          <div className="adm-stats">
            <Stat label="Time in app" value={fmtMinutes(days.reduce((a, d) => a + (d.appSeconds || 0), 0))} note="all time" />
            <Stat label="Music played" value={fmtMinutes(days.reduce((a, d) => a + (d.musicSeconds || 0), 0))} note="all time" />
            <Stat label="Active days" value={days.length} />
            <Stat label="Songs played" value={m.total - m.skips} />
            <Stat label="Skipped" value={m.skips} note={m.total ? `${Math.round((m.skips / m.total) * 100)}% of songs` : undefined} />
            <Stat label="Liked songs" value={liked.length} />
          </div>
          <div className="adm-grid">
            <Panel title="Minutes per day" note="last 60 active days">
              <DayChart data={series} bars={[['appMin', 'App', C1], ['musicMin', 'Music', C2]]} />
            </Panel>
            <Panel title="Listening by hour"><HourChart data={h} /></Panel>
            <Panel title="Top played"><SongList rows={m.top} metric={(r) => `${r.plays}×`} /></Panel>
            <Panel title="Most skipped"><SongList rows={m.skipped} metric={(r) => <><SkipForward size={12} aria-hidden="true" /> {r.skips}</>} /></Panel>
            <Panel title="Liked songs">
              <SongList rows={liked} metric={() => <Heart size={12} aria-hidden="true" />} empty="No liked songs." limit={20} />
            </Panel>
            <Panel title="Recent plays">
              {m.recent.length ? (
                <ul className="adm-recent">
                  {m.recent.slice(0, 25).map((p, i) => (
                    <li key={`${p.at}-${i}`}>
                      <span className="adm-song"><strong>{p.t}</strong><small>{p.a}</small></span>
                      <span className="adm-metric">{p.skip ? 'skipped' : 'played'} · {Math.round(p.s)} s · {fmtDateTime(new Date(p.at))}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="adm-empty">No plays yet.</p>}
            </Panel>
          </div>
        </>
      )}
    </div>
  )
}

function Music({ data, range }) {
  const m = useMemo(() => songs(data.days), [data.days])
  const h = useMemo(() => hours(data.days), [data.days])
  const src = m.sources.youtube + m.sources.spotify
  return (
    <>
      <div className="adm-stats">
        <Stat label="Songs started" value={m.total} note={`last ${range} days`} />
        <Stat label="Skip rate" value={m.total ? `${Math.round((m.skips / m.total) * 100)}%` : '—'} />
        <Stat label="Different songs" value={new Set([...m.top, ...m.skipped].map((r) => `${r.title}|${r.artist}`)).size} />
        <Stat label="YouTube / Spotify" value={src ? `${Math.round((m.sources.youtube / src) * 100)}% / ${Math.round((m.sources.spotify / src) * 100)}%` : '—'} />
      </div>
      <div className="adm-grid">
        <Panel title="Top songs"><SongList rows={m.top} metric={(r) => `${r.plays}× · ${r.listeners} ${r.listeners === 1 ? 'person' : 'people'}`} limit={15} /></Panel>
        <Panel title="Top artists"><SongList rows={m.artists} metric={(r) => `${r.plays}× · ${r.listeners} ${r.listeners === 1 ? 'person' : 'people'}`} limit={15} /></Panel>
        <Panel title="Most skipped"><SongList rows={m.skipped} metric={(r) => `${r.skips} skips`} limit={15} /></Panel>
        <Panel title="Listening by hour" note="all users"><HourChart data={h} /></Panel>
      </div>
    </>
  )
}

function Time({ data, range }) {
  const series = useMemo(() => daily(data.days, data.users, range), [data, range])
  const stats = useMemo(() => perUser(data.days), [data.days])
  const byUid = useMemo(() => new Map(data.users.map((u) => [u.uid, u])), [data.users])
  const top = [...stats.entries()].sort((a, b) => b[1].app - a[1].app).slice(0, 10)
  const activeDays = series.reduce((a, r) => a + r.active, 0)
  const appTotal = data.days.reduce((a, d) => a + (d.appSeconds || 0), 0)
  const musicTotal = data.days.reduce((a, d) => a + (d.musicSeconds || 0), 0)
  return (
    <>
      <div className="adm-stats">
        <Stat label="Time in app" value={fmtMinutes(appTotal)} note={`last ${range} days`} />
        <Stat label="Music played" value={fmtMinutes(musicTotal)} note={`last ${range} days`} />
        <Stat label="Avg per active user / day" value={fmtMinutes(activeDays ? appTotal / activeDays : 0)} note="in the app" />
        <Stat label="Avg music / active user / day" value={fmtMinutes(activeDays ? musicTotal / activeDays : 0)} />
      </div>
      <div className="adm-grid">
        <Panel title="Minutes per day" note="all users" wide>
          <DayChart data={series} bars={[['appMin', 'App', C1], ['musicMin', 'Music', C2]]} height={260} />
        </Panel>
        <Panel title="Most time in app">
          <SongList
            rows={top.map(([uid, s]) => ({ title: byUid.get(uid)?.name || byUid.get(uid)?.email || uid, artist: byUid.get(uid)?.email || '', s }))}
            metric={(r) => fmtMinutes(r.s.app)}
          />
        </Panel>
        <Panel title="Most music">
          <SongList
            rows={[...stats.entries()].sort((a, b) => b[1].music - a[1].music).slice(0, 10)
              .map(([uid, s]) => ({ title: byUid.get(uid)?.name || byUid.get(uid)?.email || uid, artist: byUid.get(uid)?.email || '', s }))}
            metric={(r) => fmtMinutes(r.s.music)}
          />
        </Panel>
      </div>
    </>
  )
}

export default function AdminView() {
  const { isAdmin, firebase } = useAuth()
  const [tab, setTab] = useState('overview')
  const [range, setRange] = useState(30)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState(null)

  const reload = useCallback(() => {
    setLoading(true)
    setError('')
    firebase().then((f) => loadOverview(f, range))
      .then(setData)
      .catch((e) => setError(e?.code === 'permission-denied' ? 'Firestore refused the read. Check that the latest firestore.rules are published.' : e.message))
      .finally(() => setLoading(false))
  }, [firebase, range])
  useEffect(() => { if (isAdmin) reload() }, [isAdmin, reload])

  if (!isAdmin) {
    return (
      <div className="gate">
        <div className="auth-dialog glass-strong adm-denied">
          <ShieldAlert size={26} aria-hidden="true" />
          <h2>Admins only</h2>
          <p className="auth-sub">This account doesn’t have access to the admin panel.</p>
          <Link to="/" className="btn btn-accent">Back to EUTOPIA</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="admin">
      <header className="adm-top">
        <div className="adm-brand"><Logo /><span className="adm-badge">Admin</span></div>
        <nav className="adm-tabs" aria-label="Admin sections">
          {TABS.map(([id, label]) => (
            <button key={id} className={tab === id && !selected ? 'on' : ''} onClick={() => { setTab(id); setSelected(null) }}>{label}</button>
          ))}
        </nav>
        <div className="adm-tools">
          <label className="adm-range">
            <span className="sr-only">Period</span>
            <select value={range} onChange={(e) => setRange(Number(e.target.value))}>
              {RANGES.map((r) => <option key={r} value={r}>Last {r} days</option>)}
            </select>
          </label>
          <button className="icon-btn" onClick={reload} disabled={loading} aria-label="Refresh">
            {loading ? <Loader2 size={16} className="spin" /> : <RotateCw size={16} />}
          </button>
          <Link to="/" className="btn btn-ghost"><X size={14} aria-hidden="true" /> Close</Link>
        </div>
      </header>

      <main className="adm-main">
        {error && <p className="auth-error" role="alert">{error}</p>}
        {!data && !error && <p className="adm-empty"><Loader2 size={15} className="spin" aria-hidden="true" /> Loading…</p>}
        {data && selected && <UserDetail user={selected} firebase={firebase} onClose={() => setSelected(null)} />}
        {data && !selected && tab === 'overview' && <Overview data={data} range={range} />}
        {data && !selected && tab === 'users' && <Users data={data} onOpen={setSelected} />}
        {data && !selected && tab === 'music' && <Music data={data} range={range} />}
        {data && !selected && tab === 'time' && <Time data={data} range={range} />}
      </main>
    </div>
  )
}
