import type { Activity, Settings } from './types.ts'
import { addDays } from './dates.ts'

export const BAND = 10
export const ceilingOf = (s: Pick<Settings, 'age' | 'adj'>) => 180 - s.age + s.adj
export const dateOf = (a: Activity) => a.start.slice(0, 10)
export const runsOf = (as: Activity[]) => as.filter(a => a.sport === 'run')

export interface Split { below: number; band: number; above: number; total: number }

/** Seconds below, inside and above the MAF band. Null when the file has no heart rate. */
export function split(a: Activity, ceil: number): Split | null {
  if (!a.hist) return null
  const r = { below: 0, band: 0, above: 0, total: 0 }
  a.hist.s.forEach((sec, i) => {
    const bpm = a.hist!.f + i
    r.total += sec
    if (bpm > ceil) r.above += sec
    else if (bpm >= ceil - BAND) r.band += sec
    else r.below += sec
  })
  return r.total ? r : null
}

export const OVER_LIMIT = 0.1
/** A run counts as under the ceiling when at most 10% of its time was above it. */
export function isUnder(a: Activity, ceil: number): boolean | null {
  const s = split(a, ceil)
  return s ? s.above / s.total <= OVER_LIMIT : null
}

/** Seconds per km while inside the band, after warm-up. Needs five minutes of band running, or `least` seconds. */
export function mafPace(as: Activity[], ceil: number, least = 300): number | null {
  let sec = 0, m = 0
  for (const a of as) a.hist?.w.forEach((w, i) => {
    const bpm = a.hist!.f + i
    if (bpm <= ceil && bpm >= ceil - BAND) { sec += w; m += a.hist!.m[i] }
  })
  return sec >= least && m > 0 ? sec / (m / 1000) : null
}

/** Is pace at the same heart rate at least 1% faster than in the eight weeks before? Both sides need 30 minutes in the band:
 *  a harder run only passes through the band, at a pace that says little. */
export function mafTrend(runs: Activity[], ceil: number, today: string) {
  const within = (a: string, b: string) => runs.filter(r => dateOf(r) > a && dateOf(r) <= b)
  const now = mafPace(within(addDays(today, -28), today), ceil, 1800)
  const before = mafPace(within(addDays(today, -84), addDays(today, -28)), ceil, 1800)
  return { now, before, improving: now != null && before != null && now <= before * 0.99 }
}

/** Evidence for Maffetone's adjustment, from the last two years of running. */
export function adjustmentEvidence(runs: Activity[], today: string) {
  const months: { runs: number; km: number }[] = []
  for (let i = 0; i < 24; i++) {
    const to = addDays(today, -30 * i), from = addDays(to, -30)
    const r = runs.filter(a => dateOf(a) > from && dateOf(a) <= to)
    months.push({ runs: r.length, km: r.reduce((n, a) => n + a.km, 0) })
  }
  // Maffetone calls four sessions a week consistent, so about 16 in 30 days.
  const steady = months.filter(m => m.runs >= 16).length
  return { months: months.reverse(), steady, suggests: (steady >= 20 ? 5 : steady >= 8 ? 0 : -5) as -5 | 0 | 5 }
}
