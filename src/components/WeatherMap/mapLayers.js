// Weather map layer catalogue. Every layer maps to real API variables; values are kept in the
// provider's base unit (m/s, °C, mm, hPa, m, %) and converted only for display.
import { Waves, Ship, Factory, Leaf, Radar, Satellite } from 'lucide-react'
import { Wind, Tornado, Thermometer, ThermometerSun, Droplet, Droplets, CloudRain, CloudLightning, Cloud, CloudFog, Gauge, Eye, Snowflake, MountainSnow, SunMedium } from '../WeatherCards/meteoIcons.jsx'

const hex = (h, a = 1) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a]

// Colour scales: [value in base unit, [r, g, b, alpha]] — interpolated linearly between stops.
const P = {
  wind: [[0, hex('#2c3e7a')], [3, hex('#2f78b5')], [6, hex('#34a7b0')], [9, hex('#4cbf7a')], [12, hex('#b8d24a')], [16, hex('#f2c13d')], [20, hex('#ee8a35')], [25, hex('#db4c3b')], [32, hex('#a8295e')], [45, hex('#6b1f6e')]],
  temp: [[-45, hex('#2b1a5c')], [-25, hex('#3f3fa8')], [-10, hex('#3c7fd4')], [0, hex('#5cc3e8')], [8, hex('#6fd1a6')], [15, hex('#b5dc5e')], [22, hex('#f2d24b')], [28, hex('#f49b3a')], [35, hex('#e0503a')], [45, hex('#8e1a3b')]],
  humidity: [[0, hex('#c9873f')], [30, hex('#d8c56a')], [60, hex('#57b8a4')], [80, hex('#2f84c2')], [100, hex('#24407f')]],
  rain: [[0, hex('#6fb7e8', 0)], [0.09, hex('#6fb7e8', 0)], [0.1, hex('#6fb7e8', 0.55)], [1, hex('#2f7fd0', 0.8)], [3, hex('#2f4fb8')], [6, hex('#7b3fbf')], [10, hex('#c63aa0')], [20, hex('#f04a5a')], [50, hex('#ffd24a')]],
  clouds: [[0, hex('#ffffff', 0)], [10, hex('#ffffff', 0)], [40, hex('#e8eef7', 0.35)], [80, hex('#f4f7fb', 0.7)], [100, hex('#ffffff', 0.85)]],
  pressure: [[960, hex('#6b2d8f')], [990, hex('#3f62c4')], [1005, hex('#46a6c4')], [1013, hex('#6cc79a')], [1020, hex('#d8cf5d')], [1030, hex('#ef9a44')], [1045, hex('#d44b3c')]],
  visibility: [[0, hex('#8d7fa8')], [1000, hex('#a7a0c8')], [5000, hex('#6aa0c8')], [10000, hex('#69c39c')], [30000, hex('#2f6f4f')]],
  snow: [[0, hex('#cfe6ff', 0)], [0.005, hex('#cfe6ff', 0)], [0.01, hex('#cfe6ff', 0.6)], [0.1, hex('#9ec7f2')], [0.3, hex('#6a92d8')], [1, hex('#6a4fc0')], [3, hex('#c25bd0')]],
  freezing: [[0, hex('#5a2a8a')], [1000, hex('#3f62c4')], [2000, hex('#46a6c4')], [3000, hex('#6cc79a')], [4000, hex('#d8cf5d')], [5500, hex('#ef9a44')]],
  cape: [[0, hex('#6fbf73', 0)], [50, hex('#6fbf73', 0)], [150, hex('#6fbf73', 0.5)], [500, hex('#e6d24a')], [1000, hex('#f0973c')], [2000, hex('#e0503a')], [3500, hex('#a8295e')]],
  uv: [[0, hex('#4fb34a')], [3, hex('#e8d23a')], [6, hex('#f0912c')], [8, hex('#e2503a')], [11, hex('#b26fd1')]],
  waves: [[0, hex('#1d3f7a')], [0.5, hex('#2f78b5')], [1, hex('#34a7b0')], [2, hex('#4cbf7a')], [3, hex('#f2c13d')], [5, hex('#ee8a35')], [8, hex('#db4c3b')], [12, hex('#8e1a3b')]],
  pm25: [[0, hex('#4fb34a')], [12, hex('#9fd04a')], [35, hex('#e8d23a')], [55, hex('#f0912c')], [150, hex('#e2503a')], [250, hex('#8e1a3b')]],
  no2: [[0, hex('#4fb34a')], [40, hex('#e8d23a')], [100, hex('#f0912c')], [200, hex('#e2503a')], [400, hex('#8e1a3b')]],
  o3: [[0, hex('#4fb34a')], [60, hex('#9fd04a')], [100, hex('#e8d23a')], [140, hex('#f0912c')], [180, hex('#e2503a')], [240, hex('#8e1a3b')]],
  aqi: [[0, hex('#4fb34a')], [50, hex('#e8d23a')], [100, hex('#f0912c')], [150, hex('#e2503a')], [200, hex('#b26fd1')], [300, hex('#8e1a3b')]],
}

export const LEVELS = [
  { id: 'surface', label: 'Surface', short: 'Surface' },
  { id: '850hPa', label: '850 hPa · ~1,500 m', short: '850 hPa' },
  { id: '700hPa', label: '700 hPa · ~3,000 m', short: '700 hPa' },
  { id: '500hPa', label: '500 hPa · ~5,500 m', short: '500 hPa' },
  { id: '300hPa', label: '300 hPa · ~9,000 m', short: '300 hPa' },
  { id: '250hPa', label: '250 hPa · ~10,500 m (jet stream)', short: '250 hPa' },
]

export const MODELS = [
  { id: 'best_match', label: 'Best match', note: 'Open-Meteo picks the best model per region' },
  { id: 'ecmwf_ifs025', label: 'ECMWF IFS', note: 'European Centre, 25 km' },
  { id: 'gfs_seamless', label: 'GFS', note: 'NOAA, USA' },
  { id: 'icon_seamless', label: 'ICON', note: 'DWD, Germany' },
  { id: 'gem_seamless', label: 'GEM', note: 'Environment Canada' },
  { id: 'meteofrance_seamless', label: 'ARPEGE / AROME', note: 'Météo-France' },
  { id: 'jma_seamless', label: 'JMA', note: 'Japan Meteorological Agency' },
]

/**
 * src: forecast | marine | air (Open-Meteo grids) · radar | satellite (RainViewer tiles)
 * vars(level): API variables; the first is the plotted scalar, a following *_direction makes it a vector field.
 */
export const LAYERS = [
  { id: 'wind', group: 'Wind', label: 'Wind', icon: Wind, src: 'forecast', levels: true, unit: 'wind', palette: P.wind, particles: true,
    vars: (l) => (l === 'surface' ? ['wind_speed_10m', 'wind_direction_10m'] : [`wind_speed_${l}`, `wind_direction_${l}`]) },
  { id: 'gusts', group: 'Wind', label: 'Wind gusts', icon: Tornado, src: 'forecast', unit: 'wind', palette: P.wind, vars: () => ['wind_gusts_10m'] },

  { id: 'temp', group: 'Temperature', label: 'Temperature', icon: Thermometer, src: 'forecast', levels: true, unit: 'temp', palette: P.temp,
    vars: (l) => [l === 'surface' ? 'temperature_2m' : `temperature_${l}`] },
  { id: 'feels', group: 'Temperature', label: 'Feels like', icon: ThermometerSun, src: 'forecast', unit: 'temp', palette: P.temp, vars: () => ['apparent_temperature'] },
  { id: 'dew', group: 'Temperature', label: 'Dew point', icon: Droplet, src: 'forecast', unit: 'temp', palette: P.temp, vars: () => ['dew_point_2m'] },
  { id: 'freezing', group: 'Temperature', label: 'Freezing level', icon: MountainSnow, src: 'forecast', unit: 'height', palette: P.freezing, vars: () => ['freezing_level_height'] },

  { id: 'rain', group: 'Precipitation', label: 'Rain & snow', icon: CloudRain, src: 'forecast', unit: 'mmh', palette: P.rain, vars: () => ['precipitation'] },
  { id: 'thunder', group: 'Precipitation', label: 'Thunderstorms (CAPE)', icon: CloudLightning, src: 'forecast', unit: 'cape', palette: P.cape, vars: () => ['cape'] },
  { id: 'snow', group: 'Precipitation', label: 'Snow depth', icon: Snowflake, src: 'forecast', unit: 'snow', palette: P.snow, vars: () => ['snow_depth'] },

  { id: 'clouds', group: 'Clouds & sky', label: 'Clouds', icon: Cloud, src: 'forecast', unit: 'pct', palette: P.clouds, vars: () => ['cloud_cover'] },
  { id: 'lowclouds', group: 'Clouds & sky', label: 'Low clouds', icon: CloudFog, src: 'forecast', unit: 'pct', palette: P.clouds, vars: () => ['cloud_cover_low'] },
  { id: 'highclouds', group: 'Clouds & sky', label: 'High clouds', icon: Cloud, src: 'forecast', unit: 'pct', palette: P.clouds, vars: () => ['cloud_cover_high'] },
  { id: 'humidity', group: 'Clouds & sky', label: 'Humidity', icon: Droplets, src: 'forecast', unit: 'pct', palette: P.humidity, vars: () => ['relative_humidity_2m'] },
  { id: 'visibility', group: 'Clouds & sky', label: 'Visibility', icon: Eye, src: 'forecast', unit: 'dist', palette: P.visibility, vars: () => ['visibility'] },
  { id: 'uv', group: 'Clouds & sky', label: 'UV index', icon: SunMedium, src: 'forecast', unit: 'uv', palette: P.uv, vars: () => ['uv_index'] },

  { id: 'pressure', group: 'Pressure', label: 'Pressure', icon: Gauge, src: 'forecast', unit: 'hpa', palette: P.pressure, isolines: 4, vars: () => ['pressure_msl'] },

  { id: 'waves', group: 'Ocean', label: 'Waves', icon: Waves, src: 'marine', unit: 'wave', palette: P.waves, particles: true, vars: () => ['wave_height', 'wave_direction'] },
  { id: 'swell', group: 'Ocean', label: 'Swell', icon: Ship, src: 'marine', unit: 'wave', palette: P.waves, particles: true, vars: () => ['swell_wave_height', 'swell_wave_direction'] },

  { id: 'aqi', group: 'Air quality', label: 'US AQI', icon: Leaf, src: 'air', unit: 'aqi', palette: P.aqi, vars: () => ['us_aqi'] },
  { id: 'pm25', group: 'Air quality', label: 'PM2.5', icon: Factory, src: 'air', unit: 'ugm3', palette: P.pm25, vars: () => ['pm2_5'] },
  { id: 'no2', group: 'Air quality', label: 'NO₂', icon: Factory, src: 'air', unit: 'ugm3', palette: P.no2, vars: () => ['nitrogen_dioxide'] },
  { id: 'o3', group: 'Air quality', label: 'Ozone', icon: Factory, src: 'air', unit: 'ugm3', palette: P.o3, vars: () => ['ozone'] },

  { id: 'radar', group: 'Live imagery', label: 'Radar', icon: Radar, src: 'radar' },
  { id: 'satellite', group: 'Live imagery', label: 'Satellite (infrared)', icon: Satellite, src: 'satellite' },
]
// Open-Meteo bills per location, and up to 10 variables cost the same as 1. Layers are therefore fetched
// in bundles: switching between bundled layers (wind → temperature → rain → pressure…) costs no new request.
const BUNDLES = {
  surface: ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'temperature_2m', 'apparent_temperature', 'dew_point_2m', 'precipitation', 'cloud_cover', 'pressure_msl', 'relative_humidity_2m'],
  extra: ['cape', 'snow_depth', 'freezing_level_height', 'visibility', 'uv_index', 'cloud_cover_low', 'cloud_cover_high'],
  marine: ['wave_height', 'wave_direction', 'swell_wave_height', 'swell_wave_direction'],
  air: ['us_aqi', 'pm2_5', 'nitrogen_dioxide', 'ozone'],
}
export const SURFACE_BUNDLE = BUNDLES.surface
/** Variables to request for a layer (its whole bundle). */
export function fetchVars(layer, level) {
  if (layer.src === 'marine') return BUNDLES.marine
  if (layer.src === 'air') return BUNDLES.air
  if (layer.levels && level !== 'surface') return [`wind_speed_${level}`, `wind_direction_${level}`, `temperature_${level}`]
  return BUNDLES.surface.includes(layer.vars(level)[0]) ? BUNDLES.surface : BUNDLES.extra
}

export const layerById = (id) => LAYERS.find((l) => l.id === id) || LAYERS[0]
export const isGridLayer = (layer) => ['forecast', 'marine', 'air'].includes(layer.src)
export const WIND_LAYER = LAYERS[0]

/** Base unit → display value + unit label. */
export function display(unit, v, units) {
  const imp = units === 'imperial'
  if (v == null || Number.isNaN(v)) return { value: '—', unit: '' }
  switch (unit) {
    case 'wind': return imp ? { value: Math.round(v * 2.23694), unit: 'mph' } : { value: Math.round(v * 3.6), unit: 'km/h' }
    case 'temp': return { value: Math.round(imp ? v * 1.8 + 32 : v), unit: imp ? '°F' : '°C' }
    case 'mmh': return { value: v < 10 ? v.toFixed(1) : Math.round(v), unit: 'mm/h' }
    case 'pct': return { value: Math.round(v), unit: '%' }
    case 'hpa': return imp ? { value: (v * 0.02953).toFixed(2), unit: 'inHg' } : { value: Math.round(v), unit: 'hPa' }
    case 'dist': return imp ? { value: (v / 1609.344).toFixed(1), unit: 'mi' } : { value: (v / 1000).toFixed(v < 10000 ? 1 : 0), unit: 'km' }
    case 'snow': return imp ? { value: (v * 39.37).toFixed(1), unit: 'in' } : { value: Math.round(v * 100), unit: 'cm' }
    case 'height': return imp ? { value: Math.round(v * 3.281), unit: 'ft' } : { value: Math.round(v), unit: 'm' }
    case 'wave': return imp ? { value: (v * 3.281).toFixed(1), unit: 'ft' } : { value: v.toFixed(1), unit: 'm' }
    case 'cape': return { value: Math.round(v), unit: 'J/kg' }
    case 'uv': return { value: v.toFixed(1), unit: '' }
    case 'ugm3': return { value: Math.round(v), unit: 'µg/m³' }
    case 'aqi': return { value: Math.round(v), unit: 'AQI' }
    default: return { value: String(v), unit: '' }
  }
}

/** Palette lookup into a reusable RGBA array (alpha 0–255). */
export function colorAt(palette, v, out) {
  if (v == null || Number.isNaN(v)) { out[3] = 0; return out }
  if (v <= palette[0][0]) { const c = palette[0][1]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = c[3] * 255; return out }
  for (let i = 1; i < palette.length; i++) {
    if (v <= palette[i][0]) {
      const [v0, c0] = palette[i - 1]; const [v1, c1] = palette[i]
      const t = (v - v0) / (v1 - v0)
      out[0] = c0[0] + (c1[0] - c0[0]) * t; out[1] = c0[1] + (c1[1] - c0[1]) * t; out[2] = c0[2] + (c1[2] - c0[2]) * t
      out[3] = (c0[3] + (c1[3] - c0[3]) * t) * 255
      return out
    }
  }
  const c = palette[palette.length - 1][1]; out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = c[3] * 255
  return out
}
