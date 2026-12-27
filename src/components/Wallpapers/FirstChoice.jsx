// The choice form after a first sign-in. Shown once: finishing or skipping it is remembered with the account.
import '../../styles/wallpapers.css'
import { useState } from 'react'
import { usePrefs } from '../../wallpapers/store.js'
import { useFestival, useWallContext } from './WallpapersView.jsx'
import Chooser from './Chooser.jsx'
import Preview from './Preview.jsx'
import { STYLES } from '../../wallpapers/styles/index.js'
import { useRemoved, visibleStyles } from '../../wallpapers/library.js'

export default function FirstChoice({ data, env, location, aqi, onDone }) {
  const prefs = usePrefs()
  const [stage, setStage] = useState(prefs.done ? 'over' : 'form')
  const [recipe, setRecipe] = useState(null)
  const ctx = useWallContext({ data, env, location, aqi })
  const festival = useFestival(ctx)
  const removed = useRemoved()
  if (stage === 'over' || !visibleStyles(STYLES, removed).some((s) => !s.hidden)) return null
  if (recipe) return <Preview start={recipe} ctx={ctx} onClose={() => { setStage('over'); onDone() }} />
  return <Chooser ctx={ctx} festival={festival} onOpen={setRecipe} onClose={(skipped) => { setStage('over'); if (!skipped) onDone() }} />
}
