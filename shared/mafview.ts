import type { Activity, Flow, Settings, Stream } from './types.ts'
import { addDays, diffDays, monthOf, MONTHS_LONG, weekStart } from './dates.ts'
import { BAND, dateOf, mafPace, OVER_LIMIT, split } from './maf.ts'
import { statusOf, type Plan } from './plan.ts'

/* Everything behind the MAF progress page: is your pace at the MAF heart rate getting faster, and which parts of the
   training are in place or missing. Pure functions; `today` is always given. */

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2 }
/** Runs after day `a`, up to and including day `b`. */
export const between = (runs: Activity[], a: string, b: string) => runs.filter(r => { const d = dateOf(r); return d > a && d <= b })

/* ---- inside one run ---- */

export const FLOW_V = 1
const WARM = 360, UP = 15, RUNNING = 1.6, LEAST_DRIFT = 1200
/** Reads a stored recording. Null when it has no heart rate. */
export function flowOf(s: Partial<Stream> | null | undefined): Flow | null {
  if (!s?.t || !s.hr?.some(h => h != null)) return null
  const n = Array<number>(UP).fill(0), up = Array<number>(UP).fill(0), xs: { h: number; v: number; dt: number }[] = []
  s.t.forEach((t, i) => {
    const h = s.hr![i], k = Math.floor(t / 60), v = s.v?.[i] ?? 0
    if (h == null) return
    if (k < UP) { up[k] += h; n[k]++ }
    if (t >= WARM && v > RUNNING) xs.push({ h, v, dt: Math.min(10, (s.t![i + 1] ?? t + 5) - t) }) // a pause is not running
  })
  const out: Flow = { v: FLOW_V, up: up.map((x, i) => (n[i] ? Math.round(x / n[i]) : 0)) }, all = sum(xs, x => x.dt)
  if (all >= LEAST_DRIFT) {
    const half = [{ m: 0, beats: 0 }, { m: 0, beats: 0 }]; let at = 0
    for (const x of xs) { const p = half[at < all / 2 ? 0 : 1]; at += x.dt; p.m += x.v * x.dt; p.beats += (x.h * x.dt) / 60 }
    const [a, b] = half.map(p => p.m / p.beats)
    out.drift = Math.round((a / b - 1) * 1000) / 10
  }
  return out
}
/** The minute, from 1 to 14, in which the heart rate went over the ceiling and stayed there for a second minute.
 *  0 = not in the first quarter of an hour, null = not known. One high minute is often the watch finding your pulse. */
export function passedAt(a: Activity, ceil: number): number | null {
  if (!a.flow) return null
  const u = a.flow.up
  for (let i = 0; i + 1 < u.length; i++) if (u[i] > ceil && u[i + 1] > ceil) return i + 1
  return 0
}

export type Grade = 'maf' | 'easy' | 'walk' | 'mixed' | 'hard' | 'none'
export const GRADES: [Grade, string, string][] = [
  ['maf', 'MAF run', 'At most 10% over the ceiling and 40% or more inside the band'], ['easy', 'Easy run', 'Under the ceiling, mostly below the band'], ['walk', 'Mostly walking', 'Less than a third of it was running'],
  ['mixed', 'Went over', '10% to 50% of the time over the ceiling'], ['hard', 'Too hard for MAF', 'More than half of the time over the ceiling'], ['none', 'No heart rate', 'Nothing to judge it by']]
/** What a run was, seen from MAF training. */
export function gradeOf(a: Activity, ceil: number): Grade {
  const s = split(a, ceil)
  if (!s) return 'none'
  if (s.total > 600 && sum(a.hist!.w, x => x) < (s.total - WARM) / 3) return 'walk'
  const over = s.above / s.total
  return over > 0.5 ? 'hard' : over > OVER_LIMIT ? 'mixed' : s.band / s.total >= 0.4 ? 'maf' : 'easy'
}
export const isRun = (a: Activity, ceil: number) => a.sec >= 600 && gradeOf(a, ceil) !== 'walk'
export const noWalks = (xs: Activity[], ceil: number) => xs.filter(a => gradeOf(a, ceil) !== 'walk')

/* ---- pace at the MAF heart rate ---- */

/** Pace measured inside the band, without walks. */
export const bandPace = (runs: Activity[], ceil: number, least = 1800) => mafPace(noWalks(runs, ceil), ceil, least)
/** Pace in the middle of the band, worked out from running at every heart rate after the warm-up.
 *  Speed grows with heart-rate reserve to the power 0.6, the same rule the plan uses for its paces. Needs `least` seconds. */
export function estPace(runs: Activity[], ceil: number, rest: number, least = 1800): number | null {
  let sec = 0, m = 0
  for (const a of noWalks(runs, ceil)) a.hist?.w.forEach((w, i) => {
    const b = a.hist!.f + i
    if (!w || b < ceil - 15 || b > ceil + 60) return
    sec += w; m += a.hist!.m[i] * ((ceil - BAND / 2 - rest) / (b - rest)) ** 0.6
  })
  return sec >= least && m > 0 ? sec / (m / 1000) : null
}

/** `pct` above zero = faster. Measured pace counts when both sides have 30 minutes in the band; the estimate needs an hour and a bigger change. */
export interface Trend { by: 'measured' | 'estimate' | null; now: number | null; before: number | null; pct: number | null; state: 'faster' | 'same' | 'slower' | 'unknown' }
const judge = (by: 'measured' | 'estimate', now: number, before: number): Trend => {
  const pct = (before / now - 1) * 100, [up, down] = by === 'measured' ? [1, -2] : [3, -3]
  return { by, now, before, pct, state: pct >= up ? 'faster' : pct <= down ? 'slower' : 'same' }
}
/** The past four weeks against the eight before. */
export function trendOf(runs: Activity[], ceil: number, rest: number, today: string): Trend {
  const a = between(runs, addDays(today, -28), today), b = between(runs, addDays(today, -84), addDays(today, -28))
  const m = [bandPace(a, ceil), bandPace(b, ceil)], e = [estPace(a, ceil, rest, 3600), estPace(b, ceil, rest, 3600)]
  if (m[0] != null && m[1] != null) return judge('measured', m[0], m[1])
  if (e[0] != null && e[1] != null) return judge('estimate', e[0], e[1])
  return { by: m[0] != null ? 'measured' : e[0] != null ? 'estimate' : null, now: m[0] ?? e[0], before: null, pct: null, state: 'unknown' }
}

/* ---- totals of a period ---- */

/** Beats under the ceiling that still count as aerobic running: 120 to 143 for a ceiling of 143. Slower is fine, faster than the ceiling is not. */
export const AERO = 23
export interface Sums { runs: number; km: number; sec: number; below: number; band: number; aero: number; over: number; known: number; share: number | null; long: number; bare: number }
/** Walks are left out everywhere. `below`, `band`, `over` and `aero` (from AERO beats under the ceiling up to it) in minutes; `runs` = runs of ten minutes or more; `long` = longest run in minutes; `bare` = runs without heart rate. */
export function sumsOf(all: Activity[], ceil: number): Sums {
  const xs = noWalks(all, ceil), real = xs.filter(a => isRun(a, ceil)), sp = xs.map(a => split(a, ceil)).filter(s => !!s), min = (k: 'below' | 'band' | 'above') => sum(sp, s => s[k]) / 60, known = sum(sp, s => s.total) / 60
  const aero = sum(xs, a => (a.hist ? sum(a.hist.s.slice(Math.max(0, ceil - AERO - a.hist.f), Math.max(0, ceil - a.hist.f + 1)), x => x) : 0)) / 60
  return { runs: real.length, km: sum(xs, a => a.km), sec: sum(xs, a => a.sec), below: min('below'), band: min('band'), aero, over: min('above'), known, share: known ? min('above') / known : null, long: Math.max(0, ...real.map(a => a.sec / 60)), bare: real.filter(a => !a.hist).length }
}

export const RUNS_WEEK = 4, LONG_MIN = 45, EASY_START = 10, DRIFT_OK = 5
/** Aerobic minutes a week: 65% of the running your yearly target asks for, at 8 minutes a km. */
export const bandAim = (s: Pick<Settings, 'yearTarget'>) => Math.max(45, Math.round(((s.yearTarget / 52) * 8 * 0.65) / 5) * 5)

export interface WeekRow extends Sums { start: string; open: boolean; ok: { runs: boolean; band: boolean; under: boolean; long: boolean } }
/** Oldest first, the running week last. */
export function weekRows(runs: Activity[], ceil: number, aim: number, today: string, n: number): WeekRow[] {
  const last = weekStart(today), by = Map.groupBy(runs, r => weekStart(dateOf(r)))
  return Array.from({ length: n }, (_, i) => addDays(last, -7 * (n - 1 - i))).map(start => {
    const s = sumsOf(by.get(start) ?? [], ceil)
    return { ...s, start, open: start === last && addDays(last, 6) > today, ok: { runs: s.runs >= RUNS_WEEK, band: s.aero >= aim, under: s.share != null && s.share <= OVER_LIMIT, long: s.long >= LONG_MIN } }
  })
}

export interface MonthRow extends Sums { m: string; maf: number | null; est: number | null; drift: number | null; good: number }
/** One row a calendar month from the first run on, newest first. `good` = runs that were MAF runs. */
export function monthRows(runs: Activity[], ceil: number, rest: number, today: string): MonthRow[] {
  if (!runs.length) return []
  const by = Map.groupBy(runs, r => r.start.slice(0, 7)), first = runs.reduce((a, r) => (r.start < a ? r.start : a), today).slice(0, 7), out: MonthRow[] = []
  for (let y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)); ;) {
    const k = `${y}-${String(m).padStart(2, '0')}`, xs = by.get(k) ?? []
    out.push({ ...sumsOf(xs, ceil), m: k, maf: bandPace(xs, ceil, 900), est: estPace(xs, ceil, rest), drift: driftOf(xs, ceil), good: xs.filter(a => gradeOf(a, ceil) === 'maf').length })
    if (k <= first) return out
    if (--m === 0) { m = 12; y-- }
  }
}
/** Middle value of the runs long enough to show drift. */
export const driftOf = (xs: Activity[], ceil: number) => median(xs.filter(a => a.flow?.drift != null && isRun(a, ceil)).map(a => a.flow!.drift!))

/* ---- what is in place, what is missing ---- */

export type CheckId = 'over' | 'band' | 'runs' | 'plan' | 'start' | 'long' | 'gap' | 'drift' | 'test' | 'bare'
/** `part` = how much of the goal is reached, 0 to 1. `was` = the same number four weeks earlier. */
export interface Check { id: CheckId; name: string; now: string; goal: string; part: number; state: 'good' | 'close' | 'missing'; why: string; fix: string; was?: string }
const ORDER: CheckId[] = ['bare', 'over', 'band', 'runs', 'plan', 'start', 'long', 'gap', 'drift', 'test']
const RANK = { missing: 0, close: 1, good: 2 }
const mmss = (v: number) => { const r = Math.round(v / 5) * 5; return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}` }
const pct = (v: number) => `${Math.round(v * 100)}%`

export interface View { runs: Activity[]; ceil: number; rest: number; s: Settings; plan: Plan; today: string }
/** Runs on a day the plan calls a MAF test, or that you named so in Garmin. Newest first. */
export function testsOf(runs: Activity[], plan: Plan, ceil: number): { a: Activity; pace: number | null; over: number | null }[] {
  return runs.filter(a => /maf[\s-]*test/i.test(a.name) || (plan.byDate.get(dateOf(a))?.kind === 'test' && a.km >= 3)).sort((a, b) => b.start.localeCompare(a.start))
    .map(a => { const s = split(a, ceil); return { a, pace: bandPace([a], ceil, 300), over: s && s.above / s.total } })
}
export const nextTest = (plan: Plan, today: string) => [...plan.byDate.values()].filter(x => x.kind === 'test' && !x.paused && x.d >= today).sort((a, b) => a.d.localeCompare(b.d))[0]?.d ?? null

/** The past four weeks against what MAF training needs, with the four weeks before beside it. */
export function checks(v: View): Check[] {
  const to = addDays(v.today, -28), old = between(v.runs, addDays(to, -28), to).length ? new Map(checksOf({ ...v, today: to }).map(c => [c.id, c.now])) : null
  return checksOf(v).map(c => (c.id !== 'test' && old?.has(c.id) ? { ...c, was: old.get(c.id) } : c))
}
/** The most important gap first. Checks without data are left out. */
export function checksOf(v: View): Check[] {
  const { runs, ceil, today, s, plan } = v, xs = between(runs, addDays(today, -28), today), t = sumsOf(xs, ceil), real = xs.filter(a => isRun(a, ceil)), aim = bandAim(s), out: Check[] = [], lo = ceil - BAND, deep = ceil - AERO
  const add = (id: CheckId, name: string, now: string, goal: string, part: number, why: string, fix: string, state: Check['state'] = part >= 1 ? 'good' : part >= 0.75 ? 'close' : 'missing') => out.push({ id, name, now, goal, part: Math.min(1, Math.max(0, part)), state, why, fix })
  const p = estPace(between(runs, addDays(today, -84), today), ceil, v.rest), at = p ? `near ${mmss(p)} /km` : 'slowly'

  if (t.share != null) add('over', 'Time over the ceiling', pct(t.share), 'at most 10%', t.share <= OVER_LIMIT ? 1 : OVER_LIMIT / t.share, `Minutes over ${ceil} bpm train speed, not your aerobic base.`, `Run ${at} and walk for a minute each time the watch passes ${ceil}.`)
  add('band', `Minutes at ${deep}–${ceil} bpm`, `${Math.round(t.aero / 4)} a week`, `${aim} a week`, t.aero / 4 / aim, `This builds your base. ${lo}–${ceil} is the strongest part, lower is fine too.`, `${Math.max(5, Math.round((aim - t.aero / 4) / 5) * 5)} more minutes a week. Slowing down the runs that went over is the quickest way there.`)
  add('runs', 'Runs a week', (t.runs / 4).toFixed(1).replace('.0', ''), `${RUNS_WEEK}`, t.runs / 4 / RUNS_WEEK, 'The base grows from running often, not from single hard days. Walks are not counted.', 'Add a short easy run of 25 to 30 minutes before you make other runs longer.')
  const due = [...plan.byDate.values()].filter(x => x.d >= s.started && x.d > addDays(today, -28) && x.d < today && x.km > 0 && !x.paused)
  if (due.length >= 3) { const done = due.filter(x => ['done', 'partial'].includes(statusOf(x, runs, today))).length; add('plan', 'Planned runs done', `${done} of ${due.length}`, 'at least 85%', done / due.length / 0.85, `${due.length - done} planned ${due.length - done === 1 ? 'run was' : 'runs were'} missed.`, 'Move a run to another day in Plan when you cannot make it. Do not add missed kilometres to the next run.') }
  const starts = real.map(a => passedAt(a, ceil)).filter(x => x != null), calm = starts.filter(x => !x || x > EASY_START).length
  if (starts.length >= 3) add('start', 'Easy starts', `${calm} of ${starts.length} runs`, `under ${ceil} for ${EASY_START} min`, calm / starts.length / 0.8, 'A heart rate that jumps early stays high for the whole run.', `Walk or jog very slowly for the first ${EASY_START} minutes and let your heart rate climb by itself.`)
  const longs = [1, 2, 3, 4].filter(w => between(real, addDays(today, -7 * w), addDays(today, -7 * (w - 1))).some(a => a.sec >= LONG_MIN * 60)).length
  add('long', `A run of ${LONG_MIN} minutes`, `${longs} of 4 weeks`, 'every week', longs / 4, 'Longer time on your feet builds endurance that short runs do not.', `Make one run a week longer, 5 minutes at a time, until it reaches ${LONG_MIN} minutes. Slower is fine.`)
  // Full days without a run, counted from the last run before the four weeks.
  const start = addDays(today, -28), days = [...new Set(runs.filter(a => isRun(a, ceil) && dateOf(a) <= today).map(dateOf))].sort(), marks = [days.findLast(d => d <= start) ?? start, ...days.filter(d => d > start), today], gap = Math.max(0, ...marks.slice(1).map((d, i) => diffDays(marks[i], d) - 1))
  add('gap', 'Longest break', `${gap} ${gap === 1 ? 'day' : 'days'}`, 'at most 4 days', gap <= 4 ? 1 : 4 / gap, 'After about a week without running the base starts to fade.', 'Even 20 easy minutes keep the habit. Put the next run on a fixed day.')
  const drift = driftOf(real, ceil), n = real.filter(a => a.flow?.drift != null).length
  if (drift != null && n >= 2) add('drift', 'Heart-rate drift', `${drift.toFixed(1)}%`, `at most ${DRIFT_OK}%`, drift <= DRIFT_OK ? 1 : DRIFT_OK / drift, 'How many more heartbeats each metre costs in the second half. Low drift means you can hold the pace.', 'Start slower and drink before the run. Drift falls as the weeks in your band add up.')
  const last = testsOf(runs.filter(r => dateOf(r) <= today), plan, ceil)[0], ago = last ? diffDays(dateOf(last.a), today) : null, next = nextTest(plan, today)
  add('test', 'Monthly MAF test', ago == null ? 'none yet' : `${ago} days ago`, 'every 5 weeks', ago == null ? 0 : ago <= 35 ? 1 : 35 / ago, 'Same route at the same heart rate: the clearest proof of progress.', next ? `Your plan has the next one on ${Number(next.slice(8))} ${MONTHS_LONG[monthOf(next)]}.` : `Run 5 km on a flat route at ${lo}–${ceil} bpm and call it “MAF test” in Garmin.`)
  if (t.bare) add('bare', 'Heart rate recorded', `${t.runs - t.bare} of ${t.runs} runs`, 'every run', (t.runs - t.bare) / t.runs, 'Runs without a heart rate cannot be checked.', 'Wear the watch snugly above the wrist bone, or use a chest strap.', t.bare / t.runs > 0.25 ? 'missing' : 'close')
  return out.sort((a, b) => RANK[a.state] - RANK[b.state] || ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
}

/* ---- the answer ---- */

export interface Verdict { tone: 'good' | 'info' | 'watch' | 'none'; title: string; text: string; trend: Trend; fix: Check | null; ok: number; of: number }
export function verdictOf(v: View, cs = checksOf(v)): Verdict {
  const t = trendOf(v.runs, v.ceil, v.rest, v.today), ok = cs.filter(c => c.state === 'good').length, fix = cs.find(c => c.state !== 'good') ?? null, by = t.pct == null ? '' : `${Math.abs(t.pct).toFixed(1)}%`, base = { trend: t, fix, ok, of: cs.length }
  const how = t.by === 'estimate' ? ' This is an estimate from all your running, because too little of it was inside the band.' : ''
  if (!between(v.runs, addDays(v.today, -28), v.today).length) return { ...base, tone: 'none', title: 'No runs in the past four weeks', text: 'Start with three easy runs this week. Your history is still here to compare with.' }
  if (t.state === 'unknown') return { ...base, tone: 'none', title: 'Too little to compare yet', text: `Run 30 minutes or more at ${v.ceil - BAND}–${v.ceil} bpm this month. Then your pace can be compared with the weeks before.` }
  if (t.state === 'faster') return { ...base, tone: 'good', title: 'You are making progress', text: `Your pace at the same heart rate is ${by} faster than in the eight weeks before.${how}` }
  if (t.state === 'slower') return { ...base, tone: 'watch', title: 'You are losing ground', text: `Your pace at the same heart rate is ${by} slower than in the eight weeks before.${how} Heat, short sleep and breaks can do this too.` }
  const same = `Your pace at the same heart rate is about the same as in the eight weeks before.${how}`
  if (ok < cs.length / 2) return { ...base, tone: 'watch', title: 'Pace is holding, the training is missing', text: same }
  return { ...base, tone: 'info', title: 'Holding steady', text: `${same} A base often needs months to show.` }
}

/* ---- now against your best ---- */

export interface Block extends Sums { from: string; to: string; pace: number | null; good: number }
/** Four weeks up to `to`. */
export function blockOf(v: Pick<View, 'runs' | 'ceil' | 'rest'>, to: string): Block {
  const from = addDays(to, -28), xs = between(v.runs, from, to)
  return { ...sumsOf(xs, v.ceil), from: addDays(from, 1), to, pace: estPace(xs, v.ceil, v.rest, 3600), good: xs.filter(a => gradeOf(a, v.ceil) === 'maf').length }
}
/** The four weeks of the past three years with the most minutes in the band, an hour at least. */
export function bestBlock(v: Pick<View, 'runs' | 'ceil' | 'rest' | 'today'>): Block | null {
  let best: { to: string; min: number } | null = null
  for (let i = 0; i < 156; i++) {
    const to = addDays(v.today, -7 * i), min = sumsOf(between(v.runs, addDays(to, -28), to), v.ceil).band
    if (min >= 60 && (!best || min > best.min)) best = { to, min }
  }
  return best && blockOf(v, best.to)
}

/* ---- curves ---- */

export const STEP = 5
/** Pace at each heart rate, in steps of 5 bpm around the ceiling. A step needs `least` seconds of running after the warm-up. */
export function paceCurve(runs: Activity[], ceil: number, least = 240): { bpm: number; pace: number | null }[] {
  const real = noWalks(runs, ceil)
  return Array.from({ length: 9 }, (_, i) => ceil - 20 + i * STEP).map(to => {
    let sec = 0, m = 0
    for (const a of real) a.hist?.w.forEach((w, i) => { const b = a.hist!.f + i; if (b > to - STEP && b <= to) { sec += w; m += a.hist!.m[i] } })
    return { bpm: to, pace: sec >= least && m > 0 ? sec / (m / 1000) : null }
  })
}
/** Usual heart rate in each of the first 15 minutes. Needs three runs. */
export function startCurve(runs: Activity[], ceil: number): (number | null)[] {
  const xs = runs.filter(a => a.flow && isRun(a, ceil))
  return Array.from({ length: UP }, (_, i) => { const v = xs.map(a => a.flow!.up[i]).filter(Boolean); return v.length >= 3 ? median(v) : null })
}
export interface Part { key: string; from: number; to: number; min: number; over: boolean }
/** Minutes below, inside and at growing distances over the band. */
export function depths(runs: Activity[], ceil: number): Part[] {
  const out: Part[] = [[0, ceil - BAND - 1], [ceil - BAND, ceil], [ceil + 1, ceil + 5], [ceil + 6, ceil + 15], [ceil + 16, 250]].map(([from, to]) => ({ key: String(from), from, to, min: 0, over: from > ceil }))
  for (const a of runs) a.hist?.s.forEach((sec, i) => { const b = a.hist!.f + i, p = out.find(q => b >= q.from && b <= q.to); if (p) p.min += sec / 60 })
  return out
}
