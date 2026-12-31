import { describe, expect, it } from 'vitest'
import * as V from '../shared/mafview.ts'
import { defaultState } from '../shared/defaults.ts'
import { addDays } from '../shared/dates.ts'
import { buildPlan } from '../shared/plan.ts'
import { sampleData } from '../shared/sample.ts'
import type { Activity, Stream } from '../shared/types.ts'

const CEIL = 143, REST = 50, today = '2026-12-31'
let id = 0
/** A run at the given beats: [bpm, minutes, pace in seconds per km]. */
const run = (d: string, parts: [number, number, number][], x: Partial<Activity> = {}): Activity => {
  const f = 80, s = Array(120).fill(0), w = Array(120).fill(0), m = Array(120).fill(0)
  for (const [b, min, p] of parts) { s[b - f] += min * 60; w[b - f] += min * 60; m[b - f] += (min * 60 * 1000) / p }
  const sec = parts.reduce((n, q) => n + q[1] * 60, 0)
  return { id: ++id, name: 'r', sport: 'run', typeKey: 'running', start: `${d} 07:00:00`, km: m.reduce((a, b) => a + b, 0) / 1000, sec, hist: { f, s, w, m }, ...x }
}
const walk = (d: string, bpm = 100) => { const a = run(d, [[bpm, 40, 700]]); a.hist!.w.fill(0); a.hist!.m.fill(0); return a }
const stream = (n: number, hr: (i: number) => number | null, v: (i: number) => number): Stream => ({ t: Array.from({ length: n }, (_, i) => i * 5), hr: Array.from({ length: n }, (_, i) => hr(i)), v: Array.from({ length: n }, (_, i) => v(i)), dist: [], alt: [] })
const view = (runs: Activity[], day = today): V.View => { const s = defaultState(); s.settings.age = 37; s.settings.adj = 0; s.settings.yearTarget = 1200; s.settings.started = '2026-12-30'; return { runs, ceil: CEIL, rest: REST, s: s.settings, plan: buildPlan(s.settings, s.plan, runs, day), today: day } }
const often = (n: number, back: number, step: number, f: (d: string) => Activity) => Array.from({ length: n }, (_, i) => f(addDays(today, -back - i * step)))

describe('inside one run', () => {
  it('keeps the first 15 minutes and measures drift after the warm-up', () => {
    const f = V.flowOf(stream(600, i => (i < 336 ? 130 : 143), () => 2.5))! // 50 min; the running half starts at 28 min
    expect(f.up).toEqual(Array(15).fill(130)); expect(f.drift).toBe(10)
  })
  it('gives no drift for short runs or walks, and null without heart rate', () => {
    expect(V.flowOf(stream(300, () => 130, () => 2.5))!.drift).toBeUndefined(); expect(V.flowOf(stream(900, () => 110, () => 1.4))!.drift).toBeUndefined()
    expect(V.flowOf(stream(300, () => null, () => 2.5))).toBe(null); for (const x of [null, undefined, {}]) expect(V.flowOf(x)).toBe(null)
  })
  it('finds the minute the ceiling was passed, not a single wrong minute', () => {
    const at = (up: number[]) => V.passedAt({ ...run(today, [[130, 30, 450]]), flow: { v: 1, up: [...up, ...Array(15 - up.length).fill(120)] } }, CEIL)
    expect(at([150, 110])).toBe(0); expect(at([110, 130, 145, 150])).toBe(3); expect(at([])).toBe(0); expect(V.passedAt(run(today, [[130, 30, 450]]), CEIL)).toBe(null)
  })
  it('judges a run', () => {
    const g = (a: Activity) => V.gradeOf(a, CEIL)
    expect(g(run(today, [[138, 28, 450], [150, 2, 400]]))).toBe('maf'); expect(g(run(today, [[125, 25, 480], [138, 5, 450]]))).toBe('easy'); expect(g(run(today, [[138, 20, 450], [150, 10, 400]]))).toBe('mixed')
    expect(g(run(today, [[155, 30, 400]]))).toBe('hard'); expect(g(walk(today))).toBe('walk'); expect(g({ ...run(today, [[130, 30, 450]]), hist: null })).toBe('none')
  })
})
describe('pace at the MAF heart rate', () => {
  it('is the real pace in the middle of the band, and slower than the pace of a harder run', () => {
    expect(V.estPace([run(today, [[138, 40, 450]])], CEIL, REST)).toBeCloseTo(450); const p = V.estPace([run(today, [[158, 40, 400]])], CEIL, REST)!; expect(p).toBeCloseTo(400 * (108 / 88) ** 0.6)
    expect(V.estPace([run(today, [[138, 20, 450]])], CEIL, REST)).toBe(null)
  })
  it('does not count walks', () => { const w = run(today, [[138, 40, 700]]); w.hist!.w = w.hist!.w.map(x => x / 10); expect(V.gradeOf(w, CEIL)).toBe('walk'); expect(V.bandPace([w], CEIL, 60)).toBe(null); expect(V.estPace([w], CEIL, REST, 60)).toBe(null); expect(V.sumsOf([w], CEIL)).toMatchObject({ runs: 0, band: 0, km: 0, share: null }) })
  it('compares measured pace when there is enough, else the estimate, else nothing', () => {
    const old = often(8, 30, 3, d => run(d, [[138, 30, 460]])), t = (now: Activity[]) => V.trendOf([...now, ...old], CEIL, REST, today)
    expect(t(often(4, 1, 4, d => run(d, [[138, 30, 450]])))).toMatchObject({ by: 'measured', state: 'faster' }); expect(t(often(4, 1, 4, d => run(d, [[138, 30, 475]])))).toMatchObject({ by: 'measured', state: 'slower' }); expect(t(often(4, 1, 4, d => run(d, [[138, 30, 460]]))).state).toBe('same')
    expect(t(often(4, 1, 4, d => run(d, [[158, 30, 380]])))).toMatchObject({ by: 'estimate', state: 'faster' }); expect(t([run(today, [[138, 10, 450]])])).toMatchObject({ state: 'unknown', pct: null }); expect(V.trendOf([], CEIL, REST, today)).toMatchObject({ by: null, now: null, state: 'unknown' })
  })
})
describe('in place and missing', () => {
  const by = (cs: V.Check[]) => Object.fromEntries(cs.map(c => [c.id, c]))
  it('finds nothing wrong with steady MAF running except the test', () => {
    const runs = [0, 2, 4, 6].flatMap(k => often(12, k, 7, d => run(d, [[128, 5, 480], [138, 45, 450]]))), cs = V.checks(view(runs)), c = by(cs)
    for (const k of ['over', 'band', 'runs', 'long', 'gap']) expect(c[k].state, k).toBe('good'); expect(c.test).toMatchObject({ state: 'missing', now: 'none yet' }); expect(cs[0].id).toBe('test'); expect(V.verdictOf(view(runs), cs)).toMatchObject({ title: 'Holding steady', tone: 'info' })
  })
  it('puts running over the ceiling first and shows what it was before', () => {
    const runs = [...often(4, 6, 5, d => run(d, [[155, 30, 400]])), ...often(14, 29, 2, d => run(d, [[138, 45, 450]]))], cs = V.checks(view(runs)), c = by(cs)
    expect(cs[0]).toMatchObject({ id: 'over', now: '100%', was: '0%', state: 'missing' }); expect(c.runs).toMatchObject({ now: '1', state: 'missing' }); expect(c.gap.now).toBe('7 days'); expect(V.verdictOf(view(runs), cs)).toMatchObject({ tone: 'watch', fix: { id: 'over' } })
  })
  it('says so when there were no runs, and works on an empty history', () => { expect(V.verdictOf(view([])).title).toBe('No runs in the past four weeks'); expect(V.monthRows([], CEIL, REST, today)).toEqual([]); expect(V.bestBlock(view([]))).toBe(null) })
  it('counts planned runs once three are due', () => {
    const v = view([], '2027-02-01'), c = by(V.checksOf(v)); expect(c.plan).toMatchObject({ state: 'missing', part: 0 }); expect(by(V.checksOf(view([]))).plan).toBeUndefined()
  })
  it('knows a test by its name or by the plan', () => { const a = run('2026-12-20', [[138, 40, 450]], { name: 'MAF Test' }); expect(V.testsOf([a, run('2026-12-21', [[138, 40, 450]])], view([]).plan, CEIL)).toEqual([{ a, pace: expect.closeTo(450), over: 0 }]) })
  it('leaves the running week open', () => { const w = V.weekRows([run('2026-12-22', [[138, 50, 450]])], CEIL, 45, today, 3); expect(w.map(x => [x.start, x.open, x.ok.band, x.ok.runs])).toEqual([['2026-12-14', false, false, false], ['2026-12-21', false, true, false], ['2026-12-28', true, false, false]]) })
})
describe('looking back', () => {
  it('finds the four weeks with the most minutes in the band', () => { const b = V.bestBlock(view([...often(12, 200, 2, d => run(d, [[138, 40, 450]])), ...often(4, 1, 4, d => run(d, [[138, 20, 440]]))]))!; expect(b.band).toBe(480); expect(b.to < addDays(today, -170)).toBe(true) })
  it('has a row for every month, also the empty ones', () => { const m = V.monthRows([run('2026-12-02', [[138, 20, 450]]), run('2026-10-02', [[138, 20, 460]])], CEIL, REST, today); expect(m.map(x => [x.m, x.runs, x.good])).toEqual([['2026-12', 1, 1], ['2026-11', 0, 0], ['2026-10', 1, 1]]) })
  it('splits every recorded minute once', () => { const a = run(today, [[120, 5, 500], [133, 5, 460], [143, 5, 440], [144, 5, 430], [149, 5, 420], [170, 5, 360]]); expect(V.depths([a], CEIL).map(p => p.min)).toEqual([5, 10, 5, 5, 5]); expect(V.paceCurve([a], CEIL).find(p => p.bpm === 143)!.pace).toBeCloseTo(440) })
  it('is quick on a long history', () => { const d = sampleData(today).activities, runs = [...d, ...d.map(a => ({ ...a, id: a.id + 1 }))], v = view(runs), t = performance.now(); V.checks(v); V.bestBlock(v); V.monthRows(runs, CEIL, REST, today); expect(performance.now() - t).toBeLessThan(1500) })
})
