import type { Activity } from './types.ts'

/* Finds runs on the same route from their outline alone. No coordinates are kept, so the outline, the distance and the place name decide. */
const N = 20
/** Marks the cells of a 20 by 20 grid the route passes. 100 hex digits. */
export function signature(shape: number[] | null | undefined): string {
  if (!shape || shape.length < 6) return ''
  const rows: number[] = Array(N).fill(0), cell = (v: number) => Math.min(N - 1, Math.max(0, Math.floor((v / 1000) * N)))
  for (let i = 2; i < shape.length; i += 2) {
    const [x0, y0, x1, y1] = shape.slice(i - 2, i + 2), n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 15))
    for (let k = 0; k <= n; k++) rows[cell(y0 + ((y1 - y0) * k) / n)] |= 1 << cell(x0 + ((x1 - x0) * k) / n)
  }
  return rows.map(r => r.toString(16).padStart(5, '0')).join('')
}
interface Grid { on: number[]; wide: number[]; n: number }
const bits = (v: number) => { let n = 0; for (; v; v &= v - 1) n++; return n }
function gridOf(sig: string): Grid {
  const on = Array.from({ length: N }, (_, i) => parseInt(sig.slice(i * 5, i * 5 + 5), 16)), full = (1 << N) - 1, side = on.map(r => (r | (r << 1) | (r >> 1)) & full)
  return { on, wide: side.map((r, i) => r | (side[i - 1] ?? 0) | (side[i + 1] ?? 0)), n: on.reduce((a, r) => a + bits(r), 0) }
}
/** Share of each route that lies within one cell of the other, the smaller of the two. */
function alike(a: Grid, b: Grid) {
  let x = 0, y = 0
  for (let i = 0; i < N; i++) { x += bits(a.on[i] & b.wide[i]); y += bits(b.on[i] & a.wide[i]) }
  return Math.min(x / a.n, y / b.n)
}
export const sameRoute = (a: string, b: string) => !!a && !!b && alike(gridOf(a), gridOf(b)) >= ALIKE
const ALIKE = 0.88

export interface RouteGroup { id: number; place?: string; km: number; runs: Activity[] } // runs from old to new
/** Groups runs by route, the most used first. A longer version of a route, or more laps, is its own group. */
export function routes(runs: Activity[]): RouteGroup[] {
  const out: { grid: Grid; km: number; place?: string; runs: Activity[] }[] = []
  for (const r of [...runs].sort((a, b) => a.start.localeCompare(b.start))) {
    if (!r.sig || r.km < 1) continue
    const grid = gridOf(r.sig); let best: (typeof out)[number] | null = null, top = ALIKE
    for (const g of out) {
      if ((g.place && r.place && g.place !== r.place) || r.km / g.km < 0.85 || r.km / g.km > 1.18) continue
      const v = alike(g.grid, grid); if (v >= top) { top = v; best = g }
    }
    if (best) { best.runs.push(r); best.place ??= r.place } else out.push({ grid, km: r.km, place: r.place, runs: [r] })
  }
  return out.filter(g => g.runs.length > 1).map(g => { const ks = g.runs.map(r => r.km).sort((a, b) => a - b); return { id: g.runs[0].id, place: g.place, km: ks[ks.length >> 1], runs: g.runs } }).sort((a, b) => b.runs.length - a.runs.length)
}
/** Heartbeats needed for one kilometre. Fewer means a fitter runner, whatever the pace was. */
export const beats = (r: Activity) => (r.hr && r.km > 0 ? (r.hr * (r.sec / 60)) / r.km : null)
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
export interface Side { beats: number; pace: number; hr: number; from: string; to: string; n: number }
export interface Change { then: Side; now: Side; pct: number }
/** The first runs on a route against the latest ones: up to five on each side, by their middle value, so one odd run does not decide. */
export function changeOn(runs: Activity[]): Change | null {
  const xs = runs.filter(r => beats(r) != null && r.sec > 0); if (xs.length < 2) return null
  const n = Math.min(5, xs.length >> 1), side = (rs: Activity[]): Side => ({ beats: median(rs.map(r => beats(r)!)), pace: median(rs.map(r => r.sec / r.km)), hr: median(rs.map(r => r.hr!)), from: rs[0].start.slice(0, 10), to: rs.at(-1)!.start.slice(0, 10), n })
  const then = side(xs.slice(0, n)), now = side(xs.slice(-n))
  return { then, now, pct: (now.beats / then.beats - 1) * 100 }
}
/** Cells the route passes, as column and row, for a small drawing. */
export const cells = (sig: string): [number, number][] => gridOf(sig).on.flatMap((row, y) => Array.from({ length: N }, (_, x) => x).filter(x => row & (1 << x)).map((x): [number, number] => [x, y]))
