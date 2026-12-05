import { useEffect, useMemo, useState } from 'react'
import { Loader2, Search, Star } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RATINGS, TOPICS, loadAllFeedback, ratingWord, setFeedbackStatus } from '../../services/feedback.js'

const STATUS = { new: 'New', read: 'Read', featured: 'Featured', hidden: 'Hidden' }
const when = (d) => (d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—')

/** Admin → Feedback (bug #58): every message, filters, and the status that decides what the app shows. */
export default function FeedbackAdmin({ firebase }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [q, setQ] = useState('')
  const [rating, setRating] = useState(0)
  const [topic, setTopic] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    let live = true
    firebase().then(loadAllFeedback).then((l) => { if (live) setList(l) }).catch((e) => { if (live) setError(e.message) })
    return () => { live = false }
  }, [firebase])

  const change = async (fb, next) => {
    setBusy(fb.id); setError('')
    try {
      await setFeedbackStatus(await firebase(), fb, next)
      setList((l) => l.map((x) => (x.id === fb.id ? { ...x, status: next } : x)))
    } catch (e) { setError(e.message) } finally { setBusy('') }
  }

  const stats = useMemo(() => {
    if (!list?.length) return null
    const avg = list.reduce((n, f) => n + f.rating, 0) / list.length
    const by = RATINGS.map((r) => ({ name: `${r.v}★ ${r.word}`, count: list.filter((f) => f.rating === r.v).length }))
    return { avg, by, fresh: list.filter((f) => f.status === 'new').length, featured: list.filter((f) => f.status === 'featured').length }
  }, [list])

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (list || []).filter((f) => (!rating || f.rating === rating) && (!topic || f.topic === topic) && (!status || f.status === status)
      && (!term || `${f.message} ${f.name} ${f.city}`.toLowerCase().includes(term)))
  }, [list, q, rating, topic, status])

  if (!list) {
    return <section className="panel glass adm-panel wide">{error ? <p className="adm-empty">{error}</p> : <p className="adm-empty"><Loader2 size={16} className="spin" /> Loading feedback…</p>}</section>
  }
  return (
    <>
      {stats && (
        <div className="adm-grid">
          <section className="panel glass adm-panel">
            <header className="panel-head"><h2>Feedback</h2></header>
            <p className="fba-big">{stats.avg.toFixed(1)} <small>/ 5 · {ratingWord(Math.round(stats.avg))}</small></p>
            <p className="fineprint">{list.length} in total · {stats.fresh} new · {stats.featured} shown in the app</p>
          </section>
          <section className="panel glass adm-panel">
            <header className="panel-head"><h2>Ratings</h2></header>
            <div style={{ height: 180 }}>
              <ResponsiveContainer>
                <BarChart data={stats.by} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <XAxis type="number" allowDecimals={false} stroke="rgba(255,255,255,0.5)" fontSize={11} />
                  <YAxis type="category" dataKey="name" width={110} stroke="rgba(255,255,255,0.5)" fontSize={11} />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,0.06)' }} contentStyle={{ background: '#141a2e', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 10 }} />
                  <Bar dataKey="count" name="Feedback" fill="#ffc861" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      <section className="panel glass adm-panel wide">
        <header className="panel-head adm-users-head">
          <h2>All feedback · {rows.length}</h2>
          <label className="adm-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" placeholder="Search message, name or city" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </header>
        <div className="fba-filters">
          <select value={rating} onChange={(e) => setRating(Number(e.target.value))} aria-label="Rating">
            <option value={0}>All ratings</option>
            {RATINGS.map((r) => <option key={r.v} value={r.v}>{r.v}★ {r.word}</option>)}
          </select>
          <select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Topic">
            <option value="">All topics</option>
            {TOPICS.map((t) => <option key={t}>{t}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">Any status</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {error && <p className="fb-error" role="alert">{error}</p>}
        <div className="fba-list">
          {rows.map((f) => (
            <article key={f.id} className={`fba-card st-${f.status}`}>
              <header>
                <span className="fb-card-rating">
                  {[1, 2, 3, 4, 5].map((v) => <Star key={v} size={14} className={v <= f.rating ? 'on' : ''} aria-hidden="true" />)}
                  <span>{ratingWord(f.rating)}</span>
                </span>
                <span className="fba-tag">{f.topic}</span>
                <span className={`fba-status st-${f.status}`}>{STATUS[f.status] || f.status}</span>
              </header>
              <p>{f.message}</p>
              <footer>
                <small>{[f.name || 'No name', f.city].filter(Boolean).join(', ')} · {f.platform === 'android' ? 'Android app' : 'Web'} · v{f.version} · {when(f.createdAt)}{f.allowShow ? '' : ' · not allowed to show'}</small>
                <div className="fba-actions">
                  {busy === f.id && <Loader2 size={14} className="spin" aria-hidden="true" />}
                  {f.status === 'new' && <button className="btn btn-ghost" disabled={!!busy} onClick={() => change(f, 'read')}>Mark read</button>}
                  {f.status !== 'featured' && f.allowShow && <button className="btn btn-accent" disabled={!!busy} onClick={() => change(f, 'featured')}>Feature in app</button>}
                  {f.status === 'featured' && <button className="btn btn-ghost" disabled={!!busy} onClick={() => change(f, 'read')}>Unfeature</button>}
                  {f.status !== 'hidden' && <button className="btn btn-ghost" disabled={!!busy} onClick={() => change(f, 'hidden')}>Hide</button>}
                  {f.status === 'hidden' && <button className="btn btn-ghost" disabled={!!busy} onClick={() => change(f, 'read')}>Unhide</button>}
                </div>
              </footer>
            </article>
          ))}
          {!rows.length && <p className="adm-empty">{list.length ? 'No feedback matches.' : 'No feedback yet.'}</p>}
        </div>
      </section>
    </>
  )
}
