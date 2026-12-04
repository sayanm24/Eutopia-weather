import { useEffect, useId, useRef, useState } from 'react'
import { Clock, Heart, Music2, Search, X } from 'lucide-react'
import { forgetSearch, localSuggestions, onlineSuggestions, rememberSearch } from '../../services/songSuggest.js'

// Music search box with song suggestions while typing (services/songSuggest.js). Combobox pattern:
// ↑/↓ move, Enter picks the highlighted suggestion (or searches what's typed), Esc closes.

const DEBOUNCE = 250

export default function SearchSuggest({ input, setInput, term, onSearch, onClear, country }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [active, setActive] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [recentTick, setRecentTick] = useState(0) // a recent search was removed
  const listId = useId()
  const box = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const local = localSuggestions(input)
    setItems(local)
    setActive(-1)
    if (input.trim().length < 2) { setLoading(false); return undefined }
    const ctrl = new AbortController()
    setLoading(true)
    const id = setTimeout(() => {
      onlineSuggestions(input, { country, signal: ctrl.signal })
        .then((songs) => {
          const seen = new Set(local.map((s) => s.query.toLowerCase()))
          setItems([...local, ...songs.filter((s) => !seen.has(s.query.toLowerCase()))].slice(0, 9))
          setLoading(false)
        })
        .catch(() => {})
    }, DEBOUNCE)
    return () => { clearTimeout(id); ctrl.abort() }
  }, [input, open, country, recentTick])

  // Close when focus or a tap goes elsewhere.
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  const run = (text) => {
    const t = text.trim()
    if (!t) return
    setInput(t)
    setOpen(false)
    rememberSearch(t)
    onSearch(t)
  }
  const pick = (s) => run(s.query)

  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!open) { setOpen(true); return }
      if (!items.length) return
      e.preventDefault()
      const d = e.key === 'ArrowDown' ? 1 : -1
      // Cycles through the suggestions and back to the typed text (-1).
      const n = items.length + 1
      setActive((i) => ((i + 1 + d + n) % n) - 1)
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }
  const submit = (e) => {
    e.preventDefault()
    if (open && active >= 0 && items[active]) pick(items[active])
    else run(input)
  }

  const show = open && (items.length > 0 || loading)
  return (
    <div className="music-search-wrap" ref={box}>
      <form className="music-search" onSubmit={submit} role="search">
        <Search size={16} aria-hidden="true" />
        <input
          value={input}
          onChange={(e) => { setInput(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          placeholder="Search any song, artist or film"
          aria-label="Search music"
          role="combobox"
          aria-expanded={show}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && items[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          enterKeyHint="search"
        />
        {(term || input) && (
          <button type="button" className="icon-btn" onClick={() => { onClear(); setItems([]); setOpen(false) }} aria-label="Clear search"><X size={16} /></button>
        )}
        <button className="btn btn-accent" type="submit" disabled={!input.trim()}>Search</button>
      </form>
      {show && (
        <ul className="suggest glass-strong" id={listId} role="listbox" aria-label="Suggestions">
          {items.map((s, i) => (
            <li
              key={s.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'on' : ''}
              onPointerDown={(e) => e.preventDefault()} // keep the keyboard open on phones
              onClick={() => pick(s)}
              onPointerEnter={() => setActive(i)}
            >
              <span className="suggest-icon" aria-hidden="true">
                {s.kind === 'recent' ? <Clock size={15} /> : s.kind === 'liked' ? <Heart size={15} /> : s.art ? <img src={s.art} alt="" width={32} height={32} loading="lazy" /> : <Music2 size={15} />}
              </span>
              <span className="suggest-text">
                <strong>{s.title}</strong>
                {(s.artist || s.film) && <small>{[s.artist, s.film && `from ${s.film}`].filter(Boolean).join(' · ')}</small>}
              </span>
              {s.kind === 'recent' && (
                <button
                  type="button"
                  className="suggest-remove"
                  aria-label={`Remove “${s.title}” from recent searches`}
                  onClick={(e) => { e.stopPropagation(); forgetSearch(s.title); setRecentTick((n) => n + 1) }}
                >
                  <X size={13} />
                </button>
              )}
            </li>
          ))}
          {loading && !items.some((s) => s.kind === 'song') && <li className="suggest-loading" aria-hidden="true">Finding songs…</li>}
        </ul>
      )}
    </div>
  )
}
