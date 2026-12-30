import type { Day } from './types.ts'
import { addDays } from './dates.ts'

export type DayKey = 'sleep' | 'hrv' | 'rhr' | 'stress' | 'bbMax' | 'kg' | 'steps' | 'score'
export const quantile = (xs: number[], q: number) => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b), i = (s.length - 1) * q, lo = Math.floor(i)
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo)
}
/** Your own normal: the middle half of the 60 days before `d`. Needs ten readings. */
export function normal(days: Day[], key: DayKey, d: string) {
  const xs = days.filter(x => x.d < d && x.d >= addDays(d, -60)).map(x => x[key]).filter((v): v is number => v != null)
  return xs.length >= 10 ? { lo: quantile(xs, 0.25), mid: quantile(xs, 0.5), hi: quantile(xs, 0.75), n: xs.length } : null
}

export interface Factor { key: 'sleep' | 'hrv' | 'rhr'; label: string; value: string; state: 'good' | 'low' | 'none' }
export interface Recovery { level: 'ready' | 'easier' | 'rest' | 'unknown'; factors: Factor[]; date: string }

export const hm = (sec: number) => `${Math.floor(Math.round(sec / 60) / 60)}h ${String(Math.round(sec / 60) % 60).padStart(2, '0')}m`

/** A simple estimate from last night's sleep, HRV and resting heart rate. Not a Garmin score. */
export function recovery(days: Day[], today: string, sleepGoal: number): Recovery {
  const x = days.find(d => d.d === today)
  const hrvN = normal(days, 'hrv', today), rhrN = normal(days, 'rhr', today)
  const factors: Factor[] = [
    { key: 'sleep', label: 'Sleep', value: x?.sleep ? hm(x.sleep) : '—', state: !x?.sleep ? 'none' : x.sleep >= (sleepGoal - 1) * 3600 ? 'good' : 'low' },
    { key: 'hrv', label: 'HRV', value: x?.hrv ? `${Math.round(x.hrv)} ms` : '—', state: !x?.hrv || !hrvN ? 'none' : x.hrv >= hrvN.lo * 0.93 ? 'good' : 'low' },
    { key: 'rhr', label: 'Resting HR', value: x?.rhr ? `${x.rhr} bpm` : '—', state: !x?.rhr || !rhrN ? 'none' : x.rhr <= rhrN.mid + 5 ? 'good' : 'low' },
  ]
  const known = factors.filter(f => f.state !== 'none').length, low = factors.filter(f => f.state === 'low').length
  return { level: known === 0 ? 'unknown' : low === 0 ? 'ready' : low === 1 ? 'easier' : 'rest', factors, date: today }
}
