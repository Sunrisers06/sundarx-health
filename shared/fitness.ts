import type { Activity, Day, Override, WorkId } from './types.ts'
import { addDays, range, weekday, weekStart } from './dates.ts'
import { dateOf, OVER_LIMIT } from './maf.ts'
import { kmOn, type Week } from './plan.ts'
import { loadDays, type Limits } from './stats.ts'
import * as V from './mafview.ts'

/* Two things for the MAF progress page: every fitness number the watch can support, each against the weeks before,
   and the next four weeks worked out from what you really did. Pure functions; `today` is always given. */

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)
const middle = (xs: (number | null | undefined)[]) => { const s = xs.filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b), i = s.length >> 1; return !s.length ? null : s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2 }

/* ---- the numbers ---- */

export type Group = 'engine' | 'training' | 'body' | 'extra'
/** How well research supports a number: `good`, `some`, a `rule` of thumb, or only `info`. */
export type Proof = 'good' | 'some' | 'rule' | 'info'
export type Unit = 'pace' | 'ml' | 'pct' | 'min' | 'bpm' | 'ms' | 'hours' | 'score' | 'spm' | 'm' | 'c' | 'kg' | 'load'
export type MetricId = 'pace' | 'vo2' | 'drift' | 'time' | 'aero' | 'over' | 'load' | 'rhr' | 'hrv' | 'sleep' | 'stress' | 'battery' | 'cad' | 'stride' | 'temp' | 'kg'
export interface Metric {
  id: MetricId; group: Group; name: string; unit: Unit; proof: Proof; why: string; act: string
  up: boolean | null // is more better? null = neither
  now: number | null; before: number | null; year: number | null
  state: 'better' | 'same' | 'worse' | 'unknown' | 'info'
  n: number // runs or days behind `now`
  est?: boolean
}
interface Def { id: MetricId; group: Group; name: string; unit: Unit; up: boolean | null; step: number; rel?: boolean; proof: Proof; why: string; act: string }
/** `step` = the smallest change that counts, in the unit itself, or as a share when `rel`. */
const DEFS: Def[] = [
  { id: 'pace', group: 'engine', name: 'Pace at MAF heart rate', unit: 'pace', up: false, step: 0, proof: 'some', why: 'The main number of MAF training. In a 28-week study of 45 recreational runners, speed at a given heart rate followed the changes in top treadmill speed.', act: 'More easy minutes under the ceiling, week after week.' },
  { id: 'vo2', group: 'engine', name: 'VO₂ max from your watch', unit: 'ml', up: true, step: 1.5, proof: 'some', why: 'How much oxygen your body can use. The watch estimates it from pace and heart rate, so its direction over months says more than the number.', act: 'It follows your running time. No special session is needed now.' },
  { id: 'drift', group: 'engine', name: 'Heart-rate drift', unit: 'pct', up: false, step: 1.5, proof: 'rule', why: 'More heartbeats per metre in the second half of a run. Under 5% is a coaches’ rule. A study of cyclists supports the idea, not the exact limit.', act: 'Start slower and make the long run longer, step by step.' },
  { id: 'aero', group: 'training', name: 'Aerobic minutes a week', unit: 'min', up: true, step: 0.1, rel: true, proof: 'some', why: 'Running time from 23 beats under your ceiling up to the ceiling. This is where the base grows.', act: 'Slow down the runs that go over the ceiling. The minutes are already there.' },
  { id: 'over', group: 'training', name: 'Time over the ceiling', unit: 'pct', up: false, step: 5, proof: 'some', why: 'Mostly easy running is well supported. The exact ceiling from the 180 formula has not been proven in studies.', act: 'Walk for a minute each time the watch passes your ceiling.' },
  { id: 'time', group: 'training', name: 'Running time a week', unit: 'min', up: true, step: 0.1, rel: true, proof: 'good', why: 'How long and how often you run. After four weeks without training, most new fitness is gone.', act: 'Four runs a week, also when they are short.' },
  { id: 'load', group: 'training', name: 'Training fitness', unit: 'load', up: true, step: 0.1, rel: true, proof: 'rule', why: 'All your training of the past six weeks, weighted by heart rate. Hard running raises it too, so it does not say whether the training was MAF.', act: 'It rises by itself when you run every week.' },
  { id: 'rhr', group: 'body', name: 'Resting heart rate', unit: 'bpm', up: false, step: 2, proof: 'good', why: 'Endurance training lowers it, shown across 191 studies. A rise over weeks points to short sleep, illness or a break.', act: 'Sleep and regular easy runs bring it down.' },
  { id: 'hrv', group: 'body', name: 'HRV at night', unit: 'ms', up: true, step: 0.05, rel: true, proof: 'some', why: 'How well your body recovers. Runners whose training followed HRV and how they felt had fewer weak results.', act: 'Keep the next days easy and go to bed earlier.' },
  { id: 'sleep', group: 'body', name: 'Sleep', unit: 'hours', up: true, step: 0.33, proof: 'good', why: 'Adults need seven hours or more. Counted only on nights with a time, from your watch or added by you.', act: 'Go to bed 30 minutes earlier, and wear the watch at night.' },
  { id: 'stress', group: 'body', name: 'Stress in the day', unit: 'score', up: false, step: 3, proof: 'rule', why: 'Garmin’s own score from your heart rhythm. It rises with work, illness, alcohol and heat.', act: 'On high days, run easy or rest.' },
  { id: 'battery', group: 'body', name: 'Body Battery, highest', unit: 'score', up: true, step: 5, proof: 'rule', why: 'Garmin’s own score for how full you are in the morning.', act: 'It fills with sleep. A low morning is a day for a short run.' },
  { id: 'cad', group: 'extra', name: 'Cadence', unit: 'spm', up: null, step: 0, proof: 'info', why: 'Steps a minute. It rises with pace, so there is no single right number.', act: '' },
  { id: 'stride', group: 'extra', name: 'Stride length', unit: 'm', up: null, step: 0, proof: 'info', why: 'Longer at a faster pace. Compare it only between runs at a similar pace.', act: '' },
  { id: 'temp', group: 'extra', name: 'Temperature on the wrist', unit: 'c', up: null, step: 0, proof: 'info', why: 'The watch is warmed by your arm, so the air is cooler. Heat raises your heart rate, and the same effort gets slower.', act: '' },
  { id: 'kg', group: 'extra', name: 'Weight', unit: 'kg', up: null, step: 0, proof: 'info', why: 'Only for information. A sudden drop can also be lost water.', act: '' },
]
export interface Body { runs: Activity[]; days: Day[]; acts: Activity[]; limits: Limits; weights?: { d: string; kg: number }[] }
const DAY: Partial<Record<MetricId, (d: Day) => number | undefined>> = { rhr: d => d.rhr, hrv: d => d.hrv, sleep: d => (d.sleep ? d.sleep / 3600 : undefined), stress: d => d.stress, battery: d => d.bbMax }
const RUN: Partial<Record<MetricId, (a: Activity) => number | undefined>> = { vo2: a => a.vo2, cad: a => a.cad, stride: a => a.form?.stride, temp: a => a.form?.temp }

/** One number from the runs and days of a period of `weeks` weeks. */
function valueOf(id: MetricId, xs: Activity[], days: Day[], weeks: number, v: V.View): { v: number | null; n: number } {
  const real = xs.filter(a => V.isRun(a, v.ceil)), day = DAY[id], run = RUN[id]
  if (day) { const ys = days.map(day).filter(x => !!x); return { v: ys.length >= 5 ? middle(ys) : null, n: ys.length } }
  if (run) { const ys = real.map(run).filter(x => !!x); return { v: ys.length >= 2 ? middle(ys) : null, n: ys.length } }
  if (id === 'pace') return { v: V.estPace(xs, v.ceil, v.rest), n: real.length }
  if (id === 'drift') { const ys = real.filter(a => a.flow?.drift != null); return { v: ys.length >= 2 ? V.driftOf(ys, v.ceil) : null, n: ys.length } }
  const s = V.sumsOf(xs, v.ceil)
  return { n: s.runs, v: id === 'over' ? (s.share == null ? null : s.share * 100) : id === 'aero' ? s.aero / weeks : id === 'time' ? s.sec / 60 / weeks : null }
}

/** The past four weeks against the eight before and the same four weeks a year ago. */
export function metricsOf(v: V.View, b: Body): Metric[] {
  const { today } = v, first = b.runs.length ? b.runs.reduce((a, r) => (r.start < a ? r.start : a), today).slice(0, 10) : today
  const span = (id: MetricId, from: number, to: number) => { const p = addDays(today, -from), q = addDays(today, -to); return p < addDays(first, -28) && !DAY[id] ? { v: null, n: 0 } : valueOf(id, V.between(b.runs, p, q), b.days.filter(d => d.d > p && d.d <= q), (from - to) / 7, v) }
  const load = new Map(loadDays(b.acts, b.limits, today).map(d => [d.d, d.fitness])), kg = weightsOf(b), trend = V.trendOf(b.runs, v.ceil, v.rest, today)
  return DEFS.flatMap(({ step, rel, ...d }): Metric[] => {
    let now, before, year, n = 0, est
    if (d.id === 'load') { now = load.get(today) ?? null; before = load.get(addDays(today, -28)) ?? null; year = load.get(addDays(today, -365)) ?? null }
    else if (d.id === 'kg') { const at = (p: number, q: number) => middle(kg.filter(w => w.d > addDays(today, -p) && w.d <= addDays(today, -q)).map(w => w.kg)); now = at(28, 0); before = at(84, 28); year = at(393, 365) }
    else { const a = span(d.id, 28, 0); now = a.v; n = a.n; before = span(d.id, 84, 28).v; year = span(d.id, 393, 365).v }
    if (d.id === 'pace') { now = trend.now; before = trend.before; est = trend.by === 'estimate' } // the same numbers as on the overview
    if (now == null && before == null) return []
    const big = now != null && before != null && Math.abs(now - before) >= (rel ? step * Math.max(before, 1e-9) : step), state = d.up == null ? 'info' : now == null || before == null ? 'unknown' : !big ? 'same' : now > before === d.up ? 'better' : 'worse'
    return [{ ...d, now, before, year, n, est, state: d.id === 'pace' ? ({ faster: 'better', slower: 'worse', same: 'same', unknown: 'unknown' } as const)[trend.state] : state }]
  })
}
const weightsOf = (b: Body) => [...new Map([...b.days.filter(d => d.kg).map(d => ({ d: d.d, kg: d.kg! })), ...(b.weights ?? [])].map(w => [w.d, w])).values()]

/** One value a calendar month, oldest first, null where there is too little. */
export function historyOf(id: MetricId, v: V.View, b: Body): { m: string; v: number | null }[] {
  const starts = [...b.runs.map(r => dateOf(r)), ...b.days.map(d => d.d)].sort(); if (!starts.length) return []
  const runs = Map.groupBy(b.runs, r => r.start.slice(0, 7)), days = Map.groupBy(b.days, d => d.d.slice(0, 7)), load = id === 'load' ? new Map(loadDays(b.acts, b.limits, v.today).map(d => [d.d.slice(0, 7), d.fitness])) : null, kg = id === 'kg' ? Map.groupBy(weightsOf(b), w => w.d.slice(0, 7)) : null, out: { m: string; v: number | null }[] = []
  for (let y = Number(starts[0].slice(0, 4)), m = Number(starts[0].slice(5, 7)); ;) {
    const k = `${y}-${String(m).padStart(2, '0')}`, open = k === v.today.slice(0, 7), len = open ? Number(v.today.slice(8)) : new Date(Date.UTC(y, m, 0)).getUTCDate()
    out.push({ m: k, v: load ? load.get(k) ?? null : kg ? middle((kg.get(k) ?? []).map(w => w.kg)) : open && len < 14 && ['time', 'aero'].includes(id) ? null : valueOf(id, runs.get(k) ?? [], days.get(k) ?? [], len / 7, v).v })
    if (open || out.length > 400) break
    if (++m === 13) { m = 1; y++ }
  }
  const from = out.findIndex(x => x.v), last = out.findLastIndex(x => x.v != null)
  return from < 0 ? [] : out.slice(from, last + 1)
}

/** One word for a group: the balance of its numbers. */
export function groupOf(ms: Metric[], g: Group) {
  const xs = ms.filter(m => m.group === g && m.state !== 'info' && m.state !== 'unknown'), better = xs.filter(m => m.state === 'better').length, worse = xs.filter(m => m.state === 'worse').length
  // The MAF pace leads the engine: the watch's own estimate cannot overrule it.
  const lead = g === 'engine' ? xs.find(m => m.id === 'pace') : undefined
  return { n: xs.length, better, worse, state: !xs.length ? 'unknown' as const : lead ? lead.state as 'better' | 'same' | 'worse' : worse > better ? 'worse' as const : better > worse ? 'better' as const : 'same' as const }
}
/** At least two signs that the body is behind: lower HRV, higher resting heart rate, under six hours of sleep. */
export const strained = (ms: Metric[]) => [ms.some(m => m.id === 'hrv' && m.state === 'worse'), ms.some(m => m.id === 'rhr' && m.state === 'worse'), ms.some(m => m.id === 'sleep' && m.now != null && m.now < 6)].filter(Boolean).length >= 2

/* ---- the next four weeks ---- */

/** `SHORT` km: a shorter run is mostly warm-up. `RESTART`: start at 60% of your fullest four weeks of the past three months. */
export const LONG_JUMP = 1.1, GROW = 1.1, RESTART = 0.6, SHORT = 3
export interface BlockDay { d: string; kind: Override['kind']; km: number; work?: WorkId; keep: boolean }
export interface BlockWeek { start: string; light: boolean; days: BlockDay[]; km: number; runs: number; was: { km: number; runs: number } }
export interface NextBlock { from: string; to: string; weeks: BlockWeek[]; level: { past: number; top: number; runs: number; long: number }; perWeek: number; tired: boolean; fast: boolean; less: number }
const floor = (x: number) => Math.floor(x * 2 + 1e-6) / 2, half = (x: number) => Math.round(x * 2) / 2

/** Faster running waits until a MAF test beats the one before it. */
export const mayGoFast = (v: V.View) => { const t = V.testsOf(v.runs.filter(r => dateOf(r) <= v.today), v.plan, v.ceil).filter(x => x.pace != null); return t.length >= 2 && t[0].pace! < t[1].pace! * 0.99 }

/** The days that lie furthest apart, the long run among them. Weeks repeat, so Sunday and Monday are neighbours. */
export function spread(open: string[], fixed: string[], n: number, long?: string): string[] {
  let best: string[] = [], score = Infinity
  for (let bits = 0; bits < 1 << open.length; bits++) {
    const pick = open.filter((_, i) => bits & (1 << i)); if (pick.length !== Math.min(n, open.length) || (long && !pick.includes(long))) continue
    const w = [...pick, ...fixed].map(d => (weekday(d) + 6) % 7).sort((a, b) => a - b), s = w.reduce((t, x, i) => t + 1 / ((i + 1 < w.length ? w[i + 1] - x : w[0] + 7 - x) || 7) ** 2, 0)
    if (s < score - 1e-9) { score = s; best = pick }
  }
  return best
}

/** Four weeks from next Monday: starts near what you did lately, grows to the yearly plan, and never goes above it. */
export function nextBlock(v: V.View, tired: boolean, set: Record<string, Override> = {}, big = false, own = false): NextBlock | null {
  const { plan, today, s, ceil } = v, from = weekday(today) === 1 ? today : addDays(weekStart(today), 7), weeks = Array.from({ length: 4 }, (_, i) => plan.weeks.find(w => w.start === addDays(from, 7 * i))).filter((w): w is Week => !!w)
  if (weeks.length < 4 || weeks.some(w => w.near)) return null
  const runs = V.noWalks(v.runs.filter(r => dateOf(r) <= today), ceil), four = (back: number) => V.sumsOf(V.between(runs, addDays(today, -28 - back), addDays(today, -back)), ceil)
  const past = four(0), top = Math.max(...[0, 7, 14, 21, 28, 35, 42, 49, 56].map(b => four(b).km / 4)), often = V.sumsOf(V.between(runs, addDays(today, -84), today), ceil).runs / 12
  const perWeek = often >= 4.5 ? 5 : often >= 2 ? 4 : 3, fast = mayGoFast(v), done = new Map<string, number>()
  for (let i = 0; i < 30; i++) { const d = addDays(today, -i); done.set(d, kmOn(runs, d)) }
  for (const d of today < from ? range(addDays(today, 1), addDays(from, -1)) : []) { const x = plan.byDate.get(d); done.set(d, x && !x.paused ? x.km : 0) }
  const longest = (d: string) => Math.max(0, ...range(addDays(d, -30), addDays(d, -1)).map(x => done.get(x) ?? 0)), long30 = longest(from)
  // With fixed distances the plan already starts from what you did lately, so its own weeks are the answer.
  if (own) {
    const ws = weeks.map((w): BlockWeek => { const km = sum(w.sessions, x => (x.paused ? 0 : x.km)), n = w.sessions.filter(x => x.km > 0 && !x.paused).length; return { start: w.start, light: w.light, days: w.sessions.map(x => ({ d: x.d, kind: x.kind, km: x.paused ? 0 : x.km, keep: true })), km, runs: n, was: { km, runs: n } } })
    return { from, to: addDays(from, 27), weeks: ws, level: { past: past.km / 4, top, runs: past.runs / 4, long: long30 }, perWeek: 7 - s.offDays.length, tired, fast, less: 0 }
  }
  let level = Math.max(8, (past.km / 4) * GROW, top * RESTART), peak = 0
  const out = weeks.map((w, i): BlockWeek => {
    const planned = sum(w.sessions, x => (x.paused ? 0 : x.km)), wish = big ? w.sessions.find(x => x.kind === 'long' && !x.paused)?.km ?? 0 : 0, goal = Math.min(planned, w.light && i ? peak * 0.75 : i === 0 && tired ? level * 0.85 : level)
    if (!w.light) { peak = Math.max(peak, Math.min(planned, level)); level *= GROW }
    // Tests, races, pauses and days you set yourself stay as they are.
    const stay = w.sessions.filter(x => x.paused || x.kind === 'test' || x.kind === 'race' || !!set[x.d]), held = stay.filter(x => x.km > 0 && !x.paused), open = w.sessions.filter(x => !stay.includes(x) && !s.offDays.includes(weekday(x.d))).map(x => x.d)
    const long = held.some(x => x.kind === 'long') ? undefined : open.find(d => weekday(d) === s.longDay), days = spread(open, held.map(x => x.d), Math.max(0, perWeek - held.length), perWeek > held.length ? long : undefined), km = new Map<string, number>()
    let left = Math.max(0, goal - sum(held, x => x.km)); const cap = (d: string) => Math.max(3, floor(Math.max(longest(d), ...[...km].filter(([x]) => x < d).map(([, y]) => y)) * LONG_JUMP))
    if (long && days.includes(long)) { const x = Math.max(3, Math.min(Math.max(half(goal * 0.38), wish), cap(long))); km.set(long, x); left -= x }
    const easy = days.filter(d => d !== long)
    easy.forEach((d, j) => { const x = Math.max(SHORT, Math.min(half(left / (easy.length - j)), cap(d), long ? km.get(long) ?? 99 : 99)); km.set(d, x); left -= x })
    const ds = w.sessions.map((x): BlockDay => {
      if (stay.includes(x)) return { d: x.d, kind: x.kind, km: x.paused ? 0 : x.km, keep: true }
      const y = km.get(x.d); if (!y) return { d: x.d, kind: 'off', km: 0, keep: false }
      return { d: x.d, kind: x.d === long ? 'long' : 'easy', km: y, keep: false }
    })
    for (const x of ds) done.set(x.d, x.km)
    return { start: w.start, light: w.light, days: ds, km: sum(ds, x => x.km), runs: ds.filter(x => x.km > 0).length, was: { km: planned, runs: w.sessions.filter(x => x.km > 0 && !x.paused).length } }
  })
  // Until a test has improved, easy days stay plain: very easy after a long or test day, no strides or hills.
  const all = out.flatMap(w => w.days), hard = (d: string) => ['long', 'test', 'race'].includes(all.find(x => x.d === d)?.kind ?? plan.byDate.get(d)?.kind ?? 'off')
  if (!fast) for (const x of all) if (!x.keep && x.kind === 'easy') x.work = hard(addDays(x.d, -1)) ? 'recovery' : 'easy'
  return { from, to: addDays(from, 27), weeks: out, level: { past: past.km / 4, top, runs: past.runs / 4, long: long30 }, perWeek, tired, fast, less: sum(out, w => w.was.km - w.km) }
}

/* ---- three scores for the home page ---- */

export interface Score { id: 'fit' | 'vo2' | 'sleep'; name: string; value: number | null; part: number; was: number | null; n: number; best?: number; parts?: { name: string; got: number; max: number }[] }
/** The past four weeks. VO₂ max is shown as it is, its circle against your own best month. Sleep is the mean of Garmin's sleep scores.
 *  Fitness, 0 to 100: 40 for VO₂ max against your best, 40 for the training that is in place, 20 for sleep. */
export function scoresOf(v: V.View, b: Body): Score[] {
  const best = Math.max(0, ...historyOf('vo2', v, b).map(x => x.v ?? 0)), aim = V.bandAim(v.s)
  const at = (to: string) => {
    const from = addDays(to, -28), xs = V.between(b.runs, from, to), vo = valueOf('vo2', xs, [], 4, v), nights = b.days.filter(d => d.d > from && d.d <= to && d.score).map(d => d.score!), s = V.sumsOf(xs, v.ceil)
    const sleep = nights.length >= 5 ? Math.round(sum(nights, x => x) / nights.length) : null, vp = vo.v != null && best ? Math.min(1, vo.v / best) : null
    const train = (Math.min(1, s.runs / 4 / V.RUNS_WEEK) + Math.min(1, s.aero / 4 / aim) + (s.share == null ? 0 : Math.min(1, OVER_LIMIT / Math.max(s.share, OVER_LIMIT)))) / 3
    // Without a VO₂ max or without sleep, the other parts count for the whole.
    const parts = [...(vp == null ? [] : [{ name: 'VO₂ max', got: vp * 40, max: 40 }]), { name: 'Training', got: train * 40, max: 40 }, ...(sleep == null ? [] : [{ name: 'Sleep', got: (sleep / 100) * 20, max: 20 }])]
    return { vo: vo.v, vp, vn: vo.n, sleep, sn: nights.length, parts, fit: b.runs.length && parts.length > 1 ? Math.round((sum(parts, p => p.got) / sum(parts, p => p.max)) * 100) : null }
  }
  const now = at(v.today), old = at(addDays(v.today, -28))
  return [
    { id: 'fit', name: 'Fitness', value: now.fit, part: (now.fit ?? 0) / 100, was: old.fit, n: 28, parts: now.parts },
    { id: 'vo2', name: 'VO₂ max', value: now.vo == null ? null : Math.round(now.vo), part: now.vp ?? 0, was: old.vo == null ? null : Math.round(old.vo), n: now.vn, best: Math.round(best) },
    { id: 'sleep', name: 'Sleep', value: now.sleep, part: (now.sleep ?? 0) / 100, was: old.sleep, n: now.sn },
  ]
}

/* ---- what to do ---- */

export interface Advice { id: string; title: string; fact: string; act: string; to?: 'settings' | 'plan' }
/** At most five, the most useful first: the ceiling, the biggest gaps in training, and what the body says. `adj` = the correction the 180 formula suggests. */
export function adviceOf(v: V.View, ms: Metric[], cs: V.Check[], adj: number, steady: number, own = false): Advice[] {
  const by = new Map(ms.map(m => [m.id, m])), out: Advice[] = [], check = (id: V.CheckId) => cs.find(c => c.id === id && c.state !== 'good'), sleep = by.get('sleep'), hm = (h: number) => `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, '0')} min`
  const over = check('over'); if (over) out.push({ id: 'over', title: 'Slow down first', fact: `${over.now} of your running time was over ${v.ceil} bpm. The goal is ${over.goal}.`, act: over.fix })
  if (sleep?.now != null && sleep.now < 7) out.push({ id: 'sleep', title: 'Sleep more', fact: `About ${hm(sleep.now)} a night on ${sleep.n} recorded nights. Adults need seven hours or more.`, act: 'Go to bed 30 minutes earlier this week. Wear the watch every night, so the number is reliable.' })
  const runs = check('runs'); if (runs) out.push({ id: 'runs', title: 'Run more often, not harder', fact: `${runs.now} runs a week lately. MAF training asks for ${V.RUNS_WEEK} or more.`, act: 'Fixed days make it easier. The plan below puts four weeks on fixed days.' })
  if (adj < v.s.adj) out.push({ id: 'ceil', title: `Think about ${v.ceil - v.s.adj + adj} as your ceiling`, fact: `The formula takes 5 off when training was not regular. In the past two years, ${steady} of 24 months had 16 runs or more.`, act: 'It is your choice. A lower ceiling is slower now and safer. You can change it in Settings at any time.', to: 'settings' })
  const start = check('start'); if (start) out.push({ id: 'start', title: 'Start every run slower', fact: `${start.now} had an easy start.`, act: start.fix })
  const test = check('test'); if (test) out.push({ id: 'test', title: 'Do the MAF test', fact: test.now === 'none yet' ? 'There is no test yet, so progress is still an estimate.' : `The last one was ${test.now}.`, act: test.fix })
  if (strained(ms)) out.splice(1, 0, { id: 'tired', title: 'Your body asks for an easier week', fact: [['hrv', 'HRV'], ['rhr', 'resting heart rate']].flatMap(([id, name]) => { const m = by.get(id as MetricId); return m?.state === 'worse' ? [`${name} ${Math.round(m.before!)} to ${Math.round(m.now!)} ${m.unit}`] : [] }).join(', ').replace(/^r/, 'R') || 'Short sleep.', act: own ? 'Run 3 km in place of 5 on days your legs feel heavy. If you feel ill or this lasts for weeks, see a doctor.' : 'The first week of the plan is lighter for this reason. If you feel ill or this lasts for weeks, see a doctor.' })
  return out.slice(0, 5)
}
