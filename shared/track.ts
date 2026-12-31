import type { Activity, Aim, AppState, Day, Shoe } from './types.ts'
import { addDays, diffDays, range, weekStart } from './dates.ts'
import { dateOf } from './maf.ts'

/* ---- shoes ---- */
/** The pair a run was done in: the one you set for that run, or the pair you wore from that day on. */
export function shoeOf(st: Pick<AppState, 'wear' | 'wore'>, r: Activity): string {
  const own = st.wore?.[r.id]; if (own != null) return own
  const d = dateOf(r); let id = '', at = ''
  for (const w of st.wear ?? []) if (w.d <= d && w.d >= at) { id = w.id; at = w.d }
  return id
}
type Wear = NonNullable<AppState['wear']>
/** Wear a pair from a day on. A "no pair" entry from that day on goes, or your runs would stop counting there. */
export const wearFrom = (wear: Wear | undefined, id: string, d: string): Wear => [...(wear ?? []).filter(w => w.d !== d && !(w.id === '' && w.d > d)), { d, id }]
/** Stop wearing a pair after today. Only changes something when it is the pair you wear now. */
export const wearStop = (wear: Wear | undefined, id: string, today: string): Wear => (shoeOf({ wear }, { id: 0, start: today } as Activity) === id ? [...(wear ?? []), { d: addDays(today, 1), id: '' }] : wear ?? [])
/** Use a stopped pair again: takes back the stop, unless you moved to another pair since. */
export const wearAgain = (wear: Wear | undefined, id: string, gone: string): Wear => { const w = wear ?? [], stop = addDays(gone, 1); return shoeOf({ wear: w }, { id: 0, start: gone } as Activity) === id ? w.filter(x => !(x.id === '' && x.d === stop)) : w }
export interface ShoeUse { shoe: Shoe; km: number; runs: number; last: string | null; part: number; weeks: number | null; now: boolean }
export function shoeUse(st: Pick<AppState, 'wear' | 'wore' | 'shoes'>, runs: Activity[], today: string): ShoeUse[] {
  const sum = new Map<string, { km: number; n: number; last: string | null; late: number }>()
  for (const r of runs) { const id = shoeOf(st, r); if (!id) continue; const x = sum.get(id) ?? { km: 0, n: 0, last: null, late: 0 }, d = dateOf(r); x.km += r.km; x.n++; if (!x.last || d > x.last) x.last = d; if (d > addDays(today, -42)) x.late += r.km; sum.set(id, x) }
  const now = shoeOf({ wear: st.wear }, { start: today } as Activity)
  return (st.shoes ?? []).map(shoe => { const x = sum.get(shoe.id), km = shoe.start + (x?.km ?? 0), week = (x?.late ?? 0) / 6; return { shoe, km, runs: x?.n ?? 0, last: x?.last ?? null, part: km / shoe.limit, weeks: week > 1 && km < shoe.limit ? Math.round((shoe.limit - km) / week) : null, now: shoe.id === now && !shoe.gone } }).sort((a, b) => Number(!!a.shoe.gone) - Number(!!b.shoe.gone) || Number(b.now) - Number(a.now) || b.km - a.km)
}

/* ---- weight ---- */
export interface Weighed { d: string; kg: number; mine: boolean; trend: number }
/** Watch or scale readings with your own on top. The trend smooths out water and meals. */
export function weighed(days: Day[], mine: AppState['weights']): Weighed[] {
  const by = new Map<string, { kg: number; mine: boolean }>(); for (const d of days) if (d.kg) by.set(d.d, { kg: d.kg, mine: false }); for (const w of mine ?? []) by.set(w.d, { kg: w.kg, mine: true })
  let trend = 0, last = ''
  return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([d, x]) => { trend = last ? trend + (x.kg - trend) * (1 - Math.exp(-diffDays(last, d) / 6)) : x.kg; last = d; return { d, ...x, trend } })
}
/** Kilograms a week over the last six weeks. Needs three readings over two weeks. */
export function weightRate(ws: Weighed[], today: string): number | null {
  const xs = ws.filter(w => w.d > addDays(today, -42)); if (xs.length < 3 || diffDays(xs[0].d, xs.at(-1)!.d) < 14) return null
  const t = xs.map(w => diffDays(xs[0].d, w.d) / 7), mt = t.reduce((a, b) => a + b, 0) / t.length, mk = xs.reduce((n, w) => n + w.kg, 0) / xs.length
  return t.reduce((n, v, i) => n + (v - mt) * (xs[i].kg - mk), 0) / t.reduce((n, v) => n + (v - mt) ** 2, 0)
}
/** At most a tenth of your weight per goal, and half a kilo a week. */
export const MAX_RATE = 0.5
export const goalRange = (now: number) => ({ min: Math.ceil(now * 0.9 * 2) / 2, max: Math.floor(now * 1.1 * 2) / 2 })
export const reachOn = (from: number, goal: number, rate: number, d: string) => addDays(d, Math.ceil((Math.abs(goal - from) / Math.max(0.05, rate)) * 7))
/** Where the plan wants you on a day: a straight line from the start, flat once it reaches the goal. Null before it began. */
export const planAt = (a: Aim, d: string): number | null => { const n = (diffDays(a.d, d) / 7) * a.rate; return d < a.d ? null : a.goal < a.from ? Math.max(a.goal, a.from - n) : Math.min(a.goal, a.from + n) }
/** Losing more than 1% of your weight a week. */
export const tooFast = (rate: number | null, now: number | null) => rate != null && now != null && rate < -now * 0.01

/* ---- sleep ---- */
export type Slept = NonNullable<AppState['sleeps']>[number]
type Span = { bed: number; up: number }
/** Do two sleeps of one day share time? A reading without times could be any part of the day, so it does. */
export const meets = (a: Partial<Span>, b: Span) => a.bed == null || a.up == null || (a.bed < b.up && b.bed < a.up)
/** Two clock times as one sleep that ended on day `d`. An end before the start means you fell asleep the day before. */
export function sleepOf(d: string, from: string, to: string): ({ d: string } & Span) | null {
  if (!/^\d\d:\d\d$/.test(from) || !/^\d\d:\d\d$/.test(to)) return null
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), a = min(from), up = min(to)
  return { d, bed: a < up ? a : a - 1440, up }
}
/** Why a sleep cannot be saved, in words. `now` = minutes since midnight. */
export function sleepWrong(mine: Slept[], t: ({ d: string } & Span) | null, today: string, now: number): string | null {
  if (!t) return 'Fill in both times.'
  if (t.d > today || (t.d === today && t.up > now)) return 'That time is still ahead. Pick the day you woke up.'
  if (t.up - t.bed > 16 * 60) return 'That is more than 16 hours. Check both times.'
  if (mine.some(x => { const by = diffDays(t.d, x.d) * 1440; return meets({ bed: x.bed + by, up: x.up + by }, t) })) return 'You already added sleep for this time.'
  return null
}
/** The watch's days with your own sleep in them. Your time fills a day without sleep, is added when the watch slept at another time,
 *  and gives way when the watch has the same time after all, unless you chose yours. */
export function withSleep(days: Day[], mine: Slept[] | undefined): Day[] {
  if (!mine?.length) return days
  const by = new Map(days.map(x => [x.d, x]))
  for (const [d, all] of Map.groupBy(mine, x => x.d)) {
    const x = by.get(d) ?? { d }, over = all.some(m => m.over && meets(x, m)), watch = x.sleep && !over ? x : null, xs = watch ? all.filter(m => !meets(watch, m)) : all
    if (!xs.length) continue
    const sec = xs.reduce((n, m) => n + (m.up - m.bed) * 60, 0)
    if (watch) { by.set(d, { ...x, sleep: x.sleep! + sec, own: true }); continue }
    const { deep, light, rem, awake, score, wakes, ...rest } = x, main = xs.reduce((a, b) => (b.up - b.bed > a.up - a.bed ? b : a)) // stages and score belong to the sleep that is replaced
    by.set(d, { ...rest, sleep: sec, bed: main.bed, up: main.up, own: true })
  }
  return [...by.values()].sort((a, b) => a.d.localeCompare(b.d))
}
export interface SleepHabit { nights: { d: string; own?: true; h: number | null; state: 'good' | 'short' | 'none' | 'ahead' }[]; got: number; good: number; row: number; week: number; of: number }
/** Five calendar weeks of nights, named by the morning you woke up. `row` = recorded nights in a row until now. */
export function sleepHabit(days: Day[], goal: number, today: string): SleepHabit {
  const mine = new Set(days.filter(d => d.own).map(d => d.d)), by = new Map(days.map(d => [d.d, d.sleep])), from = addDays(weekStart(today), -28), nights = range(from, addDays(from, 34)).map(d => { const v = by.get(d); return { d, ...(mine.has(d) ? { own: true as const } : {}), h: v ? v / 3600 : null, state: d > today ? 'ahead' as const : !v ? 'none' as const : v >= goal * 3600 ? 'good' as const : 'short' as const } })
  const past = range(addDays(today, -29), today).map(d => by.get(d)).filter(v => !!v), wk = nights.slice(28)
  let row = 0; for (let d = by.get(today) ? today : addDays(today, -1); by.get(d); d = addDays(d, -1)) row++
  return { nights, got: past.length, good: past.filter(v => v! >= goal * 3600).length, row, week: wk.filter(n => n.h).length, of: wk.filter(n => n.state !== 'ahead').length }
}
