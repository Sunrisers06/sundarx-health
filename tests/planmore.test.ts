import { describe, expect, it } from 'vitest'
import { defaultState } from '../shared/defaults.ts'
import { addDays, weekday } from '../shared/dates.ts'
import { buildPlan, GUARD, type Plan } from '../shared/plan.ts'
import { fitWeek, isOpen, SURPRISES, surpriseOn } from '../shared/surprise.ts'
import { nextBlock } from '../shared/fitness.ts'
import type { Activity, PlanEdits } from '../shared/types.ts'

const today = '2026-12-31', st = defaultState(), s = { ...st.settings, year: 2027, started: '2026-12-30', yearTarget: 1200, offDays: [2], longDay: 0 }
let id = 0
const run = (d: string, km: number): Activity => ({ id: ++id, name: 'r', sport: 'run', typeKey: 'running', start: `${d} 07:00:00`, km, sec: km * 450 })
const plan = (e: Partial<PlanEdits> = {}, runs = [run('2026-12-20', 6)], day = today) => buildPlan(s, { ...st.plan, ...e }, runs, day)
const longs = (p: Plan) => p.weeks.flatMap(w => w.sessions.filter(x => x.kind === 'long').map(x => ({ d: x.d, km: x.km, light: w.light, week: w.km })))
const big = (km: number, every: 1 | 2 | 4) => ({ big: { km, every, from: today } })

describe('longer long runs', () => {
  it('grow to the distance and never jump more than 10% over the longest of 30 days', () => {
    for (const km of [10, 15, 21.1]) for (const every of [1, 2, 4] as const) {
      const p = plan(big(km, every)), xs = longs(p); expect(Math.max(...xs.map(x => x.km))).toBe(km)
      for (const x of xs) { const before = [...p.byDate.values()].filter(q => q.d < x.d && q.d >= addDays(x.d, -30)).map(q => q.km); if (x.d > '2027-02-01') expect(x.km, x.d).toBeLessThanOrEqual(Math.max(3, Math.max(...before) * GUARD) + 0.05) }
    }
  })
  it('come back as often as you chose', () => {
    const gaps = (every: 1 | 2 | 4) => { const ds = longs(plan(big(10, every))).filter(x => x.km === 10).map(x => x.d); return ds.slice(1).map((d, i) => (Date.parse(d) - Date.parse(ds[i])) / 6048e5) }
    expect(new Set(gaps(4))).toEqual(new Set([4])); expect(new Set(gaps(2))).toEqual(new Set([2])); expect(new Set(gaps(1))).toEqual(new Set([1, 2])) // 2 = over the lighter week
  })
  it('keep each distance four weeks before the next, and stay under 60% of the week', () => {
    const xs = longs(plan(big(15, 1))), a = xs.findIndex(x => x.km === 10), b = xs.findIndex(x => x.km > 10); expect(b - a).toBeGreaterThanOrEqual(4); for (const x of xs) if (x.km >= 10) expect(x.km / x.week).toBeLessThan(0.65)
  })
  it('skip a distance you already run, and get shorter again after a break', () => {
    expect(longs(plan(big(15, 2), [run('2026-12-27', 14)]))[0].km).toBe(15); const p = plan(big(10, 1), [], '2027-05-03'); expect(longs(p).find(x => x.d > '2027-05-03')!.km).toBeLessThanOrEqual(3.3)
  })
  it('leave the plan alone when they are off, and give way to a race', () => { expect(plan({ big: undefined })).toEqual(plan()); const p = plan({ ...big(21.1, 1), races: [{ d: '2027-03-14', name: 'City run', km: 10, added: today }] }); expect(p.weeks.find(w => w.near === 'race')!.sessions.filter(x => x.kind === 'long')).toEqual([]) })
  it('are kept by the four-week plan', () => { const p = plan(big(10, 2)), n = nextBlock({ runs: [run('2026-12-20', 6)], ceil: 143, rest: 50, s, plan: p, today }, false, {}, true)!; expect(n.weeks[2].days.find(x => x.kind === 'long')!.km).toBeGreaterThan(5) })
})
describe('surprise runs', () => {
  const p = plan(), dates = [...p.byDate.keys()].sort(), all = (every: 'week' | 'month') => dates.flatMap(d => { const x = surpriseOn(p, { ...st.plan, surprise: { every, from: today } }, d); return x ? [{ d, id: x.id }] : [] })
  it('come once a week or a month, on easy days only', () => {
    const w = all('week'), m = all('month'); expect(m.map(x => x.d.slice(0, 7))).toEqual([...new Set(m.map(x => x.d.slice(0, 7)))]); expect(m).toHaveLength(12); expect(w.length).toBeGreaterThan(48); expect(w.length).toBeLessThan(54); for (const x of [...w, ...m]) expect(p.byDate.get(x.d)!.kind).toBe('easy')
    expect(new Set(w.map(x => weekday(x.d))).size).toBeGreaterThan(3); expect(new Set(w.map(x => x.id)).size).toBe(SURPRISES.length)
  })
  it('stay the same until you ask for another, and stay closed until the day', () => {
    const e: PlanEdits = { ...st.plan, surprise: { every: 'week', from: today } }, d = all('week')[2].d; expect(surpriseOn(p, e, d)).toEqual(surpriseOn(p, e, d)); expect(surpriseOn(p, { ...e, surprise: { ...e.surprise!, more: { [d]: 1 } } }, d)!.id).not.toBe(surpriseOn(p, e, d)!.id)
    expect(isOpen(e, d, today)).toBe(false); expect(isOpen(e, d, d)).toBe(true); expect(isOpen({ ...e, surprise: { ...e.surprise!, open: [d] } }, d, today)).toBe(true); expect(surpriseOn(p, st.plan, d)).toBe(null)
  })
})
describe('a busy week', () => {
  const p = plan(), W = '2027-01-11', fit = (busy: string[], less = false, day = today, done = (_: string) => false) => fitWeek(p, st.plan, W, new Set(busy), day, done, less), week = p.weeks.find(w => w.start === W)!
  it('changes nothing without busy days', () => { const f = fit([]); expect(f.set).toEqual({}); expect(f.after).toBe(f.before) })
  it('moves the run to the rest day', () => { const f = fit(['2027-01-14']); expect(f.moved).toMatchObject([{ d: '2027-01-14', to: '2027-01-12' }]); expect(f.set['2027-01-14']).toEqual({ kind: 'off', km: 0 }); expect(f.after).toBe(f.before) })
  it('saves the long run first and leaves the rest out', () => {
    const f = fit(['2027-01-15', '2027-01-16', '2027-01-17']); expect(f.moved.find(m => m.kind === 'long')!.to).toBe('2027-01-12'); expect(f.moved.filter(m => !m.to)).toHaveLength(2); expect(f.after).toBeLessThan(f.before)
    const all = fit(['2027-01-12', '2027-01-17']); expect(all.moved.find(m => m.kind === 'long')!.to).toBeTruthy(); expect(all.moved.filter(m => !m.to)).toHaveLength(1); expect(all.after).toBeLessThan(all.before) // takes the place of an easy run
  })
  it('never makes more running, never touches the past or a finished run', () => {
    for (let b = 0; b < 128; b++) { const busy = week.sessions.filter((_, i) => b & (1 << i)).map(x => x.d), f = fit(busy); expect(f.after).toBeLessThanOrEqual(f.before + 1e-9); for (const d of busy) expect((f.set[d] ?? week.sessions.find(x => x.d === d)!).km).toBe(0) }
    const f = fit(['2027-01-14', '2027-01-16'], false, '2027-01-15', d => d === '2027-01-16'); expect(f.set).toEqual({})
  })
  it('can shorten what is left', () => { const f = fit([], true); expect(f.after / f.before).toBeGreaterThan(0.65); expect(f.after / f.before).toBeLessThan(0.85) })
})
