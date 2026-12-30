import { describe, expect, it } from 'vitest'
import { challenges, earned, join, leave, SPECIAL } from '../shared/challenges.ts'
import { points, type Ctx } from '../shared/game.ts'
import { buildPlan } from '../shared/plan.ts'
import { settle } from '../shared/settle.ts'
import { defaultState } from '../shared/defaults.ts'
import { addDays, monthOf, range, weekday } from '../shared/dates.ts'
import type { Activity, AppState, Day } from '../shared/types.ts'

const run = (d: string, km: number, bpm = 138): Activity => {
  const sec = km * 480, z = () => Array(80).fill(0), s = z(), w = z(), m = z(); s[bpm - 100] = sec
  return { id: Number(d.replaceAll('-', '')) + km, name: 'r', sport: 'run', typeKey: 'running', start: d + ' 07:00:00', km, sec, hr: bpm, hist: { f: 100, s, w, m } }
}
const ctx = (acts: Activity[], today: string, st: AppState = defaultState(), days: Day[] = []): Ctx =>
  ({ data: { activities: acts, days, profile: {}, lastSync: null }, state: st, today, plan: buildPlan(st.settings, st.plan, acts, today) })
const joined = (c: Ctx, m: number) => { const s = structuredClone(c.state); join(s, challenges(c, m)); return { ...c, state: s } }
const by = (c: Ctx, m: number, k: string) => challenges(c, m).find(x => x.kind === k)!
const start = ctx([run('2026-12-20', 5)], '2026-12-30')

describe('the monthly set', () => {
  it('never asks for more than the plan', () => {
    for (let m = 0; m < 12; m++) {
      const xs = challenges(start, m), days = [...start.plan.byDate.values()].filter(x => x.d.startsWith('2027') && monthOf(x.d) === m)
      expect(xs.length).toBeGreaterThanOrEqual(6); expect(new Set(xs.map(x => x.id)).size).toBe(xs.length)
      expect(xs.find(x => x.kind === 'distance')!.goal).toBeLessThanOrEqual(days.reduce((n, x) => n + x.km, 0))
      for (const x of xs.filter(x => x.kind === 'five' || x.kind === 'long')) {
        expect(weekday(x.from)).toBe(5); expect(weekday(x.to)).toBe(0); expect(monthOf(x.from)).toBe(m); expect(monthOf(x.to)).toBe(m)
        expect(Math.max(...range(x.from, x.to).map(d => start.plan.byDate.get(d)!.km)), `${x.name} ${x.from}`).toBeGreaterThanOrEqual(x.goal)
      }
    }
  })
  it('has one special day in each month', () => expect(SPECIAL.length).toBe(12))
  it('offers strength only when gym is on', () => { const s = defaultState(); s.settings.gym = true; expect(by(ctx([], '2027-01-01', s), 0, 'gym')).toBeTruthy(); expect(by(start, 0, 'gym')).toBeUndefined() })
})
describe('joining and earning', () => {
  it('needs joining: the same runs earn nothing without it', () => {
    const c = ctx([run('2027-01-09', 5)], '2027-01-10'); expect(by(c, 0, 'five').got).toBe('2027-01-09'); expect(earned(c)).toEqual([])
    const j = joined(c, 0); expect(earned(j).map(x => x.kind)).toEqual(['five']); expect(points(j).challenges).toBe(25); expect(points(j).earned - points(c).earned).toBe(25)
  })
  it('needs one run of 5 km, inside the weekend', () => {
    const got = (...r: Activity[]) => by(ctx(r, '2027-01-12'), 0, 'five').got
    expect(got(run('2027-01-08', 3), run('2027-01-09', 3))).toBe(null); expect(got(run('2027-01-07', 5))).toBe(null); expect(got(run('2027-01-11', 5))).toBe(null)
  })
  it('does not show a goal as reached when it is just short', () => {
    expect(by(ctx([run('2027-01-09', 4.98)], '2027-01-12'), 0, 'five')).toMatchObject({ now: 4.9, got: null })
  })
  it('adds up steps and tells the day it was reached', () => {
    const days = range('2027-01-01', '2027-01-31').map(d => ({ d, steps: 10000 })), c = ctx([], '2027-01-31', defaultState(), days)
    expect(by(c, 0, 'steps')).toMatchObject({ now: 310000, got: '2027-01-30' })
  })
  it('counts active days once a day, and any sport', () => {
    const walk = (d: string, id: number): Activity => ({ ...run(d, 2), id, sport: 'walk', sec: 1300 })
    expect(by(ctx([walk('2027-01-01', 1), walk('2027-01-01', 2), { ...walk('2027-01-02', 3), sec: 900 }], '2027-01-03'), 0, 'active').now).toBe(1)
    expect(by(ctx([walk('2027-01-01', 1)], '2027-01-03'), 0, 'day').got).toBe('2027-01-01')
  })
  it('cannot be joined after it ended, and can be left', () => {
    const c = joined(ctx([run('2027-01-09', 5)], '2027-01-20'), 0); expect(c.state.joined!.map(x => x.kind)).not.toContain('five')
    leave(c.state, '2027-01-steps'); expect(by(c, 0, 'steps').joined).toBe(false)
  })
  it('joining twice changes nothing', () => { const a = joined(start, 0), b = joined(a, 0); expect(b.state.joined).toEqual(a.state.joined) })
  it('keeps the goal and the points when settings change', () => {
    const runs = range('2027-01-01', '2027-01-31').filter(d => weekday(d) !== 1).map(d => run(d, 3.4)), before = joined(ctx(runs, '2027-01-31'), 0), c = { ...before, today: '2027-02-10', plan: buildPlan(before.state.settings, before.state.plan, runs, '2027-02-10') }
    const n = structuredClone(c.state); n.settings.yearTarget = 600; n.settings.adj = -5
    const s = settle(c, n), after = { ...c, state: s, plan: buildPlan(s.settings, s.plan, runs, c.today) }
    expect(by(after, 0, 'distance').goal).toBe(by(before, 0, 'distance').goal); expect(by(after, 0, 'band').detail).toContain('143')
    expect(points(after).challenges).toBe(points(c).challenges); expect(points(c).challenges).toBeGreaterThan(100)
  })
  it('works on state saved before challenges existed', () => { expect(start.state.joined).toBeUndefined(); expect(earned(start)).toEqual([]); expect(addDays('2027-01-01', 0)).toBe('2027-01-01') })
})
