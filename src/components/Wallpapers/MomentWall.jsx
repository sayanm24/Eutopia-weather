// The wallpaper that suits this place right now, on Home. One tap opens it large.
import '../../styles/wallpapers.css'
import { useMemo } from 'react'
import { useWallContext, useFestival } from './wallContext.js'
import { STYLES } from '../../wallpapers/styles/index.js'
import { forYou } from '../../wallpapers/suggest.js'
import { usePrefs, useWalls } from '../../wallpapers/store.js'
import { wallName } from '../../wallpapers/wall.js'
import { useRemoved, visibleStyles } from '../../wallpapers/library.js'
import { WallThumb } from './WallCard.jsx'

export default function MomentWall({ data, env, aqi, onOpen }) {
  const ctx = useWallContext({ data, env, aqi })
  const prefs = usePrefs()
  const { taste } = useWalls()
  const festival = useFestival(ctx)
  const removed = useRemoved()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pick = useMemo(() => { const l = forYou({ styles: visibleStyles(STYLES, removed), prefs, taste, ctx, festival: prefs.follow?.festival ? festival : null, count: 2 }); return l.find((p) => p.festival) || l[0] }, [prefs, ctx, festival, removed])
  if (!pick) return null
  return (
    <button className="moment" onClick={() => onOpen(pick)}>
      <WallThumb recipe={pick.recipe} />
      <div><h2>{pick.name || wallName(pick.recipe)}</h2><p>{pick.why || 'Made for this sky.'}</p><em>See your wallpapers</em></div>
    </button>
  )
}
