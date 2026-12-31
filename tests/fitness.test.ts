import { describe, expect, it } from 'vitest'
import * as F from '../shared/fitness.ts'
import * as V from '../shared/mafview.ts'
import { defaultState } from '../shared/defaults.ts'
import { addDays, weekday } from '../shared/dates.ts'
import { buildPlan } from '../shared/plan.ts'
import { limits } from '../shared/stats.ts'
import type { Activity, Day, PlanEdits } from '../shared/types.ts'

const today = '2026-12-31'
let id = 0
const run = (d: string, bpm: number, min: number, pace: number, x: Partial<Activity> = {}): Activity => {
  const f = 80, s = Array(120).fill(0), w = Array(120).fill(0), m = Array(120).fill(0), i = bpm - f
  s[i] = w[i] = min * 60; m[i] = (min * 60 * 1000) / pace
  return { id: ++id, name: 'r', sport: 'run', typeKey: 'running', start: `${d} 07:00:00`, km: m[i] / 1000, sec: min * 60, hr: bpm, hist: { f, s, w, m }, vo2: 45, ...x }
}
const often = (n: number, back: number, step: number, f: (d: string) => Activity) => Array.from({ length: n }, (_, i) => f(addDays(today, -back - i * step)))
const days = (n: number, f: (i: number) => Partial<Day>) => Array.from({ length: n }, (_, i): Day => ({ d: addDays(today, -i), ...f(i) }))
function set(runs: Activity[], ds: Day[] = [], edits: Partial<PlanEdits> = {}) {
  const st = defaultState(), s = st.settings; s.age = 37; s.adj = 0; s.yearTarget = 1200; s.started = '2026-12-30'; s.year = 2027; const plan = { ...st.plan, ...edits }
  const v: V.View = { runs, ceil: 143, rest: 50, s, plan: buildPlan(s, plan, runs, today), today }, b: F.Body = { runs, days: ds, acts: runs, limits: limits(runs, ds, 37, today) }
  return { v, b, by: new Map(F.metricsOf(v, b).map(m => [m.id, m])), edits: plan }
}
const mixed = () => [...often(4, 3, 7, d => run(d, 155, 30, 400, { vo2: 43 })), ...often(20, 29, 3, d => run(d, 138, 45, 450))]

describe('the numbers', () => {
  it('compare four weeks with the eight before, better or worse by meaning', () => {
    const { by } = set(mixed(), days(84, i => (i < 28 ? { rhr: 56, hrv: 90, sleep: 5 * 3600, stress: 30 } : { rhr: 50, hrv: 110, sleep: 7 * 3600, stress: 31 })))
    expect(by.get('rhr')).toMatchObject({ now: 56, before: 50, state: 'worse' }); expect(by.get('hrv')).toMatchObject({ now: 90, before: 110, state: 'worse' }); expect(by.get('sleep')).toMatchObject({ now: 5, before: 7, state: 'worse' }); expect(by.get('stress')!.state).toBe('same')
    expect(by.get('over')).toMatchObject({ now: 100, before: 0, state: 'worse' }); expect(by.get('aero')).toMatchObject({ now: 0, state: 'worse' }); expect(by.get('time')!.now).toBeCloseTo(30); expect(by.get('vo2')).toMatchObject({ now: 43, before: 45, state: 'worse' })
    expect(F.strained([...by.values()])).toBe(true); expect(F.groupOf([...by.values()], 'body').state).toBe('worse')
  })
  it('use the same MAF pace as the overview', () => { const { v, by } = set(mixed()), t = V.trendOf(v.runs, 143, 50, today); expect(by.get('pace')).toMatchObject({ now: t.now, before: t.before }) })
  it('say nothing from a few nights, and are quiet without any data', () => { const { by } = set(mixed(), days(3, () => ({ hrv: 90, rhr: 50 }))); expect(by.has('hrv')).toBe(false); const e = set([]); expect([...e.by.values()].filter(m => m.now)).toEqual([]); expect(F.scoresOf(e.v, e.b).map(s => s.value)).toEqual([null, null, null]); expect(F.historyOf('vo2', e.v, e.b)).toEqual([]) })
  it('count everything from 120 to 143 as aerobic, but not walks', () => { const s = V.sumsOf([run(today, 120, 30, 480), run(today, 143, 30, 450), run(today, 119, 30, 480), run(today, 144, 30, 440)], 143); expect(s.aero).toBe(60); expect(s.band).toBe(30) })
})
describe('the scores', () => {
  it('add up from their parts', () => {
    const { v, b } = set([...often(16, 0, 1, d => run(d, 138, 45, 450)), ...often(4, 60, 5, d => run(d, 138, 45, 450, { vo2: 50 }))], days(28, () => ({ score: 80 }))), [fit, vo, sleep] = F.scoresOf(v, b)
    expect(vo).toMatchObject({ value: 45, best: 50 }); expect(vo.part).toBeCloseTo(0.9); expect(sleep).toMatchObject({ value: 80, n: 28 }); expect(fit.parts!.map(p => p.got)).toEqual([expect.closeTo(36), expect.closeTo(40), expect.closeTo(16)]); expect(fit.value).toBe(92)
  })
  it('leave out sleep when it was hardly recorded', () => { const { v, b } = set(mixed(), days(28, i => (i < 4 ? { score: 80 } : {}))), [fit, , sleep] = F.scoresOf(v, b); expect(sleep.value).toBe(null); expect(fit.parts!.map(p => p.name)).toEqual(['VO₂ max', 'Training']); expect(fit.value).toBeGreaterThan(0) })
})
describe('the next four weeks', () => {
  it('start near what was run lately, stay under the plan and respect days off', () => {
    const { v } = set([...often(4, 3, 7, d => run(d, 138, 45, 450)), ...often(26, 30, 2, d => run(d, 138, 45, 450))]), n = F.nextBlock(v, false)!; expect(n.from).toBe('2027-01-04'); expect(n.perWeek).toBe(4); expect(n.fast).toBe(false)
    for (const w of n.weeks) { expect(w.runs).toBe(4); expect(w.km).toBeLessThanOrEqual(w.was.km + 1.5); for (const x of w.days) if (x.km) { expect(v.s.offDays).not.toContain(weekday(x.d)); expect(['easy', 'recovery', undefined]).toContain(x.work); expect(x.km).toBeGreaterThanOrEqual(3) } }
    expect(n.weeks[3].km).toBeLessThan(n.weeks[2].km); expect(F.nextBlock(v, true)!.weeks[0].km).toBeLessThan(n.weeks[0].km)
  })
  it('never make a run much longer than the longest of the 30 days before', () => {
    const { v } = set(often(8, 2, 3, d => run(d, 138, 25, 450))), n = F.nextBlock(v, false)!, done = new Map(v.runs.map(r => [r.start.slice(0, 10), r.km])); for (const x of v.plan.byDate.values()) if (x.d > today && x.d < n.from) done.set(x.d, x.km)
    for (const x of n.weeks.flatMap(w => w.days)) { const top = Math.max(0, ...[...done].filter(([d]) => d < x.d && d >= addDays(x.d, -30)).map(([, k]) => k)); if (!x.keep) expect(x.km).toBeLessThanOrEqual(Math.max(3, top * 1.1) + 1e-9); done.set(x.d, x.km) }
  })
  it('keep the days you set yourself, and fit into the plan as they are', () => {
    const mine = { '2027-01-06': { kind: 'easy' as const, km: 5 } }, { v, edits } = set(mixed(), [], { overrides: mine }), n = F.nextBlock(v, false, mine)!; expect(n.weeks[0].days.find(x => x.d === '2027-01-06')).toMatchObject({ km: 5, keep: true })
    const all = n.weeks.flatMap(w => w.days), p = buildPlan(v.s, { ...edits, overrides: { ...mine, ...Object.fromEntries(all.filter(x => !x.keep).map(x => [x.d, { kind: x.kind, km: x.km }])) } }, v.runs, today)
    for (const x of all) { expect(p.byDate.get(x.d)).toMatchObject({ km: x.km, kind: x.kind, overGuard: false }) }
  })
  it('do not touch a race', () => { const { v } = set(mixed(), [], { races: [{ d: '2027-01-24', name: 'City run', km: 10, added: today }] }); expect(F.nextBlock(v, false)).toBe(null) })
  it('restart from nothing, gently', () => { const n = F.nextBlock(set([]).v, false)!; expect(n.perWeek).toBe(3); expect(n.weeks[0].km).toBeLessThanOrEqual(9.5) })
  it('open faster running only when a test beats the one before', () => { const t = (d: string, p: number) => run(d, 138, 30, p, { name: 'MAF test' }); expect(F.mayGoFast(set([t('2026-11-07', 450), t('2026-12-05', 440)]).v)).toBe(true); expect(F.mayGoFast(set([t('2026-11-07', 440), t('2026-12-05', 450)]).v)).toBe(false); expect(F.mayGoFast(set([t('2026-12-05', 450)]).v)).toBe(false) })
  it('spread the runs over the week', () => { const w = Array.from({ length: 7 }, (_, i) => addDays('2027-01-04', i)); expect(F.spread(w.filter(d => weekday(d) !== 2), [], 4, w[6]).map(weekday)).toEqual([1, 3, 5, 0]); expect(F.spread(w, [], 0)).toEqual([]) })
})
describe('suggestions', () => {
  it('name the biggest gaps first, five at most', () => {
    const { v, by } = set(mixed(), days(84, i => (i < 28 ? { rhr: 56, hrv: 90, sleep: 5 * 3600 } : { rhr: 50, hrv: 110, sleep: 7 * 3600 }))), a = F.adviceOf(v, [...by.values()], V.checks(v), -5, 2)
    expect(a.map(x => x.id)).toEqual(['over', 'tired', 'sleep', 'runs', 'ceil']); expect(a[4].title).toContain('138'); expect(a[1].fact).toBe('HRV 110 to 90 ms, resting heart rate 50 to 56 bpm')
  })
})
