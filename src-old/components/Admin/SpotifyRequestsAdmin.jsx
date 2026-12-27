import { useEffect, useMemo, useState } from 'react'
import { Copy, ExternalLink, Loader2 } from 'lucide-react'
import { SPOTIFY_DASHBOARD, SPOTIFY_SLOTS, decideSpotifyRequest, loadSpotifyRequests } from '../../services/spotifyAccess.js'

const STATUS = { pending: 'In queue', approved: 'Approved', rejected: 'Rejected' }
const when = (d) => (d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—')

/** Admin → Requests (bug #68): Spotify access queue. Approve after adding the account in Spotify's dashboard. */
export default function SpotifyRequestsAdmin({ firebase }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [show, setShow] = useState('pending')

  const reload = () => firebase().then(loadSpotifyRequests).then(setList).catch((e) => setError(e.message))
  useEffect(() => { reload() }, [firebase]) // eslint-disable-line react-hooks/exhaustive-deps

  const decide = async (r, status) => {
    setBusy(r.id); setError('')
    try { await decideSpotifyRequest(await firebase(), r, status); await reload() } catch (e) { setError(e.message) } finally { setBusy('') }
  }
  const copy = (text) => navigator.clipboard?.writeText(text).catch(() => {})

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0 }
    ;(list || []).forEach((r) => { c[r.status] = (c[r.status] || 0) + 1 })
    return c
  }, [list])
  const rows = (list || []).filter((r) => show === 'all' || r.status === show)
  const full = counts.approved >= SPOTIFY_SLOTS

  if (!list) {
    return <section className="panel glass adm-panel wide">{error ? <p className="adm-empty">{error}</p> : <p className="adm-empty"><Loader2 size={16} className="spin" /> Loading requests…</p>}</section>
  }
  return (
    <section className="panel glass adm-panel wide">
      <header className="panel-head adm-users-head">
        <h2>Spotify access requests</h2>
        <div className="adm-filter adm-seg" role="group" aria-label="Show">
          {[['pending', `In queue · ${counts.pending}`], ['approved', `Approved · ${counts.approved}`], ['rejected', `Rejected · ${counts.rejected}`], ['all', 'All']].map(([id, label]) => (
            <button key={id} type="button" className={show === id ? 'on' : ''} aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>
          ))}
        </div>
      </header>
      <p className="fineprint spr-help">
        Spotify places used: <b>{counts.approved} of {SPOTIFY_SLOTS}</b>{full ? ' — full: remove someone before approving another.' : '.'}{' '}
        To approve: open the <a href={SPOTIFY_DASHBOARD} target="_blank" rel="noreferrer">Spotify Developer Dashboard <ExternalLink size={11} aria-hidden="true" /></a>{' '}
        → your app → <b>User Management</b>, add the name and Spotify email below, then press Approve here.
      </p>
      {error && <p className="fb-error" role="alert">{error}</p>}
      <div className="fba-list">
        {rows.map((r) => (
          <article key={r.id} className={`fba-card st-${r.status}`}>
            <header>
              {r.status === 'pending' && <span className="spr-pos">#{r.position}</span>}
              <strong>{r.spotifyName}</strong>
              <span className={`fba-status st-${r.status === 'approved' ? 'featured' : r.status === 'rejected' ? 'hidden' : 'new'}`}>{STATUS[r.status]}</span>
            </header>
            <p className="spr-line">
              Spotify email: <b>{r.spotifyEmail}</b>
              <button type="button" className="icon-btn" onClick={() => copy(r.spotifyEmail)} aria-label="Copy Spotify email" title="Copy"><Copy size={13} /></button>
              <button type="button" className="icon-btn" onClick={() => copy(r.spotifyName)} aria-label="Copy Spotify name" title="Copy name"><Copy size={13} /></button>
            </p>
            <footer>
              <small>EUTOPIA account: {r.name || '—'} · {r.email || '—'} · asked {when(r.createdAt)}{r.decidedAt ? ` · decided ${when(r.decidedAt)}` : ''}</small>
              <div className="fba-actions">
                {busy === r.id && <Loader2 size={14} className="spin" aria-hidden="true" />}
                {r.status !== 'approved' && <button className="btn btn-accent" disabled={!!busy || full} title={full ? 'All Spotify places are used' : ''} onClick={() => decide(r, 'approved')}>Approve</button>}
                {r.status !== 'rejected' && <button className="btn btn-ghost" disabled={!!busy} onClick={() => decide(r, 'rejected')}>{r.status === 'approved' ? 'Remove access' : 'Reject'}</button>}
              </div>
            </footer>
          </article>
        ))}
        {!rows.length && <p className="adm-empty">{list.length ? 'Nothing here.' : 'No requests yet.'}</p>}
      </div>
    </section>
  )
}
