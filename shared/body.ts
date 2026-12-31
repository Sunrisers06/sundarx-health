import type { Day } from './types.ts'
import { addDays, iso, monthOf, range, weekday, weekStart } from './dates.ts'
import { quantile } from './recovery.ts'

/* Health numbers of the Statistics page: every daily value Garmin gives, averaged per day, week, month or year. Pure functions. */
export type BodyId = 'rhr' | 'hrMin' | 'hrMax' | 'hrv' | 'hrvHigh' | 'vo2' | 'fitAge' | 'stress' | 'stressMax' | 'calm' | 'low' | 'mid' | 'high' | 'bbMax' | 'bbMin' | 'bbUp' | 'bbDown' | 'resp' | 'respMin' | 'respMax' | 'spo2' | 'spo2Min' | 'kg'
  | 'sleep' | 'score' | 'deep' | 'rem' | 'light' | 'awake' | 'wakes' | 'bed' | 'up' | 'nap' | 'need' | 'sleepHr' | 'sleepStress' | 'sleepSpo2' | 'sleepResp'
  | 'ready' | 'load' | 'loadLong' | 'ratio' | 'p5' | 'p10' | 'p21' | 'p42' | 'ltHr' | 'ltPace'
  | 'steps' | 'walked' | 'floors' | 'kAll' | 'kAct' | 'kRest' | 'im' | 'mod' | 'vig'
export interface BodyMetric {
  id: BodyId; group: 'body' | 'sleep' | 'move' | 'train'; name: string; unit: string
  /** `race` = a time where less is better, `pace` = the same per kilometre. */
  fmt: 'int' | 'one' | 'time' | 'clock' | 'race' | 'pace'
  get: (d: Day) => number | undefined
  /** Only known when the day is over, so today is left out. */
  whole?: boolean
  /** Measured now and then: one reading is enough for a week or a month. */
  rare?: boolean
  tip: string
}
type Row = [BodyId, string, string, BodyMetric['fmt'], string, ((d: Day) => number | undefined)?]
const make = (group: BodyMetric['group'], rows: Row[], whole: (id: BodyId) => boolean) => rows.map(([id, name, unit, fmt, tip, get]): BodyMetric => ({ id, group, name, unit, fmt, tip, get: get ?? (d => d[id as keyof Day] as number | undefined), whole: whole(id), rare: id === 'vo2' || id === 'fitAge' || id === 'kg' || id === 'ltHr' || id === 'ltPace' }))
const both = (a?: number, b?: number, k = 1) => (a == null || b == null ? undefined : a + k * b)

export const BODY: BodyMetric[] = [
  ...make('body', [
    ['rhr', 'Resting heart rate', 'bpm', 'int', 'Falls with endurance training, rises with illness, alcohol, heat and tiredness'],
    ['hrv', 'HRV at night', 'ms', 'int', 'How much the time between heartbeats varies while you sleep. Compare it only with your own usual range'],
    ['hrvHigh', 'HRV, best 5 minutes', 'ms', 'int', 'The highest five-minute average of the night'],
    ['vo2', 'VO₂ max', 'ml/kg/min', 'one', 'The oxygen your body can use. The watch estimates it from outdoor runs'],
    ['fitAge', 'Fitness age', 'years', 'one', 'Garmin works it out from resting heart rate, hard minutes and body mass index'],
    ['bbMax', 'Body Battery, highest', '', 'int', 'Garmin’s score for energy left, 5 to 100. The highest is usually when you wake up'],
    ['bbMin', 'Body Battery, lowest', '', 'int', 'Garmin’s score for energy left, 5 to 100. The lowest is usually before you sleep'],
    ['bbUp', 'Body Battery charged', '', 'int', 'Points won back in a day, mostly asleep'],
    ['bbDown', 'Body Battery drained', '', 'int', 'Points used in a day'],
    ['stress', 'Stress', '', 'int', 'Garmin’s score from your heart rhythm, 0 to 100. Under 26 is rest, over 75 is high'],
    ['stressMax', 'Stress, highest', '', 'int', 'The highest stress score of the day'],
    ['calm', 'Time at rest', 'h', 'time', 'Stress score 0 to 25, sleep included'], ['low', 'Low stress', 'h', 'time', 'Stress score 26 to 50'], ['mid', 'Medium stress', 'h', 'time', 'Stress score 51 to 75'], ['high', 'High stress', 'h', 'time', 'Stress score over 75'],
    ['hrMin', 'Lowest heart rate', 'bpm', 'int', 'The lowest heart rate of the day'], ['hrMax', 'Highest heart rate', 'bpm', 'int', 'The highest heart rate of the day, sport included'],
    ['resp', 'Breathing', 'per min', 'int', 'Breaths a minute over the whole day'], ['respMin', 'Breathing, slowest', 'per min', 'int', 'The slowest breathing of the day'], ['respMax', 'Breathing, fastest', 'per min', 'int', 'The fastest breathing of the day'],
    ['spo2', 'Blood oxygen', '%', 'int', 'Average of the day at the wrist. A loose strap or cold skin lowers it'], ['spo2Min', 'Blood oxygen, lowest', '%', 'int', 'The lowest reading of the day. Single low readings are often a loose strap'],
    ['kg', 'Weight', 'kg', 'one', 'From your scale or typed into Garmin Connect'],
  ], id => !['rhr', 'hrv', 'hrvHigh', 'vo2', 'fitAge', 'kg'].includes(id)),
  ...make('sleep', [
    ['sleep', 'Sleep', 'h', 'time', 'Time asleep, without the time awake'], ['score', 'Sleep score', '', 'int', 'Garmin’s score for the night, 0 to 100'],
    ['deep', 'Deep sleep', 'h', 'time', 'Repairs the body, mostly early in the night'], ['rem', 'REM sleep', 'h', 'time', 'Dreaming, learning and mood, mostly late in the night'], ['light', 'Light sleep', 'h', 'time', 'The rest of the night'], ['awake', 'Awake', 'h', 'time', 'Time awake between falling asleep and getting up'],
    ['wakes', 'Times awake', '', 'one', 'How often you woke up'], ['bed', 'Fell asleep', '', 'clock', 'From your watch, or the time you added'], ['up', 'Woke up', '', 'clock', 'From your watch, or the time you added'],
    ['need', 'Sleep need', 'h', 'time', 'What Garmin worked out that you needed'], ['nap', 'Naps', 'h', 'time', 'Sleep in the day, on days with a nap'],
    ['sleepHr', 'Heart rate asleep', 'bpm', 'int', 'Average of the night'], ['sleepStress', 'Stress asleep', '', 'int', 'Average of the night. Under 16 is good'], ['sleepResp', 'Breathing asleep', 'per min', 'int', 'Average of the night'], ['sleepSpo2', 'Blood oxygen asleep', '%', 'int', 'Average of the night'],
  ], () => false),
  ...make('move', [
    ['steps', 'Steps', '', 'int', 'All steps of the day, runs included'], ['walked', 'Distance on foot', 'km', 'one', 'All steps of the day as a distance, runs included', d => (d.walked == null ? undefined : d.walked / 1000)], ['floors', 'Floors climbed', '', 'int', 'About three metres up each. Needs a watch with a barometer'],
    ['kAll', 'Calories', 'kcal', 'int', 'Active and resting together', d => both(d.kRest, d.kAct)], ['kAct', 'Active calories', 'kcal', 'int', 'Used by moving'], ['kRest', 'Resting calories', 'kcal', 'int', 'Used by your body at rest'],
    ['im', 'Intensity minutes', 'min', 'int', 'Moderate minutes plus vigorous minutes twice, as Garmin counts them', d => both(d.mod, d.vig, 2)], ['mod', 'Moderate minutes', 'min', 'int', 'Such as brisk walking'], ['vig', 'Vigorous minutes', 'min', 'int', 'Such as running'],
  ], () => true),
  ...make('train', [
    ['ready', 'Training readiness', '', 'int', 'Garmin’s score for how ready you are to train, 1 to 100, when you wake up. Under 25 is poor, 25 to 49 low, 50 to 74 moderate, 75 and more high'],
    ['load', 'Acute load', '', 'int', 'Garmin’s sum of the strain of your training in the last days. Newer days count more'], ['loadLong', 'Chronic load', '', 'int', 'The load you are used to from the last weeks'],
    ['ratio', 'Load ratio', '', 'one', 'Acute load divided by chronic load. Garmin calls 0.8 to 1.4 optimal', d => (d.load == null || !d.loadLong ? undefined : d.load / d.loadLong)],
    ['p5', '5 km', '', 'race', 'The time Garmin predicts for a race, from VO₂ max and your training'], ['p10', '10 km', '', 'race', 'The time Garmin predicts for a race, from VO₂ max and your training'],
    ['p21', 'Half marathon', '', 'race', 'The time Garmin predicts. It expects the long runs a half marathon needs'], ['p42', 'Marathon', '', 'race', 'The time Garmin predicts. It expects the long runs a marathon needs'],
    ['ltHr', 'Lactate threshold', 'bpm', 'int', 'The heart rate above which your muscles tire quickly, about what you can hold for an hour in a race. The watch estimates it from faster runs'],
    ['ltPace', 'Threshold pace', '/km', 'pace', 'The pace at your lactate threshold'],
  ], () => false),
]
export const bodyOf = (id: BodyId) => BODY.find(m => m.id === id)!
/** The value of a day. Today counts only for what is already final. */
export const readOn = (m: BodyMetric, d: Day, today: string) => (d.d > today || (m.whole && d.d === today) ? null : m.get(d) ?? null)

export type By = 'day' | 'week' | 'month' | 'year'
/** Readings a week, month or year needs before its average is shown, so that two nights do not stand for a month. */
export const LEAST: Record<By, number> = { day: 1, week: 2, month: 5, year: 20 }
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
export interface BodyRow { key: string; from: string; to: string; v: Partial<Record<BodyId, number | null>>; n: number }

/** Daily averages for every day, week, month or year from `from` to `today`, oldest first. `n` = days with any health number. */
export function bodyRows(days: Day[], ids: BodyId[], by: By, from: string, today: string): BodyRow[] {
  const keyOf = (d: string) => (by === 'day' ? d : by === 'week' ? weekStart(d) : d.slice(0, by === 'month' ? 7 : 4)), start = by === 'day' ? from : by === 'week' ? weekStart(from) : by === 'month' ? `${from.slice(0, 7)}-01` : `${from.slice(0, 4)}-01-01`
  const g = Map.groupBy(days.filter(d => d.d >= start && d.d <= today), d => keyOf(d.d)), ms = ids.map(bodyOf), out: BodyRow[] = []
  for (let d = start; d <= today;) {
    const y = Number(d.slice(0, 4)), next = by === 'day' ? addDays(d, 1) : by === 'week' ? addDays(d, 7) : by === 'month' ? iso(y, monthOf(d) + 1, 1) : `${y + 1}-01-01`, xs = g.get(keyOf(d)) ?? [], row: BodyRow = { key: keyOf(d), from: d, to: addDays(next, -1), v: {}, n: xs.length }
    for (const m of ms) { const r = xs.map(x => readOn(m, x, today)).filter((v): v is number => v != null); row.v[m.id] = r.length >= (m.rare || m.id === 'nap' ? 1 : LEAST[by]) ? mean(r) : null }
    out.push(row); d = next
  }
  return out
}
/** Average of the seven days up to each one. Needs three readings. */
export const smooth = (v: (number | null)[], n = 7, least = 3) => v.map((_, i) => { const w = v.slice(Math.max(0, i - n + 1), i + 1).filter((x): x is number => x != null); return w.length >= least ? mean(w) : null })

export interface Latest { d: string; v: number; lo: number | null; hi: number | null }
/** The newest reading, and the middle half of the 60 days before it. */
export function latest(days: Day[], id: BodyId, today: string): Latest | null {
  const m = bodyOf(id), at = days.findLastIndex(d => readOn(m, d, today) != null)
  if (at < 0) return null
  const d = days[at].d, from = addDays(d, -60), xs = days.slice(Math.max(0, at - 60), at).filter(x => x.d >= from).map(x => readOn(m, x, today)).filter((v): v is number => v != null), ok = xs.length >= 10
  return { d, v: readOn(m, days[at], today)!, lo: ok ? quantile(xs, 0.25) : null, hi: ok ? quantile(xs, 0.75) : null }
}
/** Average from `from` to today, and of the same number of days before. */
export function compare(days: Day[], id: BodyId, from: string, today: string) {
  const m = bodyOf(id), n = range(from, today).length, old = addDays(from, -n), least = m.rare ? 1 : Math.min(5, n)
  const avg = (a: string, b: string) => { const xs = days.filter(d => d.d >= a && d.d < b).map(d => readOn(m, d, today)).filter((v): v is number => v != null); return { v: xs.length >= least ? mean(xs) : null, n: xs.length } }
  // A period before with less than half the readings, such as before you had the watch, is no fair comparison.
  const now = avg(from, addDays(today, 1)), was = avg(old, from); return { now: now.v, n: now.n, was: was.n * 2 >= now.n ? was.v : null }
}
/** Average for each day of the week, Monday first. */
export function byWeekday(days: Day[], id: BodyId, from: string, today: string) {
  const m = bodyOf(id), g = Map.groupBy(days.filter(d => d.d >= from && readOn(m, d, today) != null), d => weekday(d.d))
  return [1, 2, 3, 4, 5, 6, 0].map(w => { const xs = (g.get(w) ?? []).map(d => m.get(d)!); return { w, n: xs.length, v: mean(xs) } })
}
/** The day with the highest or lowest value. */
export function topDay(days: Day[], id: BodyId, today: string, low = false): { d: string; v: number } | null {
  const m = bodyOf(id); let best: { d: string; v: number } | null = null
  for (const d of days) { const v = readOn(m, d, today); if (v != null && v > 0 && (!best || (low ? v < best.v : v > best.v))) best = { d: d.d, v } }
  return best
}
