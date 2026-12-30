import { describe, expect, it } from 'vitest'
import { buildPlan, monthTargets, outlook, spreadFor, statusOf, GUARD } from '../shared/plan.ts'
import { ceilingOf, isUnder, mafPace, split, adjustmentEvidence } from '../shared/maf.ts'
import { defaultState } from '../shared/defaults.ts'
import { addDays, diffDays, weekday, weekStart } from '../shared/dates.ts'
import type { Activity } from '../shared/types.ts'

const run = (d: string, km: number, bpm = 138): Activity => {
  const sec = km * 480, n = 80
  const s = Array(n).fill(0), w = Array(n).fill(0), m = Array(n).fill(0)
  s[bpm - 100] = sec; w[bpm - 100] = sec - 360; m[bpm - 100] = (km * 1000 * (sec - 360)) / sec
  return { id: Number(d.replaceAll('-', '')), name: 'r', sport: 'run', typeKey: 'running', start: d + ' 07:00:00', km, sec, hr: bpm, hist: { f: 100, s, w, m } }
}
const st = defaultState(), today = '2026-12-30'
const hist = [run('2026-12-08', 6.02), run('2026-12-22', 5.08), run('2026-12-25', 5.02)]
const make = (o: Partial<typeof st.settings> = {}, p: Partial<typeof st.plan> = {}, runs = hist, t = today) => buildPlan({ ...st.settings, ...o }, { ...st.plan, ...p }, runs, t)
const all = (p: ReturnType<typeof make>) => p.weeks.flatMap(w => w.sessions).filter(x => x.d >= '2027-01-01' && x.d <= '2027-12-31')

describe('MAF', () => {
  it('ceiling is 180 minus age plus the adjustment', () => {
    expect(ceilingOf({ age: 37, adj: 0 })).toBe(143)
    expect(ceilingOf({ age: 37, adj: -5 })).toBe(138)
  })
  it('splits time at the edges of the band', () => {
    expect(split(run('2027-01-01', 3, 143), 143)!.above).toBe(0)
    expect(split(run('2027-01-01', 3, 144), 143)!.band).toBe(0)
    expect(split(run('2027-01-01', 3, 133), 143)!.band).toBe(1440)
    expect(split(run('2027-01-01', 3, 132), 143)!.below).toBe(1440)
    expect(isUnder(run('2027-01-01', 3, 150), 143)).toBe(false)
    expect(isUnder({ ...run('2027-01-01', 3), hist: null }, 143)).toBe(null)
  })
  it('MAF pace is time over distance inside the band', () => {
    expect(mafPace([run('2027-01-01', 5)], 143)).toBeCloseTo(480, 0)
    expect(mafPace([run('2027-01-01', 5, 155)], 143)).toBe(null)
  })
  it('a broken two years does not earn a higher ceiling', () => {
    expect(adjustmentEvidence(hist, today).suggests).toBe(-5)
  })
})

describe('planner', () => {
  it('adds up to the year target', () => {
    expect(Math.abs(make().total - 1200)).toBeLessThan(6)
    expect(monthTargets(st.settings).reduce((a, b) => a + b, 0)).toBeCloseTo(1200)
    expect(monthTargets(st.settings)[0]).toBe(85)
  })
  it('covers every day of 2027 once', () => {
    const x = all(make()); expect(x.length).toBe(365); expect(new Set(x.map(s => s.d)).size).toBe(365)
  })
  it('keeps the off day free and runs six days', () => {
    for (const x of all(make())) expect(x.kind === 'off').toBe(weekday(x.d) === 1)
  })
  it('never plans a run more than 10% beyond the longest of the past 30 days', () => {
    const xs = all(make()); const km = new Map(xs.map(x => [x.d, x.km])); hist.forEach(r => km.set(r.start.slice(0, 10), r.km))
    for (const x of xs) {
      let best = 0; for (let i = 1; i <= 30; i++) best = Math.max(best, km.get(addDays(x.d, -i)) ?? 0)
      expect(x.km, x.d).toBeLessThanOrEqual(Math.max(best * GUARD, 3) + 0.01)
    }
  })
  it('has twelve MAF tests, the first on 2 January', () => {
    const t = all(make()).filter(x => x.kind === 'test'); expect(t.length).toBe(12); expect(t[0].d).toBe('2027-01-02')
  })
  it('every fourth week is lighter', () => {
    const w = make().weeks; expect(w[4].km).toBeLessThan(w[3].km * 0.9); expect(w[8].km).toBeLessThan(w[7].km * 0.9)
  })
  it('holds for 3 to 6 days a week and other long-run days', () => {
    for (const offDays of [[1], [1, 5], [1, 3, 5], [1, 2, 4, 6]]) for (const longDay of [0]) {
      const p = make({ offDays, longDay }); expect(Math.abs(p.total - 1200), String(offDays)).toBeLessThan(60)
      expect(all(p).every(x => (x.kind === 'off') === offDays.includes(weekday(x.d)))).toBe(true)
    }
    expect(Math.abs(make({ offDays: [5], longDay: 6 }).total - 1200)).toBeLessThan(6)
  })
  it('faster runs stay locked until MAF pace improves', () => {
    expect(all(make()).some(x => x.kind === 'tempo')).toBe(false)
    expect(all(make()).filter(x => x.fasterLocked).length).toBeGreaterThan(10)
    const slow = { ...run('2027-06-01', 6), hist: { ...run('2027-06-01', 6).hist!, m: run('2027-06-01', 6).hist!.m.map(v => v * 0.9) } }
    const p = make({}, {}, [slow, run('2027-07-10', 6)], '2027-07-15')
    expect(all(p).some(x => x.kind === 'tempo' && x.d >= '2027-07-15')).toBe(true)
  })
  it('a pause clears its days and eases the return', () => {
    const p = make({}, { pauses: [{ from: '2027-03-08', to: '2027-03-14' }] }), q = make()
    expect(p.weeks.find(w => w.start === '2027-03-08')!.km).toBe(0)
    expect(p.weeks.find(w => w.start === '2027-03-15')!.km).toBeLessThan(q.weeks.find(w => w.start === '2027-03-15')!.km * 0.8)
  })
  it('spreading adds the distance back without a week growing much', () => {
    const sp = spreadFor(20, st.settings, '2027-02-10'), p = make({}, { spreads: [sp] })
    expect(weekday(sp.from)).toBe(1); expect(sp.from > '2027-02-10').toBe(true)
    expect(p.total - make().total).toBeGreaterThan(17); expect(sp.km / sp.weeks).toBeLessThanOrEqual(2.4)
  })
  it('edits apply, are flagged, and warn beyond the guard', () => {
    const p = make({}, { overrides: { '2027-01-05': { kind: 'easy', km: 15 }, '2027-01-06': { kind: 'off', km: 0 } } })
    expect(p.byDate.get('2027-01-05')!.overGuard).toBe(true); expect(p.byDate.get('2027-01-06')!.edited).toBe(true)
  })
  it('past plans do not change when new runs arrive', () => {
    const a = make({}, {}, hist, '2027-02-10'), b = make({}, {}, [...hist, run('2027-01-20', 14)], '2027-02-10')
    for (let d = '2027-01-01'; d < '2027-02-10'; d = addDays(d, 1)) expect(b.byDate.get(d)!.km).toBe(a.byDate.get(d)!.km)
  })
  it('every month adds up to its own target', () => {
    const p = make(); const m = Array(12).fill(0); all(p).forEach(x => (m[+x.d.slice(5, 7) - 1] += x.km))
    monthTargets(st.settings).forEach((t, i) => expect(Math.abs(m[i] - t), `month ${i + 1}: ${m[i]}`).toBeLessThan(7))
  })
  it('restarts gently after a long break instead of piling distance up', () => {
    const p = make({}, {}, hist, '2027-05-10'), w = p.weeks.find(x => x.start === '2027-05-10')!
    expect(Math.max(...w.sessions.map(x => x.km))).toBeLessThanOrEqual(4.5)
    expect(p.weeks.every(x => x.km < 32)).toBe(true)
  })
  it('outlook and status follow actual runs', () => {
    const t = '2027-01-08', runs = [...hist, run('2027-01-01', 2)], p = make({}, {}, runs, t), o = outlook(p, st.settings, st.plan, runs, t)
    expect(o.actual).toBe(2); expect(o.behind).toBeCloseTo(o.due - 2); expect(o.forecast).toBeLessThan(1200)
    expect(statusOf(p.byDate.get('2027-01-01')!, runs, t)).toBe('done'); expect(statusOf(p.byDate.get('2027-01-02')!, runs, t)).toBe('missed')
    expect(statusOf(p.byDate.get('2027-01-04')!, runs, t)).toBe('rest'); expect(statusOf(p.byDate.get('2027-01-10')!, runs, t)).toBe('todo')
  })
  it('offers warm-up days before the year starts', () => {
    expect(make().byDate.get('2026-12-30')!.pre).toBe(true)
    expect(diffDays(weekStart('2027-01-01'), '2027-01-01')).toBe(4)
  })
})
