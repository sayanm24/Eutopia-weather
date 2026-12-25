// YouTube and YouTube Music playlists: pasted by link without any login, or the listener's own once Google is connected.
import { useEffect, useState } from 'react'
import { Heart, Link2, ListMusic, Loader2, Trash2 } from 'lucide-react'
import { fetchYouTubePlaylist } from '../../services/musicApi.js'
import { connectGoogle, disconnectGoogle, googleConnected, myPlaylists, myPlaylistTracks, onGoogleSession } from '../../services/googleYouTube.js'
import { load, save } from '../../utils/storage.js'
import { parsePlaylist, skippedText } from '../../utils/ytList.js'

const KEY = 'ytPlaylists' // added by link: [{ id, title, owner, image, count }]
const strip = ({ id, title, owner, image, count }) => ({ id, title, owner, image, count })

/** Songs of the open playlist: { status, tracks, note, error, retry }. */
export function useYouTubePlaylist(pl, region) {
  const [s, set] = useState({ status: 'idle', tracks: [] })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!pl) { set({ status: 'idle', tracks: [] }); return undefined }
    const ac = new AbortController()
    set({ status: 'loading', tracks: [] })
    ;(pl.google ? myPlaylistTracks(pl.id, { signal: ac.signal, region }) : fetchYouTubePlaylist(pl.id, { signal: ac.signal, region }))
      .then((r) => set({ status: 'ready', tracks: r.tracks, note: [skippedText(r.skipped), r.more ? 'Only the first 300 songs are shown.' : ''].filter(Boolean).join(' ') }))
      .catch((e) => { if (e.kind !== 'aborted' && e.name !== 'AbortError') set({ status: 'error', tracks: [], error: e.message }) })
    return () => ac.abort()
  }, [pl, region, attempt])
  return { ...s, retry: () => setAttempt((n) => n + 1) }
}

export default function YouTubePlaylists({ clientId, region, selected, playingId, onOpen }) {
  const [mine, setMine] = useState(() => load(KEY, []))
  const [link, setLink] = useState('')
  const [state, setState] = useState({})
  const [google, setGoogle] = useState(googleConnected)
  const [own, setOwn] = useState({ status: 'idle', items: [] })
  const [ask, setAsk] = useState(false)
  const keep = (l) => { setMine(l); save(KEY, l) }
  useEffect(() => onGoogleSession(() => setGoogle(googleConnected())), [])
  useEffect(() => {
    if (!google) { setOwn({ status: 'idle', items: [] }); return undefined }
    const ac = new AbortController()
    setOwn({ status: 'loading', items: [] })
    myPlaylists({ signal: ac.signal }).then((items) => setOwn({ status: 'ready', items })).catch((e) => { if (e.name !== 'AbortError') setOwn({ status: 'error', items: [], error: e.message }) })
    return () => ac.abort()
  }, [google])
  const add = async (e) => {
    e.preventDefault()
    const { id, error } = parsePlaylist(link)
    if (!id) { setState({ error }); return }
    setState({ busy: true })
    try {
      const r = await fetchYouTubePlaylist(id, { region })
      const p = strip(r.playlist)
      keep([p, ...mine.filter((x) => x.id !== id)].slice(0, 30))
      setLink(''); setState({}); onOpen(p)
    } catch (err) { setState({ error: err.message }) }
  }
  const connect = async () => { setState({ gbusy: true }); try { await connectGoogle(clientId); setAsk(false); setState({}) } catch (err) { setState({ gerror: err.message }) } }
  const cards = [...own.items, ...mine.filter((p) => !own.items.some((o) => o.id === p.id))]
  return (
    <section className="pl-section yt-lists" aria-labelledby="ytl-title">
      <h2 className="section-title" id="ytl-title">Your YouTube playlists</h2>
      <form onSubmit={add} className="yt-add" noValidate>
        <label><Link2 size={18} aria-hidden="true" /><input value={link} onChange={(e) => { setLink(e.target.value); if (state.error) setState({}) }} placeholder="Paste a YouTube or YouTube Music playlist link" aria-label="Playlist link" inputMode="url" autoComplete="off" aria-invalid={Boolean(state.error)} aria-describedby="ytl-msg" /></label>
        <button className="btn btn-accent" disabled={!link.trim() || state.busy}>{state.busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : null} Add playlist</button>
      </form>
      <p id="ytl-msg" className={state.error ? 'np-error' : 'muted'} role={state.error ? 'alert' : undefined}>{state.error || 'Works with public and unlisted playlists. No login needed.'}</p>
      {cards.length > 0 && (
        <ul className="pl-row">
          {cards.map((p) => (
            <li key={p.id}>
              <button type="button" className={`pl-card${selected === p.id ? ' active' : ''}${playingId === p.id ? ' playing' : ''}`} onClick={() => onOpen(p)} aria-pressed={selected === p.id}>
                <span className={`pl-cover${p.id === 'LL' ? ' liked' : ''}`}>{p.id === 'LL' ? <Heart size={30} fill="currentColor" aria-hidden="true" /> : p.image ? <img src={p.image} alt="" loading="lazy" /> : <ListMusic size={28} aria-hidden="true" />}</span>
                <strong>{p.title}</strong><small>{p.count != null ? `${p.count} song${p.count === 1 ? '' : 's'}` : p.owner}</small>
              </button>
              {!p.google && <button type="button" className="pl-del" onClick={() => keep(mine.filter((x) => x.id !== p.id))} aria-label={`Remove ${p.title} from this list`}><Trash2 size={15} aria-hidden="true" /></button>}
            </li>
          ))}
        </ul>
      )}
      {own.status === 'loading' && <p className="muted"><Loader2 size={14} className="spin" aria-hidden="true" /> Loading your playlists…</p>}
      {own.status === 'error' && <p className="np-error" role="alert">{own.error}</p>}
      {google ? (
        <p className="lang-line">Google connected, read only. <button type="button" className="link-btn" onClick={() => { disconnectGoogle(); setState({}) }}>Disconnect and forget</button></p>
      ) : !ask ? (
        <button type="button" className="link-btn yt-google" onClick={() => setAsk(true)}>Use the playlists in my Google account</button>
      ) : (
        <div className="panel glass yt-ask">
          <h3>{clientId ? 'Connect your YouTube playlists' : 'Not available yet'}</h3>
          <p>{clientId ? 'Google will ask you to allow read-only access to YouTube. It lets this site list your playlists and liked videos. It can’t change, upload or delete anything.' : 'Reading playlists straight from a Google account needs Google’s approval first, and that’s still to come. Until then, set a playlist to Unlisted and paste its link above.'}</p>
          {clientId && <ul><li>The permission stays in this open page only. Close it and it’s gone.</li><li>Playlists you open aren’t saved by us or sent to any AI model.</li><li>YouTube Music’s automatic mixes may not show up: YouTube doesn’t share them with other apps.</li></ul>}
          <div>{clientId && <button type="button" className="btn btn-accent" onClick={connect} disabled={state.gbusy}>Connect Google</button>}<button type="button" className="btn btn-ghost" onClick={() => { setAsk(false); setState({}) }}>{clientId ? 'Not now' : 'Close'}</button></div>
          {state.gerror && <p className="np-error" role="alert">{state.gerror}</p>}
        </div>
      )}
    </section>
  )
}
