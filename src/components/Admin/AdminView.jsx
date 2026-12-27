import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Heart, Loader2, RotateCw, Search, ShieldAlert, SkipForward, X } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../../hooks/useAuth.jsx'
import { Link, navigate, usePath } from '../../utils/route.jsx'
import { Logo } from '../Navigation/Navigation.jsx'
import FeedbackAdmin from './FeedbackAdmin.jsx'
import SpotifyRequestsAdmin from './SpotifyRequestsAdmin.jsx'
import AlertsAdmin from './AlertsAdmin.jsx'
import FeaturesAdmin from './FeaturesAdmin.jsx'
import { dayKey } from '../../services/tracking.js'
import {
  EMPTY_USER, daily, fmtDate, fmtDateTime, fmtMinutes, hours, loadOverview, loadUserDays, perUser, shortDay, songs, userLabel } from './adminData.js'
import { topMisses } from '../../services/searchMisses.js'

const WallpapersAdmin = lazy(() => import('./WallpapersAdmin.jsx'))
const SongTuner = lazy(() => import('./SongTuner.jsx'))

// /admin — only for accounts with an admins/{uid} document (role "admin"). Firestore rules enforce it;
// this screen only hides itself from everyone else.
// Every screen has its own address (/admin, /admin/users, /admin/users/<uid>, /admin/music, /admin/time), so the
// browser's / phone's Back steps user → list → previous tab → app instead of leaving the panel at once.

const TABS = [['overview', 'Overview'], ['users', 'Users'], ['music', 'Music'], ['time', 'Time spent'], ['feedback', 'Feedback'], ['requests', 'Requests'], ['features', 'Features'], ['alerts', 'Alerts'], ['tuner', 'Song Tuner'], ['wallpapers', 'Wallpapers']]
const RANGES = [7, 30, 90]
const SOURCES = [['', 'All'], ['youtube', 'YouTube'], ['spotify', 'Spotify']]
const SERVICE = { youtube: 'YouTube', spotify: 'Spotify' }
const tabPath = (id) => (id === 'overview' ? '/admin' : `/admin/${id}`)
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

/** YouTube / Spotify badges. With both services the counts show (YT 3 · SP 1); with one, just its name. */
function Src({ yt = 0, sp = 0, src }) {
  if (src) return <span className={`adm-src ${src === 'spotify' ? 'sp' : 'yt'}`}>{src === 'spotify' ? 'Spotify' : 'YouTube'}</span>
  if (!yt && !sp) return null
  if (!sp) return <span className="adm-src yt">YouTube</span>
  if (!yt) return <span className="adm-src sp">Spotify</span>
  return <><span className="adm-src yt">YT {yt}</span><span className="adm-src sp">SP {sp}</span></>
}

/** "80% YT" style split of plays between the two services. */
const split = (yt, sp) => {
  const n = yt + sp
  if (!n) return '—'
  return yt >= sp ? `${Math.round((yt / n) * 100)}% YT` : `${Math.round((sp / n) * 100)}% SP`
}

function SongList({ rows, metric, empty = 'Nothing yet.', limit = 10 }) {
  if (!rows.length) return <p className="adm-empty">{empty}</p>
  return (
    <ol className="adm-songs">
      {rows.slice(0, limit).map((r, i) => (
        <li key={`${r.title || r.artist}-${i}`}>
          <span className="adm-rank">{i + 1}</span>
          <span className="adm-song"><strong>{r.title || r.artist}</strong>{r.title && <small>{r.artist}</small>}</span>
          <span className="adm-metric"><Src yt={r.yt} sp={r.sp} src={r.source} />{metric(r)}</span>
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

function Users({ data, onOpen, q, setQ, sort, setSort }) {
  const stats = useMemo(() => perUser(data.days), [data.days])
  const [show, setShow] = useState('all') // all | active | deleted (bug #57)
  const deleted = data.users.filter((u) => u.deletedAt).length
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = data.users
      .filter((u) => show === 'all' || (show === 'deleted') === Boolean(u.deletedAt))
      .filter((u) => !term || userLabel(u).toLowerCase().includes(term) || u.email.toLowerCase().includes(term) || u.uid.toLowerCase().includes(term))
      .map((u) => ({ ...u, s: stats.get(u.uid) || EMPTY_USER }))
    const by = {
      lastSeen: (a, b) => (b.lastSeen || 0) - (a.lastSeen || 0),
      createdAt: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
      app: (a, b) => b.s.app - a.s.app,
      music: (a, b) => b.s.music - a.s.music,
      plays: (a, b) => b.s.plays - a.s.plays,
    }
    return list.sort(by[sort])
  }, [data.users, stats, q, sort, show])
  const th = (key, label) => (
    <th><button className={sort === key ? 'on' : ''} onClick={() => setSort(key)}>{label}</button></th>
  )
  return (
    <section className="panel glass adm-panel wide">
      <header className="panel-head adm-users-head">
        <h2>Users · {data.users.length - deleted}{deleted ? <small className="adm-deleted-count"> + {deleted} deleted</small> : null}</h2>
        <div className="adm-filter adm-seg" role="group" aria-label="Show users">
          {[['all', 'All'], ['active', 'Active'], ['deleted', 'Deleted']].map(([id, label]) => (
            <button key={id} className={show === id ? 'on' : ''} aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>
          ))}
        </div>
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
              {th('app', 'App time')}{th('music', 'Music')}{th('plays', 'Plays')}<th>Skip rate</th><th>Plays on</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.uid} className={u.deletedAt ? 'is-deleted' : undefined} onClick={() => onOpen(u)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(u) }}>
                {u.deletedAt
                  ? <td><strong>{userLabel(u)}</strong><small className="adm-deleted-tag">Deleted {fmtDate(u.deletedAt)}</small></td>
                  : <td><strong>{u.name || '—'}</strong><small>{u.email}</small></td>}
                <td>{fmtDate(u.createdAt)}</td>
                <td>{fmtDateTime(u.lastSeen)}</td>
                <td>{u.provider === 'google' ? 'Google' : u.provider ? 'Email' : '—'}</td>
                <td>{fmtMinutes(u.s.app)}</td>
                <td>{fmtMinutes(u.s.music)}</td>
                <td>{u.s.plays}</td>
                <td>{u.s.plays ? `${Math.round((u.s.skips / u.s.plays) * 100)}%` : '—'}</td>
                <td>{split(u.s.yt, u.s.sp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="adm-empty">No users match.</p>}
      </div>
      <p className="fineprint">Times and plays cover the selected period. Click a user for their full history. Deleted accounts keep their usage anonymously (no name or email) and still count in every chart; someone who joins again is a new user.</p>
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
          <h2>{userLabel(user)}{user.deletedAt && <small className="adm-deleted-tag"> Deleted {fmtDateTime(user.deletedAt)}</small>}</h2>
          <p>{user.deletedAt ? 'Name and email removed at deletion' : user.email} · {user.provider === 'google' ? 'Google' : 'Email'} · joined {fmtDate(user.createdAt)} · last seen {fmtDateTime(user.lastSeen)} · music service {SERVICE[user.musicService] || '—'}</p>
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
            <Stat
              label="YouTube / Spotify"
              value={m.total ? `${Math.round((m.sources.youtube / m.total) * 100)}% / ${Math.round((m.sources.spotify / m.total) * 100)}%` : '—'}
              note={m.total ? `${m.sources.youtube} / ${m.sources.spotify} songs` : undefined}
            />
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
                      <span className="adm-metric"><Src src={p.src} />{p.skip ? 'skipped' : 'played'} · {Math.round(p.s)} s · {fmtDateTime(new Date(p.at))}</span>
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

function Music({ data, range, source, setSource }) {
  const all = useMemo(() => songs(data.days), [data.days])
  const m = useMemo(() => (source ? songs(data.days, source) : all), [data.days, source, all])
  const h = useMemo(() => hours(data.days), [data.days])
  const src = all.sources.youtube + all.sources.spotify
  return (
    <>
      <div className="adm-filter" role="group" aria-label="Played on">
        {SOURCES.map(([id, label]) => (
          <button key={id || 'all'} className={source === id ? 'on' : ''} aria-pressed={source === id} onClick={() => setSource(id)}>{label}</button>
        ))}
      </div>
      <div className="adm-stats">
        <Stat label="Songs started" value={m.total} note={`last ${range} days`} />
        <Stat label="Skip rate" value={m.total ? `${Math.round((m.skips / m.total) * 100)}%` : '—'} />
        <Stat label="Different songs" value={new Set([...m.top, ...m.skipped].map((r) => `${r.title}|${r.artist}`)).size} />
        <Stat label="YouTube / Spotify" value={src ? `${Math.round((all.sources.youtube / src) * 100)}% / ${Math.round((all.sources.spotify / src) * 100)}%` : '—'} note={`${all.sources.youtube} / ${all.sources.spotify} songs`} />
      </div>
      <div className="adm-grid">
        <Panel title="Top songs"><SongList rows={m.top} metric={(r) => `${r.plays}× · ${r.listeners} ${r.listeners === 1 ? 'person' : 'people'}`} limit={15} /></Panel>
        <Panel title="Top artists"><SongList rows={m.artists} metric={(r) => `${r.plays}× · ${r.listeners} ${r.listeners === 1 ? 'person' : 'people'}`} limit={15} /></Panel>
        <Panel title="Most skipped"><SongList rows={m.skipped} metric={(r) => `${r.skips} skips`} limit={15} /></Panel>
        <Panel title="Listening by hour" note={source ? 'all users · both services' : 'all users'}><HourChart data={h} /></Panel>
        <Panel title="Searches that found nothing" note="only from people who agreed · missed twice or more"><Misses /></Panel>
      </div>
    </>
  )
}

function Misses() {
  const [s, set] = useState({ status: 'loading', list: [] })
  useEffect(() => { let on = true; topMisses().then((list) => on && set({ status: 'ready', list }), () => on && set({ status: 'error', list: [] })); return () => { on = false } }, [])
  if (s.status === 'loading') return <p className="adm-empty">Loading…</p>
  if (s.status === 'error') return <p className="adm-empty">Can’t read these yet. Publish the newest firestore.rules first.</p>
  if (!s.list.length) return <p className="adm-empty">None yet.</p>
  return <SongList rows={s.list.map((m) => ({ title: m.q, artist: `${m.lang} · ${m.source}`, n: m.n }))} metric={(r) => `${r.n}×`} limit={15} />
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
            rows={top.map(([uid, s]) => ({ title: userLabel(byUid.get(uid)) || uid, artist: byUid.get(uid)?.email || '', s }))}
            metric={(r) => fmtMinutes(r.s.app)}
          />
        </Panel>
        <Panel title="Most music">
          <SongList
            rows={[...stats.entries()].sort((a, b) => b[1].music - a[1].music).slice(0, 10)
              .map(([uid, s]) => ({ title: userLabel(byUid.get(uid)) || uid, artist: byUid.get(uid)?.email || '', s }))}
            metric={(r) => fmtMinutes(r.s.music)}
          />
        </Panel>
      </div>
    </>
  )
}

export default function AdminView() {
  const { isAdmin, firebase } = useAuth()
  const [, , seg, uidSeg] = usePath().replace(/\/+$/, '').split('/') // '', 'admin', tab, uid
  const tab = TABS.some(([id]) => id === seg) ? seg : 'overview'
  const uid = tab === 'users' && uidSeg ? decodeURIComponent(uidSeg) : null
  // Kept here so they survive opening a user and coming back.
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('lastSeen')
  const [source, setSource] = useState('')
  const fromList = useRef(false)
  const [range, setRange] = useState(30)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const reload = useCallback(() => {
    setLoading(true)
    setError('')
    firebase().then((f) => loadOverview(f, range))
      .then(setData)
      .catch((e) => setError(e?.code === 'permission-denied' ? 'Firestore refused the read. Check that the latest firestore.rules are published.' : e.message))
      .finally(() => setLoading(false))
  }, [firebase, range])
  useEffect(() => { if (isAdmin) reload() }, [isAdmin, reload])

  const selected = uid && data ? data.users.find((u) => u.uid === uid) || null : null
  const openUser = (u) => { fromList.current = true; navigate(`/admin/users/${encodeURIComponent(u.uid)}`) }
  // Came from the list → step back to it (keeps its place); opened by link → go to the list.
  const closeUser = () => {
    if (fromList.current) { fromList.current = false; window.history.back() } else navigate('/admin/users')
  }

  if (!isAdmin) {
    return (
      <div className="gate">
        <div className="auth-dialog glass-strong adm-denied">
          <ShieldAlert size={26} aria-hidden="true" />
          <h2>Admins only</h2>
          <p className="auth-sub">This account doesn’t have access to the admin panel.</p>
          <Link to="/" className="btn btn-accent">Back to SkyHaze</Link>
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
            <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id && !uid ? 'page' : undefined} onClick={() => navigate(tabPath(id))}>{label}</button>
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
        {data && selected && <UserDetail key={selected.uid} user={selected} firebase={firebase} onClose={closeUser} />}
        {data && uid && !selected && (
          <div className="adm-detail">
            <button className="btn btn-ghost" onClick={closeUser}><ArrowLeft size={14} aria-hidden="true" /> All users</button>
            <p className="adm-empty">No user with UID {uid}.</p>
          </div>
        )}
        {!uid && tab === 'features' && <FeaturesAdmin firebase={firebase} />}
        {!uid && tab === 'alerts' && <AlertsAdmin firebase={firebase} />}
        {data && !uid && tab === 'overview' && <Overview data={data} range={range} />}
        {data && !uid && tab === 'users' && <Users data={data} onOpen={openUser} q={q} setQ={setQ} sort={sort} setSort={setSort} />}
        {data && !uid && tab === 'music' && <Music data={data} range={range} source={source} setSource={setSource} />}
        {data && !uid && tab === 'time' && <Time data={data} range={range} />}
        {data && !uid && tab === 'feedback' && <FeedbackAdmin firebase={firebase} />}
        {data && !uid && tab === 'requests' && <SpotifyRequestsAdmin firebase={firebase} />}
        {data && !uid && tab === 'wallpapers' && <Suspense fallback={<p className="adm-empty">Loading…</p>}><WallpapersAdmin firebase={firebase} /></Suspense>}
        {data && !uid && tab === 'tuner' && <Suspense fallback={<p className="adm-empty">Loading…</p>}><SongTuner firebase={firebase} days={data.days} /></Suspense>}
      </main>
    </div>
  )
}
