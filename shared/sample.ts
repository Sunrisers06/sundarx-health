import { BEST_M, PACE_FROM, type Activity, type AppData, type Day, type Hist, type Stream } from './types.ts'
import { addDays, range, weekday } from './dates.ts'
import { signature } from './routematch.ts'
import { flowOf } from './mafview.ts'

function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 } }

/** Invented runs and nights for trying the app without a Garmin key. Fixed seed, so it never changes for a given day. */
export function sampleStream(id: number, km: number, hr: number): Stream {
  const r = rng(id), n = Math.round(km * 48), out: Stream = { t: [], hr: [], v: [], dist: [], alt: [] }
  let dist = 0
  for (let i = 0; i < n; i++) {
    const v = 2.05 + 0.25 * Math.sin(i / 19) + r() * 0.15
    dist += v * 10
    out.t.push(i * 10); out.v.push(+v.toFixed(2)); out.dist.push(Math.round(dist))
    out.hr.push(Math.round(hr - 45 * Math.exp(-i / 14) + 6 * Math.sin(i / 23) + (i / n) * 5 + r() * 3))
    out.alt.push(228 + Math.round(3 * Math.sin(i / 40)))
  }
  return out
}
/** A made-up loop, one of four, so routes come back. */
export function sampleShape(id: number) {
  const r = rng(7 + (id % 4) * 1009), a = 0.12 + r() * 0.2, b = r() * 6
  return Array.from({ length: 121 }, (_, i) => { const t = (i / 120) * 2 * Math.PI, k = 330 * (1 + a * Math.sin(3 * t + b) + 0.12 * Math.sin(5 * t)); return [Math.round(500 + k * 1.25 * Math.cos(t)), Math.round(500 + k * 0.85 * Math.sin(t))] }).flat()
}
export function histOf(st: Stream): Hist {
  const f = 60, s = Array(140).fill(0), w = Array(140).fill(0), m = Array(140).fill(0)
  st.hr.forEach((h, i) => {
    if (h == null) return
    const k = Math.max(0, Math.min(139, h - f)); s[k] += 10
    if (st.t[i] >= 360 && st.v[i] > 1.4) { w[k] += 10; m[k] += st.v[i] * 10 }
  })
  return { f, s, w, m: m.map(Math.round) }
}
/** Made-up detail in the same form as a read file. */
function detail(st: Stream, km: number, bounce: number): Pick<Activity, 'bests' | 'paces' | 'form'> {
  const v = st.v.reduce((a, b) => a + b, 0) / st.v.length, paces: number[] = Array(PACE_FROM.length).fill(0)
  for (const x of st.v) paces[PACE_FROM.findLastIndex(p => 1000 / x <= p)] += 10
  return { paces, bests: Object.fromEntries(BEST_M.filter(m => m <= km * 1000).map(m => [m, Math.round((m / v) * (0.9 + 0.09 * (m / (km * 1000))))])), form: { power: Math.round(118 * v), contact: Math.round(330 - 15 * v), bounce: +(8 + bounce).toFixed(1), ratio: +(9 + bounce).toFixed(1), stride: +((v * 60) / 156).toFixed(2), temp: Math.round(18 + bounce * 10) } }
}
/** The rest of a made-up day, from its own row of numbers so that the runs stay the same. */
function more(d: string, i: number): Partial<Day> {
  const r = rng(Number(d.replaceAll('-', '')) + 77), n = (a: number, b: number) => Math.round(a + r() * b); r(); r()
  return {
    hrvHigh: n(85, 30), hrMin: n(48, 5), hrMax: n(118, 50), stressMax: n(70, 25), calm: n(28000, 6000), low: n(14000, 5000), mid: n(6000, 4000), high: n(600, 2500), bbUp: n(45, 25), bbDown: n(40, 30),
    resp: n(14, 2), respMin: n(8, 3), respMax: n(20, 4), spo2: n(94, 4), spo2Min: n(82, 8), stepGoal: 8000, walked: n(4800, 5200), floors: n(1, 9), kRest: 1850, kAct: n(250, 600), mod: n(5, 25), vig: n(0, 30), imGoal: 150,
    wakes: n(0, 3), awake: n(300, 1800), bed: n(-70, 90), up: n(360, 60), need: 27900, sleepHr: n(55, 6), sleepStress: n(12, 10), sleepResp: n(13, 2), sleepSpo2: n(94, 4), ...(i % 5 === 0 ? { vo2: +(43 + i / 200 + r()).toFixed(1) } : {}), ...(i % 14 === 0 ? { fitAge: +(37 - i / 200).toFixed(1), fitBest: 33 } : {}),
    ready: n(30, 55), load: n(180, 160), loadLong: n(230, 60), p5: n(1650, 40) - Math.round(i / 5), p10: n(3560, 70) - Math.round(i / 3), p21: n(8250, 120) - i, p42: n(18600, 250) - i, ...(i % 40 === 0 ? { ltHr: n(166, 6), ltPace: 350 - Math.round(i / 20) } : {}),
  }
}
export function sampleData(today: string): AppData {
  const activities: Activity[] = [], days: Day[] = []
  for (const d of range(addDays(today, -400), today)) {
    const r = rng(Number(d.replaceAll('-', ''))); r(); r()
    days.push({ d, sleep: Math.round((6.4 + r() * 1.8) * 3600), deep: 4600, light: 15000, rem: 4300, score: Math.round(62 + r() * 28), hrv: Math.round(58 + r() * 16), rhr: Math.round(54 + r() * 6), stress: Math.round(28 + r() * 18), bbMax: Math.round(70 + r() * 28), bbMin: Math.round(12 + r() * 20), steps: Math.round(6500 + r() * 7000), kg: weekday(d) === 0 ? +(80 - activities.length / 90).toFixed(1) : undefined, ...more(d, days.length) })
    if (weekday(d) === 1 || r() < 0.25 || d === today) continue
    const km = +(weekday(d) === 0 ? 6 + r() * 2 : 3 + r() * 1.6).toFixed(2), hr = Math.round(136 + r() * 12)
    const id = Number(d.replaceAll('-', '')), st = sampleStream(id, km, hr), hist = histOf(st)
    activities.push({ id, name: 'Morning run', sport: 'run', typeKey: 'running', start: `${d} 06:40:00`, km, sec: st.t.length * 10, hr: Math.round(st.hr.reduce<number>((n, h) => n + h!, 0) / st.hr.length), maxHr: Math.max(...(st.hr as number[])), hist, ...detail(st, km, r()), sig: signature(sampleShape(id)), flow: flowOf(st), kcal: Math.round(km * 78), vo2: 45 })
  }
  return { activities: activities.reverse(), days, profile: { fullName: 'Sample Runner' }, lastSync: null }
}
