import { describe, expect, it } from 'vitest'
import * as S from '../shared/stats.ts'
import type { Activity, Day } from '../shared/types.ts'

let id = 0
const run = (d: string, km: number, sec: number, x: Partial<Activity> = {}): Activity => ({ id: ++id, name: 'r', sport: 'run', typeKey: 'running', start: `${d} 07:15:00`, km, sec, ...x })
const L: S.Limits = { max: 190, rest: 50, maxFrom: 'runs', restFrom: 'watch' }

describe('limits', () => {
  const easy = Array.from({ length: 10 }, (_, i) => run('2026-12-01', 5, 2000, { maxHr: 160 + i }))
  it('ignores a single spike', () => expect(S.limits([...easy, run('2026-12-02', 5, 2000, { maxHr: 214 }), run('2026-12-03', 5, 2000, { maxHr: 189 }), run('2026-12-04', 5, 2000, { maxHr: 188 })], [], 37, '2026-12-30')).toMatchObject({ max: 189, maxFrom: 'runs', rest: 60, restFrom: 'default' }))
  it('uses age when runs are too easy or too few', () => { expect(S.limits(easy, [], 37, '2026-12-30')).toMatchObject({ max: 183, maxFrom: 'age' }); expect(S.limits([], [], 40, '2026-12-30').max).toBe(180) })
  it('takes the median resting heart rate', () => expect(S.limits([], [50, 52, 51, 60, 53].map((rhr, i): Day => ({ d: `2026-12-1${i}`, rhr })), 37, '2026-12-30')).toMatchObject({ rest: 52, restFrom: 'watch' }))
})
describe('load', () => {
  // 60 min at 120 bpm: reserve 0.5, 60 × 0.5 × 0.64 × e^0.96 = 50.14
  const a = run('2027-01-01', 8, 3600, { hr: 120 })
  it('is Banister TRIMP', () => expect(S.trimp(a, L)).toBeCloseTo(50.14, 1))
  it('uses the recording when there is one', () => expect(S.trimp({ ...a, hr: 150, hist: { f: 120, s: [3600], w: [0], m: [0] } }, L)).toBeCloseTo(50.14, 1))
  it('no heart rate, no load', () => { expect(S.trimp(run('2027-01-01', 8, 3600), L)).toBe(0); expect(S.loadDays([run('2027-01-01', 8, 3600)], L, '2027-01-03')).toEqual([]); expect(S.loadNow([])).toBeNull() })
  it('smooths over 42 and 7 days, form from the day before', () => {
    const d = S.loadDays([a], L, '2027-01-02'), t = S.trimp(a, L)
    expect(d).toHaveLength(2); expect(d[0]).toMatchObject({ d: '2027-01-01', form: 0 }); expect(d[0].fitness).toBeCloseTo((t * 2) / 43); expect(d[0].fatigue).toBeCloseTo(t / 4)
    expect(d[1].fatigue).toBeCloseTo((t / 4) * 0.75); expect(d[1].form).toBeCloseTo((t * 2) / 43 - t / 4)
  })
  it('monotony and strain', () => {
    const day = (load: number): S.LoadDay => ({ d: 'x', load, fitness: 10, fatigue: 5, form: 0 })
    // one day of 70 in seven: mean 10, sd √600 = 24.49
    const n = S.loadNow([70, 0, 0, 0, 0, 0, 0].map(day))!; expect(n.week).toBe(70); expect(n.monotony).toBeCloseTo(0.408, 3); expect(n.strain).toBeCloseTo(28.58, 1); expect(n.ratio).toBe(0.5)
    expect(S.loadNow(Array(7).fill(0).map(() => ({ ...day(0), fitness: 0, fatigue: 0 })))).toMatchObject({ monotony: null, strain: null, ratio: null })
  })
})
describe('VO2max and races', () => {
  it('matches Daniels: 5 km in 20:00 is 49.8', () => { expect(S.vdot(5, 1200)).toBeCloseTo(49.8, 1); expect(S.timeAt(5, S.vdot(5, 1200))).toBeCloseTo(1200, 3) })
  it('gives the race times Runalyze shows for 32.14', () => {
    const r = S.races(32.14, null), t = (n: string) => r.find(x => x.name === n)!.sec
    expect(Math.abs(t('Marathon') - 16461)).toBeLessThan(20); expect(Math.abs(t('10 km') - 3614)).toBeLessThan(5); expect(Math.abs(t('Half marathon') - 8006)).toBeLessThan(12)
  })
  it('slows down a runner without endurance, as Runalyze does at 15%', () => {
    const shape = { pct: 15.2 } as S.Shape, m = S.races(32.14, shape)
    expect(Math.abs(m[3].real - 22667)).toBeLessThan(90); expect(m[0].real).toBe(m[0].sec) // 5 km needs 7%
  })
  it('no estimate without VO2max', () => { expect(S.races(null, null)).toEqual([]); expect(S.marathonShape([], null, '2027-01-01')).toBeNull() })
  it('leaves out walks, short runs, missing heart rate and GPS errors', () => {
    const good = run('2027-01-02', 5, 2000, { hr: 150, vo2: 44 })
    const v = S.voRuns([run('2027-01-03', 3, 3000, { hr: 120 }), run('2027-01-03', 1.2, 500, { hr: 150 }), run('2027-01-03', 5, 2000), run('2027-01-03', 10, 1200, { hr: 150 }), run('2027-01-03', 5, 2000, { hr: 90 }), good], L)
    expect(v.map(x => x.id)).toEqual([good.id]); expect(v[0]).toMatchObject({ garmin: 44, sec: 2000 })
    // 150 m/min at 0.91 × 0.789 + 0.013 = 0.731 of top speed: 205.1 m/min costs 37.2
    expect(v[0].est).toBeCloseTo(37.2, 1)
  })
  it('trend is weighted by time and needs three runs', () => {
    const v = [['2027-01-01', 30, 1000], ['2027-01-02', 40, 1000], ['2027-01-03', 40, 2000]].map(([d, est, sec], i) => ({ id: i, d, est, sec }) as S.VoRun), t = S.voTrend(v, '2027-01-02', '2027-02-02')
    expect(t[0].v).toBeNull(); expect(t[1].v).toBeCloseTo(37.5); expect(t.find(x => x.d === '2027-01-30')!.v).toBeCloseTo(37.5); expect(t.find(x => x.d === '2027-01-31')!.v).toBeNull()
  })
  it('marathon shape', () => {
    // goals at 32.14: 51.3 km a week and a 25 km long run
    const s = S.marathonShape([run('2026-12-30', 25, 10000), run('2026-07-10', 283, 200000)], 32.14, '2026-12-30')!
    expect(s.weekGoal).toBeCloseTo(51.35, 1); expect(s.longGoal).toBeCloseTo(25, 1); expect(s.weekKm).toBeCloseTo(308 / 26); expect(s.week).toBeCloseTo(0.23, 2)
    expect(s.long).toBeCloseTo(0.2, 2); expect(s.pct).toBeCloseTo((2 / 3) * 23.05 + 20 / 3, 0); expect(s.needs.map(n => Math.round(n.pct))).toEqual([7, 17, 31, 43, 100])
  })
})
describe('totals', () => {
  const rs = [run('2026-01-01', 10, 3600, { hr: 140, elev: 20, place: 'A', kcal: 600, cad: 160 }), run('2026-01-01', 5, 1800, { place: 'A' }), run('2026-01-04', 5, 3600, { hr: 110, place: 'B' }), run('2025-12-31', 3, 1200)]
  it('years', () => { const [a, b] = S.yearRows(rs); expect(a).toMatchObject({ y: 2026, runs: 3, km: 20, sec: 9000, pace: 450, hr: 125, longest: 10, days: 2, elev: 20 }); expect(a.months[0]).toBe(20); expect(b.y).toBe(2025) })
  it('year curve', () => { expect(S.yearCurve(rs, 2026, '2026-01-05')).toEqual([15, 15, 15, 20, 20]); expect(S.yearCurve(rs, 2024)).toHaveLength(366); expect(S.yearCurve(rs, 2027, '2026-12-30')).toEqual([]) })
  it('weekday and hour: 1 Jan 2026 is a Thursday', () => { const w = S.weekHour(rs); expect(w[4][7]).toBe(2); expect(w[0][7]).toBe(1) })
  it('bins', () => { expect(S.distanceBins(rs)[0]).toEqual({ from: 3, to: 4, n: 1, km: 3 }); expect(S.distanceBins(rs).at(-1)).toMatchObject({ from: 10, n: 1 }); const p = S.paceBins(rs); expect(p[0]).toMatchObject({ from: 360, to: 375, n: 2 }); expect(p.reduce((n, b) => n + b.n, 0)).toBe(3); expect(S.paceBins([])).toEqual([]) })
  it('places', () => expect(S.places(rs)).toEqual([{ name: 'A', runs: 2, km: 15 }, { name: 'B', runs: 1, km: 5 }]))
  it('month table with empty months, newest first', () => {
    const t = S.table(rs, 'month', '2025-11-15', '2026-01-04', L); expect(t.map(r => r.key)).toEqual(['2026-01', '2025-12', '2025-11'])
    expect(t[0]).toMatchObject({ from: '2026-01-01', to: '2026-01-31', runs: 3, kcal: 600, cad: 160, form: {} }); expect(t[2]).toMatchObject({ runs: 0, km: 0, pace: null, hr: null, vo: null, maxHr: null, load: 0 })
  })
  it('weeks start on Monday and form is weighted by time', () => {
    const t = S.table([run('2026-12-28', 5, 1000, { form: { power: 200 } }), run('2027-01-03', 5, 3000, { form: { power: 300, temp: 10 } })], 'week', '2027-01-01', '2027-01-04', L)
    expect(t.map(r => r.key)).toEqual(['2027-01-04', '2026-12-28']); expect(t[1].form).toEqual({ power: 275, temp: 10 })
  })
  it('month points leave walks out of the averages', () => { const [m] = S.monthPoints(rs, '2026-01-01', '2026-01-31'); expect(m).toMatchObject({ m: '2026-01', runs: 3, km: 20, pace: 360, hr: 140, cad: 160 }); expect(m.stride).toBeCloseTo(1.0417, 3); expect(m.perBeat).toBeCloseTo(1.19, 2) })
})
describe('zones', () => {
  it('heart rate', () => { const z = S.zones([run('2027-01-01', 5, 1800, { hist: { f: 113, s: [10, 20], w: [], m: [] } }), run('2027-01-01', 5, 1800)], L); expect(z.runs).toBe(1); expect(z.zones.map(x => x.sec)).toEqual([10, 20, 0, 0, 0]); expect(z.zones[1]).toMatchObject({ from: 114, to: 132 }) })
  it('pace', () => expect(S.paceZones([run('2027-01-01', 5, 1800, { paces: [5, 6] }), run('2027-01-01', 5, 1800)])).toEqual({ sec: [5, 6, 0, 0, 0, 0, 0, 0], runs: 1 }))
})
describe('records', () => {
  it('Eddington adds up a day', () => { const e = S.eddington([run('2027-01-01', 2, 700), run('2027-01-01', 2, 700), run('2027-01-02', 3, 1000), run('2027-01-03', 3, 1000)]); expect(e).toEqual({ n: 3, next: 4, need: 3, counts: [3, 3, 3, 3, 1] }); expect(S.eddington([])).toMatchObject({ n: 0, need: 1 }) })
  it('segments: best five, no GPS errors', () => { const s = S.segments([1, 2, 3, 4, 5, 6].map(i => run('2027-01-01', 6, 2400, { bests: { 1000: 300 + i, 5000: i === 1 ? 600 : 1700 + i } }))); expect(s.map(x => x.m)).toEqual([1000, 5000]); expect(s[0].top.map(t => t.sec)).toEqual([301, 302, 303, 304, 305]); expect(s[1].top[0].sec).toBe(1702) })
  it('bests say whether it was a stretch or a whole run', () => {
    const r = S.records([run('2027-01-01', 6, 2160, { bests: { 5000: 1700 } }), run('2026-01-01', 11, 3300), run('2026-01-02', 30, 3000)])
    expect(r.bests.map(b => b.label)).toEqual(['Fastest whole run of 3 km or longer', 'Fastest whole run of 5 km or longer', 'Fastest whole run of 10 km or longer'])
    expect(S.records([run('2027-01-01', 6, 2160, { bests: { 5000: 1700 } })]).bests[1]).toMatchObject({ label: 'Fastest 5 km inside a run', km: 5, sec: 1700, pace: 340 }); expect(r.longest!.km).toBe(11)
  })
  it('streaks and top periods', () => {
    const r = S.records([run('2026-12-30', 5, 1800), run('2026-12-31', 5, 1800), run('2027-01-01', 5, 1800), run('2027-01-08', 9, 3600), run('2026-12-01', 1, 400)])
    expect(r.dayStreak).toEqual({ n: 3, from: '2026-12-30', to: '2027-01-01' }); expect(r.weekStreak).toEqual({ n: 2, from: '2026-12-28', to: '2027-01-10' }); expect(r.topWeek).toMatchObject({ key: '2026-12-28', km: 15, runs: 3 }); expect(r.topMonth!.key).toBe('2027-01'); expect(r.climb).toBeNull()
  })
  it('nothing recorded', () => expect(S.records([])).toMatchObject({ bests: [], longest: null, topWeek: null, dayStreak: null, weekStreak: null }))
})
