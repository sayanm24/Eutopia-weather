import { memo, useEffect, useRef, useState } from 'react'
import { Heart } from 'lucide-react'
import { thumb, thumbNow } from '../../wallpapers/thumbs.js'
import { recipeKey } from '../../wallpapers/recipe.js'
import { styleOf } from '../../wallpapers/styles/index.js'

/** The picture of a recipe, drawn when it scrolls near the screen. */
export function WallThumb({ recipe, eager = false, first = false }) {
  const box = useRef(null)
  const key = recipeKey(recipe)
  const [pic, setPic] = useState(() => thumbNow(recipe))
  useEffect(() => {
    let live = true
    let job = null
    const known = thumbNow(recipe)
    setPic((old) => known ?? (old || undefined)) // keep the last picture while a changed one is drawn
    if (known !== undefined) return undefined
    const start = () => { job = thumb(recipe, first); job.promise.then((p) => { if (live && p !== undefined) setPic(p) }) }
    if (eager) { start(); return () => { live = false; job?.cancel() } }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !job) start(); else if (!e.isIntersecting && job) { job.cancel(); job = null } }, { rootMargin: '260px' })
    io.observe(box.current)
    return () => { live = false; io.disconnect(); job?.cancel() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, eager])
  return (
    <span className={`wall-thumb${pic ? ' is-ready' : ''}`} ref={box}>
      {pic && <img src={pic.url} alt="" draggable="false" />}
      {pic === null && <><img src="/sky/partly-dusk.webp" alt="" draggable="false" /><span className="wall-none">No {styleOf(recipe.style).name} preview on this phone</span></>}
    </span>
  )
}

function WallCard({ recipe, name, why, liked, onOpen, onLike, onSkip, badge, eager }) {
  return (
    <article className="wall-card">
      <button className="wall-open" onClick={() => onOpen(recipe)} aria-label={`Open ${name}${why ? `. ${why}` : ''}`}>
        <WallThumb recipe={recipe} eager={eager} />
        {badge && <span className="wall-badge">{badge}</span>}
        <span className="wall-cap"><strong>{name}</strong>{why && <small>{why}</small>}</span>
      </button>
      {onLike && (
        <button className={`wall-like${liked ? ' is-on' : ''}`} onClick={() => onLike(recipe)} aria-pressed={Boolean(liked)} aria-label={`${liked ? 'Unlike' : 'Like'} ${name}`}>
          <Heart size={17} fill={liked ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      )}
      {onSkip && <button className="wall-skip" onClick={() => onSkip(recipe)} aria-label={`Not for me: ${name}`}>Not for me</button>}
    </article>
  )
}
export default memo(WallCard)
