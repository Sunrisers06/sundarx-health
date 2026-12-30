import { BEST_M, PACE_FROM, type Activity, type Day, type Form } from './types.ts'
import { addDays, daysInMonth, diffDays, iso, monthOf, range, weekday, weekStart } from './dates.ts'
import { dateOf } from './maf.ts'

/* Training statistics in the style of Runalyze, worked out from Garmin data. Pure functions, no dates read from the clock. */

/** Heart-rate limits used by every formula, and where they came from. */
export interface Limits { max: number; rest: number; maxFrom: 'runs' | 'age'; restFrom: 'watch' | 'default' }
/** One calendar day of training load. `load` is TRIMP over all activities with a heart rate. */
export interface LoadDay { d: string; load: number; fitness: number; fatigue: number; form: number }
/** Fitness = 42-day weighted average load, fatigue = 7-day, form = fitness − fatigue (yesterday's values).
 *  `ratio` = fatigue / fitness, as Runalyze's workload ratio. `week` = load of the last 7 days. Peaks are the highest ever. */
export interface LoadNow extends LoadDay { ratio: number | null; monotony: number | null; strain: number | null; week: number; fitnessPeak: number; fatiguePeak: number }
/** `est` = effective VO2max of one run from pace and heart rate, `garmin` = the watch's own value. */
export interface VoRun { id: number; d: string; est: number; garmin?: number; sec: number }
export interface VoDay { d: string; v: number | null }
/** `pct` is 0 to 100+. `week` and `long` are shares (0 to 1+) of what a marathon at this VO2max needs. `needs` = shape percent other distances need. */
export interface Shape { pct: number; week: number; weekKm: number; weekGoal: number; long: number; longGoal: number; needs: { km: number; pct: number }[] }
/** `sec` from fitness alone, `real` after allowing for endurance (null when no estimate). */
export interface Race { name: string; km: number; sec: number; real: number }
export interface Bin { from: number; to: number; n: number; km: number }
export interface YearRow { y: number; runs: number; km: number; sec: number; elev: number; pace: number | null; hr: number | null; longest: number; days: number; months: number[] }
export interface Period { key: string; km: number; runs: number; sec: number }
export interface Best { label: string; id: number; d: string; km: number; sec: number; pace: number }
export interface Records { bests: Best[]; longest: Activity | null; longestTime: Activity | null; climb: Activity | null; topWeek: Period | null; topMonth: Period | null; topYear: Period | null; dayStreak: { n: number; from: string; to: string } | null; weekStreak: { n: number; from: string; to: string } | null }
export interface Eddington { n: number; next: number; need: number; counts: number[] }
export interface Zone { z: 1 | 2 | 3 | 4 | 5; from: number; to: number; sec: number }
export interface Place { name: string; runs: number; km: number }
/** Fastest stretch of a set distance inside any run (from Activity.bests). `top` = best five runs, fastest first. */
export interface Segment { m: number; top: { id: number; d: string; sec: number }[] }
/** One row of the detailed table, for a week, month or year. Averages are weighted by time. Percent of maximum heart rate. */
export interface TableRow { key: string; from: string; to: string; runs: number; km: number; sec: number; pace: number | null; elev: number; kcal: number; hrPct: number | null; hr: number | null; maxHr: number | null; vo: number | null; garmin: number | null; load: number; cad: number | null; form: Form }
export interface MonthPoint { m: string; runs: number; km: number; pace: number | null; hr: number | null; cad: number | null; stride: number | null; perBeat: number | null }

/** Signatures the page relies on. The bodies live below. */
export interface StatsApi {
  limits(acts: Activity[], days: Day[], age: number, today: string): Limits
  loadDays(acts: Activity[], l: Limits, today: string): LoadDay[] // every day from the first activity with heart rate to today
  loadNow(days: LoadDay[]): LoadNow | null
  voRuns(runs: Activity[], l: Limits): VoRun[] // oldest first
  voTrend(v: VoRun[], from: string, to: string, span?: number): VoDay[] // weighted mean of the last `span` (30) days, null when too few
  marathonShape(runs: Activity[], vo: number | null, today: string): Shape | null
  races(vo: number | null, shape: Shape | null): Race[]
  yearRows(runs: Activity[]): YearRow[] // newest first
  yearCurve(runs: Activity[], y: number, until?: string): number[] // running total per day of the year
  weekHour(runs: Activity[]): number[][] // [weekday 0 = Sunday][hour] = number of runs
  distanceBins(runs: Activity[]): Bin[]
  paceBins(runs: Activity[]): Bin[] // seconds per km, 15 s steps
  zones(runs: Activity[], l: Limits): { zones: Zone[]; runs: number } // only runs with a full recording
  eddington(runs: Activity[]): Eddington
  records(runs: Activity[]): Records
  places(runs: Activity[]): Place[]
  segments(runs: Activity[]): Segment[]
  table(runs: Activity[], by: 'week' | 'month' | 'year', from: string, to: string, l: Limits): TableRow[] // newest first, empty periods included
  paceZones(runs: Activity[]): { sec: number[]; runs: number } // from Activity.paces
  monthPoints(runs: Activity[], from: string, to: string): MonthPoint[]
}

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2 }
/** Average weighted by time, over the items that have the value. */
function mean<T extends { sec: number }>(xs: T[], f: (x: T) => number | null | undefined): number | null {
  let n = 0, w = 0
  for (const x of xs) { const v = f(x); if (v != null && x.sec > 0) { n += v * x.sec; w += x.sec } }
  return w ? n / w : null
}

/** Seconds per km. Faster than 2:45 is a GPS error, slower than 10:00 is mostly walking. */
export const FASTEST = 165, SLOWEST = 600
const paceOf = (a: Activity) => (a.km > 0 && a.sec > 0 ? a.sec / a.km : null)
const possible = (a: Activity) => { const p = paceOf(a); return p != null && p >= FASTEST }
/** A recorded run that really was running from start to end. */
const ran = (a: Activity) => possible(a) && paceOf(a)! <= SLOWEST

/* ---- heart-rate limits and load ---- */

/** Highest maximum of the last three years that a second run came within 2 beats of, so one sensor spike does not count.
 *  Never below 220 − age, because easy running alone does not show a true maximum. */
export function limits(acts: Activity[], days: Day[], age: number, today: string): Limits {
  const from = addDays(today, -3 * 365), byAge = 220 - age
  const seen = acts.filter(a => a.sport === 'run' && a.maxHr && a.maxHr < 230 && dateOf(a) > from && dateOf(a) <= today).map(a => a.maxHr!).sort((a, b) => b - a)
  const top = seen.length >= 10 ? seen.find((v, i) => i + 1 < seen.length && v - seen[i + 1] <= 2) ?? 0 : 0
  const r = days.filter(d => d.rhr && d.d > addDays(today, -60) && d.d <= today).map(d => d.rhr!)
  return { max: Math.max(top, byAge), maxFrom: top >= byAge ? 'runs' : 'age', rest: r.length >= 5 ? Math.round(median(r)) : 60, restFrom: r.length >= 5 ? 'watch' : 'default' }
}

/** Banister's TRIMP: minutes × heart-rate reserve × 0.64 e^(1.92 × reserve). Uses every recorded second when the file was read. */
export function trimp(a: Activity, l: Limits): number {
  const at = (bpm: number, sec: number) => { const x = Math.min(1, Math.max(0, (bpm - l.rest) / (l.max - l.rest))); return (sec / 60) * x * 0.64 * Math.exp(1.92 * x) }
  return a.hist ? a.hist.s.reduce((n, sec, i) => n + at(a.hist!.f + i, sec), 0) : a.hr ? at(a.hr, a.sec) : 0
}

export function loadDays(acts: Activity[], l: Limits, today: string): LoadDay[] {
  const by = new Map<string, number>()
  let first = ''
  for (const a of acts) { const d = dateOf(a); if ((!a.hr && !a.hist) || d > today) continue; by.set(d, (by.get(d) ?? 0) + trimp(a, l)); if (!first || d < first) first = d }
  if (!first) return []
  let fitness = 0, fatigue = 0
  return range(first, today).map(d => {
    const load = by.get(d) ?? 0, form = fitness - fatigue
    fitness += (2 / 43) * (load - fitness); fatigue += (2 / 8) * (load - fatigue)
    return { d, load, fitness, fatigue, form }
  })
}

export function loadNow(days: LoadDay[]): LoadNow | null {
  const now = days.at(-1)
  if (!now) return null
  const w = days.slice(-7).map(x => x.load); while (w.length < 7) w.push(0)
  const week = sum(w, x => x), avg = week / 7, sd = Math.sqrt(sum(w, x => (x - avg) ** 2) / 7), monotony = sd > 0 ? avg / sd : null
  let fitnessPeak = 0, fatiguePeak = 0
  for (const x of days) { fitnessPeak = Math.max(fitnessPeak, x.fitness); fatiguePeak = Math.max(fatiguePeak, x.fatigue) }
  return { ...now, week, monotony, strain: monotony == null ? null : week * monotony, ratio: now.fitness > 0 ? now.fatigue / now.fitness : null, fitnessPeak, fatiguePeak }
}

/* ---- VO2max, shape and race times ---- */

/** Oxygen cost of running at `v` metres a minute (Daniels and Gilbert). */
const cost = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v
/** Share of VO2max that can be held for `min` minutes (Daniels and Gilbert). */
const held = (min: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * min) + 0.2989558 * Math.exp(-0.1932605 * min)
/** VO2max behind a race result. */
export const vdot = (km: number, sec: number) => cost((km * 1000) / (sec / 60)) / held(sec / 60)
/** Race time in seconds at a VO2max: slower always means a lower value, so halving the gap finds it. */
export function timeAt(km: number, vo: number) {
  let fast = km * 100, slow = km * 3600
  for (let i = 0; i < 60; i++) { const mid = (fast + slow) / 2; if (vdot(km, mid) > vo) fast = mid; else slow = mid }
  return (fast + slow) / 2
}
/** Share of the speed at VO2max for a share of maximum heart rate. The straight line was fitted to 15 weekly and monthly
 *  effective VO2max values that Runalyze shows for the same runs; it repeats them within about 0.8. */
const effort = (hr: number) => 0.91 * hr + 0.013

/** Leaves out runs without heart rate, under 10 minutes or 1.5 km, slower than 10:00/km or with a heart rate under 55% of maximum. */
export function voRuns(runs: Activity[], l: Limits): VoRun[] {
  return runs.filter(a => a.hr && a.sec >= 600 && a.km >= 1.5 && ran(a) && a.hr >= 0.55 * l.max && a.hr <= l.max)
    .map(a => ({ id: a.id, d: dateOf(a), est: cost((a.km * 1000) / (a.sec / 60) / effort(a.hr! / l.max)), garmin: a.vo2, sec: a.sec }))
    .sort((a, b) => a.d.localeCompare(b.d) || a.id - b.id)
}

/** Needs three runs inside the span. */
export function voTrend(v: VoRun[], from: string, to: string, span = 30): VoDay[] {
  const xs = [...v].sort((a, b) => a.d.localeCompare(b.d))
  let i = 0, j = 0, n = 0, w = 0
  return range(from, to).map(d => {
    const start = addDays(d, -span) // the last `span` days, this one included
    for (; j < xs.length && xs[j].d <= d; j++) { n += xs[j].est * xs[j].sec; w += xs[j].sec }
    for (; i < j && xs[i].d <= start; i++) { n -= xs[i].est * xs[i].sec; w -= xs[i].sec }
    return { d, v: j - i >= 3 && w > 0 ? n / w : null }
  })
}

const MARATHON = 42.195, HALF = 21.0975
/** Shape a distance needs, in percent of what a marathon needs. */
const need = (km: number) => 100 * (km / MARATHON) ** 1.23

/** Runalyze's marathon shape: two thirds weekly distance over 26 weeks, one third long runs over ten weeks.
 *  A long run is over 13 km; its points grow with the square of the distance and fade with age. A goal-length run a week gives the full third. */
export function marathonShape(runs: Activity[], vo: number | null, today: string): Shape | null {
  if (vo == null || vo <= 0) return null
  const since = (n: number) => { const from = addDays(today, -n); return runs.filter(a => possible(a) && dateOf(a) > from && dateOf(a) <= today) }
  const weekGoal = vo ** 1.135, weekKm = sum(since(182), a => a.km) / 26, longGoal = Math.max(14, 12 * Math.log(vo / 4))
  const points = sum(since(70).filter(a => a.km > 13), a => (2 - (2 / 70) * diffDays(dateOf(a), today)) * ((a.km - 13) / (longGoal - 13)) ** 2)
  const week = weekKm / weekGoal, long = points / 10
  return { pct: 100 * ((2 / 3) * week + long / 3), week, weekKm, weekGoal, long, longGoal, needs: [5, 10, 16.1, HALF, MARATHON].map(km => ({ km, pct: need(km) })) }
}

const RACES: [string, number][] = [['5 km', 5], ['10 km', 10], ['Half marathon', HALF], ['Marathon', MARATHON]]
/** Below the shape a distance needs, VO2max counts for less: down to 60% with no endurance at all. */
export function races(vo: number | null, shape: Shape | null): Race[] {
  if (vo == null || vo < 10) return []
  return RACES.map(([name, km]) => ({ name, km, sec: timeAt(km, vo), real: timeAt(km, vo * (shape ? Math.min(1, 0.6 + (0.4 * shape.pct) / need(km)) : 1)) }))
}

/** Expected time in seconds over any distance, with the same allowance for endurance as the race table. */
export const raceTime = (km: number, vo: number | null, shape: Shape | null) => (vo == null || vo < 10 ? undefined : timeAt(km, vo * (shape ? Math.min(1, 0.6 + (0.4 * shape.pct) / need(km)) : 1)))

/* ---- totals ---- */

const group = (runs: Activity[], key: (a: Activity) => string) => { const m = new Map<string, Activity[]>(); for (const a of runs) { const k = key(a), g = m.get(k); if (g) g.push(a); else m.set(k, [a]) } return m }
const totalPace = (km: number, sec: number) => (km > 0 && sec > 0 ? sec / km : null)

export function yearRows(runs: Activity[]): YearRow[] {
  return [...group(runs, a => a.start.slice(0, 4))].sort((a, b) => b[0].localeCompare(a[0])).map(([y, xs]) => {
    const km = sum(xs, a => a.km), sec = sum(xs, a => a.sec), months = Array<number>(12).fill(0)
    for (const a of xs) months[monthOf(dateOf(a))] += a.km
    return { y: Number(y), runs: xs.length, km, sec, elev: sum(xs, a => a.elev ?? 0), pace: totalPace(km, sec), hr: mean(xs, a => a.hr), longest: Math.max(0, ...xs.filter(possible).map(a => a.km)), days: new Set(xs.map(dateOf)).size, months }
  })
}

export function yearCurve(runs: Activity[], y: number, until?: string): number[] {
  const first = `${y}-01-01`, end = `${y}-12-31`, to = until && until < end ? until : end
  if (to < first) return []
  const out = Array<number>(diffDays(first, to) + 1).fill(0)
  for (const a of runs) { const d = dateOf(a); if (d >= first && d <= to) out[diffDays(first, d)] += a.km }
  for (let i = 1; i < out.length; i++) out[i] += out[i - 1]
  return out
}

export function weekHour(runs: Activity[]): number[][] {
  const out = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const a of runs) out[weekday(dateOf(a))][Number(a.start.slice(11, 13))]++
  return out
}

function bins(xs: Activity[], step: number, value: (a: Activity) => number): Bin[] {
  if (!xs.length) return []
  const at = (a: Activity) => Math.floor(value(a) / step + 1e-9), ks = xs.map(at), lo = Math.min(...ks), hi = Math.max(...ks)
  const out = Array.from({ length: hi - lo + 1 }, (_, i) => ({ from: (lo + i) * step, to: (lo + i + 1) * step, n: 0, km: 0 }))
  xs.forEach((a, i) => { const b = out[ks[i] - lo]; b.n++; b.km += a.km })
  return out
}
/** 1 km steps. */
export const distanceBins = (runs: Activity[]) => bins(runs.filter(a => a.km > 0), 1, a => a.km)
/** Average pace of whole runs between 2:45 and 10:00 per km. */
export const paceBins = (runs: Activity[]) => bins(runs.filter(ran), 15, a => paceOf(a)!)

/** Five zones in steps of 10% of maximum heart rate from 50%. Zone 1 also holds everything lower, zone 5 everything higher. */
export function zones(runs: Activity[], l: Limits): { zones: Zone[]; runs: number } {
  const edge = [0.6, 0.7, 0.8, 0.9].map(p => Math.round(p * l.max)), from = [Math.round(0.5 * l.max), ...edge], sec = [0, 0, 0, 0, 0]
  let n = 0
  for (const a of runs) if (a.hist) { n++; a.hist.s.forEach((s, i) => { const b = a.hist!.f + i; sec[edge.filter(e => b >= e).length] += s }) }
  return { zones: sec.map((s, i) => ({ z: (i + 1) as Zone['z'], from: from[i], to: i < 4 ? from[i + 1] - 1 : l.max, sec: s })), runs: n }
}

/** From files that hold speed. Eight zones, slowest first; limits in PACE_FROM. */
export function paceZones(runs: Activity[]): { sec: number[]; runs: number } {
  const sec = PACE_FROM.map(() => 0)
  let n = 0
  for (const a of runs) if (a.paces?.length) { n++; a.paces.forEach((s, i) => { if (i < sec.length) sec[i] += s }) }
  return { sec, runs: n }
}

/* ---- records ---- */

/** The largest n with n days of at least n km. `counts[k]` = days of at least k km. */
export function eddington(runs: Activity[]): Eddington {
  const days = [...group(runs, dateOf).values()].map(xs => sum(xs, a => a.km) + 1e-6), most = Math.floor(Math.max(0, ...days)), counts = Array.from({ length: most + 1 }, (_, k) => days.filter(d => d >= k).length)
  let n = 0
  while (n < most && counts[n + 1] >= n + 1) n++
  return { n, next: n + 1, need: n + 1 - (counts[n + 1] ?? 0), counts }
}

/** Short stretches can be faster than the 2:45 limit without being an error. */
const segmentOk = (m: number, sec: number) => sec > 0 && sec / (m / 1000) >= (m < 1000 ? 140 : FASTEST)
/** Only distances that at least one read file holds. */
export function segments(runs: Activity[]): Segment[] {
  return BEST_M.map(m => ({ m, top: runs.flatMap(a => { const sec = a.bests?.[m]; return sec && segmentOk(m, sec) ? [{ id: a.id, d: dateOf(a), sec }] : [] }).sort((a, b) => a.sec - b.sec || a.d.localeCompare(b.d)).slice(0, 5) })).filter(s => s.top.length)
}

const MARKS: [number, string][] = [[3000, '3 km'], [5000, '5 km'], [10000, '10 km'], [15000, '15 km'], [21097, '21.1 km']]
function streak(keys: string[], step: number) {
  const ks = [...new Set(keys)].sort()
  let best: { n: number; from: string; to: string } | null = null, from = ks[0], n = 0
  ks.forEach((k, i) => {
    if (i && k === addDays(ks[i - 1], step)) n++; else { n = 1; from = k }
    if (!best || n > best.n) best = { n, from, to: k }
  })
  return best as { n: number; from: string; to: string } | null
}
const top = <T>(xs: T[], f: (x: T) => number) => xs.reduce<T | null>((b, x) => (f(x) > (b ? f(b) : 0) ? x : b), null)

/** Streaks count days, and Monday to Sunday weeks, with at least one run. A week streak runs from its first Monday to its last Sunday. */
export function records(runs: Activity[]): Records {
  const ok = runs.filter(possible), segs = segments(runs)
  const period = (key: (a: Activity) => string) => top([...group(runs, key)].map(([k, xs]) => ({ key: k, km: sum(xs, a => a.km), runs: xs.length, sec: sum(xs, a => a.sec) })), p => p.km)
  const bests = MARKS.flatMap(([m, name]): Best[] => {
    const seg = segs.find(s => s.m === m)?.top[0]
    const whole = ok.filter(a => a.km >= m / 1000).sort((a, b) => paceOf(a)! - paceOf(b)!)[0]
    // A whole run can still win while older files are not read yet.
    if (seg && (!whole || seg.sec / (m / 1000) <= paceOf(whole)!)) return [{ label: `Fastest ${name} inside a run`, id: seg.id, d: seg.d, km: m / 1000, sec: seg.sec, pace: seg.sec / (m / 1000) }]
    return whole ? [{ label: `Fastest whole run of ${name} or longer`, id: whole.id, d: dateOf(whole), km: whole.km, sec: whole.sec, pace: paceOf(whole)! }] : []
  })
  const ws = streak(runs.map(a => weekStart(dateOf(a))), 7)
  return {
    bests, longest: top(ok, a => a.km), longestTime: top(runs, a => a.sec), climb: top(runs, a => a.elev ?? 0),
    topWeek: period(a => weekStart(dateOf(a))), topMonth: period(a => a.start.slice(0, 7)), topYear: period(a => a.start.slice(0, 4)),
    dayStreak: streak(runs.map(dateOf), 1), weekStreak: ws && { ...ws, to: addDays(ws.to, 6) },
  }
}

export function places(runs: Activity[]): Place[] {
  return [...group(runs.filter(a => a.place), a => a.place!)].map(([name, xs]) => ({ name, runs: xs.length, km: sum(xs, a => a.km) })).sort((a, b) => b.runs - a.runs || b.km - a.km)
}

/* ---- tables ---- */

const FORM = ['power', 'contact', 'bounce', 'ratio', 'stride', 'balance', 'temp'] as const
const formOf = (xs: Activity[]): Form => { const f: Form = {}; for (const k of FORM) { const v = mean(xs, a => a.form?.[k]); if (v != null) f[k] = v } return f }

/** Every calendar week, month or year that touches from–to, whole. Totals and averages hold every recorded run; `vo` only the runs that qualify. */
export function table(runs: Activity[], by: 'week' | 'month' | 'year', from: string, to: string, l: Limits): TableRow[] {
  const keyOf = (d: string) => (by === 'week' ? weekStart(d) : d.slice(0, by === 'month' ? 7 : 4)), g = group(runs, a => keyOf(dateOf(a))), vo = new Map(voRuns(runs, l).map(v => [v.id, v.est])), out: TableRow[] = []
  for (let d = by === 'week' ? weekStart(from) : by === 'month' ? `${from.slice(0, 7)}-01` : `${from.slice(0, 4)}-01-01`; d <= to;) {
    const y = Number(d.slice(0, 4)), next = by === 'week' ? addDays(d, 7) : by === 'month' ? iso(y, monthOf(d) + 1, 1) : `${y + 1}-01-01`
    const xs = g.get(keyOf(d)) ?? [], km = sum(xs, a => a.km), sec = sum(xs, a => a.sec), hr = mean(xs, a => a.hr), maxHr = Math.max(0, ...xs.map(a => a.maxHr ?? 0))
    out.push({ key: keyOf(d), from: d, to: addDays(next, -1), runs: xs.length, km, sec, pace: totalPace(km, sec), elev: sum(xs, a => a.elev ?? 0), kcal: sum(xs, a => a.kcal ?? 0), hr, hrPct: hr == null ? null : (100 * hr) / l.max, maxHr: maxHr || null, vo: mean(xs, a => vo.get(a.id)), garmin: mean(xs, a => a.vo2), load: sum(xs, a => trimp(a, l)), cad: mean(xs, a => a.cad), form: formOf(xs) })
    d = next
  }
  return out.reverse()
}

/** Oldest first. Totals hold every run; pace, heart rate, cadence and stride leave out walks (slower than 10:00/km).
 *  Stride is the watch's own value, or else distance divided by steps. `perBeat` = metres per heartbeat. */
export function monthPoints(runs: Activity[], from: string, to: string): MonthPoint[] {
  const g = group(runs, a => a.start.slice(0, 7)), out: MonthPoint[] = []
  for (let d = `${from.slice(0, 7)}-01`; d <= to; d = addDays(d, daysInMonth(Number(d.slice(0, 4)), monthOf(d)))) {
    const m = d.slice(0, 7), all = g.get(m) ?? [], xs = all.filter(ran), metres = (a: Activity) => (a.km * 60000) / a.sec
    out.push({ m, runs: all.length, km: sum(all, a => a.km), pace: totalPace(sum(xs, a => a.km), sum(xs, a => a.sec)), hr: mean(xs, a => a.hr), cad: mean(xs, a => a.cad), stride: mean(xs, a => a.form?.stride ?? (a.cad ? metres(a) / a.cad : null)), perBeat: mean(xs, a => (a.hr ? metres(a) / a.hr : null)) })
  }
  return out
}

/** Lets the compiler check that every function above keeps its signature. */
export const stats = { limits, loadDays, loadNow, voRuns, voTrend, marathonShape, races, yearRows, yearCurve, weekHour, distanceBins, paceBins, zones, eddington, records, places, segments, table, paceZones, monthPoints } satisfies StatsApi
