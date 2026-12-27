import '../../styles/wallpapers.css'
import Create from './Create.jsx'
import WallpapersView, { useWallContext } from './WallpapersView.jsx'

export default function WallpapersPage({ data, env, location, aqi, focus, onFocusDone }) {
  const ctx = useWallContext({ data, env, location, aqi })
  return <WallpapersView ctx={ctx} focus={focus} onFocusDone={onFocusDone} Create={Create} />
}
