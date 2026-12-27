// Base maps: Esri satellite imagery, a hybrid (imagery + labels), and OpenFreeMap vector maps.
// All keyless. 3D means the globe projection (as on Windy); there is no terrain relief.

const OFM = 'https://tiles.openfreemap.org/styles/'
const vectorCache = new Map()

export const BASEMAPS = [
  { id: 'satellite', label: 'Satellite' },
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'map', label: 'Map' },
  { id: 'dark', label: 'Dark' },
]

async function vectorStyle(name) {
  if (!vectorCache.has(name)) {
    vectorCache.set(name, fetch(OFM + name).then((r) => {
      if (!r.ok) throw new Error(`Base map style failed (${r.status})`)
      return r.json()
    }))
  }
  return structuredClone(await vectorCache.get(name))
}

const SATELLITE = {
  type: 'raster',
  tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
  tileSize: 256,
  maxzoom: 19,
  attribution: 'Imagery © <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics',
}

const LABEL_PAINT = { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0, 0, 0, 0.8)', 'text-halo-width': 1.4 }

/** Full style for a base map. Weather overlays are added separately after the style loads. */
export async function buildStyle(id, { globe }) {
  let style
  if (id === 'satellite' || id === 'hybrid') {
    style = {
      version: 8,
      glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: { satellite: SATELLITE },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#050a16' } },
        { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-fade-duration': 150 } },
      ],
    }
    if (id === 'hybrid') {
      // Borders and place / road / water labels from the vector map, restyled to read on imagery.
      const lib = await vectorStyle('liberty')
      style.sprite = lib.sprite
      style.sources.openmaptiles = lib.sources.openmaptiles
      for (const l of lib.layers) {
        if (l.source !== 'openmaptiles') continue
        if (l.type === 'line' && /boundary/.test(l.id)) style.layers.push({ ...l, paint: { ...l.paint, 'line-color': 'rgba(255,255,255,0.55)' } })
        else if (l.type === 'symbol' && !/poi|shield|oneway|aeroway/.test(l.id)) style.layers.push({ ...l, paint: { ...l.paint, ...LABEL_PAINT } })
      }
    }
  } else {
    style = await vectorStyle(id === 'dark' ? 'dark' : 'liberty')
  }

  style.projection = { type: globe ? 'globe' : 'mercator' }
  style.sky = {
    'sky-color': '#0a1838',
    'horizon-color': '#3b6fb6',
    'fog-color': '#0a1838',
    'sky-horizon-blend': 0.6,
    'horizon-fog-blend': 0.6,
    'fog-ground-blend': 0.4,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
  }
  return style
}
