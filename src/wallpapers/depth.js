// Optional automatic depth, only on strong devices and only when asked. The model runs in the browser: the photo is not sent.
// Depth Anything V2 Small (Apache-2.0) through Transformers.js (Apache-2.0), both downloaded on demand.
import { MAP } from './photo.js'

export const depthAvailable = (level) => (level === 'high' || level === 'ultra') && (navigator.deviceMemory || 8) >= 6 && typeof WebAssembly !== 'undefined'

let pipe = null
export async function autoDepth(blob, onProgress = () => {}) {
  pipe ||= (async () => {
    const { pipeline, env } = await import('@huggingface/transformers')
    env.allowLocalModels = false
    return pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
      dtype: 'q8', device: 'wasm', progress_callback: (e) => { if (e.status === 'progress' && /onnx/.test(e.file || '')) onProgress(Math.min(0.999, (e.progress || 0) / 100)) },
    })
  })().catch((e) => { pipe = null; throw e })
  const run = await pipe
  onProgress(1)
  // A small square copy: memory grows with the square of the size, and the full photo can crash the tab.
  const bmp = await createImageBitmap(blob, { resizeWidth: 392, resizeHeight: 392, resizeQuality: 'high' })
  const sq = document.createElement('canvas'); sq.width = 392; sq.height = 392; sq.getContext('2d').drawImage(bmp, 0, 0); bmp.close()
  const url = URL.createObjectURL(await new Promise((r) => { sq.toBlob(r, 'image/png') }))
  try {
    if (run.processor?.image_processor) Object.assign(run.processor.image_processor, { size: { width: 392, height: 392 } })
    const { depth } = await run(url)
    const c = document.createElement('canvas'); c.width = MAP; c.height = MAP
    const g = c.getContext('2d', { willReadFrequently: true })
    g.imageSmoothingQuality = 'high'; g.drawImage(depth.toCanvas(), 0, 0, MAP, MAP)
    const px = g.getImageData(0, 0, MAP, MAP).data
    const out = new Uint8Array(MAP * MAP)
    let lo = 255; let hi = 0
    for (let i = 0; i < out.length; i++) { const v = px[i * 4]; if (v < lo) lo = v; if (v > hi) hi = v }
    for (let i = 0; i < out.length; i++) out[i] = ((px[i * 4] - lo) / Math.max(1, hi - lo)) * 255
    return out
  } finally { URL.revokeObjectURL(url) }
}
