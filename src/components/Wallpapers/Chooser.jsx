// The picture form: five quick steps, a live preview that answers every tap, then three wallpapers made for you.
import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, ChevronLeft, CloudRain, Clock3, Image, Music2, PartyPopper, Play, Smartphone, Sparkles } from 'lucide-react'
import { useDialog } from '../../hooks/useDialog.js'
import { STYLES, compOf } from '../../wallpapers/styles/index.js'
import { makeRecipe, PALETTES } from '../../wallpapers/recipe.js'
import { forYou, MOODS, momentOf } from '../../wallpapers/suggest.js'
import { EMPTY_PREFS, prefs as store } from '../../wallpapers/store.js'
import { WallThumb } from './WallCard.jsx'
import { available, useRemoved, visibleStyles } from '../../wallpapers/library.js'

const STEPS = ['Which skies do you love?', 'Pick your colours', 'What do you listen to?', 'What should it follow?', 'Moving or still?']
const HINT = ['Choose as many as you like', 'Choose as many as you like', 'Your music mood shapes the picks', 'Your wallpaper can change by itself', 'You can change this for every wallpaper']
const COLOURS = ['warm', 'cool', 'dark', 'pastel', 'vibrant']
const COL_SCENE = { warm: ['dreamy', 'coast', 'golden'], cool: ['cinematic', 'lake', 'dawn'], dark: ['cinematic', 'city', 'night'], pastel: ['dreamy', 'hill', 'dusk'], vibrant: ['dreamy', 'rooftops', 'day'] }
const MOOD_SCENE = { romantic: ['dreamy', 'bridge', 'dusk'], chill: ['cinematic', 'lake', 'golden'], energetic: ['dreamy', 'coast', 'day'], sad: ['cinematic', 'forest', 'dawn', 'fog'], devotional: ['folk', 'mandala', 'dusk'], party: ['cinematic', 'city', 'night'] }
const FOLLOWS = [['weather', 'Weather', 'Rain outside, rain on your screen', CloudRain], ['time', 'Time', 'Sunrise, sunset and the real moon', Clock3], ['music', 'Music', 'Moves softly with your song', Music2], ['festival', 'Festivals', 'Diwali lamps, Holi colours and more', PartyPopper]]

const flip = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

export function ScreenPicker({ value, onChange }) {
  const live = value.home !== 'normal' || value.lock !== 'normal'
  const set = (k, v) => onChange({ ...value, [k]: v, live: (k === 'home' ? v : value.home) === 'live' || (k === 'lock' ? v : value.lock) === 'live' })
  return (
    <div className="screens">
      <button type="button" role="switch" aria-checked={value.live} className={`live-switch${value.live ? ' is-on' : ''}`} onClick={() => onChange(value.live ? { live: false, home: 'normal', lock: 'normal' } : { live: true, home: 'live', lock: 'live' })}>
        <span><strong>Live wallpaper</strong><small>{value.home === value.lock ? (value.live ? 'Moves on both screens' : live ? 'Screens stay as they are' : 'A still picture on both screens') : 'Different on each screen'}</small></span>
        <i aria-hidden="true" />
      </button>
      {[['lock', 'Lock screen'], ['home', 'Home screen']].map(([k, label]) => (
        <fieldset key={k} className="seg"><legend>{label}</legend>
          {[['live', 'Live'], ['normal', 'Normal'], ['keep', 'Don’t change']].map(([v, t]) => (
            <label key={v} className={value[k] === v ? 'is-on' : ''}><input type="radio" name={`screen-${k}`} checked={value[k] === v} onChange={() => set(k, v)} />{t}</label>
          ))}
        </fieldset>
      ))}
    </div>
  )
}

function Tile({ on, onClick, recipe, title, sub }) {
  return (
    <button type="button" className={`pick${on ? ' is-on' : ''}`} aria-pressed={on} onClick={onClick}>
      <WallThumb recipe={recipe} eager />
      <span className="pick-cap"><strong>{title}</strong>{sub && <small>{sub}</small>}</span>
      <span className="pick-tick" aria-hidden="true">{on && <Check size={15} strokeWidth={3} />}</span>
    </button>
  )
}

export default function Chooser({ ctx, mood, festival, onClose, onOpen }) {
  const [p, setP] = useState(() => ({ ...EMPTY_PREFS, ...store.get() }))
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const skip = () => { store.set({ done: true }); onClose(true) }
  const ref = useDialog(skip)
  const patch = (x) => setP((q) => ({ ...q, ...x }))
  const go = (n) => { setDir(n > step ? 1 : -1); if (n === 5) store.set({ ...p, done: true }); setStep(n) }
  const removed = useRemoved()
  const styles = useMemo(() => visibleStyles(STYLES, removed), [removed])
  const scene = (style, comp, time, env, palette) => available(makeRecipe({ style, comp, seed: 3, palette: palette || 'natural', moment: momentOf(ctx, { time, env: env || 'partly-cloudy' }) }), STYLES, removed)
  const tiles = useMemo(() => ({
    styles: styles.filter((s) => !s.hidden).map((s) => [s, scene(s.id, s.preview.comp, 'golden')]),
    colours: COLOURS.map((c) => [c, scene(COL_SCENE[c][0], COL_SCENE[c][1], COL_SCENE[c][2], null, c)]),
    moods: MOODS.map(([m, label]) => [m, label, scene(...MOOD_SCENE[m])]),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [styles])
  const picks = useMemo(() => forYou({ styles, prefs: p, ctx, mood: p.moods[0] || mood, festival: p.follow.festival ? festival : null, count: 4 }).filter((x) => !x.festival).slice(0, 3), [p, ctx, mood, festival, styles])
  const now = picks[0]

  return (
    <div className="chooser" role="dialog" aria-modal="true" aria-labelledby="chooser-title" ref={ref} tabIndex={-1}>
      <div className="chooser-bg" aria-hidden="true">{now && <WallThumb recipe={now.recipe} eager />}</div>
      <header>
        {step > 0 && step < 5 ? <button className="icon-btn" onClick={() => go(step - 1)} aria-label="Back"><ChevronLeft size={22} aria-hidden="true" /></button> : <span />}
        {step < 5 && <div className="dots" role="progressbar" aria-valuemin={1} aria-valuemax={5} aria-valuenow={step + 1} aria-label="Step">{STEPS.map((s, i) => <i key={s} className={i <= step ? 'is-on' : ''} />)}</div>}
        {step < 5 ? <button className="text-btn" onClick={skip}>Skip</button> : <span />}
      </header>
      <div className="chooser-body">
        <motion.section key={step} initial={{ opacity: 0, x: 36 * dir }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.26, ease: 'easeOut' }}>
          <h2 id="chooser-title">{step < 5 ? STEPS[step] : 'Made for you'}</h2>
          <p className="chooser-hint">{step < 5 ? HINT[step] : 'Three to start with. Tap one to see it on a phone.'}</p>
          {step === 0 && <div className="picks picks-3">{tiles.styles.map(([s, r]) => <Tile key={s.id} on={p.styles.includes(s.id)} onClick={() => patch({ styles: flip(p.styles, s.id) })} recipe={r} title={s.name} sub={s.blurb} />)}</div>}
          {step === 1 && <div className="picks picks-5">{tiles.colours.map(([c, r]) => <Tile key={c} on={p.colours.includes(c)} onClick={() => patch({ colours: flip(p.colours, c) })} recipe={r} title={PALETTES[c].label} />)}</div>}
          {step === 2 && <div className="picks picks-6">{tiles.moods.map(([m, label, r]) => <Tile key={m} on={p.moods.includes(m)} onClick={() => patch({ moods: flip(p.moods, m) })} recipe={r} title={label} />)}</div>}
          {step === 3 && (
            <div className="follows">{FOLLOWS.map(([k, label, sub, Icon]) => (
              <button type="button" key={k} className={`follow${p.follow[k] ? ' is-on' : ''}`} role="switch" aria-checked={p.follow[k]} onClick={() => patch({ follow: { ...p.follow, [k]: !p.follow[k] } })}>
                <Icon size={26} strokeWidth={1.5} aria-hidden="true" /><span><strong>{label}</strong><small>{sub}</small></span><i aria-hidden="true" />
              </button>
            ))}</div>
          )}
          {step === 4 && (
            <div className="chooser-live">
              <div className="mini-phones" aria-hidden="true">{[['lock', 'Lock'], ['home', 'Home']].map(([k, l]) => <div key={k} className={`mini-phone is-${k}`}>{now && <WallThumb recipe={now.recipe} eager />}<em>{p.screens[k] === 'live' ? <><Play size={11} fill="currentColor" /> Live</> : p.screens[k] === 'normal' ? <><Image size={11} /> Still</> : <><Smartphone size={11} /> Yours</>}</em><b>{l}</b></div>)}</div>
              <ScreenPicker value={p.screens} onChange={(screens) => patch({ screens })} />
            </div>
          )}
          {step === 5 && <div className="picks picks-3 is-final">{picks.map((x) => (
            <button type="button" key={x.recipe.seed + x.recipe.comp} className="pick" onClick={() => onOpen(x.recipe)}><WallThumb recipe={x.recipe} eager /><span className="pick-cap"><strong>{x.name}</strong><small>{x.why}</small></span></button>
          ))}</div>}
        </motion.section>
      </div>
      <footer>
        {step > 0 && step < 4 && now && <div className="chooser-peek" aria-live="polite"><WallThumb recipe={now.recipe} eager /><span><small>Your sky so far</small>{compOf(now.recipe).name}</span></div>}
        {step < 5
          ? <button className="btn btn-accent" onClick={() => go(step + 1)}>{step === 4 ? <><Sparkles size={16} aria-hidden="true" /> Show my wallpapers</> : 'Continue'}</button>
          : <button className="btn btn-accent" onClick={() => onClose(false)}>See all wallpapers</button>}
        <p>Change later in Settings</p>
      </footer>
    </div>
  )
}
