import { describe, expect, it } from 'vitest'
import { points, streak, type Ctx } from '../shared/game.ts'
import { buildPlan, outlook } from '../shared/plan.ts'
import { settle } from '../shared/settle.ts'
import { defaultState } from '../shared/defaults.ts'
import { sampleData } from '../shared/sample.ts'
import { addDays, range, weekday } from '../shared/dates.ts'
import type { AppState } from '../shared/types.ts'

const today = '2027-05-12', data = sampleData(today), runs = data.activities
const make = (state: AppState): Ctx => ({ data, state, today, plan: buildPlan(state.settings, state.plan, runs, today) })
const change = (c: Ctx, f: (s: AppState) => void) => { const n = structuredClone(c.state); f(n); return make(settle(c, n)) }
const c = make(defaultState()), past = range('2026-12-30', addDays(today, -1))
const same = (a: Ctx, b: Ctx) => past.forEach(d => expect([d, b.plan.byDate.get(d)!.kind, b.plan.byDate.get(d)!.km]).toEqual([d, a.plan.byDate.get(d)!.kind, a.plan.byDate.get(d)!.km]))

describe('changing a setting mid-year', () => {
  it('a new day off moves only future days, and keeps points and streak', () => {
    const n = change(c, s => { s.settings.offDays = [5] })
    same(c, n); expect(points(n)).toEqual(points(c)); expect(streak(n)).toEqual(streak(c))
    for (const d of range('2027-05-17', '2027-12-31')) expect(n.plan.byDate.get(d)!.kind === 'off').toBe(weekday(d) === 5)
    expect(Math.abs(n.plan.total - 1200)).toBeLessThan(15)
  })
  it('a new target reaches exactly that target from the days left', () => {
    for (const t of [1000, 1250, 1500]) {
      const n = change(c, s => { s.settings.yearTarget = t }); same(c, n)
      expect(Math.abs(n.plan.total - t), String(t)).toBeLessThan(15)
      const a = outlook(c.plan, c.state.settings, c.state.plan, runs, today), b = outlook(n.plan, n.state.settings, n.state.plan, runs, today)
      expect(b.behind).toBeCloseTo(a.behind, 5); expect(points(n).earned).toBe(points(c).earned)
    }
  })
  it('going back to the old target gives the old plan', () => {
    const n = change(change(c, s => { s.settings.yearTarget = 1500 }), s => { s.settings.yearTarget = 1200 })
    expect(Math.abs(n.plan.total - 1200)).toBeLessThan(15); same(c, n)
  })
  it('a lower ceiling does not take back earned points from finished weeks', () => {
    const n = change(c, s => { s.settings.adj = -5 }), w = 7 * 60
    expect(points(n).earned).toBeGreaterThan(points(c).earned - w); expect(streak(n).count).toBeGreaterThanOrEqual(streak(c).count - 1)
  })
  it('changing twice in one week does not count points twice', () => {
    const n = change(change(c, s => { s.settings.offDays = [5] }), s => { s.settings.offDays = [1] }); expect(points(n)).toEqual(points(c))
  })
  it('a pause is not planned back in by a target change', () => {
    const p = change(c, s => { s.plan.pauses = [{ from: '2027-03-01', to: '2027-03-14' }] }), n = change(p, s => { s.settings.yearTarget = 1300 })
    expect(p.plan.total).toBeLessThan(1170); expect(Math.abs(n.plan.total - p.plan.total - 100)).toBeLessThan(15)
  })
  it('other changes leave the state alone', () => { const n = structuredClone(c.state); n.settings.route = 'camino'; expect(settle(c, n)).toEqual(n) })
  it('before the year starts nothing is frozen', () => {
    const d = { ...c, today: '2026-12-30', data: sampleData('2026-12-30') }, n = structuredClone(d.state); n.settings.yearTarget = 1500
    const r = settle({ ...d, plan: buildPlan(d.state.settings, d.state.plan, [], d.today) }, n); expect(r.plan.rate).toBeUndefined(); expect(r.bank).toBeUndefined()
  })
})
