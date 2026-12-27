// A hundred more movements for the fountain, made for the moment the beat goes up: the water gathers (rise), bursts out of the
// pool on the beat, and climbs (burst). Same rules as moves.js, which mixes these in. Pure numbers (tests/water.test.js).
//   rise   one bar before a big part: (f ±1, r 0..1 chance, k 0..1 how far the rise has come) → throws whose tops meet the beat
//   burst  one bar from the big beat on: the water LEAVES the pool on the beat (out), wide sprays first, towers climbing behind them
const TAU = 6.2832
const { sin, cos, abs, floor, max, min, sign, exp } = Math
const clamp = (v, a = 0, b = 1) => max(a, min(b, v))
const ease = (t) => t * t * (3 - 2 * t)
const fr = (v) => v - floor(v)
const push = (b) => exp(-fr(b) * 3.2)
const swing = (b) => { const p = fr(b); return (p < 0.5 ? ease(ease(p * 2)) : 1 - ease(ease(p * 2 - 1))) * 2 - 1 }
const hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s) }
const wave = (v) => 0.5 + 0.5 * sin(v)
const bump = (d, w) => exp(-(d * d) / (w * w))
const round = (d) => d - floor(d + 0.5)
/** A bar of drum strokes as one swell: up at each stroke, falling away. */
const drum = (b, bar, hits) => { const p = fr(b / bar) * bar; let v = 0; for (const h of hits) { const d = p - h; v = max(v, exp(-(d < 0 ? d + bar : d) * 3.4)) } return v }

export const MORE_FLOWS = {
  soft: {
    lullaby: (b, i, u, j) => { const g = floor(j / 12) * 1.571; return [0.3 + 0.55 * ease(wave(b * 0.262 + g)), 0.18 * sin(b * 0.262 + g), 0] },
    feather: (b, i, u) => { const c = 0.9 * sin(b * 0.196); return [0.4 + 0.55 * bump(u - c, 0.4), 0.3 * cos(b * 0.196), 0.16] },
    moonpath: (b, i, u) => { const s = sin(b * 0.262); return [0.24 + 0.76 * max(bump(u - s, 0.2), bump(u + s, 0.2)), 0, 0.1] },
    diya: (b, i, u, j) => [j % 8 === 3 ? 0.88 + 0.1 * sin(b * 1.9 + j) : j % 8 === 2 || j % 8 === 4 ? 0.5 : 0.18, 0.05 * sin(b * 0.7 + j), -0.1],
    riverbend: (b, i, u) => [0.55 + 0.22 * sin(u * 3 + b * 0.2), 0.36 * sin(u * 3.1 + b * 0.262), 0.22 * cos(u * 3.1 + b * 0.262)],
    shawl: (b, i, u) => { const k = ease(0.5 + 0.5 * swing(b / 16)); return [0.3 + 0.65 * k * (0.5 + 0.5 * u) + 0.65 * (1 - k) * (0.5 - 0.5 * u), 0, 0.3 * (2 * k - 1)] },
    blossom: (b, i, u, j) => { const k = ease(wave(b * 0.262 + (j % 4) * 0.8)); return [0.36 + 0.56 * k, u * 0.34 * k, (j % 2 ? 0.26 : -0.26) * k] },
    hush: (b, i, u) => { const p = fr(b / 8); const v = p < 0.5 ? ease(p * 2) : 1 - ease(p * 2 - 1); return [0.18 + 0.62 * v * (1 - u * u), 0, -0.2 * v] },
  },
  low: {
    clockwork: (b, i) => [0.28 + 0.78 * bump(round(i - floor(b) / 8), 0.07) * (0.6 + 0.4 * push(b)), 0, 0],
    dominoes: (b, i) => { const k = clamp((fr(b / 4) * 1.5 - i) * 5); return [0.92 - 0.34 * k, 0.46 * k, 0] },
    twostep: (b, i, u, j) => { const s = floor(b); return [(s % 4 < 2) === (j % 4 < 2) ? 1 : 0.34, (s % 2 ? 0.22 : -0.22) * clamp(fr(b) * 6), 0] },
    metronome: (b, i, u) => [0.62 + 0.34 * abs(swing(b / 2)), 0.36 * swing(b / 2) * (u < 0 ? 1 : -1), 0],
    braid: (b, i, u, j) => { const a = b * 0.785 + (j % 3) * 2.094; return [0.6 + 0.36 * cos(a), 0.36 * sin(a), 0] },
    train: (b, i, u, j) => [(((j - floor(b * 2)) % 9) + 9) % 9 < 4 ? 0.95 : 0.24, 0.16, 0],
    turnstile: (b, i) => [0.28 + 0.72 * floor(fr(i * 2 - b / 8) * 4) / 3, 0, 0.14],
    doorway: (b, i, u) => { const out = abs(u) > 0.5; const k = push(b / 2 + (out ? 0 : 0.5)); return [0.3 + 0.7 * k, -sign(u || 1) * 0.24 * k * (out ? 1 : -1), 0] },
  },
  high: {
    jackhammer: (b, i, u, j) => [0.34 + 0.74 * push(b * 2 + (floor(j / 12) % 2) * 0.5), 0, 0],
    sirens: (b, i, u) => { const a = b * 1.571 + u * 1.571; return [0.3 + 0.78 * abs(sin(a)), u * 0.36 * cos(a), 0] },
    bolts: (b, i, u, j) => { const g = floor(j / 8); return [0.45 + 0.62 * hash(g * 4.7 + floor(b) * 3.3), (g + floor(b)) % 2 ? 0.5 : -0.5, 0] },
    breaker: (b, i) => { const p = fr(b / 2) * 1.6 - 0.2 - i; return [0.26 + 0.84 * exp(-(p > 0 ? p * 4 : -p * 14)), 0.44 * bump(p, 0.2), 0] },
    rowdy: (b, i, u, j) => { const k = j % 3 === floor(b) % 3; return [k ? 1.08 : 0.3, 0, k ? 0.3 : 0] },
    blades: (b, i, u, j) => [0.58 + 0.5 * abs(cos(b * 1.571)), 0.52 * sin(b * 1.571) * (j % 2 ? 1 : -1), 0],
    stadium: (b, i) => [0.26 + 0.84 * max(0, cos((i - b / 4) * TAU)) ** 1.5, 0, 0.12],
    tabor: (b, i, u, j) => [0.28 + 0.8 * drum(b + (j % 2) * 0.25, 4, [0, 0.75, 1.5, 2.5, 3.25]), 0.12 * (j % 2 ? 1 : -1), 0],
  },
  burst: {
    geyser: (b, i, u) => [0.26 + 0.84 * bump(u, 0.32) * (0.72 + 0.28 * push(b)), u * 0.55, 0],
    eruption: (b, i, u) => { const k = push(b / 2); return [0.42 + 0.66 * k * (1 - 0.35 * abs(u)), u * 0.55 * k, 0] },
    skybreak: (b, i, u, j) => [0.82 + 0.28 * push(b), 0, (j % 2 ? 0.26 : -0.26) * push(b)],
    overflow: (b, i, u) => { const k = fr(b / 4); return [1.06 - 0.5 * k * abs(u), u * (0.1 + 0.44 * k), 0] },
    fireline: (b, i, u, j) => [0.44 + 0.66 * hash(j * 2.7 + floor(b * 2) * 6.1), 0, 0.2 * (hash(j + floor(b * 2)) - 0.5)],
    doublecrown: (b, i, u) => { const s = sign(u || 1) * 0.5; return [0.26 + 0.84 * bump(u - s, 0.24), clamp((u - s) * 1.1 * (0.4 + push(b / 2)), -0.55, 0.55), 0] },
    cyclone: (b, i) => { const a = b * 3.1416 + i * TAU * 2; return [0.55 + 0.52 * wave(a), 0.46 * cos(a), 0.38 * sin(a)] },
    tsunami: (b, i) => { const k = clamp(1 - abs(round(i * 0.6 - b / 6)) * 3.4); return [0.3 + 0.8 * k, 0.5 * k, 0.1 * k] },
    heartbeat: (b, i, u) => { const p = fr(b / 2) * 2; const k = max(exp(-p * 5), p > 0.5 ? 0.85 * exp(-(p - 0.5) * 3.4) : 0); return [0.26 + 0.84 * k * (1 - 0.3 * u * u), 0, 0] },
    surge: (b) => { const p = fr(b / 2); return [0.22 + 0.88 * (p < 0.12 ? p / 0.12 : p < 0.62 ? 1 : 1 - (p - 0.62) / 0.38), 0, 0] },
    rings: (b, i) => { const k = bump(fr(b / 2) * 1.3 - i, 0.22); return [0.3 + 0.78 * k, 0.4 * cos(i * 94) * k, 0.34 * sin(i * 94) * k] },
    colossus: (b, i, u, j) => [j % 10 < 3 ? 0.86 + 0.24 * push(b / 2) : 0.18 + 0.2 * push(b), 0, 0],
    thunderhead: (b, i, u) => { const k = floor(b / 2) % 2 ? abs(u) : 1 - abs(u); return [0.3 + 0.8 * k, -u * 0.3 * (0.4 + push(b)), 0] },
    wildfire: (b, i, u) => { const k = clamp((fr(b / 4) * 1.4 - abs(u)) * 5); return [0.28 + (0.6 + 0.22 * push(b)) * k, u * 0.4 * k, 0] },
    sunrays: (b, i, u, j) => [(j + floor(b)) % 2 ? 1.08 : 0.55, u * 0.56, 0.05],
    kaleido: (b, i, u) => [0.28 + 0.8 * abs(cos(u * TAU + floor(b) * 0.785)), 0.44 * sin(u * TAU + b * 0.785), 0],
  },
}

const row = (n, from = 1, to = 46) => Array.from({ length: n }, (_, q) => Math.round(from + ((to - from) * q) / (n - 1)))
const U = (j) => (j / 47) * 2 - 1
const seq = (n) => Array.from({ length: n }, (_, q) => q)
/** One jet that leaves the pool exactly on its beat. */
const out = (t, j, h, lean = 0, leanZ = 0, how = {}) => [t, j, h, { out: true, form: 'centre', lean, leanZ, r: 0.95, dur: 0.3, spread: 0.12, ...how }]
/** A round spray thrown outwards from the middle: n jets from nozzle `from`, L = how flat it flies. */
const spray = (n, from, h, L, { t = 0, step = 0, a = 0, odd = 0, twist = 0, ...how } = {}) => seq(n).map((q) => { const v = a + (q / n) * TAU; const c = cos(v) - twist * sin(v); const s = sin(v) + twist * cos(v); return out(t + q * step, from + q, h * (q % 2 ? 1 - odd : 1), c * L, s * L * 0.62, how) })
/** Thick columns that climb behind the spray. */
const tower = (js, h = 1.08, how = {}) => js.map((j) => out(how.t || 0, j, h - 0.02 * (j % 3), how.lean || 0, 0, { r: 1.6, dur: 1.2, spread: 0.05, ...how }))
const line = (js, h, lean, how = {}) => js.map((j, q) => out(typeof how.at === 'function' ? how.at(U(j), q) : how.at || 0, j, typeof h === 'function' ? h(U(j), q) : h, typeof lean === 'function' ? lean(U(j), q) : lean, 0, { form: 'line', r: 1.15, dur: 0.45, spread: 0.07, ...how, at: undefined }))
const round_ = (form, n, h, L, how = {}) => seq(n).map((q) => { const j = Math.round((q / n) * 47); const a = (j / 47) * TAU; return out((how.step || 0) * q, j, typeof h === 'function' ? h(q) : h, cos(a) * L, sin(a) * L * 0.7, { form, r: 1.05, dur: 0.4, spread: 0.08, ...how }) })
const MID = [0, 1, 2, 3, 4, 5]

export const MORE_SHOTS = {
  rise: {
    stepup: (f, r, k) => seq(4).flatMap((q) => row(6 + 2 * floor(k * 2.9)).map((j) => [q, Math.round(23.5 + (j - 23.5) * (1 - 0.6 * k)), 0.3 + 0.46 * k + q * 0.03, { r: 0.85, dur: 0.24, form: 'line' }])),
    pressure: (f, r, k) => seq(4).flatMap((q) => seq(2 + floor(k * 4)).map((n) => [q, n, 0.34 + 0.4 * k + q * 0.05, { r: 0.9 + 0.5 * k, dur: 0.24, form: 'centre' }])),
    corners: (f, r, k) => seq(4).flatMap((q) => [0, 1, 2].flatMap((n) => [[q, q * 6 + n, 0.36 + 0.36 * k, { r: 1, dur: 0.26, form: 'line' }], [q, 47 - q * 6 - n, 0.36 + 0.36 * k, { r: 1, dur: 0.26, form: 'line' }]])),
    climb: (f, r, k) => seq(8).flatMap((q) => [0, 1].map((n) => [q * 0.5, f > 0 ? 3 + q * 5 + n : 44 - q * 5 - n, 0.3 + 0.2 * k + q * 0.055, { r: 0.95, dur: 0.22, form: 'line' }])),
    drumroll: (f, r, k) => { const n = k < 0.4 ? 1 : k < 0.75 ? 2 : 4; return seq(4 * n).flatMap((q) => [20 - (q % 2) * 5, 27 + (q % 2) * 5].map((j) => [q / n, j, 0.32 + 0.42 * k, { r: 0.9, dur: 0.14, form: 'line' }])) },
    coil: (f, r, k) => seq(16).map((q) => { const a = (q / 16) * TAU * f; return [q * 0.25, (q * 3) % 48, 0.32 + 0.42 * k, { form: 'circle', lean: -cos(a) * 0.3 * k, leanZ: -sin(a) * 0.24 * k, r: 0.9, dur: 0.2 }] }),
    squeeze: (f, r, k) => seq(4).flatMap((q) => seq(3).flatMap((n) => [[q, Math.round((5 + q * 5) * (0.4 + 0.6 * k)) + n, 0.4 + 0.34 * k, { lean: 0.16, r: 1, dur: 0.3, form: 'line' }], [q, 47 - Math.round((5 + q * 5) * (0.4 + 0.6 * k)) - n, 0.4 + 0.34 * k, { lean: -0.16, r: 1, dur: 0.3, form: 'line' }]])),
    field: (f, r, k) => seq(4).flatMap((q) => row(8, 2 + q, 42 + q).map((j) => [q, j, 0.3 + 0.3 * k + 0.04 * q, { r: 0.7, dur: 0.16, form: 'rows' }])),
    tighten: (f, r, k) => seq(16).map((q) => [q * 0.25, 47 - q * 3, 0.3 + 0.3 * k + q * 0.012, { form: 'spiral', r: 0.9, dur: 0.2 }]),
    sprint: (f, r, k) => seq(k < 0.5 ? 2 : 4).flatMap((p) => row(6).map((j, q) => [p * (k < 0.5 ? 2 : 1) + q * (k < 0.5 ? 0.3 : 0.14), (p % 2 ? 47 - j : j), 0.36 + 0.36 * k, { r: 0.85, dur: 0.18, form: 'line' }])),
    pulse: (f, r, k) => [0, 0.5, 2, 2.5].flatMap((t, n) => [21, 22, 25, 26].map((j) => [t, j, (n % 2 ? 0.34 : 0.44) + 0.36 * k, { r: 1.1, dur: 0.2, form: 'line' }])),
    twinclimb: (f, r, k) => seq(8).flatMap((q) => [[q * 0.5, 23 - q * 3, 0.76 - q * 0.05 + 0.1 * k, { r: 0.95, dur: 0.22, form: 'line' }], [q * 0.5, 24 + q * 3, 0.76 - q * 0.05 + 0.1 * k, { r: 0.95, dur: 0.22, form: 'line' }]]),
    kettle: (f, r, k) => seq(10 + floor(k * 16)).map((q) => [hash(q * 3.1 + r * 50) * 3.9, floor(hash(q * 5.3 + r * 31) * 47), 0.3 + 0.24 * hash(q * 1.9) + 0.2 * k, { r: 0.6, dur: 0.12, form: 'centre' }]),
    towerup: (f, r, k) => seq(4).flatMap((q) => seq(q + 1).flatMap((n) => [[q, 23 - n, 0.36 + 0.34 * k + 0.04 * q, { r: 1.1, dur: 0.3, form: 'line' }], [q, 24 + n, 0.36 + 0.34 * k + 0.04 * q, { r: 1.1, dur: 0.3, form: 'line' }]])),
    wedge: (f, r, k) => seq(4).flatMap((q) => row(5, 4, 43).map((j) => [q, j, 0.32 + 0.44 * (1 - abs(abs(U(j)) - 0.8 + 0.25 * q)) * (0.5 + 0.5 * k), { form: 'chevron', r: 0.95, dur: 0.26 }])),
    whirlin: (f, r, k) => seq(20).map((q) => { const a = q * 0.62 * f; return [q * 0.2, 47 - q * 2, 0.4 + 0.3 * k, { form: 'spiral', lean: -sin(a) * 0.3, leanZ: cos(a) * 0.26, r: 0.85, dur: 0.18 }] }),
    seesawup: (f, r, k) => seq(4).flatMap((q) => seq(5).map((n) => [q, (q % 2 ? 26 : 3) + n * 4, 0.34 + 0.32 * k + 0.05 * q, { lean: (q % 2 ? -1 : 1) * 0.14, r: 0.95, dur: 0.26, form: 'line' }])),
    rattle: (f, r, k) => seq(16).map((q) => [q * 0.25, 24 + (q % 2 ? 1 : -1) * (1 + floor(q / 2) * 2), 0.32 + 0.4 * k, { lean: (q % 2 ? -1 : 1) * 0.24, r: 0.8, dur: 0.13, form: 'line' }]),
    lotusclose: (f, r, k) => [0, 2].flatMap((t) => seq(12).map((q) => { const a = (q / 12) * TAU; return [t, 18 + ((q * 2.5) | 0), 0.44 + 0.3 * k, { form: 'centre', lean: -cos(a) * 0.3, leanZ: -sin(a) * 0.26, r: 0.9, dur: 0.34 }] })),
    pyramid: (f, r, k) => seq(4).flatMap((q) => row(7, 5, 42).map((j) => [q, j, 0.3 + (0.18 + 0.14 * q) * (1 - abs(U(j))) * (0.6 + 0.5 * k), { form: 'fan', r: 0.95, dur: 0.24 }])),
    callup: (f, r, k) => seq(4).flatMap((q) => seq(1 + q).map((n) => [q + n * 0.2, (q % 2 ? 40 - n * 3 : 7 + n * 3), 0.4 + 0.32 * k, { form: 'arc', r: 1, dur: 0.2 }])),
    tihaiup: (f, r, k) => seq(9).flatMap((q) => [23, 24].map((j) => [floor(q / 3) * 1.25 + (q % 3) * 0.36, j + ((q % 3) - 1) * 9 * f, 0.34 + 0.2 * k + 0.03 * q, { form: 'line', r: 1, dur: 0.18 }])),
  },
  burst: {
    bigbang: () => [...spray(24, 18, 0.42, 0.95), ...tower(MID)],
    supernova: () => [...spray(12, 6, 0.5, 1.1), ...spray(24, 18, 0.4, 0.75, { t: 0.5 }), ...tower(MID, 1.08, { t: 1 })],
    volcanic: () => [...tower(MID, 1.1, { dur: 2, r: 1.8 }), ...spray(12, 6, 0.8, 0.42, { t: 0.25, dur: 0.6 }), ...spray(16, 18, 0.36, 0.9, { t: 1 })],
    splashcrown: () => [...spray(28, 18, 0.66, 0.55, { odd: 0.45, dur: 0.44 }), ...tower([0, 2, 4], 0.9)],
    pinwheel: (f) => [...spray(28, 18, 0.55, 0.62, { step: 0.06, twist: 0.9 * f }), ...tower([1, 3, 5], 1, { t: 0.5 })],
    dahlia: () => [...spray(18, 18, 0.32, 1.1), ...spray(12, 36, 0.55, 0.72, { t: 0.5 }), ...spray(12, 6, 0.82, 0.36, { t: 1 }), ...tower([0, 3], 1.08, { t: 1.5 })],
    shockwall: () => line(row(24, 0, 47), (u) => 1.08 - 0.12 * abs(u), 0, { at: (u) => abs(u) * 0.75, dur: 0.7, r: 1.3 }),
    twinsuns: () => [12, 35].flatMap((c) => seq(11).map((q) => out(0, c - 5 + q, 0.62 - 0.04 * abs(q - 5), (q - 5) * 0.2, q % 2 ? 0.3 : -0.2, { form: 'line', r: 1.1, dur: 0.44 }))),
    quadblast: () => [6, 18, 29, 41].flatMap((c, g) => seq(7).map((q) => out(g * 0.25, c - 3 + q, 0.76 - 0.05 * abs(q - 3), (q - 3) * 0.22, 0, { form: 'line', r: 1.1, dur: 0.4 }))),
    sideblast: () => [...line(row(16, 16, 31), 0.4, (u) => sign(u) * 1.05, { dur: 0.34 }), ...line([20, 21, 22, 23, 24, 25, 26, 27].filter((j) => j % 2), 1.1, 0, { at: 1, r: 1.7, dur: 1.2 })],
    meteors: () => [...line(row(6, 0, 11), 0.95, 0.42), ...line(row(6, 36, 47), 0.95, -0.42), ...tower(MID, 1.1, { t: 2 }), ...spray(16, 18, 0.4, 0.9, { t: 2 })],
    ladderblast: () => seq(4).flatMap((q) => [-1, 1].flatMap((s) => seq(5).map((n) => out(q * 0.5, 23 + (s > 0 ? 1 + q * 5 + n : -q * 5 - n), 0.64 + q * 0.14, s * 0.3, 0, { form: 'line', r: 1.2, dur: 0.4 })))),
    cannonade: () => seq(4).flatMap((q) => seq(5).map((n) => out(q, (q % 2 ? 40 : 3) + n, 0.98, (q % 2 ? -1 : 1) * (0.12 + n * 0.09), 0, { form: 'line', r: 1.5, dur: 0.36 }))),
    skyfork: () => [-1, 0, 1].flatMap((s) => seq(6).map((n) => out(0, 21 + n + s * 13, s ? 0.98 : 1.1, s * 0.3, 0, { form: 'line', r: 1.7, dur: 1.1, spread: 0.05 }))),
    phoenix: () => [...line(row(24, 0, 47), (u) => 0.95 - 0.5 * abs(u), (u) => u * 0.95, { at: (u) => abs(u) * 0.6 }), ...line([22, 23, 24, 25], 1.1, 0, { at: 0.75, r: 1.7, dur: 1.2 })],
    novaring: () => [...round_('circle', 24, 0.34, 0.95), ...round_('circle', 20, 0.95, -0.34, { t: 1 }).map((x) => [1.5, ...x.slice(1)])],
    jackpot: (f, r) => seq(34).map((q) => out(hash(q * 2.1 + r * 9) * 1.2, floor(hash(q * 3.7 + r * 41) * 47), 0.5 + 0.6 * hash(q * 1.3 + r * 5), (hash(q * 7.1) - 0.5) * 0.7, 0, { form: 'line', r: 1.2 })),
    mushroom: () => [...tower(MID, 0.96, { r: 1.9, dur: 1.6 }), ...spray(24, 18, 0.78, 0.6, { t: 1.5, dur: 0.5 }), ...spray(12, 6, 0.3, 1, { t: 0 })],
    firewheel: (f) => row(36, 0, 47).map((j, q) => out(q * 0.045, f > 0 ? j : 47 - j, 0.7 + q * 0.011, cos(q * 0.7) * 0.42, sin(q * 0.7) * 0.32, { form: 'spiral', r: 1.1, dur: 0.36 })),
    monsoon: () => row(40, 0, 47).map((j, q) => out(q % 2 ? 0 : 0.5, j, q % 2 ? 1.02 : 0.56, q % 2 ? 0 : (q % 4 ? 0.5 : -0.5), 0, { form: 'rows', r: 1.05, dur: 0.44 })),
    dragon: (f) => [...row(24, 0, 47).map((j, q) => out(q * 0.05, f > 0 ? j : 47 - j, 1.05, 0.2 * f, 0, { form: 'line', r: 1.4, dur: 0.34 })), ...row(16, 0, 47).map((j, q) => out(2 + q * 0.06, f > 0 ? 47 - j : j, 0.7, -0.4 * f, 0, { form: 'line', r: 1.1 }))],
    geysers: (f, r) => seq(7).flatMap((q) => { const c = [23, 6, 40, 15, 32, 1, 44][q]; return [0, 1, 2].map((n) => out(q * 0.5, c + n, 1.08 - 0.05 * n, (n - 1) * 0.08, 0, { form: 'line', r: 1.7, dur: 0.6 })) }),
    curtainup: () => line(row(24, 0, 47), (u) => 1.08 - 0.1 * abs(u), 0, { form: 'curtain', r: 1.4, dur: 1.6 }),
    splitsky: () => row(24, 12, 35).map((j, q) => out(0, j, 0.94 - 0.3 * abs(U(j)), ((q / 23) * 2 - 1) * 0.95, 0, { form: 'fan', r: 1.2, dur: 0.6 })),
    peacockmax: () => [0, 1.5].flatMap((t, g) => row(20, 2, 45).map((j) => out(t + abs(U(j)) * 0.4, j, (g ? 1.08 : 0.72) - 0.2 * abs(U(j)), U(j) * (g ? 0.42 : 0.85), 0, { form: 'fan', r: 1.1, dur: 0.44 }))),
    boomerang: () => [...line(row(8, 0, 10), 0.9, 0.44), ...line(row(8, 37, 47), 0.9, -0.44), ...line(row(12, 18, 29), 0.5, (u) => sign(u) * 0.8)],
    thunderclap: () => [...line(row(12, 10, 21), 0.62, 0.36, { dur: 0.36 }), ...line(row(12, 26, 37), 0.62, -0.36, { dur: 0.36 }), ...tower(MID, 1.1, { t: 1, r: 1.8 }), ...spray(16, 6, 0.34, 1.05, { t: 1 })],
    lotusbomb: () => [...round_('lotus', 32, (q) => (q % 4 < 2 ? 0.8 : 0.5), 0.42), ...tower([0, 1, 2], 1.08, { t: 0.5 })],
    starfall: () => round_('star', 36, (q) => (q % 7 < 2 ? 1.05 : 0.6), 0.3, { step: 0.02, dur: 0.5 }),
    heartburst: () => seq(36).map((q) => { const j = Math.round((q / 36) * 47); const a = (j / 47) * TAU; return out(abs(q - 18) * 0.045, j, 0.72 + 0.2 * abs(cos(a)), sin(a) * 0.4, -cos(a) * 0.26, { form: 'heart', r: 1.05, dur: 0.6 }) }),
    diamondcut: () => row(32, 0, 47).map((j, q) => out(floor(q / 8) * 0.5, j, 0.86, (q % 16 < 8 ? 1 : -1) * 0.34, 0, { form: 'diamond', r: 1.15, dur: 0.4 })),
    infinityblast: (f) => row(36, 0, 47).map((j, q) => out(q * 0.04, f > 0 ? j : 47 - j, 0.6 + 0.4 * abs(sin(q * 0.35)), cos(q * 0.35) * 0.4, 0.14, { form: 'infinity', r: 1.1, dur: 0.44 })),
    dholblast: () => [0, 0.75, 1.5, 2, 3].flatMap((t, g) => seq(7).map((n) => out(t, (g % 2 ? 27 : 1) + n * 3, [1, 0.6, 0.76, 1.05, 0.8][g], (g % 2 ? 0.22 : -0.22), 0, { form: 'line', r: 1.35, dur: 0.28 }))),
    nagadawar: () => [0, 0.5, 1, 1.75, 2, 3, 3.5].flatMap((t, g) => seq(6).map((n) => out(t, 21 + n + [0, -12, 12, -18, 0, 16, -6][g], g % 4 ? 0.7 : 1.08, (n - 2.5) * 0.1, 0, { form: 'line', r: g % 4 ? 1 : 1.6, dur: 0.24 }))),
    tandav: (f) => seq(4).flatMap((q) => seq(10).map((n) => { const a = (q * 0.25 + n * 0.025) * TAU * f; return out(q, 6 + ((q * 10 + n) % 42), 0.7, cos(a) * 0.8, sin(a) * 0.5, { r: 1.2, dur: 0.34 }) })),
    bhangraburst: () => seq(4).flatMap((q) => [-1, 1].flatMap((s) => seq(5).map((n) => out(q, 23.5 + s * (6.5 + n * 3) | 0, q % 2 ? 0.96 : 0.62, s * (q % 2 ? -0.28 : 0.6), 0, { form: 'line', r: 1.2, dur: 0.3 })))),
    rockets: (f) => [...seq(6).flatMap((q) => [0, 1].map((n) => out(q * 0.25, (f > 0 ? 4 + q * 8 : 43 - q * 8) + n, 1.1, 0, 0, { form: 'line', r: 1.7, dur: 0.5, spread: 0.04 }))), ...line(row(20, 1, 46), 0.4, (u) => u * 0.9, { at: 2 })],
    quakeburst: () => seq(8).flatMap((q) => seq(5).map((n) => out(q * 0.5, ((q * 13) % 40) + n, q % 2 ? 0.55 : 0.98, (n - 2) * 0.16, (q % 3 - 1) * 0.2, { form: 'swords', r: 1.25, dur: 0.24 }))),
    twinspiral: (f) => seq(20).flatMap((q) => [0, 1].map((s) => { const a = q * 0.42 * f + s * 3.1416; return out(q * 0.08, 6 + q * 2 + s, 0.42 + q * 0.03, cos(a) * 0.6, sin(a) * 0.42, { r: 1.05, dur: 0.3 }) })),
    finale: () => [...tower(MID, 1.1, { r: 1.9, dur: 1.6 }), ...spray(16, 6, 0.4, 1.1), ...spray(24, 22, 0.62, 0.6, { t: 0.5, dur: 0.5 })],
  },
}
