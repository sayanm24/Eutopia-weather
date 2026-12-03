// Meteocons (Bas Milius, MIT) as drop-in replacements for the Lucide weather icons: same names and the same
// props (size, style, className, aria-*), so a file only changes where it imports them from.
// Always the still files: these sit in labels, lists and charts, where motion would only distract.
function make(file) {
  function MeteoIcon({ size = 24, style, className, strokeWidth, absoluteStrokeWidth, color, ...rest }) {
    // The artwork fills ~70% of its box; draw it larger and pull the margins in to keep the old footprint.
    const box = Math.round(size * 1.4)
    const pull = -Math.round((box - size) / 2)
    return (
      <img
        src={`/meteocons/still/${file}.svg`} width={box} height={box} alt="" draggable={false} decoding="async"
        className={`wglyph${className ? ` ${className}` : ''}`} style={{ margin: pull, ...style }} {...rest}
      />
    )
  }
  MeteoIcon.displayName = `Meteo(${file})`
  return MeteoIcon
}

export const Thermometer = make('thermometer')
export const ThermometerSun = make('thermometer-warmer')
export const Droplets = make('humidity')
export const Droplet = make('raindrop')
export const Wind = make('wind')
export const Tornado = make('windsock')
export const SunMedium = make('uv-index')
export const Eye = make('mist')
export const Gauge = make('barometer')
export const Umbrella = make('umbrella')
export const Cloud = make('cloudy')
export const CloudRain = make('rain')
export const CloudLightning = make('thunderstorms')
export const CloudFog = make('fog')
export const Snowflake = make('snowflake')
export const MountainSnow = make('snow')
export const Sun = make('clear-day')
export const Moon = make('moon-waxing-gibbous')
export const Sunrise = make('sunrise')
export const Sunset = make('sunset')

/** Any still Meteocons file by name (for picks like the mix cards). */
export function Meteo({ name, ...props }) {
  const Icon = (cache[name] ||= make(name))
  return <Icon {...props} />
}
const cache = {}
