// The fountain's vocabulary: over 200 movements (half of them in bursts.js), sorted by the kind of beat they belong to. Pure numbers (tests/water.test.js).
//   soft  emotional parts: slow, long lines · low  ordinary beats: steps and swings · high  strong beats: power and speed
// FLOWS are held for a phrase by the flowing jets; SHOTS are thrown over one bar, each jet's top meeting its beat.

import { MORE_FLOWS, MORE_SHOTS } from './bursts.js'

const TAU = 6.2832
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (t) => t * t * (3 - 2 * t)
const fr = (v) => v - Math.floor(v)
/** Swings to and fro like something with weight: it leans into each end and passes the middle quickly. */
export const swing = (b) => { const p = fr(b); return (p < 0.5 ? ease(ease(p * 2)) : 1 - ease(ease(p * 2 - 1))) * 2 - 1 }
/** One push per beat: up at once, falling away. */
export const push = (b) => Math.exp(-fr(b) * 3.2)
export const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const sin = Math.sin; const cos = Math.cos; const abs = Math.abs; const floor = Math.floor
const wave = (v) => 0.5 + 0.5 * sin(v) // 0..1
const bump = (d, w) => Math.exp(-(d * d) / (w * w))
const round = (d) => d - Math.floor(d + 0.5) // shortest way round a circle, in turns

/* Each: (beats, i 0..1 along the row, u -1..1 across, j number) → [height 0..1.1, lean x, lean z]. Beats arrive early by the water's rise. */
export const FLOWS = {
  soft: {
    breathe: (b, i, u) => [0.5 + 0.5 * ease(0.5 + 0.5 * swing(b / 8 + abs(u) * 0.35)), 0, 0],
    sway: (b) => [0.78 + 0.22 * push(b / 2), swing(b / 4) * 0.34, 0],
    meend: (b, i, u) => [0.45 + 0.55 * ease(wave(b * 0.39 - u * 2.4)), 0.22 * sin(b * 0.196 + u), 0],
    aarti: (b, i) => [0.42 + 0.58 * Math.max(0, cos((i - b / 8) * TAU)) ** 3, cos(i * TAU) * 0.12, sin(i * TAU) * 0.12],
    tide: (b, i) => [0.35 + 0.65 * wave(b * 0.393 - i * 3.6), 0.1, 0],
    candle: (b, i, u, j) => [0.24 + bump(u, 0.42) * (0.78 + 0.07 * sin(b * 2.3 + j)), 0.05 * sin(b * 0.8 + j * 0.4), 0],
    willow: (b, i, u) => [0.62 + 0.38 * (1 - abs(u)), u * (0.36 + 0.14 * swing(b / 16)), 0.08],
    cradle: (b, i, u) => [0.62 + 0.12 * u * swing(b / 8), swing(b / 8) * 0.42, 0.12 * swing(b / 8 + 0.25)],
    moonrise: (b, i) => [0.26 + 0.8 * bump(i - fr(b / 16) * 1.3 + 0.15, 0.24), 0.04, 0],
    sigh: (b) => { const p = fr(b / 8); const v = p < 0.22 ? ease(p / 0.22) : 1 - ease((p - 0.22) / 0.78); return [0.3 + 0.7 * v, 0, 0.18 * (1 - v)] },
    petals: (b, i, u, j) => { const k = ease(wave(b * 0.393)); return [0.55 + 0.3 * k + 0.15 * (j % 3 === 1), ((j % 3) - 1) * 0.44 * k, 0.1 * k] },
    lanterns: (b, i, u, j) => [j % 6 === 2 ? 0.7 + 0.3 * push(b / 4 - floor(j / 6) / 8) : 0.24, 0, 0],
    drift: (b, i) => [0.68, 0.24 * sin(b * 0.31 + i * 1.4), 0.24 * cos(b * 0.24 + i * 1.1)],
    echo: (b, i, u) => [0.3 + 0.7 * bump(fr(b / 8) * 1.4 - abs(u) - 0.1, 0.26), u * 0.1, 0],
    prayer: (b, i, u) => [0.36 + 0.64 * (1 - abs(u)), -u * (0.12 + 0.3 * ease(wave(b * 0.262))), 0],
    veil: (b, i) => [0.5 + 0.06 * sin(b * 0.6 + i * 9), 0.04 * sin(b * 0.4 + i * 5), 0.36],
    tanpura: (b, i, u, j) => [0.4 + 0.5 * wave(b * 0.785 + (j % 4) * 1.57), 0, 0.06 * ((j % 4) - 1.5)],
    dusk: (b, i, u) => { const k = fr(b / 16); return [0.3 + 0.7 * clamp((1.15 - k * 1.3 - abs(u)) * 4), 0, 0] },
    compass: (b) => [0.66, 0.34 * cos(b * 0.393), 0.34 * sin(b * 0.393)],
    halo: (b, i) => [0.5 + 0.2 * wave(b * 0.393), -cos(i * TAU) * 0.3 * wave(b * 0.393), -sin(i * TAU) * 0.3 * wave(b * 0.393)],
    memory: (b, i, u) => [0.34 + 0.3 * wave(b * 0.393 - u * 2) + 0.36 * wave(b * 0.262 + u * 3), 0.1 * u, 0],
  },
  low: {
    travel: (b, i) => [0.32 + 0.68 * push(b / 2 - i * 1.5), 0.06, 0],
    fanout: (b, i, u) => [0.9 - 0.25 * abs(u), u * (0.42 + 0.12 * swing(b / 8)), 0],
    cross: (b, i, u, j) => [0.92, (j % 2 ? -1 : 1) * (0.3 + 0.16 * swing(b / 8)), 0],
    bow: (b, i, u) => [0.62 + 0.38 * (1 - u * u), -u * 0.4 * ease(0.5 + 0.5 * swing(b / 8)), 0],
    whirl: (b, i) => { const a = i * TAU + b * 0.785; return [0.75 + 0.25 * push(b / 2 - i), cos(a) * 0.3, sin(a) * 0.3] },
    pairs: (b, i, u, j) => [floor(b / 2) % 2 === j % 2 ? 1 : 0.34, swing(b / 4) * 0.12, 0],
    dholak: (b, i, u) => { const l = u < 0; const k = push(b / 2 + (l ? 0 : 0.5)); return [(l ? 0.5 : 0.36) + (l ? 0.55 : 0.4) * k, (l ? 1 : -1) * 0.1 * k, 0] },
    zigzag: (b, i, u, j) => [0.35 + 0.65 * abs(((j + floor(b) * 2) % 12) / 6 - 1), 0, 0],
    ripple: (b, i, u) => [0.34 + 0.66 * push(b / 2 - abs(u) * 0.8), 0, 0],
    inward: (b, i, u) => [0.34 + 0.66 * push(b / 2 - (1 - abs(u)) * 0.8), -u * 0.14, 0],
    seesaw: (b, i, u) => [0.62 + 0.38 * u * swing(b / 4), 0, 0],
    piano: (b, i, u, j) => [hash(floor(j / 4) * 3.1 + floor(b * 2) * 7.7) > 0.66 ? 1 : 0.28, 0, 0],
    stairs: (b, i) => { const up = floor(b / 4) % 2 ? 1 - i : i; return [0.3 + 0.7 * floor(up * 5.99) / 5 * clamp(0.4 + fr(b / 4) * 2.4), 0, 0] },
    scissors: (b, i, u, j) => [0.86, (j % 2 ? -1 : 1) * 0.42 * swing(b / 2), 0],
    helix: (b, i, u, j) => { const a = i * 9.42 - b * 0.785 + (j % 2) * 3.1416; return [0.55 + 0.45 * sin(a), 0, 0.26 * cos(a)] },
    windmill: (b, i, u) => [0.55 + 0.4 * abs(cos(b * 0.785 + u)), 0.46 * sin(b * 0.785) * Math.sign(u || 1), 0.2 * cos(b * 0.785)],
    caterpillar: (b, i) => [0.28 + 0.72 * bump(round(i * 1.5 - b / 4), 0.16), 0.2, 0],
    pendulum: (b, i) => [0.8, 0.42 * sin(b * 0.785 - i * 5), 0],
    garland: (b, i, u) => [0.4 + 0.6 * abs(cos(u * 4.712 + (floor(b / 4) % 2) * 1.571)), 0, 0],
    meeting: (b, i, u) => [0.3 + 0.7 * Math.max(bump(abs(u) - 1 + fr(b / 4) * 1.1, 0.2), bump(u, 0.16) * (fr(b / 4) > 0.8)), -u * 0.08, 0],
    checker: (b, i, u, j) => [(floor(j / 4) + floor(b)) % 2 ? 0.95 : 0.32, 0, 0],
    tango: (b, i, u, j) => { const k = clamp(fr(b / 4) * 5) * (floor(b / 4) % 2 ? 1 : -1); return [0.72 + 0.25 * push(b), (j % 2 ? 1 : 0.4) * 0.36 * k, 0] },
    jhoola: (b, i) => { const s = swing(b / 4 + i * 0.12); return [0.55 + 0.45 * s * s, 0.44 * s, 0] },
    thumka: (b, i, u) => { const q = floor(b) % 4; return [0.6 + 0.32 * push(b) * (q % 2 ? 1 : 0.35), (q === 1 ? 0.4 : q === 3 ? -0.4 : 0) * push(b), 0.05 * u] },
    chakri: (b, i) => { const a = b * 1.571 + i * TAU * 2; return [0.45 + 0.5 * fr(i * 2 - b / 4), cos(a) * 0.24, sin(a) * 0.24] },
    latkan: (b, i, u, j) => [j % 8 === 4 ? 1 : 0.34 + 0.05 * (j % 8), 0.26 * swing(b / 2 + floor(j / 8) * 0.17), 0],
    answer: (b, i, u) => [(u < 0) === (floor(b / 4) % 2 === 0) ? 0.55 + 0.45 * push(b) : 0.26, 0, 0],
    looms: (b, i, u, j) => [0.4 + 0.6 * wave(b * 1.571 + (j % 3) * 2.09), 0, ((j % 3) - 1) * 0.24],
  },
  high: {
    pump: (b, i, u) => [0.38 + 0.68 * push(b), u * 0.08, 0],
    pistons: (b, i, u, j) => [0.34 + 0.7 * push(b / 2 + (j % 2) * 0.5), 0, 0],
    hammer: (b, i, u, j) => [0.4 + 0.45 * push(b * 2) + 0.2 * push(b / 4) * (j % 2), 0, 0],
    sawtooth: (b) => { const p = fr(b / 4); return [p > 0.94 ? 0.2 : 0.3 + 0.8 * p, 0, 0] },
    cannon: (b, i) => [0.28 + 0.8 * push(b / 2 - i * 2), 0, 0],
    vee: (b, i, u) => [floor(b / 2) % 2 ? 0.3 + 0.75 * abs(u) : 1.05 - 0.75 * abs(u), 0, 0],
    exes: (b, i, u, j) => [0.9 + 0.15 * push(b), (j + floor(b)) % 2 ? 0.5 : -0.5, 0],
    tornado: (b, i, u) => { const a = b * 1.571 + i * TAU; return [0.4 + 0.65 * (1 - abs(u)), cos(a) * 0.34, sin(a) * 0.34] },
    shock: (b, i, u) => [0.3 + 0.8 * bump(fr(b) * 1.3 - abs(u), 0.24), u * 0.24, 0],
    whip: (b, i) => { const p = b - i * 0.7; return [0.7 + 0.3 * push(p), (floor(p) % 2 ? 0.46 : -0.46) * clamp(fr(p) * 4), 0] },
    quake: (b, i, u, j) => [0.3 + 0.75 * hash(j * 1.7 + floor(b) * 5.3), 0.1 * (hash(j + floor(b) * 3.1) - 0.5), 0],
    towers: (b, i, u) => [0.3 + 0.8 * (bump(u - ((floor(b) % 3) - 1) * 0.62, 0.2)), 0, 0],
    wings: (b, i, u) => { const f = push(b / 2); return [0.35 + 0.65 * abs(u) * (0.4 + 0.6 * f), u * (0.1 + 0.42 * f), 0] },
    crownspin: (b, i) => [0.36 + 0.7 * Math.max(0, cos((i * 6 - b / 2) * TAU)), 0, 0],
    ranks: (b, i, u, j) => { const k = (j + floor(b)) % 2; return [k ? 1 : 0.4, 0, k ? 0.26 : -0.26] },
    bhangra: (b, i, u) => { const l = u < 0 ? 0 : 0.5; const k = push(b + l); return [0.4 + 0.65 * k, (u < 0 ? -1 : 1) * 0.3 * k, 0] },
    nagada: (b, i, u) => [abs(u) < 0.45 ? 0.3 + 0.8 * push(b / 2) : 0.24 + 0.5 * push(b / 2 + 0.5), 0, 0],
    dhamaal: (b, i, u, j) => { const g = floor(j / 6); const r = hash(g * 2.3 + floor(b) * 9.1); return [0.36 + 0.7 * r, (hash(g * 5.1 + floor(b) * 1.9) - 0.5) * 0.9, 0] },
    gate: (b, i, u, j) => [(j + floor(b * 2)) % 6 < 2 ? 1.08 : 0.16, 0, 0],
    cobra: (b, i, u) => { const a = b * 0.785 * 2 - u * 4; return [0.6 + 0.45 * sin(a), 0.4 * cos(a), 0.1] },
    collapse: (b, i, u) => { const p = fr(b / 4); return [0.2 + 0.85 * clamp(1.1 - p * 1.1 * (0.4 + abs(u))), -u * 0.44 * p, 0] },
  },
}

const arc = (n, a = 0) => Array.from({ length: n }, (_, q) => a + (q / n) * TAU)
const row = (n, from = 1, to = 46) => Array.from({ length: n }, (_, q) => Math.round(from + ((to - from) * q) / (n - 1)))
const U = (j) => (j / 47) * 2 - 1
/* Each: (f ±1, r 0..1 chance) → list of [beat in the bar, jet, height 0..1.1, how]. At most 26 throws. */
export const SHOTS = {
  soft: {
    single: () => [[0, 23, 0.8, { r: 1.2, dur: 1.1, form: 'centre' }], [2, 24, 0.5, { r: 0.8, dur: 0.6 }]],
    twins: (f) => [[0, 12, 0.6, { lean: 0.1 * f, dur: 0.8 }], [2, 35, 0.6, { lean: -0.1 * f, dur: 0.8 }]],
    bowing: () => row(6, 6, 41).map((j) => [0, j, 0.5, { lean: -U(j) * 0.3, r: 0.8, dur: 0.7 }]),
    archway: () => [[0, 10, 0.72, { lean: 0.26, r: 1, dur: 1 }], [0, 37, 0.72, { lean: -0.26, r: 1, dur: 1 }]],
    pearls: (f) => row(8).map((j, q) => [q * 0.5, f > 0 ? j : 47 - j, 0.36, { r: 0.6, dur: 0.12 }]),
    lotus: () => arc(8).map((a, q) => [0, 18 + Math.round((q / 8) * 30) % 30, 0.44, { form: 'centre', lean: cos(a) * 0.3, leanZ: sin(a) * 0.26, r: 0.85, dur: 0.9 }]),
    comet: (f) => [0, 1, 2, 3, 4].map((q) => [q * 0.25, 20 + q * f, 0.95 - q * 0.13, { lean: 0.16 * f, r: 1.1 - q * 0.14, dur: 0.4 }]),
    wreath: () => arc(6).map((a, q) => [q * 0.33, q * 8, 0.42, { form: 'circle', lean: -cos(a) * 0.2, leanZ: -sin(a) * 0.2, r: 0.8, dur: 0.5 }]),
  },
  low: {
    accents: (f) => (f > 0 ? [4, 14, 33, 43] : [9, 23, 24, 38]).map((j) => [0, j, 0.56, { r: 0.75 }]),
    ladder: (f) => row(8, 4, 43).map((j, q) => [q * 0.5, f > 0 ? j : 47 - j, 0.35 + q * 0.07, { r: 0.8, dur: 0.24 }]),
    leapfrog: (f) => [0, 1, 2, 3].flatMap((q) => [0, 1].map((n) => [q, 8 + q * 9 + n, 0.5, { lean: 0.3 * f, r: 0.8, dur: 0.22 }])),
    claps: () => [1, 3].flatMap((q) => [14, 17, 30, 33].map((j) => [q, j, 0.6, { lean: -Math.sign(U(j)) * 0.3, r: 0.85, dur: 0.2 }])),
    bridge: () => row(5, 2, 14).flatMap((j) => [[0, j, 0.66, { lean: 0.42, r: 0.8, dur: 0.4 }], [2, 47 - j, 0.66, { lean: -0.42, r: 0.8, dur: 0.4 }]]),
    scatter: (f, r) => Array.from({ length: 10 }, (_, q) => [floor(q / 3), floor(hash(q * 3.3 + r * 91) * 47), 0.35 + 0.35 * hash(q + r * 17), { r: 0.7, dur: 0.16 }]),
    tabla: () => [[0, 10, 0.7, { r: 1.1 }], [0.75, 30, 0.36, { r: 0.6, dur: 0.12 }], [1.5, 36, 0.4, { r: 0.6, dur: 0.12 }], [2, 13, 0.6, { r: 1.1 }], [2.75, 33, 0.36, { r: 0.6, dur: 0.12 }], [3.5, 39, 0.44, { r: 0.6, dur: 0.12 }]],
    fading: (f) => [0, 1, 2, 3].map((q) => [q, 24 + q * 5 * f, 0.85 - q * 0.18, { r: 1.1 - q * 0.15, dur: 0.34 }]),
    arcs: (f) => row(7, 3, 45).map((j) => [0, j, 0.66, { lean: -U(j) * 0.3 * f, r: 0.95 }]),
    hopscotch: () => [0, 1, 2, 3].flatMap((q) => (q % 2 ? [[q, 23, 0.6, { r: 1 }]] : [[q, 15, 0.48, { r: 0.8 }], [q, 32, 0.48, { r: 0.8 }]])),
    doors: () => [0, 1, 2, 3].flatMap((q) => [[q, 22 - q * 6, 0.45 + q * 0.08, { r: 0.85, dur: 0.3 }], [q, 25 + q * 6, 0.45 + q * 0.08, { r: 0.85, dur: 0.3 }]]),
  },
  high: {
    wall: () => row(16).map((j) => [0, j, 0.96, { r: 1.15, dur: 0.7, form: 'line' }]),
    ring: () => arc(16).map((a, q) => [0, q * 3, 0.74, { form: 'circle', lean: cos(a) * 0.32, leanZ: sin(a) * 0.3, r: 1.05 }]),
    chase: (f) => row(20).map((j, q) => [q * 0.1, f > 0 ? j : 47 - j, 0.92, { r: 1.05, dur: 0.3, form: 'line' }]),
    crossfire: () => row(6, 1, 13).flatMap((j) => [[0, j, 0.9, { lean: 0.4, r: 1.1, form: 'line' }], [0, 47 - j, 0.9, { lean: -0.4, r: 1.1, form: 'line' }], [2, j + 8, 0.7, { lean: 0.3, form: 'line' }], [2, 39 - j, 0.7, { lean: -0.3, form: 'line' }]]),
    crown: () => [...[0, 1, 2, 3, 4, 5].map((j) => [0, j, 1.05, { form: 'centre', r: 1.4, dur: 0.75 }]), ...arc(15).map((a, q) => [1, 18 + q * 2, 0.6, { form: 'centre', lean: cos(a) * 0.34, leanZ: sin(a) * 0.3 }])],
    outburst: () => row(16).map((j) => [abs(U(j)) * 1.5, j, 1 - 0.3 * abs(U(j)), { r: 1.15, dur: 0.36, form: 'line' }]),
    implode: () => row(16).map((j) => [(1 - abs(U(j))) * 1.5, j, 0.6 + 0.45 * (1 - abs(U(j))), { r: 1.15, dur: 0.36, form: 'line' }]),
    mountain: () => row(15).map((j) => [0, j, 1.05 - 0.7 * abs(U(j)), { r: 1.2, dur: 0.6, form: 'line' }]),
    valley: () => row(16).map((j) => [0, j, 0.35 + 0.7 * abs(U(j)), { r: 1.2, dur: 0.6, form: 'line' }]),
    volcano: () => [...[0, 1, 2, 3, 4, 5].map((j) => [0, j, 1.05, { form: 'centre', r: 1.5, dur: 1 }]), ...arc(12).map((a, q) => [2, 6 + q, 0.62, { form: 'centre', lean: cos(a) * 0.42, leanZ: sin(a) * 0.3, r: 1 }])],
    starburst: () => arc(20).map((a, q) => [(q % 2) * 0.5, 6 + q, 0.68, { form: 'centre', lean: cos(a) * 0.52, leanZ: sin(a) * 0.4, r: 0.9, dur: 0.3 }]),
    doublewall: () => row(12).flatMap((j) => [[0, j, 0.92, { form: 'line', r: 1.1, dur: 0.4 }], [2, Math.min(47, j + 2), 0.66, { form: 'curtain', r: 1, dur: 0.4 }]]),
    spiral: (f) => row(20, 0, 47).map((j, q) => [q * 0.15, f > 0 ? j : 47 - j, 0.5 + q * 0.027, { form: 'spiral', r: 1, dur: 0.3 }]),
    twister: (f) => row(20, 0, 47).map((j, q) => [q * 0.15, j, 0.82, { form: 'circle', lean: -sin(j / 47 * TAU) * 0.36 * f, leanZ: cos(j / 47 * TAU) * 0.3 * f, r: 1, dur: 0.3 }]),
    pillars: () => [0, 1, 2, 3].flatMap((q) => [0, 1, 2, 3].map((n) => [q, [3, 41, 14, 30][q] + n, 0.98, { form: 'line', r: 1.35, dur: 0.4 }])),
    rocket: () => [[0, 23, 0.5, { form: 'line' }], [1, 23, 0.72, { form: 'line', r: 1.2 }], ...[21, 22, 23, 24, 25].map((j) => [2, j, 1.1, { form: 'line', r: 1.6, dur: 0.8 }])],
    chandelier: () => arc(24).map((a, q) => [q < 12 ? 0 : 2, 18 + q, q < 12 ? 0.86 : 0.58, { form: 'centre', lean: cos(a * 2) * 0.24, leanZ: sin(a * 2) * 0.24, r: 0.95 }]),
    peacock: () => row(21, 2, 45).map((j) => [abs(U(j)) * 0.7, j, 1.02 - 0.18 * abs(U(j)), { form: 'fan', lean: U(j) * 0.55, r: 1, dur: 0.5 }]),
    trident: () => [-1, 0, 1].flatMap((s) => [22, 23, 24, 25].map((j) => [s ? 1 : 0, j + s * 15, s ? 0.85 : 1.08, { form: 'line', lean: s * 0.12, r: 1.4, dur: 0.6 }])),
    zipper: () => row(24, 0, 46).map((j, q) => [q * 0.125, j, 0.8, { form: 'line', lean: q % 2 ? 0.26 : -0.26, r: 0.9, dur: 0.2 }]),
    skyline: (f, r) => row(12, 1, 46).flatMap((j, q) => [0, 2].map((t) => [t, j, 0.4 + 0.62 * hash(q * 3.7 + t + r * 57), { form: 'line', r: 1.15, dur: 0.44 }])),
    stampede: (f) => [0, 1, 2, 3].flatMap((q) => [0, 1, 2, 3, 4].map((n) => [q + n * 0.1, (f > 0 ? 2 + q * 10 + n : 45 - q * 10 - n), 0.86, { form: 'line', lean: 0.3 * f, r: 1, dur: 0.24 }])),
  },
}
for (const [all, more] of [[FLOWS, MORE_FLOWS], [SHOTS, MORE_SHOTS]]) for (const k in more) all[k] = { ...all[k], ...more[k] }
/* Without a known beat only movements that never pretend to hit one. */
export const GENTLE = [...Object.keys(FLOWS.soft), 'bow', 'fanout', 'cross', 'whirl', 'helix', 'pendulum', 'windmill', 'jhoola', 'seesaw']
export const FLOW = Object.assign({}, ...Object.values(FLOWS))
export const SHOT = Object.assign({}, ...Object.values(SHOTS))
export const COUNT = Object.keys(FLOW).length + Object.keys(SHOT).length
