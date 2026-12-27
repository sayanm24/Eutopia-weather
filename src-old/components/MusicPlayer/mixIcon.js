// A Meteocons symbol for a mix card, read from the mix's own name (first match wins). Night mixes and mixes
// whose name says nothing about the sky (language cards, Slow Love, Instrumental…) return null → music notes.
const RULES = [
  [/storm|thunder/i, 'thunderstorms'],
  [/drizzle/i, 'drizzle'],
  [/monsoon|rain|downpour|window seat/i, 'rain'],
  [/mist|fog/i, 'fog'],
  [/low sky|grey|muted/i, 'overcast'],
  [/snow|winter/i, 'snowflake'],
  [/golden|sunset/i, 'sunset'],
  [/morning|rise|fresh start|coffee/i, 'sunrise'],
  [/breeze/i, 'wind'],
  [/cloud|light & shade/i, 'partly-cloudy-day'],
  [/sunshine|summer|heatwave|feel-good/i, 'clear-day'],
  [/evening|unwind/i, 'horizon'],
  [/diwali|holi|durga|navratri|eid|christmas|lohri|ganesh/i, 'star'],
]


export function mixIcon(mix) {
  return RULES.find(([re]) => re.test(mix.name))?.[1] || null
}
