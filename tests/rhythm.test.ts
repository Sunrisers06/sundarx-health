import { describe, expect, it } from 'vitest'
import { defaultState } from '../shared/defaults.ts'
import { addDays, weekday } from '../shared/dates.ts'
import { buildPlan, freeze, GUARD, type Plan } from '../shared/plan.ts'
import { sessions } from '../shared/coach.ts'
import { nextBlock } from '../shared/fitness.ts'
import type { Activity, PlanEdits } from '../shared/types.ts'

const today = '2026-12-31', st = defaultState(), s = { ...st.settings, year: 2027, started: '2026-12-30', yearTarget: 1200, offDays: [2], longDay: 0 }
let id = 0
const run = (d: string, km: number): Activity => ({ id: ++id, name: 'r', sport: 'run', typeKey: 'running', start: `${d} 07:00:00`, km, sec: km * 450 })
/** A full November, then a quiet December. */
const runs = [...Array.from({ length: 28 }, (_, i) => run(addDays('2026-11-02', i), [5, 3, 5, 5, 3, 5, 9][i % 7])), run('2026-12-08', 6), run('2026-12-22', 5), run(today, 5)]
const rhythm = { main: 5, easy: 3, long: 8, from: today }
const plan = (e: Partial<PlanEdits> = {}, xs = runs, day = today, set = s) => buildPlan(set, { ...st.plan, rhythm, ...e }, xs, day)
const days = (p: Plan) => p.weeks.flatMap(w => w.sessions).filter(x => x.d >= '2027-01-01' && x.d <= '2027-12-31')

describe('fixed run distances', () => {
  it('make most runs 5 km, with 3 km recovery runs and a long run of 7 to 8 km', () => {
    const xs = days(plan()), n = (k: number, kind?: string) => xs.filter(x => x.km === k && (!kind || x.kind === kind)).length
    expect(n(5)).toBeGreaterThan(xs.filter(x => x.km > 0).length / 2); expect(n(3)).toBeGreaterThan(70); expect(n(5)).toBeGreaterThan(n(3) * 1.5)
    expect(Math.max(...xs.map(x => x.km))).toBe(8); expect(n(7, 'long') + n(8, 'long')).toBeGreaterThan(30); expect(xs.filter(x => x.kind === 'easy').every(x => x.km === 3 || x.km === 5)).toBe(true)
  })
  it('keep the day off, the tests, and a recovery run after every long run', () => {
    const p = plan(), xs = days(p); for (const x of xs.filter(x => x.d < '2027-12-27')) expect(x.km === 0, x.d).toBe(weekday(x.d) === 2)
    expect(xs.filter(x => x.kind === 'test')).toHaveLength(12); for (const x of xs) if (x.kind === 'long' && x.d < '2027-12-20') expect(p.byDate.get(addDays(x.d, 1))!.km).toBe(3)
    const ids = sessions(p, s, { ...st.plan, rhythm }); for (const x of xs) if (x.kind === 'easy') expect(ids.get(x.d) === 'recovery', x.d).toBe(x.km === 3)
  })
  it('grow slowly: no run over 110% of the longest of 30 days, no big jump in a week, every fourth week lighter', () => {
    const p = plan(), km = new Map<string, number>(); runs.forEach(r => km.set(r.start.slice(0, 10), r.km)); days(p).forEach(x => km.set(x.d, x.km))
    for (const x of days(p)) expect(x.km, x.d).toBeLessThanOrEqual(Math.max(...Array.from({ length: 30 }, (_, i) => km.get(addDays(x.d, -i - 1)) ?? 0)) * GUARD + 0.01)
    expect(p.weeks[1].km).toBeLessThan(27); for (let i = 2; i < 52; i++) expect(p.weeks[i].km / p.weeks[i - 1].km, p.weeks[i].start).toBeLessThan(1.16)
    for (let i = 4; i < 52; i += 4) expect(p.weeks[i].km).toBeLessThan(p.weeks[i - 1].km * 0.9)
  })
  it('start small after a long break and come back to 5 km', () => {
    const p = plan({}, runs, '2027-05-10'), ws = p.weeks.filter(w => w.start >= '2027-05-10'); expect(Math.max(...ws[0].sessions.map(x => x.km))).toBeLessThan(3.5); expect(ws[0].km).toBeLessThan(20)
    expect(ws[9].sessions.filter(x => x.km === 5).length).toBeGreaterThanOrEqual(2); for (let i = 1; i < 10; i++) expect(ws[i].km / ws[i - 1].km).toBeLessThan(1.2)
  })
  it('follow races, pauses, spread distance and a long-run goal', () => {
    const p = plan({ races: [{ d: '2027-04-18', name: 'City run', km: 10, added: today }] }), w = p.weeks.find(x => x.near === 'race')!; expect(w.sessions.filter(x => x.kind === 'easy').every(x => x.km === 3)).toBe(true); expect(w.sessions.some(x => x.kind === 'long')).toBe(false)
    const q = plan({ pauses: [{ from: '2027-03-01', to: '2027-03-21' }] }); expect(q.weeks.find(x => x.start === '2027-03-08')!.km).toBe(0); expect(q.weeks.find(x => x.start === '2027-03-22')!.km).toBeLessThan(26)
    const more = plan({ spreads: [{ from: '2027-02-08', km: 8, weeks: 4 }] }).total - plan().total; expect(more).toBeGreaterThan(4); expect(more).toBeLessThan(12)
    expect(Math.max(...days(plan({ big: { km: 15, every: 2, from: today } })).map(x => x.km))).toBe(15)
  })
  it('do not rewrite the days behind you, and change nothing when they are off', () => {
    const old = buildPlan(s, st.plan, runs, '2027-03-03'), e: PlanEdits = structuredClone(st.plan); freeze(old, e, s, '2027-03-03'); e.rhythm = { ...rhythm, from: '2027-03-03' }; const p = buildPlan(s, e, runs, '2027-03-03')
    for (const x of days(p)) if (x.d < '2027-03-03') expect(x.km, x.d).toBe(old.byDate.get(x.d)!.km)
    expect(buildPlan(s, { ...st.plan, rhythm: undefined }, runs, today)).toEqual(buildPlan(s, st.plan, runs, today))
  })
  it('fit three to seven running days, and are shown as they are for the next four weeks', () => {
    for (const offDays of [[], [1], [1, 5], [1, 3, 5], [1, 2, 4, 6]]) { const xs = days(plan({}, runs, today, { ...s, offDays })); expect(xs.filter(x => x.d < '2027-12-20').every(x => (x.km === 0) === offDays.includes(weekday(x.d)))).toBe(true); expect(xs.every(x => x.km <= 8)).toBe(true) }
    const p = plan(), n = nextBlock({ runs, ceil: 143, rest: 50, s, plan: p, today }, false, {}, false, true)!; expect(n.weeks.map(w => w.km)).toEqual(p.weeks.slice(1, 5).map(w => w.km)); expect(n.less).toBe(0)
  })
})
