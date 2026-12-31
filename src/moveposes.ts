import type { Muscle } from '../shared/gym.ts'

/* Every exercise is a few poses of one jointed figure. You give the hip, the lean of the trunk and where hands and feet are;
   knees and elbows follow from the lengths of the bones, so a foot on the floor stays there. Floor at y = 160, facing right. */
export type P = [number, number]
export interface Pose {
  h: P; t: number // hip, and the lean of the trunk in degrees: 0 upright, 90 face down, -90 on the back
  a: P; f: P; a2?: P; f2?: P // near hand and ankle, far hand and ankle
  ft?: number; ft2?: number // foot, in degrees: more than 0 points the toes down
  s?: number // arms drawn shorter, 0 to 1, when the elbows come towards you
  c?: number; k?: number; head?: number // round back, head against the trunk, or head by itself
  hang?: boolean // the hands swing with the shoulder instead of moving straight
  near?: boolean // the far hand and foot follow the near ones
  ab?: number; ab2?: number; lb?: number; lb2?: number // turn an elbow or a knee the other way
}
/** A pose, the seconds it is held and the seconds to the next one. */
type Key = [Pose, number, number]
export interface Act { keys: Key[]; front?: boolean; flow?: boolean; flat?: boolean; both?: boolean; // flat: both sides have the same colour, both: both arms show their muscles
  hold?: 'plate' | 'turn' | 'db' | 'one' | 'disc' | 'cup' | 'bar'; cable?: P; roll?: boolean; pad?: boolean; sled?: boolean; back?: string; over?: string }

const THIGH = 30, SHIN = 30, TRUNK = 40, ARM = 20, FLOOR = 160
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k], rad = (d: number) => (d * Math.PI) / 180, mix = (a: number, b: number, k: number) => a + (b - a) * k
const line = (...ps: P[]) => ps.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(''), dot = (p: P) => `M${p[0].toFixed(1)},${p[1].toFixed(1)}h.01`
/** Two bones from `o` to `to`. `miss` says how far the end stays away from it. */
export function bones(o: P, to: P, l1: number, l2: number, side: number): { mid: P; end: P; miss: number } {
  const dx = to[0] - o[0], dy = to[1] - o[1], far = Math.hypot(dx, dy) || 0.001, d = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, far)), v: P = [dx / far, dy / far], x = (d * d + l1 * l1 - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  return { mid: add(add(o, v, x), [v[1], -v[0]], h * side), end: add(o, v, d), miss: Math.max(0, far - l1 - l2) }
}
export type Geo = Record<string, string>
/** The drawing of one pose: a line for every part of the body and for the muscles that work. */
export function draw(p: Pose, act: Act, ms: Muscle[] = []): { geo: Geo; miss: number; low: number } {
  const u: P = [Math.sin(rad(p.t)), -Math.cos(rad(p.t))], n: P = [-u[1], u[0]], s = add(p.h, u, TRUNK), c = p.c ?? 0, ha = rad(p.head ?? p.t + (p.k ?? 0)), hd = add(s, [Math.sin(ha), -Math.cos(ha)], 17), g: Geo = {}
  const w = act.front ? [10.5, 6.5] : [0, 0], S1 = add(s, n, w[0]), S2 = add(s, n, -w[0]), H1 = add(p.h, n, w[1]), H2 = add(p.h, n, -w[1])
  const a2 = p.a2 ?? add(p.a, act.front ? [0, 0] : [4, -1.5]), f2 = p.f2 ?? add(p.f, act.front ? [0, 0] : [5, -1]), flip = act.front ? -1 : 1
  const arm = ARM * (1 - (p.s ?? 0)), A = bones(S1, p.a, arm, arm, -flip * (p.ab ?? 1)), B = bones(S2, a2, arm, arm, -(p.ab2 ?? p.ab ?? 1)), L = bones(H1, p.f, THIGH, SHIN, p.lb ?? 1), M = bones(H2, f2, THIGH, SHIN, flip * (p.lb2 ?? p.lb ?? 1))
  const foot = (at: P, deg = 0, k = 1) => { const r = rad(deg), turn = (x: number, y: number): P => [at[0] + k * (x * Math.cos(r) - y * Math.sin(r)), at[1] + x * Math.sin(r) + y * Math.cos(r)]; return act.front ? line(turn(0, 1), turn(5, 3)) : line(turn(-3, 3), turn(10.5, 3)) }
  const along = (o: P, to: P, a: number, b: number, off: number) => { const v: P = [to[0] - o[0], to[1] - o[1]], l = Math.hypot(...v) || 1, f: P = [v[1] / l, -v[0] / l]; return line(add(add(o, v, a), f, off), add(add(o, v, b), f, off)) }
  const back = (a: number, b: number, off: number) => { const at = (k: number) => add(add(p.h, u, TRUNK * k), n, off - c * 4 * k * (1 - k)), m = (a + b) / 2, q = at(m), e = at(a), z = at(b); return `M${e[0].toFixed(1)},${e[1].toFixed(1)}Q${(2 * q[0] - (e[0] + z[0]) / 2).toFixed(1)},${(2 * q[1] - (e[1] + z[1]) / 2).toFixed(1)} ${z[0].toFixed(1)},${z[1].toFixed(1)}` }
  Object.assign(g, { thigh2: line(H2, M.mid), shin2: line(M.mid, M.end), foot2: foot(M.end, p.ft2 ?? p.ft, act.front ? -1 : 1), arm2: line(S2, B.mid), fore2: line(B.mid, B.end), trunk: back(0, 1, 0), neck: line(s, hd), head: dot(hd), thigh: line(H1, L.mid), shin: line(L.mid, L.end), foot: foot(L.end, p.ft), arm: line(S1, A.mid), fore: line(A.mid, A.end) })
  if (act.front) { g.wide = line(S1, S2); g.belt = line(H1, H2) }
  const x = act.front ? 0 : 1
  const at: Record<Muscle, () => string> = {
    chest: () => (x ? back(0.6, 0.86, 5.5) : back(0.68, 0.84, 0)), abs: () => back(0.1, 0.5, 5.5 * x), obliques: () => (x ? back(0.14, 0.46, 0) : back(0.12, 0.6, -7)), upperback: () => back(0.6, 0.9, -5.5 * x), lats: () => back(0.36, 0.72, -5 * x), lowerback: () => back(0.05, 0.36, -5.5 * x),
    shoulders: () => dot(S1) + (act.both ? dot(S2) : ''), glutes: () => dot(add(add(p.h, n, -4 * x), u, -1)), hips: () => dot(x ? p.h : H2), quads: () => along(H1, L.mid, 0.16, 0.84, 3.4), hams: () => along(H1, L.mid, 0.2, 0.86, -3.4), inner: () => along(H1, L.mid, 0.2, 0.7, 0), calves: () => along(L.mid, L.end, 0.08, 0.52, -2.8), shins: () => along(L.mid, L.end, 0.14, 0.78, 2.6),
    biceps: () => along(S1, A.mid, 0.25, 0.88, 2.2), triceps: () => along(S1, A.mid, 0.2, 0.88, -2.2 * x) + (act.both ? along(S2, B.mid, 0.2, 0.88, 0) : ''), forearms: () => along(A.mid, A.end, 0.1, 0.75, 0),
  }
  for (const m of ms) g[`m-${m}`] = at[m]()
  const hand = A.end, hand2 = B.end
  if (act.hold === 'db' || act.hold === 'one') for (const [k, q] of ([['kit', hand], ['kit2', hand2]] as const).slice(0, act.hold === 'one' ? 1 : 2)) { g[k] = line(add(q, [-8, 0]), add(q, [8, 0])); g[`${k}a`] = line(add(q, [-8, -4]), add(q, [-8, 4])); g[`${k}b`] = line(add(q, [8, -4]), add(q, [8, 4])) }
  if (act.hold === 'disc') g.disc = dot(hand)
  if (act.hold === 'cup') { const q = add(hand, [3, 0]); g.kit = line(add(q, [0, -7]), add(q, [0, 7])); g.kita = line(add(q, [-4, -8]), add(q, [4, -8])); g.kitb = line(add(q, [-4, 8]), add(q, [4, 8])) }
  if (act.hold === 'bar') g.grip = line(add(hand, [0, -4]), add(hand, [0, 4]))
  if (act.hold === 'plate') { g.plate = dot(hand); g.hub = dot(hand) }
  // A dumbbell across the forearm, thumbs up.
  if (act.hold === 'turn') { const l = Math.hypot(hand[0] - A.mid[0], hand[1] - A.mid[1]) || 1, q: P = [-(hand[1] - A.mid[1]) / l, (hand[0] - A.mid[0]) / l], e1 = add(hand, q, 8), e2 = add(hand, q, -8), v: P = [q[1], -q[0]]; g.kit = line(e1, e2); g.kita = line(add(e1, v, 4), add(e1, v, -4)); g.kitb = line(add(e2, v, 4), add(e2, v, -4)) }
  const sh: P = [L.end[0] - L.mid[0], L.end[1] - L.mid[1]], sl = Math.hypot(...sh) || 1
  if (act.roll) g.roll = dot(add(add(L.mid, sh, 0.86), [-sh[1] / sl, sh[0] / sl], 9))
  if (act.pad) g.roll = dot(add(L.mid, [-3, -10]))
  if (act.sled) { const q: P = [0.87, -0.5], m = add(L.end, q, 6); g.sled = line(add(m, [q[1], -q[0]], 17), add(m, [q[1], -q[0]], -12)) }
  if (act.cable) g.cable = line(act.cable, hand)
  return { geo: g, miss: Math.max(A.miss, L.miss, ...(p.near ? [] : [B.miss, M.miss])), low: Math.max(L.end[1], M.end[1], L.mid[1], M.mid[1], A.mid[1], B.mid[1], A.end[1], B.end[1]) }
}
const between = (a: Pose, b: Pose, k: number): Pose => {
  const pt = (x: P, y: P): P => [mix(x[0], y[0], k), mix(x[1], y[1], k)], fill = (p: Pose, front = false): Pose => ({ ...p, near: p.near ?? (!p.a2 && !p.f2), a2: p.a2 ?? add(p.a, front ? [0, 0] : [4, -1.5]), f2: p.f2 ?? add(p.f, front ? [0, 0] : [5, -1]) }), x = fill(a), y = fill(b)
  const n = (q: 'ft' | 'c' | 'k' | 's') => mix(a[q] ?? 0, b[q] ?? 0, k)
  const top = (h: P, t: number) => add(h, [Math.sin(rad(t)), -Math.cos(rad(t))], TRUNK), sa = top(a.h, a.t), sb = top(b.h, b.t), rel = pt(add(a.a, sa, -1), add(b.a, sb, -1))
  return { ...a, near: x.near && y.near, h: pt(a.h, b.h), t: mix(a.t, b.t, k), a: a.hang ? add(top(pt(a.h, b.h), mix(a.t, b.t, k)), rel) : pt(a.a, b.a), f: pt(a.f, b.f), a2: pt(x.a2!, y.a2!), f2: pt(x.f2!, y.f2!), ft: n('ft'), ft2: mix(a.ft2 ?? a.ft ?? 0, b.ft2 ?? b.ft ?? 0, k), c: n('c'), k: n('k'), s: n('s'), ...(a.head != null && b.head != null ? { head: mix(a.head, b.head, k) } : {}) }
}
/** All pictures of one round, with their times from 0 to 1. */
export function film(act: Act): { poses: Pose[]; times: number[]; sec: number } {
  const total = act.keys.reduce((n, k) => n + k[1] + k[2], 0), poses: Pose[] = [], times: number[] = []; let t = 0
  act.keys.forEach(([p, hold, move], i) => {
    const next = act.keys[(i + 1) % act.keys.length][0]
    poses.push(between(p, p, 0)); times.push(t / total); if (hold) { t += hold; poses.push(between(p, p, 0)); times.push(t / total) }
    const n = act.flow ? 4 : 9
    for (let j = 1; j < n; j++) { const k = j / n; poses.push(between(p, next, act.flow ? k : (1 - Math.cos(Math.PI * k)) / 2)); times.push((t + move * k) / total) }
    t += move
  })
  poses.push(between(act.keys[0][0], act.keys[0][0], 0)); times.push(1)
  return { poses, times, sec: total }
}

/* ---- things around the figure ---- */
const box = (x: number, y: number, w: number, h: number, r = 3) => `M${x + r},${y}h${w - 2 * r}q${r},0 ${r},${r}v${h - 2 * r}q0,${r} ${-r},${r}h${-(w - 2 * r)}q${-r},0 ${-r},${-r}v${-(h - 2 * r)}q0,${-r} ${r},${-r}Z`
const wall = (x: number) => box(x, 14, 7, FLOOR - 14, 2), bench = (x: number, y: number, w: number) => box(x, y, w, 7) + box(x + 7, y + 7, 5, FLOOR - y - 7, 1) + box(x + w - 12, y + 7, 5, FLOOR - y - 7, 1), mat = box(14, 158, 172, 4, 2)

const slope = (x1: number, y1: number, x2: number, y2: number, w: number) => { const l = Math.hypot(x2 - x1, y2 - y1), n: P = [(-(y2 - y1) / l) * w, ((x2 - x1) / l) * w]; return `M${x1},${y1}L${x2},${y2}L${(x2 + n[0]).toFixed(1)},${(y2 + n[1]).toFixed(1)}L${(x1 + n[0]).toFixed(1)},${(y1 + n[1]).toFixed(1)}Z` }

/* ---- the exercises ---- */
const up: Pose = { h: [98, 94.3], t: 2, a: [101, 93.5], f: [98, 154] }, hips = (h: P): P => [h[0] + 9, h[1] - 9]
const walk = (hang: boolean): Key[] => {
  const s = hang ? 0 : 1, A: Pose = { h: [100, 97], t: 4, a: [98 - 14 * s, 95 - 3 * s], a2: [107 + 13 * s, 95 - 5 * s], f: [116, 153.5], ft: -12, f2: [82, 149], ft2: 38 }, B: Pose = { h: [100, 94.6], t: 4, a: [102, 95.5], a2: [105, 94.5], f: [101, 154], f2: [90, 141], ft2: 42 }
  return [[A, 0, 0.32], [B, 0, 0.32], [{ ...A, a: A.a2!, a2: A.a, f: A.f2!, ft: 38, f2: A.f, ft2: -12 }, 0, 0.32], [{ ...B, f: B.f2!, ft: 42, f2: B.f, ft2: 0 }, 0, 0.32]]
}
const quad: Pose = { h: [84, 122.5], t: 82, a: [125, 155], f: [54, 154], ft: 172, k: -14 }
const lie: Pose = { h: [108, 149], t: -90, head: -90, a: [98, 156], f: [167, 153], ft: -70 }
const arms = (deg: number): Pose => { const p: P = [98 + 40 * Math.sin(rad(2)) + 39 * Math.sin(rad(deg)), 54.3 - 39 * Math.cos(rad(deg))]; return { ...up, a: p, a2: p } }
/** One leg swings like a pendulum, the other one stands. */
const swing = (i: number): Pose => { const w = Math.cos((i * Math.PI) / 6), r = rad(w * (w > 0 ? 42 : 32)); return { h: [100, 94.3], t: 2 - 5 * w, a: [100 - 9 * w, 92], a2: [135, 66], f: [100 + 57 * Math.sin(r), 94.3 + 57 * Math.cos(r)], ft: w > 0 ? -30 * w : -40 * w, f2: [100, 154], ft2: 0 } }
const dead: Pose = { ...lie, h: [104, 149], a: [66, 110], a2: [70, 109], f: [134, 119], f2: [138, 118], ft: -80, ft2: -80 }

/** The upper arm stays, the forearm turns around the elbow `e` from one angle to the other: 0 is down, 90 forward, 180 up. */
const elbow = (p: Omit<Pose, 'a'>, e: P, from: number, to: number, sec = 2.8): Key[] => Array.from({ length: 16 }, (_, i): Key => { const r = rad(from + ((to - from) * (1 - Math.cos((i * Math.PI) / 8))) / 2); return [{ ...p, a: [e[0] + 20 * Math.sin(r), e[1] + 20 * Math.cos(r)] }, 0, sec / 16] })
const knee = (p: Omit<Pose, 'f'>, k: P, from: number, to: number, sec = 3): Key[] => Array.from({ length: 16 }, (_, i): Key => { const r = rad(from + ((to - from) * (1 - Math.cos((i * Math.PI) / 8))) / 2); return [{ ...p, f: [k[0] - 30 * Math.cos(r), k[1] - 30 * Math.sin(r)], ft: 95 + (r * 180) / Math.PI }, 0, sec / 16] })
const lungeA: Pose = { hang: true, h: [98, 95], t: 3, a: [103, 93], f: [98, 154], f2: [103, 153], ft: 0, ft2: 0 }, lungeB: Pose = { hang: true, h: [98, 119], t: 5, a: [104, 117], f: [124, 154], f2: [60, 149], ft: 0, ft2: 55 }

export const ACTS: Record<string, Act> = {
  // plan 1
  'Barbell bench press': { hold: 'plate', back: bench(44, 121, 84), keys: [[{ h: [112, 113], t: -90, head: -90, a: [74, 74], f: [140, 154] }, 0.3, 1.9], [{ h: [112, 113], t: -90, head: -90, a: [81, 99], f: [140, 154] }, 0.2, 1.1]] },
  'Pull-up': { hold: 'bar', back: `${box(150, 4, 7, 156, 2)}${box(98, 9, 56, 5, 2)}`, keys: [[{ h: [97, 94], t: 3, a: [100, 15], a2: [101, 15], f: [82, 145], f2: [86, 145], ft: 60 }, 0.4, 1.2], [{ h: [92, 69], t: 4, s: 0.3, a: [100, 15], a2: [101, 15], f: [77, 120], f2: [81, 120], ft: 60, k: 6 }, 0.4, 2.2]] },
  'Overhead press': { hold: 'plate', keys: [[{ h: [98, 95], t: 1, a: [110, 51], f: [98, 154] }, 0.3, 1.2], [{ h: [98, 95], t: 1, a: [101, 16], f: [98, 154] }, 0.4, 1.9]] },
  'Biceps curl': { hold: 'disc', flow: true, keys: elbow(up, [97.5, 74], 12, 138) },
  'Triceps pushdown': { hold: 'bar', cable: [124, 8], flow: true, back: `${box(150, 4, 7, 156, 2)}${box(120, 4, 34, 5, 2)}`, keys: elbow(up, [99, 74], 112, 14) },
  'Barbell squat': { hold: 'plate', keys: [[{ h: [98, 95], t: 5, a: [94, 53], f: [98, 154], ab: -1, s: 0.25 }, 0.4, 1.8], [{ h: [78, 127], t: 38, a: [94, 93], f: [98, 154], ab: -1, s: 0.25, k: -26 }, 0.4, 1.3]] },
  'Walking lunge': { hold: 'db', keys: [[lungeA, 0.3, 1.4], [lungeB, 0.3, 1.1], [{ ...lungeA, f: lungeA.f2!, f2: lungeA.f }, 0.3, 1.4], [{ ...lungeB, f: lungeB.f2!, f2: lungeB.f, ft: 55, ft2: 0 }, 0.3, 1.1]] },
  'Leg curl': { roll: true, flow: true, back: bench(58, 121, 94), keys: knee({ h: [92, 113], t: 90, k: -6, a: [140, 139] }, [62, 114], 4, 108) },
  'Plank': { back: mat, keys: [[{ h: [101, 143.5], t: 84, a: [160, 156], f: [42, 149], ft: 72, k: -8 }, 0.5, 1.2], [{ h: [100.6, 139], t: 85.7, a: [160, 156], f: [42, 149], ft: 72, k: -4 }, 3, 1.2]] },
  // plan 2
  'Incline dumbbell press': { hold: 'disc', back: `${slope(58, 100, 106, 138, 7)}${box(100, 133, 34, 6)}${box(112, 139, 6, 21, 1)}${box(74, 118, 5, 42, 1)}`, keys: [[{ h: [106, 126], t: -50, a: [86, 63], f: [136, 154] }, 0.3, 1.8], [{ h: [106, 126], t: -50, a: [87, 91], f: [136, 154] }, 0.2, 1.1]] },
  'Arnold press': { front: true, flat: true, both: true, hold: 'db', keys: [[{ h: [100, 95], t: 0, s: 0.4, a: [114, 51], a2: [86, 51], f: [109, 154], f2: [91, 154], ab: -1 }, 0.3, 0.9], [{ h: [100, 95], t: 0, a: [125, 44], a2: [75, 44], f: [109, 154], f2: [91, 154], ab: -1 }, 0, 1.1], [{ h: [100, 95], t: 0, a: [117, 17], a2: [83, 17], f: [109, 154], f2: [91, 154], ab: -1 }, 0.3, 1.3], [{ h: [100, 95], t: 0, a: [125, 44], a2: [75, 44], f: [109, 154], f2: [91, 154], ab: -1 }, 0, 0.9]] },
  'Hammer curl': { hold: 'turn', flow: true, keys: elbow(up, [97.5, 74], 12, 132) },
  'Skull crusher': { hold: 'disc', flow: true, back: bench(34, 121, 94), keys: elbow({ h: [112, 113], t: -90, head: -90, f: [140, 154] }, [73, 93.2], 176, 250) },
  'Deadlift': { hold: 'plate', keys: [[{ hang: true, h: [74, 121], t: 62, a: [106, 142], f: [98, 154], k: -20 }, 0.3, 1.6], [{ hang: true, h: [98, 95], t: 1, a: [104, 93.5], f: [98, 154] }, 0.5, 2]] },
  'Leg press': { sled: true, back: `${slope(38, 86, 74, 136, 8)}${box(58, 136, 40, 7)}${box(66, 143, 6, 17, 1)}`, keys: [[{ h: [72, 126], t: -38, a: [76, 124], f: [120, 97.5], ft: -118 }, 0.3, 1.9], [{ h: [72, 126], t: -38, a: [76, 124], f: [99, 110], ft: -118 }, 0.2, 1.2]] },
  'Bulgarian split squat': { hold: 'db', back: bench(24, 127, 42), keys: [[{ hang: true, h: [94, 97], t: 6, a: [100, 95], f: [110, 154], f2: [54, 121], ft: 0, ft2: 160 }, 0.3, 1.7], [{ hang: true, h: [91, 119], t: 12, a: [101, 116], f: [110, 154], f2: [54, 121], ft: 0, ft2: 165 }, 0.3, 1.2]] },
  'Hip thrust': { hold: 'plate', back: bench(30, 128, 40), keys: [[{ h: [98, 144], t: -58, a: [98, 134], f: [130, 154], head: -40 }, 0.3, 1.2], [{ h: [103, 118], t: -94, a: [101, 109], f: [130, 154], head: -62 }, 0.9, 1.6]] },
  'Seated calf raise': { pad: true, back: `${box(66, 124, 38, 6)}${box(80, 130, 6, 30, 1)}`, keys: [[{ h: [86, 116], t: 0, a: [109, 104], f: [116, 154] }, 0.3, 0.9], [{ h: [86, 116], t: 0, a: [109, 98], f: [115, 146], ft: 44 }, 0.4, 2.4]] },
  // lower body
  'Goblet squat': { hold: 'cup', keys: [[{ h: [98, 95], t: 3, a: [109, 66], f: [98, 154] }, 0.4, 1.8], [{ h: [80, 127], t: 32, a: [110, 100], f: [98, 154], k: -22 }, 0.4, 1.3]] },
  'Romanian deadlift': { hold: 'disc', keys: [[{ hang: true, h: [98, 95], t: 3, a: [106, 93], f: [98, 154] }, 0.4, 2], [{ hang: true, h: [80, 101], t: 74, a: [114, 128], f: [98, 154], k: -10 }, 0.3, 1.4]] },
  'Step-up': { hold: 'db', back: box(108, 138, 44, 22), keys: [[{ h: [97, 97], t: 10, a: [105, 96], f: [122, 132], f2: [90, 154] }, 0.4, 0.6], [{ h: [112, 82], t: 14, a: [122, 82], f: [122, 132], f2: [102, 125], ft2: 20, k: -8 }, 0, 0.6], [{ h: [122, 72.6], t: 3, a: [125, 71.5], f: [122, 132], f2: [128, 131] }, 0.5, 0.8], [{ h: [112, 82], t: 14, a: [122, 82], f: [122, 132], f2: [102, 125], ft2: 20, k: -8 }, 0, 0.9]] },
  'Calf raise': { hold: 'db', keys: [[{ ...up }, 0.3, 1], [{ ...up, h: [101, 85.5], a: [104, 84.5], f: [100, 145.4], ft: 46 }, 0.5, 2.6]] },
  'Side plank': { front: true, back: mat, keys: [[{ h: [104, 148], t: -62, head: -70, a: [104, 134], a2: [44, 155], f: [162, 148], f2: [162, 155], ab2: -1 }, 0.5, 1.2], [{ h: [103, 135], t: -78, head: -80, a: [100, 124], a2: [42, 155], f: [160.5, 146], f2: [161, 154], ab2: -1 }, 3, 1.2]] },
  'Bird dog': { back: mat, keys: [[{ ...quad, a2: [127, 155], f2: [58, 153] }, 0.5, 1.5], [{ ...quad, a2: [163, 113], f: [26, 112], ft: 95, f2: [58, 153], ft2: 172 }, 2, 1.5]] },
  'Toe raise': { back: wall(70), keys: [[{ h: [88, 97.5], t: -5, a: [87, 96], f: [106, 154] }, 0.3, 0.8], [{ h: [88, 97.5], t: -5, a: [87, 96], f: [106, 154], ft: -34 }, 0.6, 1.4]] },
  'Push-up': { back: bench(128, 131, 46), keys: [[{ h: [99.4, 111.4], t: 52.3, a: [138, 127], f: [52, 148], ft: 62, k: -14 }, 0.3, 1.7], [{ h: [107.7, 125.8], t: 68.3, a: [138, 127], f: [52, 148], ft: 72, k: -20 }, 0.2, 1.1]] },
  'One-arm row': { hold: 'one', back: bench(112, 125, 56), keys: [[{ h: [82, 98], t: 76, a: [119, 127], a2: [131, 121], f: [74, 154], f2: [96, 154], k: -12 }, 0.3, 1], [{ h: [82, 98], t: 76, a: [106, 97], a2: [131, 121], f: [74, 154], f2: [96, 154], k: -12 }, 0.5, 1.7]] },
  // upper body
  'Dumbbell bench press': { hold: 'disc', back: bench(44, 121, 84), keys: [[{ h: [112, 113], t: -90, head: -90, a: [74, 74], f: [140, 154] }, 0.3, 1.8], [{ h: [112, 113], t: -90, head: -90, a: [78, 98], f: [140, 154] }, 0.2, 1.1]] },
  'Lat pulldown': { hold: 'bar', cable: [100, 7], back: `${box(154, 4, 7, 156, 2)}${box(96, 4, 62, 5, 2)}${box(68, 121, 36, 6)}${box(82, 127, 6, 33, 1)}`, over: 'M110,108h.01', keys: [[{ h: [88, 113], t: -5, a: [96, 36], f: [116, 154] }, 0.3, 1.2], [{ h: [88, 113], t: -14, a: [96, 73], f: [116, 154], k: 6 }, 0.5, 1.9]] },
  'Seated row': { hold: 'bar', cable: [170, 94], back: `${box(168, 60, 7, 100, 2)}${box(50, 123, 40, 6)}${box(66, 129, 6, 31, 1)}${box(134, 112, 5, 48, 2)}`, keys: [[{ h: [72, 115], t: 5, a: [113, 86], f: [124, 134], ft: -62 }, 0.3, 1.1], [{ h: [72, 115], t: -4, a: [86, 95], f: [124, 134], ft: -62 }, 0.6, 1.8]] },
  'Dumbbell shoulder press': { front: true, flat: true, both: true, hold: 'db', keys: [[{ h: [100, 95], t: 0, a: [122, 46], a2: [78, 46], f: [109, 154], f2: [91, 154], ab: -1 }, 0.3, 1.2], [{ h: [100, 95], t: 0, a: [117, 17], a2: [83, 17], f: [109, 154], f2: [91, 154], ab: -1 }, 0.4, 1.9]] },
  'Dead bug': { back: mat, keys: [[dead, 0.4, 1.5], [{ ...dead, f: [161, 145], a2: [28, 139] }, 0.7, 1.4], [dead, 0.4, 1.5], [{ ...dead, f2: [161, 145], a: [28, 139] }, 0.7, 1.4]] },
  'Glute bridge': { back: mat, keys: [[{ h: [102, 149], t: -90, head: -90, a: [100, 155], f: [130, 154] }, 0.3, 1.2], [{ h: [94.5, 126], t: -125.5, head: -90, a: [100, 155], f: [130, 154] }, 1, 1.5]] },
  'Face pull': { hold: 'bar', cable: [176, 42], back: `${box(172, 6, 7, 154, 2)}`, keys: [[{ h: [92, 95], t: 1, a: [130, 48], a2: [131, 47], f: [90, 154], f2: [100, 153], ab: -1 }, 0.3, 1.1], [{ h: [92, 95], t: -2, s: 0.3, a: [97, 46], a2: [99, 45], f: [90, 154], f2: [100, 153], ab: -1 }, 0.6, 1.7]] },
  'Farmer carry': { hold: 'db', flow: true, keys: walk(true) },
  // before
  'Easy walk': { flow: true, keys: walk(false) },
  'Leg swing': { back: box(134, 40, 6, 120, 2), flow: true, keys: Array.from({ length: 12 }, (_, i): Key => [swing(i), 0, 0.17]) },
  'Ankle rock': { back: wall(142), keys: [[{ h: [92, 101], t: 15, a: [139, 76], a2: [139, 75], f: [114, 154], f2: [62, 149], ft2: 40 }, 0.3, 1.3], [{ h: [104, 108], t: 8, a: [140, 80], a2: [139, 79], f: [114, 154], f2: [62, 149], ft2: 52 }, 0.6, 1.3]] },
  'Hip hinge': { keys: [[{ h: [98, 95], t: 3, a: hips([98, 95]), f: [98, 154] }, 0.4, 1.7], [{ h: [80, 101], t: 72, a: hips([80, 105]), f: [98, 154], k: -10 }, 0.4, 1.4]] },
  'Squat without weight': { keys: [[{ h: [98, 95], t: 3, a: [126, 83], f: [98, 154] }, 0.4, 1.6], [{ h: [78, 128], t: 34, a: [138, 86], f: [98, 154], k: -24 }, 0.4, 1.3]] },
  'Arm circle': { flow: true, keys: Array.from({ length: 12 }, (_, i): Key => [arms(180 - 30 * i), 0, 0.22]) },
  'Cat and cow': { back: mat, keys: [[{ ...quad, c: 9, k: 34 }, 0.6, 1.8], [{ ...quad, c: -6, k: -36 }, 0.6, 1.8]] },
  'Wall push-up': { back: wall(142), keys: [[{ h: [86.4, 97.6], t: 19.9, a: [138.5, 70], f: [66, 154] }, 0.3, 1.6], [{ h: [98.4, 103.5], t: 32.7, a: [138.5, 70], f: [66, 152], ft: 14 }, 0.3, 1.2]] },
  // after
  'Calf stretch': { back: wall(142), keys: [[{ h: [93, 98], t: 14, a: [138, 74], a2: [139, 73], f: [70, 152.5], f2: [108, 154] }, 0.8, 1.6], [{ h: [97, 101], t: 15, a: [138, 74], a2: [139, 73], f: [70, 152.5], f2: [108, 154] }, 2.4, 1.6]] },
  'Front of thigh stretch': { back: wall(142), keys: [[{ h: [98, 94.3], t: -2, a: [84, 91], a2: [134, 66], f: [87, 101], ft: 215, f2: [98, 154], ft2: 0 }, 0.8, 1.6], [{ h: [100, 94.3], t: -3, a: [83, 89], a2: [134, 66], f: [83, 97], ft: 210, f2: [98, 154], ft2: 0 }, 2.4, 1.6]] },
  'Kneeling hip stretch': { back: mat, keys: [[{ h: [88, 122], t: 0, a: hips([88, 122]), f: [54, 154], ft: 172, f2: [126, 154], ft2: 0 }, 0.8, 1.7], [{ h: [99, 126], t: -3, a: hips([99, 126]), f: [54, 154], ft: 172, f2: [126, 154], ft2: 0 }, 2.4, 1.7]] },
  'Back of thigh stretch': { keys: [[{ h: [92, 101], t: 14, a: hips([92, 101]), f: [122, 152.5], ft: -30, f2: [96, 154], ft2: 0 }, 0.6, 1.7], [{ h: [86, 105], t: 52, a: hips([87, 108]), f: [122, 152.5], ft: -34, f2: [96, 154], ft2: 0, k: -8 }, 2.4, 1.7]] },
  'Chest stretch': { back: wall(56), keys: [[{ h: [98, 94.3], t: 2, a: [66, 74], a2: [106, 92], f: [94, 154], f2: [106, 153], ab: -1, ab2: 1 }, 0.8, 1.7], [{ h: [103, 95], t: 3, a: [66, 66], a2: [112, 93], f: [94, 154], f2: [108, 153], ab: -1, ab2: 1 }, 2.4, 1.7]] },
  'Arm across': { front: true, flat: true, keys: [[{ h: [100, 95], t: 0, a: [82, 66], a2: [104, 64], f: [108, 154], f2: [92, 154], ab: 1 }, 0.8, 1.5], [{ h: [100, 95], t: 0, a: [73, 62], a2: [99, 58], f: [108, 154], f2: [92, 154], ab: 1 }, 2.4, 1.5]] },
  'Child’s pose': { back: mat, keys: [[{ ...quad, ab: -1, f: [57, 153], h: [82, 124], a: [137, 154] }, 0.4, 2], [{ ...quad, ab: -1, f: [57, 153], h: [64, 132], t: 97, a: [138, 154], k: 6 }, 3, 1.8]] },
  'Knee to chest': { back: mat, keys: [[{ ...lie, a: [95, 126], f: [122, 116], ft: -60, f2: [166, 154], a2: [98, 125] }, 0.6, 1.6], [{ ...lie, a: [88, 122], f: [112, 111], ft: -60, f2: [166, 154], a2: [91, 121] }, 2.4, 1.6]] },
}
