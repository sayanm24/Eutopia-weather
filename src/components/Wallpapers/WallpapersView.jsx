import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Copy, Heart, HeartHandshake, Image, Loader2, Music2, PartyPopper, Pencil, RefreshCw, Search, SlidersHorizontal, Sparkles, SunMoon, Trash2, X } from 'lucide-react'
import { usePlayer } from '../../hooks/usePlayer.jsx'
import { useDialog } from '../../hooks/useDialog.js'
import { buildMusicProfile, cleanLangs } from '../../engines/musicMood.js'
import { FESTIVALS, festivalsOn } from '../../engines/festivals.js'
import { FESTIVE_IDS } from '../../wallpapers/festive.js'
import { classifyCurrent } from '../../engines/weatherClassifier.js'
import { fetchWeather, searchLocations } from '../../services/weatherApi.js'
import { load } from '../../utils/storage.js'
import { STYLES, compOf, styleOf } from '../../wallpapers/styles/index.js'
import { makeMoment, makeRecipe, newSeed } from '../../wallpapers/recipe.js'
import { autoSky, festivalRecipe, forYou, momentOf, songRecipe } from '../../wallpapers/suggest.js'
import { isLikedWall, learn, prefs as prefStore, removeWall, saveWall, toggleLikeWall, usePrefs, useWalls } from '../../wallpapers/store.js'
import { wallName } from '../../wallpapers/wall.js'
import { listProjects } from '../../wallpapers/photo.js'
import { useFestival, useWallContext } from './wallContext.js'
import WallCard, { WallThumb } from './WallCard.jsx'
import Preview from './Preview.jsx'
import Chooser from './Chooser.jsx'
import Library from './Library.jsx'
import { available, isRemoved, useRemoved, visibleStyles } from '../../wallpapers/library.js'

const TABS = [['foryou', 'For You'], ['styles', 'Styles'], ['create', 'Create'], ['mine', 'My Walls']]

/** Finds the other person's city: the only thing Two Skies asks for. */
function CityPicker({ onPick, onClose }) {
  const ref = useDialog(onClose)
  const [q, setQ] = useState('')
  const [list, setList] = useState([])
  const [state, setState] = useState('idle')
  useEffect(() => {
    if (q.trim().length < 2) { setList([]); setState('idle'); return undefined }
    const ac = new AbortController()
    const t = setTimeout(() => {
      setState('busy')
      searchLocations(q, { signal: ac.signal }).then((r) => { setList(r.slice(0, 6)); setState(r.length ? 'idle' : 'none') }).catch((e) => { if (e?.kind !== 'aborted') setState('error') })
    }, 260)
    return () => { clearTimeout(t); ac.abort() }
  }, [q])
  return (
    <div className="sheet-back" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sheet city-sheet" role="dialog" aria-modal="true" aria-labelledby="city-title" ref={ref} tabIndex={-1}>
        <header><h2 id="city-title">Where are they?</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} aria-hidden="true" /></button></header>
        <div className="city-body">
          <label className="city-input"><Search size={17} aria-hidden="true" /><input data-autofocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Their city" aria-label="Their city" autoComplete="off" />{state === 'busy' && <Loader2 size={16} className="spin" aria-hidden="true" />}</label>
          <ul>{list.map((r) => <li key={`${r.lat},${r.lon}`}><button onClick={() => onPick(r)}><strong>{r.name || r.label}</strong><span>{[r.admin, r.countryName || r.country].filter(Boolean).join(', ')}</span></button></li>)}</ul>
          <p role="status">{state === 'none' ? 'No city with that name. Check the spelling.' : state === 'error' ? 'Search isn’t reachable right now. Check your connection and try again.' : list.length ? '' : 'Only the city is used. Nothing is sent to them.'}</p>
        </div>
      </div>
    </div>
  )
}

function Feature({ icon: Icon, title, text, recipe, onClick, busy, action }) {
  return (
    <button className="wall-feature" onClick={onClick} disabled={busy}>
      <WallThumb recipe={recipe} />
      <span><Icon size={19} strokeWidth={1.6} aria-hidden="true" /><strong>{title}</strong><small>{text}</small>{action && <em>{busy ? 'One moment…' : action}</em>}</span>
    </button>
  )
}

export { useFestival, useWallContext }

export default function WallpapersView({ ctx, focus, onFocusDone, Create }) {
  const [tab, setTab] = useState('foryou')
  const [turn, setTurn] = useState(0)
  const [open, setOpen] = useState(null) // { recipe, id }
  const [city, setCity] = useState(false)
  const [form, setForm] = useState(false)
  const [twoBusy, setTwoBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [styleId, setStyleId] = useState('dreamy')
  const [mine, setMine] = useState('saved')
  const [made, setMade] = useState(0)
  const prefs = usePrefs()
  const walls = useWalls()
  const player = usePlayer()
  const festival = useFestival(ctx)
  const removed = useRemoved()
  const styles = useMemo(() => visibleStyles(STYLES, removed), [removed])
  const SHOWN = useMemo(() => styles.filter((s) => !s.hidden), [styles])
  const any = SHOWN.length > 0
  const profile = useMemo(() => buildMusicProfile({ env: ctx.env, current: ctx.current, sun: ctx.current, tzOffset: ctx.tz, at: ctx.sec, location: ctx, languages: load('musicLangs', ['hi', 'en']) || ['en'] }), [ctx])
  const mood = prefs.moods[0] || null // only what the person chose: a guess must not be shown as their taste

  // Guests, and anyone who hasn't seen it yet, meet the form the first time they open Wallpapers.
  useEffect(() => { if (!prefStore.get().done) setForm(true) }, [])
  useEffect(() => { if (focus?.recipe) { setOpen({ recipe: focus.recipe }); onFocusDone?.() } else if (focus === 'form') { setForm(true); onFocusDone?.() } }, [focus, onFocusDone])
  useEffect(() => { if (!msg) return undefined; const t = setTimeout(() => setMsg(''), 5000); return () => clearTimeout(t) }, [msg])

  // The list keeps still while you like things in it; it learns from them the next time it is made.
  const tasteRef = useRef(walls.taste)
  const list = useMemo(() => { tasteRef.current = walls.taste; return forYou({ styles, prefs, taste: tasteRef.current, ctx, mood, festival: prefs.follow.festival ? festival : null, count: 10, turn })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs, ctx, mood, festival, turn, styles])
  const [skipped, setSkipped] = useState([])
  const show = useCallback((recipe, id = null) => setOpen({ recipe, id }), [])
  const skip = useCallback((r) => { learn(r, -0.6); setSkipped((s) => [...s, `${r.style}/${r.comp}`]); setMsg('Got it. You’ll see fewer like that.') }, [])
  const like = useCallback((r) => { toggleLikeWall(r) }, [])

  const favStyle = prefs.styles.find((s) => SHOWN.some((x) => x.id === s)) || 'dreamy'
  const auto = useMemo(() => { const at = available({ style: favStyle, comp: styleOf(favStyle).preview.comp }, STYLES, removed); return at && autoSky({ style: at.style, comp: at.comp, prefs, ctx }) }, [favStyle, prefs, ctx, removed])
  const fest = useMemo(() => { const f = festival || FESTIVALS.find((x) => x.id === 'diwali' && !removed.includes('festival/diwali')) || FESTIVALS.find((x) => FESTIVE_IDS.includes(x.id) && !removed.includes(`festival/${x.id}`)); return f && SHOWN.length ? festivalRecipe({ festival: f, styles: SHOWN, prefs, ctx, seed: 5 }) : null }, [festival, prefs, ctx, removed, SHOWN])
  const song = useMemo(() => available(songRecipe({ track: player.track || { id: 'none', title: 'calm evening' }, target: profile, prefs, ctx }), STYLES, removed), [player.track, profile, prefs, ctx, removed])
  const twoSample = useMemo(() => available(makeRecipe({ kind: 'two', style: 'dreamy', comp: 'coast', seed: 4, moment: { ...momentOf(ctx, { time: 'golden' }), place: 'You' }, two: { style: 'dreamy', comp: 'rooftops', seed: 9, moment: { ...momentOf(ctx, { time: 'night' }), place: 'Them' } } }), STYLES, removed), [ctx, removed])

  const twoSkies = async (place) => {
    setCity(false); setTwoBusy(true)
    try {
      const d = await fetchWeather(place)
      const env = classifyCurrent(d.current).baseEnv || classifyCurrent(d.current).env
      const theirs = makeMoment({ sec: Date.now() / 1000, lat: d.location.lat, lon: d.location.lon, tz: d.tzOffset ?? 0, place: place.name || d.location.name, env, current: d.current })
      const s = styleOf(favStyle === 'folk' ? 'dreamy' : favStyle)
      const mineComp = s.id === 'cinematic' ? 'lake' : 'coast'
      const two = available(makeRecipe({ kind: 'two', name: 'Two Skies', style: s.id, comp: mineComp, seed: newSeed(), moment: momentOf({ ...ctx, place: ctx.place || 'Here' }), screens: { ...prefs.screens }, follow: { ...prefs.follow }, two: { style: s.id, comp: s.id === 'cinematic' ? 'city' : 'rooftops', seed: newSeed(), moment: theirs } }), STYLES, removed)
      if (two) show(two)
    } catch { setMsg('Their weather isn’t reachable right now. Please try again in a moment.') } finally { setTwoBusy(false) }
  }

  // Extra rows in the preview for the kinds that have them.
  const extras = useCallback((recipe, setRecipe) => {
    if (recipe.kind === 'auto') {
      const a = autoSky({ style: recipe.style, comp: recipe.comp, seed: recipe.seed, palette: recipe.palette, prefs, ctx })
      return <div className="strip" role="group" aria-label="Auto Sky through the day">{[...a.times, ...a.weathers].map((x) => <button key={x.id} onClick={() => setRecipe((r) => ({ ...r, moment: x.recipe.moment }))}><WallThumb recipe={x.recipe} eager first /><small>{x.label}</small></button>)}</div>
    }
    if (recipe.kind === 'festival') return <div className="chips" role="group" aria-label="Festival">{FESTIVALS.filter((f) => FESTIVE_IDS.includes(f.id) && !removed.includes(`festival/${f.id}`)).map((f) => <button key={f.id} className={recipe.festival === f.id ? 'is-on' : ''} aria-pressed={recipe.festival === f.id} onClick={() => setRecipe((r) => ({ ...festivalRecipe({ festival: f, styles: SHOWN, prefs, ctx, seed: r.seed }), screens: r.screens }))}>{f.name}</button>)}</div>
    if (recipe.kind === 'song') return <p className="opt-note">{player.track ? `From “${player.track.title}”. ` : ''}About {recipe.mood.bpm} beats a minute, estimated from the title and the mix it came from.</p>
    return null
  }, [ctx, prefs, player.track, removed, SHOWN])

  const style = SHOWN.find((s) => s.id === styleId) || SHOWN[0]
  const styleCards = useMemo(() => (style?.comps || []).map((c, i) => makeRecipe({ style: style.id, comp: c.id, seed: 3 + i, screens: { ...prefs.screens }, follow: { ...prefs.follow }, moment: momentOf(ctx, { time: ['golden', 'day', 'dusk', 'night', 'dawn', 'golden', 'day'][i % 7], env: i % 7 === 1 || i % 7 === 4 ? 'partly-cloudy' : null }) })), [style, ctx, prefs])
  useEffect(() => { if (tab === 'mine') listProjects().then((l) => setMade(l.length)) }, [tab])
  const saved = walls.saved.filter((w) => !isRemoved(w.recipe, removed))
  const recent = walls.recent.filter((w) => !isRemoved(w.recipe, removed))
  const mineList = mine === 'liked' ? saved.filter((w) => w.liked) : mine === 'recent' ? recent : saved

  return (
    <div className="view walls">
      <header className="walls-head">
        <div><span className="wall-admin">Admin preview</span><h1>Wallpapers</h1><p>{ctx.place ? `Your sky over ${ctx.place}, living on your phone` : 'Your sky, living on your phone'}</p></div>
        <button className="btn btn-ghost" onClick={() => setForm(true)}><SlidersHorizontal size={15} aria-hidden="true" /> My choices</button>
      </header>
      <div className="walls-tabs" role="tablist" aria-label="Wallpapers">
        {TABS.map(([k, l], i) => (
          <button
            key={k} id={`wt-${k}`} role="tab" aria-selected={tab === k} aria-controls="walls-panel" tabIndex={tab === k ? 0 : -1} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}
            onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; const n = TABS[(i + d + TABS.length) % TABS.length][0]; setTab(n); document.getElementById(`wt-${n}`)?.focus() }}
          >{tab === k && <motion.i layoutId="wall-tab" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}<span>{l}</span></button>
        ))}
      </div>
      <p className="walls-msg" role="status">{msg}</p>

      <div id="walls-panel" role="tabpanel" aria-labelledby={`wt-${tab}`}>
        {tab === 'foryou' && (
          <>
            <div className="wall-grid">
              {list.filter((x) => !skipped.includes(`${x.recipe.style}/${x.recipe.comp}`)).map((x, i) => (
                <WallCard key={`${x.recipe.style}${x.recipe.comp}${x.festival ? 'f' : ''}${x.recipe.seed}`} recipe={x.recipe} name={x.name} why={x.why} liked={isLikedWall(x.recipe)} onOpen={show} onLike={like} onSkip={x.festival ? null : skip} badge={x.festival ? 'Today' : null} eager={i < 4} />
              ))}
            </div>
            {any && <div className="walls-more"><button className="btn btn-ghost" onClick={() => { setSkipped([]); setTurn((n) => n + 1) }}><RefreshCw size={15} aria-hidden="true" /> Show me others</button></div>}
            <Library />
            {any && <><h2 className="walls-h">Make something special</h2>
            <div className="wall-features">
              {auto && <Feature icon={SunMoon} title="Auto Sky" text="One scene that goes from dawn to night with your real weather" recipe={auto.times[3].recipe} onClick={() => show(auto.recipe)} action="See the whole day" />}
              {twoSample && <Feature icon={HeartHandshake} title="Two Skies" text="Your city and theirs, each with its own time and weather" recipe={twoSample} onClick={() => setCity(true)} busy={twoBusy} action="Choose their city" />}
              {fest && <Feature icon={PartyPopper} title="Festival Skies" text={festival ? `${festival.name} is here` : 'Diwali, Holi, Durga Puja, Eid, Christmas and more'} recipe={fest} onClick={() => show(fest)} action="Open" />}
              {song && <Feature icon={Music2} title="Song Wallpaper" text={player.track ? `The mood of “${player.track.title}”` : 'Play a song in Music, then turn its mood into light'} recipe={song} onClick={() => show(song)} action={player.track ? 'Use this song' : 'See an example'} />}
            </div></>}
            {!any && <p className="opt-note">The built-in skies are resting right now.</p>}
          </>
        )}
        {tab === 'styles' && (
          <>
            <div className="style-row" role="group" aria-label="Style">
              {SHOWN.map((s) => <button key={s.id} className={s.id === style.id ? 'is-on' : ''} aria-pressed={s.id === style.id} onClick={() => setStyleId(s.id)}><strong>{s.name}</strong><small>{s.blurb}</small></button>)}
            </div>
            {!any && <p className="opt-note">No built-in styles right now.</p>}
            <div className="wall-grid">{styleCards.map((r, i) => <WallCard key={r.style + r.comp} recipe={r} name={compOf(r).name} liked={isLikedWall(r)} onOpen={show} onLike={like} eager={i < 4} />)}</div>
          </>
        )}
        {tab === 'create' && (Create ? <Create ctx={ctx} /> : null)}
        {tab === 'mine' && (
          <>
            <div className="chips" role="group" aria-label="Show">{[['saved', 'Saved', saved.length], ['liked', 'Liked', saved.filter((w) => w.liked).length], ['recent', 'Recent', recent.length]].map(([k, l, n]) => <button key={k} className={mine === k ? 'is-on' : ''} aria-pressed={mine === k} onClick={() => setMine(k)}>{l} {n > 0 && <b>{n}</b>}</button>)}{made > 0 && <button onClick={() => setTab('create')}>From my photos <b>{made}</b></button>}</div>
            {mineList.length ? (
              <div className="wall-grid">{mineList.map((w) => (
                <div className="mine" key={w.id}>
                  <WallCard recipe={w.recipe} name={wallName(w.recipe)} why={w.recipe.moment?.place} liked={walls.saved.find((s) => s.id === w.id)?.liked} onOpen={(r) => show(r, mine === 'recent' ? null : w.id)} onLike={like} />
                  <div className="mine-acts">
                    <button className="icon-btn" onClick={() => show(w.recipe, mine === 'recent' ? null : w.id)} aria-label={`Edit ${wallName(w.recipe)}`}><Pencil size={16} aria-hidden="true" /></button>
                    <button className="icon-btn" onClick={() => { const r = { ...w.recipe, seed: newSeed() }; saveWall(r); setMine('saved'); setMsg('Copied, with a fresh version of the scene.') }} aria-label={`Duplicate ${wallName(w.recipe)}`}><Copy size={16} aria-hidden="true" /></button>
                    <button className="icon-btn" onClick={() => { removeWall(w.id); setMsg('Deleted.') }} aria-label={`Delete ${wallName(w.recipe)}`}><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                </div>
              ))}</div>
            ) : (
              <div className="walls-empty">
                {mine === 'liked' ? <Heart size={34} strokeWidth={1.2} aria-hidden="true" /> : <Image size={34} strokeWidth={1.2} aria-hidden="true" />}
                <h2>{mine === 'liked' ? 'Nothing liked yet' : mine === 'recent' ? 'Nothing opened yet' : 'Your collection starts here'}</h2>
                <p>{mine === 'liked' ? 'Tap the heart on a wallpaper and it waits for you here.' : mine === 'recent' ? 'Wallpapers you open show up here.' : 'Save a wallpaper from its preview to keep it on every device.'}</p>
                <button className="btn btn-accent" onClick={() => setTab('foryou')}><Sparkles size={15} aria-hidden="true" /> Find one</button>
              </div>
            )}
          </>
        )}
      </div>
      {/* On the page itself, not inside this view: its entrance animation would hold fixed layers under the menu bar. */}
      {createPortal(<><AnimatePresence>{open && <Preview key="preview" start={open.recipe} id={open.id} ctx={ctx} extras={extras} onClose={() => setOpen(null)} />}</AnimatePresence>
      {city && <CityPicker onPick={twoSkies} onClose={() => setCity(false)} />}
      {form && !open && any && <Chooser ctx={ctx} mood={mood} festival={festival} onClose={() => setForm(false)} onOpen={(r) => { setForm(false); show(r) }} />}</>, document.body)}
    </div>
  )
}
