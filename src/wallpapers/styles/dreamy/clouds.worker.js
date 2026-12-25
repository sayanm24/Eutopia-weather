import { cloudSheet } from './clouds.js'

self.onmessage = ({ data: { id, seed, opts } }) => {
  try { const s = cloudSheet(seed, opts); self.postMessage({ id, sheet: s }, [s.data.buffer]) } catch (e) { self.postMessage({ id, error: String(e?.message || e) }) }
}
