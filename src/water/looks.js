// What the other three scenes know: 100 rains, 100 ways for the waterfall to fall and 100 ways to pour ink. Each is one thing
// (the first word of its name) done in one way (the second), sorted by the kind of beat it belongs to. Pure numbers (tests/water.test.js).
const TAU = 6.2832
const { sin, cos, abs, floor, max, min, exp } = Math
const clamp = (v, a = 0, b = 1) => max(a, min(b, v))
const ease = (t) => t * t * (3 - 2 * t)
const fr = (v) => v - floor(v)
const push = (b) => exp(-fr(b) * 3.2)
const wave = (v) => 0.5 + 0.5 * sin(v)
const bump = (d, w) => exp(-(d * d) / (w * w))
const round = (d) => d - floor(d + 0.5)
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s) }
const swing = (b) => { const p = fr(b); return (p < 0.5 ? ease(ease(p * 2)) : 1 - ease(ease(p * 2 - 1))) * 2 - 1 }

/* ── Rain. What falls: how many drops 0..1, how fast, how big 0..1, and where across the pool (u -1..1) and when it is thick. ── */
const DROPS = {
  deep: { feel: 'soft', amount: 0.2, speed: 2.7, size: 1, at: () => 1 }, // few, big, very slow
  drizzle: { feel: 'soft', amount: 0.42, speed: 3.8, size: 0.1, at: () => 1 }, // fine and light
  lull: { feel: 'soft', amount: 0.34, speed: 3.3, size: 0.5, at: (b, u) => 0.25 + 0.75 * ease(wave(b * 0.39 - u * 1.6)) }, // comes and goes like breathing
  shower: { feel: 'low', amount: 0.52, speed: 7, size: 0.45, at: () => 1 },
  patter: { feel: 'low', amount: 0.62, speed: 6, size: 0.75, at: (b) => 0.18 + 0.82 * push(b) }, // a handful on every beat
  curtains: { feel: 'low', amount: 0.78, speed: 8, size: 0.35, at: (b, u) => 0.1 + 0.9 * clamp(cos((u * 1.2 - b / 8) * TAU) * 1.6) }, // bands that cross the stage
  downpour: { feel: 'high', amount: 0.95, speed: 13, size: 0.55, at: () => 1 },
  monsoon: { feel: 'high', amount: 1, speed: 11.5, size: 0.9, at: (b, u) => 0.45 + 0.55 * wave(b * 0.785 + u * 4) }, // heavy sheets
  needles: { feel: 'high', amount: 0.9, speed: 17, size: 0.12, at: (b, u) => 0.6 + 0.4 * wave(b * 1.57 - u * 7) }, // thin and very fast
  hammer: { feel: 'high', amount: 1, speed: 14.5, size: 0.8, at: (b) => 0.22 + 0.78 * push(b) }, // the sky opens on every beat
}
/* How it slides: slant (sideways for each unit it falls, right is +), curve (how much the path bends) and the share that falls the other way. */
const WINDS = {
  straight: () => [0, 0, 0],
  left: () => [-0.42, 0, 0],
  right: () => [0.42, 0, 0],
  sway: (b) => [0.5 * swing(b / 8), 0, 0],
  gust: (b) => [0.12 + 0.5 * push(b / 4), 0.12, 0],
  crossing: () => [0.34, 0, 0.5],
  bendleft: () => [-0.2, -0.34, 0],
  bendright: () => [0.2, 0.34, 0],
  whirl: (b, u) => [0.55 * sin(b * 0.393 + u * 2.6), 0.2 * cos(b * 0.393 + u * 2.6), 0],
  shiver: (b) => [(floor(b) % 2 ? 0.3 : -0.3) * clamp(fr(b) * 5), 0, 0.12],
}
/** name → { feel, amount, speed, size, at(b, u), way(b, u) } */
export const RAINS = Object.fromEntries(Object.entries(DROPS).flatMap(([d, D]) => Object.entries(WINDS).map(([w, way]) => [`${d} ${w}`, { ...D, way }])))

/* ── The waterfall. The figure the opening of the lip draws (x -1..1, s = where it stands in its round, 0..1). ── */
const FIGURES = {
  sheet: (x) => clamp((0.86 - abs(x)) * 7) * (0.86 + 0.14 * sin(x * 13)),
  heart: (x) => bump(x, 0.27),
  twins: (x) => bump(abs(x) - 0.46, 0.15),
  trio: (x) => max(bump(x + 0.62, 0.12), bump(x, 0.14), bump(x - 0.62, 0.12)),
  comb: (x) => clamp(cos(x * 21) * 2.2) * clamp((0.92 - abs(x)) * 8),
  banks: (x) => clamp((abs(x) - 0.4) * 6) * clamp((0.95 - abs(x)) * 8),
  ribbon: (x, s) => bump(x - 0.7 * sin(s * TAU), 0.17),
  braid: (x, s) => max(bump(x - 0.55 * sin(s * TAU), 0.1), bump(x + 0.55 * sin(s * TAU), 0.1), bump(x - 0.55 * cos(s * TAU), 0.08) * 0.8),
  steps: (x, s) => (0.12 + 0.88 * (floor(((s < 0.5 ? x : -x) * 0.5 + 0.5) * 5) + 1) / 5) * clamp((0.92 - abs(x)) * 8),
  windows: (x, s) => ((floor((x + 1) * 4) + floor(s * 8)) % 2 ? 1 : 0.06) * clamp((0.95 - abs(x)) * 8),
}
/* When it opens: beats and place → how far 0..1. */
const TIMINGS = {
  flows: { feel: 'soft', at: (b, x) => 0.62 + 0.12 * sin(b * 0.5 + x * 4) },
  breathes: { feel: 'soft', at: (b) => 0.24 + 0.58 * ease(wave(b * 0.39)) },
  leans: { feel: 'soft', at: (b, x) => 0.2 + 0.58 * ease(clamp(0.5 + 0.5 * x * 1.4 * swing(b / 8))) },
  halves: { feel: 'low', at: (b) => 0.22 + 0.78 * push(b / 2) },
  trades: { feel: 'low', at: (b, x) => 0.18 + 0.82 * push(b / 2 + (x < 0 ? 0 : 0.5)) },
  closes: { feel: 'low', at: (b, x) => 0.18 + 0.82 * push(b / 2 - (1 - abs(x)) * 0.5) },
  beats: { feel: 'high', at: (b) => 0.2 + 0.8 * push(b) },
  opens: { feel: 'high', at: (b, x) => 0.14 + 0.86 * push(b - abs(x) * 0.8) },
  rolls: { feel: 'high', at: (b, x) => 0.14 + 0.86 * push(b / 2 - x * 0.45) },
  stutters: { feel: 'high', at: (b) => (floor(b * 2) % 4 === 3 ? 0.08 : 0.16 + 0.84 * push(b * 2)) },
}
/** name → { feel, at(b, x) → flow 0..1 } */
export const FALLS = Object.fromEntries(Object.entries(FIGURES).flatMap(([f, F]) => Object.entries(TIMINGS).map(([t, T]) => [`${f} ${t}`, { feel: T.feel, at: (b, x) => F(x, fr(b / 16)) * T.at(b, x) }])))

/* ── Ink. Where it enters the water: [x, y, direction x, direction y] for each source; y = 1 is the surface. ── */
const many = (n, f) => Array.from({ length: n }, (_, q) => f(q, q / n, (q / n) * TAU))
const POURS = {
  drop: (n) => [[0.5 + 0.22 * sin(n * 2.4), 0.95, 0, -1]],
  twins: () => [[0.3, 0.95, 0.12, -1], [0.7, 0.95, -0.12, -1]],
  springs: (n) => [[n % 2 ? 0.28 : 0.72, 0.06, n % 2 ? 0.2 : -0.2, 1]],
  corners: (n) => (n % 2 ? [[0.04, 0.94, 0.72, -0.7], [0.96, 0.06, -0.72, 0.7]] : [[0.96, 0.94, -0.72, -0.7], [0.04, 0.06, 0.72, 0.7]]),
  sides: (n) => [[0.04, 0.35 + 0.3 * hash(n), 1, 0.05], [0.96, 0.35 + 0.3 * hash(n + 5), -1, 0.05]],
  flower: () => many(6, (q, i, a) => [0.5 + 0.05 * cos(a), 0.52 + 0.07 * sin(a), cos(a), sin(a)]),
  wreath: () => many(6, (q, i, a) => [0.5 + 0.3 * cos(a), 0.5 + 0.34 * sin(a), -sin(a), cos(a)]),
  rain: (n) => many(5, (q) => [0.08 + 0.84 * hash(n * 5 + q * 3.3), 0.97, 0, -0.7]),
  row: () => many(5, (q) => [0.14 + q * 0.18, 0.96, 0, -0.85]),
  stairs: (n) => many(4, (q) => [(n % 2 ? 0.2 + q * 0.2 : 0.8 - q * 0.2), 0.88 - q * 0.2, n % 2 ? 0.5 : -0.5, -0.5]),
}
/* How it is poured: p = 0..1 through the pour → strength, turn of the direction (radians), width, ink, and a shift of the source. */
const HANDS = {
  sinks: { feel: 'soft', long: 14, at: () => [0.5, 0, 1.1, 0.8] },
  curls: { feel: 'soft', long: 18, at: (p) => [0.7, 1.9 * (p - 0.5), 0.9, 0.8] },
  veils: { feel: 'soft', long: 20, at: (p) => [0.42, 0.3 * sin(p * TAU), 1.5, 0.42, 0.14 * (p - 0.5)] },
  pours: { feel: 'low', long: 12, at: () => [1.1, 0, 1, 1.4] },
  writes: { feel: 'low', long: 20, at: (p) => [0.95, 0.9 * sin(p * TAU), 0.62, 1.2, 0.18 * sin(p * TAU)] },
  crosses: { feel: 'low', long: 16, at: (p) => [1.1, floor(p * 4) % 2 ? 0.7 : -0.7, 0.8, 1.1] },
  shoots: { feel: 'high', long: 8, at: () => [2.3, 0, 0.62, 1.7] },
  bursts: { feel: 'high', long: 12, at: (p) => [2, (floor(p * 11.99) / 12) * TAU, 1, 1.3] },
  stutters: { feel: 'high', long: 18, at: (p) => [fr(p * 3) < 0.5 ? 2 : 0, 0.25 * (floor(p * 3) - 1), 0.85, fr(p * 3) < 0.5 ? 1.7 : 0] },
  spins: { feel: 'high', long: 18, at: (p) => [1.8, p * TAU * 0.8, 0.8, 1.2] },
}
/** name → { feel, pour(n) → blots { wait (steps), x, y, vx, vy, r, ink, src } } for beat number n */
export const INKS = Object.fromEntries(Object.entries(POURS).flatMap(([s, src]) => Object.entries(HANDS).map(([h, H]) => [`${s} ${h}`, { feel: H.feel, pour: (n) => {
  const S = src(n); const L = max(3, Math.round(H.long / Math.sqrt(S.length))); const weight = 1 / Math.sqrt(S.length); const blots = []
  S.forEach(([x, y, dx, dy], q) => { for (let i = 0; i < L; i++) {
    const [v, turn, r, ink, shift = 0] = H.at(i / L); if (!ink) continue
    const c = cos(turn); const d = sin(turn); blots.push({ wait: i * 2 + q, x: clamp(x - dy * shift, 0.02, 0.98), y: clamp(y + dx * shift, 0.02, 0.98), vx: (dx * c - dy * d) * v, vy: (dx * d + dy * c) * v, r: 0.03 * r, ink: ink * (0.45 + 0.55 * weight), src: q })
  } })
  return blots
} }])))

const sorted = (all) => { const by = { soft: [], low: [], high: [] }; for (const [n, v] of Object.entries(all)) by[v.feel].push(n); by.burst = by.high; return by }
/** The names of each scene's looks by the kind of beat. */
export const LOOKS = { rain: sorted(RAINS), curtain: sorted(FALLS), ink: sorted(INKS) }
