// "From SkyHaze": wallpapers the admin uploaded. Posters only, until one is opened.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Loader2, Play, RefreshCw, X } from 'lucide-react'
import { useDialog } from '../../hooks/useDialog.js'
import { fileNameOf, loadFile, useLibraryItems } from '../../wallpapers/library.js'

const KINDS = [['', 'All'], ['live', 'Live'], ['still', 'Normal']]

function Viewer({ item, onClose }) {
  const ref = useDialog(onClose)
  const [url, setUrl] = useState('')
  const [done, setDone] = useState(0)
  const [error, setError] = useState('')
  const [tries, setTries] = useState(0)
  const [still] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    let live = true
    let made = ''
    setError('')
    loadFile(item, (p) => { if (live) setDone(p) })
      .then((blob) => { if (live) { made = URL.createObjectURL(blob); setUrl(made) } })
      .catch((e) => { if (live) setError(e?.code ? 'Couldn’t download it. Check your connection and try again.' : e.message) })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [item, tries])
  return (
    <div className="libv" role="dialog" aria-modal="true" aria-label={item.name} ref={ref} tabIndex={-1}>
      <header><h2>{item.name}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button></header>
      <div className="libv-stage">
        {!url && <img src={item.poster} alt="" />}
        {url && item.kind === 'live' && <video src={url} poster={item.poster} muted loop playsInline autoPlay={!still} controls aria-label={item.name} onError={() => setError('This device can’t play that video. You can still download it.')} />}
        {url && item.kind !== 'live' && <img src={url} alt={item.name} />}
      </div>
      <footer>
        {error && <p role="alert">{error}</p>}
        {url ? <a className="btn btn-accent" href={url} download={fileNameOf(item)}><Download size={16} aria-hidden="true" /> Download</a>
          : error ? <button className="btn btn-accent" onClick={() => setTries((n) => n + 1)}><RefreshCw size={16} aria-hidden="true" /> Try again</button>
            : <p role="status"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading {Math.round(done * 100)}%</p>}
      </footer>
    </div>
  )
}

export default function Library() {
  const items = useLibraryItems()
  const [kind, setKind] = useState('')
  const [openId, setOpenId] = useState(null)
  if (!items.length) return null
  const shown = items.filter((i) => !kind || i.kind === kind)
  const open = items.find((i) => i.id === openId)
  return (
    <section aria-labelledby="lib-title">
      <h2 className="walls-h" id="lib-title">From SkyHaze</h2>
      <div className="chips lib-filter" role="group" aria-label="Kind">{KINDS.map(([k, l]) => <button key={l} className={kind === k ? 'is-on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>
      <div className="wall-grid">
        {shown.map((i) => (
          <article className="wall-card" key={i.id}>
            <button className="wall-open" onClick={() => setOpenId(i.id)} aria-label={`Open ${i.name}, ${i.kind === 'live' ? 'live' : 'normal'} wallpaper`}>
              <span className="wall-thumb is-ready"><img src={i.poster} alt="" loading="lazy" draggable="false" /></span>
              {i.kind === 'live' && <span className="wall-badge"><Play size={11} fill="currentColor" aria-hidden="true" /> Live</span>}
              <span className="wall-cap"><strong>{i.name}</strong></span>
            </button>
          </article>
        ))}
      </div>
      {!shown.length && <p className="opt-note">No {kind === 'live' ? 'live' : 'normal'} wallpapers yet.</p>}
      {open && createPortal(<Viewer key={open.id} item={open} onClose={() => setOpenId(null)} />, document.body)}
    </section>
  )
}
