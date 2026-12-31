import { describe, expect, it } from 'vitest'
import { defaultState } from '../shared/defaults.ts'
import { addDays, weekday, weekStart } from '../shared/dates.ts'
import { ics, gearOf, sessions } from '../shared/coach.ts'
import { points, restKept, weekTasks } from '../shared/game.ts'
import { bestMix, gymDay, gymOn, mix, mixOf, moveRole, MOVES, movesAt, MUSCLE_IDS, nextGym, nextSets, planNo, PLANS, setMix, setPlan, setsPer, STAGES, swapGym, type Mix } from '../shared/gym.ts'
import { buildPlan, outlook } from '../shared/plan.ts'
import { evening, morning } from '../shared/remind.ts'
import { fitWeek } from '../shared/surprise.ts'
import type { AppState, GymPart, GymSession } from '../shared/types.ts'

const today = '2026-12-31', far = (a: number, b: number) => (b - a + 7) % 7
const state = (f?: (a: AppState) => void) => { const a = defaultState(); Object.assign(a.settings, { started: '2026-12-30', offDays: [2], longDay: 0 }); f?.(a); return a }
/** Rest Tuesday, legs Wednesday, upper body Friday. */
const WEEK: Mix = { rest: 2, lower: 3, upper: 5, long: 0 }
const mixed = (f?: (a: AppState) => void) => state(a => { f?.(a); setMix(a, WEEK, [], today) })
const plan = (a: AppState, d = today) => buildPlan(a.settings, a.plan, [], d)
let id = 0
const log = (d: string, part: GymPart, sets = nextSets([], part, d, 0, 2)): GymSession => ({ id: String(++id), d, name: part, part, sets })
const first = (g: GymSession[], part: GymPart, d: string, sets = 2, light = false) => nextSets(g, part, d, 0, sets, light)[0]

describe('four runs, two gym days, one rest day', () => {
  it('finds different days for every rest day and long-run day, with fresh legs for the long run', () => {
    for (let long = 0; long < 7; long++) for (let rest = 0; rest < 7; rest++) if (rest !== long) {
      const m = mix(rest, long); expect(new Set(Object.values(m)).size).toBe(4); expect(m).toMatchObject({ rest, long })
      expect(far(m.lower, long), `${rest} ${long}`).toBeGreaterThanOrEqual(3)
      expect(Math.min(far(m.lower, m.upper), far(m.upper, m.lower))).toBeGreaterThanOrEqual(2)
    }
    expect(mix(5, 0)).toEqual({ rest: 5, lower: 4, upper: 1, long: 0 })
  })
  it('gives every full week four runs, both workouts and one free day', () => {
    const a = mixed(), p = plan(a)
    for (const w of p.weeks.slice(1, -1)) {
      expect(w.sessions.filter(x => x.km > 0), w.start).toHaveLength(4)
      const g = w.sessions.map(x => gymDay(p, a, x.d, today)).filter(x => x != null); expect(g.map(x => x.part)).toEqual(['lower', 'upper'])
      expect(w.sessions.filter(x => !x.km && !gymDay(p, a, x.d, today))).toHaveLength(1); for (const x of g) expect(p.byDate.get(x.d)!.km).toBe(0)
      if (w.light) expect(g.every(x => x.sets === 2 && x.light)).toBe(true)
    }
    expect(mixOf(a.settings)).toEqual(WEEK); expect(mixOf(state().settings)).toBe(null)
  })
  it('takes out hand-made runs on gym and rest days ahead, and keeps the others and today', () => {
    const a = mixed(q => { q.plan.overrides = { [today]: { kind: 'easy', km: 3 }, '2027-01-01': { kind: 'easy', km: 3 }, '2027-01-02': { kind: 'easy', km: 4 }, '2027-01-05': { kind: 'off', km: 0 } } })
    expect(Object.keys(a.plan.overrides).sort()).toEqual([today, '2027-01-02', '2027-01-05'])
  })
  it('lowers the year target with fixed distances once, and not when a day only moves', () => {
    const a = mixed(q => { q.plan.rhythm = { main: 5, easy: 3, long: 8, from: today }; q.settings.yearTarget = 1450 }); expect(a.settings.yearTarget).toBeLessThan(1100)
    const t = a.settings.yearTarget; a.settings.yearTarget = 1000; setMix(a, moveRole(mixOf(a.settings)!, 'rest', 1), [], today); expect(a.settings.yearTarget).toBe(1000); expect(t % 50).toBe(0)
    expect(mixed(q => { q.settings.yearTarget = 1200 }).settings.yearTarget).toBe(1200)
  })
  it('moves a role by changing places, and never onto the long run', () => {
    const m: Mix = { rest: 2, lower: 3, upper: 5, long: 0 }; expect(moveRole(m, 'lower', 5)).toEqual({ ...m, lower: 5, upper: 3 }); expect(moveRole(m, 'upper', 6)).toEqual({ ...m, upper: 6 })
    expect(moveRole(m, 'rest', 3)).toEqual({ ...m, rest: 3, lower: 2 }); expect(moveRole(m, 'lower', 0)).toBe(m)
  })
})

describe('workouts', () => {
  it('start light, add reps, then 2.5 kg, and repeat in a lighter week', () => {
    expect(nextSets([], 'lower', '2027-01-06', 0, 2)).toHaveLength(14); expect(first([], 'upper', '2027-01-08')).toMatchObject({ reps: 10, kg: 0 })
    const at = (reps: number[], kg = 10) => [log('2027-01-08', 'upper', reps.map(r => ({ ex: MOVES.upper[0].ex, reps: r, kg })))]
    expect(first(at([10, 11]), 'upper', '2027-01-15')).toMatchObject({ reps: 11, kg: 10 }); expect(first(at([12, 12]), 'upper', '2027-01-15')).toMatchObject({ reps: 10, kg: 12.5 })
    expect(first(at([12, 11]), 'upper', '2027-01-15')).toMatchObject({ reps: 12, kg: 10 }); expect(first(at([12, 12]), 'upper', '2027-01-15', 2, true)).toMatchObject({ reps: 12, kg: 10 })
  })
  it('go down a little after three weeks without one', () => { const g = [log('2027-01-08', 'upper', [{ ex: MOVES.upper[0].ex, reps: 12, kg: 20 }])]; expect(first(g, 'upper', '2027-02-05')).toMatchObject({ reps: 10, kg: 17.5 }) })
  it('never put weight on a plank, and stop at the top number', () => {
    const g = [log('2027-01-06', 'lower', [{ ex: 'Side plank', reps: 30, kg: 0 }])]; expect(nextSets(g, 'lower', '2027-01-13', 0, 1, false, 2).find(x => x.ex === 'Side plank')).toEqual({ ex: 'Side plank', reps: 30, kg: 0 })
  })
  it('take turns, a week each, from the first week with a workout', () => {
    const a = mixed(q => { q.settings.gymFrom = '2027-01-01' }), p = plan(a); a.settings.gymFrom = '2027-01-01'; a.settings.gymDays = [4, 1]; a.settings.offDays = [5, 4, 1]
    expect(['2027-01-04', '2027-01-07', '2027-01-10', '2027-01-11', '2027-01-14', '2027-01-18', '2027-12-30'].map(d => planNo(a.settings, d))).toEqual([1, 1, 1, 2, 2, 1, 2])
    expect(nextGym(p, a, '2027-01-04', '2027-01-04', 'upper')).toMatchObject({ d: '2027-01-04', no: 1 }); const two = nextGym(p, a, '2027-01-04', '2027-01-04', 'lower', 2)!; expect(two).toMatchObject({ d: '2027-01-14', no: 2 }); expect(two.moves[0].ex).toBe('Deadlift')
  })
  it('keep the weight of an exercise over the other plan’s week', () => {
    const g = [log('2027-01-14', 'lower', [{ ex: 'Deadlift', reps: 12, kg: 20 }]), log('2027-01-07', 'lower', [{ ex: 'Barbell squat', reps: 12, kg: 20 }])]
    expect(nextSets(g, 'lower', '2027-01-21', 0, 2, false, 1)[0]).toEqual({ ex: 'Barbell squat', reps: 10, kg: 22.5 }); expect(nextSets(g, 'lower', '2027-01-28', 0, 2, false, 2)[0]).toEqual({ ex: 'Deadlift', reps: 10, kg: 22.5 })
  })
  it('add sets step by step, and get heavy last', () => {
    const n = STAGES.map((x, i) => (['lower', 'upper'] as const).map(p => nextSets([], p, today, i, x.sets).length)); expect(n).toEqual([[14, 10], [17, 13], [20, 15], [20, 15]])
    const ex = MOVES.lower[0].ex, g = [log('2027-04-01', 'lower', [{ ex, reps: 11, kg: 20 }])], at = (stage: number) => nextSets(g, 'lower', '2027-04-08', stage, 3).find(x => x.ex === ex); expect(at(2)).toMatchObject({ reps: 12, kg: 20 }); expect(at(3)).toMatchObject({ reps: 5, kg: 22.5 })
    // Once heavy, 8 of 8 is the next step up.
    expect(nextSets([log('2027-04-01', 'lower', [{ ex, reps: 8, kg: 22.5 }])], 'lower', '2027-04-08', 3, 3)[0]).toMatchObject({ reps: 5, kg: 25 })
  })
  it('train every muscle in every week, from the first step on', () => {
    for (const no of [1, 2] as const) STAGES.forEach((x, i) => { const per = setsPer((['lower', 'upper'] as const).map(p => ({ moves: movesAt(p, no), sets: x.sets, small: x.small }))); for (const m of MUSCLE_IDS) expect(per[m], `${m} in step ${i + 1} of plan ${no}`).toBeGreaterThanOrEqual(1) })
    expect((['upper', 'lower'] as const).map(p => ([1, 2] as const).map(no => PLANS[no][p].length))).toEqual([[5, 6], [7, 7]])
  })
  it('grow with the workouts you finished, not with the calendar', () => {
    const a = mixed(), late = '2027-03-01', p = plan(a, late); expect(nextGym(p, a, late, late, 'lower')).toMatchObject({ stage: 0, sets: 2 })
    a.gym = Array.from({ length: 6 }, (_, i) => log(addDays('2027-01-06', 7 * i), 'lower')); expect(nextGym(p, a, late, late, 'lower')).toMatchObject({ stage: 2, sets: 3 }); expect(nextGym(p, a, late, late, 'upper')).toMatchObject({ stage: 0 })
  })
  it('count for the week when done a day early, and are not asked for again', () => {
    const a = mixed(); a.gym = [log('2027-01-07', 'upper')]; const p = plan(a, '2027-01-07')
    expect(gymDay(p, a, '2027-01-08', '2027-01-07')!.done).toBe(true); expect(nextGym(p, a, '2027-01-07', '2027-01-07', 'upper')!.d).toBe('2027-01-15')
  })
  it('stay out of paused days, and lower body out of a race week', () => {
    const a = mixed(q => { q.plan.pauses = [{ from: '2027-01-11', to: '2027-01-17' }]; q.plan.races = [{ d: '2027-04-18', name: 'City run', km: 10, added: today }] }), p = plan(a)
    expect(gymDay(p, a, '2027-01-13', today)).toBe(null); expect(gymDay(p, a, '2027-04-14', today)).toBe(null); expect(gymDay(p, a, '2027-04-16', today)).toMatchObject({ part: 'upper', light: true })
  })
})

describe('one plan for runs, gym and rest', () => {
  const one = (km = 1200, f?: (a: AppState) => void) => state(a => { f?.(a); setPlan(a, plan(a), bestMix(0), km, [], today) })
  it('reaches the target with steps of at most 10%, and lighter weeks between', () => {
    for (const km of [900, 1200]) {
      const a = one(km), p = plan(a), out = outlook(p, a.settings, a.plan, [], today).forecast; expect(Math.abs(out - km), `${km}: ${out}`).toBeLessThan(8)
      let last = 0
      for (const w of p.weeks.slice(1, -1)) { if (w.light) { expect(w.km, w.start).toBeLessThan(last * 0.85); continue } if (last > 14) expect(w.km, w.start).toBeLessThanOrEqual(last * 1.1 + 0.5); last = w.km }
    }
  })
  it('does not promise a target the steps cannot reach', () => { const a = one(3000), p = plan(a); expect(outlook(p, a.settings, a.plan, [], today).forecast).toBeLessThan(2600); expect(p.weeks[1].km).toBeLessThan(20) })
  it('never makes a run more than 10% longer than the longest of the past 30 days, or half a kilometre when it is short', () => {
    const p = plan(one()), ran = [...p.byDate.values()].filter(x => x.km > 0).sort((a, b) => a.d.localeCompare(b.d))
    for (const x of ran.filter(v => v.d > '2027-02-01')) { const top = Math.max(...ran.filter(v => v.d < x.d && v.d >= addDays(x.d, -30)).map(v => v.km)); expect(x.km, x.d).toBeLessThanOrEqual(Math.max(top * 1.1, top < 5 ? top + 0.5 : 0) + 0.06) }
  })
  it('has no run after leg day or the long run, and keeps the MAF test away from leg day', () => {
    const a = one(), p = plan(a), m = mixOf(a.settings)!; expect(m).toEqual({ rest: 5, lower: 4, upper: 1, long: 0 })
    for (const x of p.byDate.values()) if (x.km > 0 && x.d >= '2027-01-04') { expect([4, 0], x.d).not.toContain(weekday(addDays(x.d, -1))); if (x.kind === 'test') expect(weekday(x.d)).toBe(3) }
  })
  it('takes up missed weeks by itself, without a jump', () => {
    const a = one(), late = '2027-02-15', p = plan(a, late), o = outlook(p, a.settings, a.plan, [], late); expect(o.behind).toBe(0); const w = p.weeks.find(x => x.start === late)!; expect(w.km).toBeLessThan(20); expect(o.forecast).toBeGreaterThan(900)
  })
  it('keeps days off and races, and clears distances set by hand', () => {
    const a = one(1200, q => { q.plan.rhythm = { main: 5, easy: 3, long: 8, from: today }; q.plan.overrides = { '2027-01-09': { kind: 'easy', km: 9 }, '2027-01-12': { kind: 'off', km: 0 } } }); expect(a.plan.overrides).toEqual({ '2027-01-12': { kind: 'off', km: 0 } }); expect(a.plan.rhythm).toBeUndefined(); expect(a.plan.climb?.was?.main).toBe(5); expect(a.settings.yearTarget).toBe(1200)
  })
  it('gives the legs one set less in the biggest week before a lighter one', () => {
    const a = one(); a.gym = Array.from({ length: 6 }, (_, i) => [log(addDays('2027-01-04', 7 * i), 'upper'), log(addDays('2027-01-07', 7 * i), 'lower')]).flat()
    const p = plan(a, '2027-02-15'), i = p.weeks.findIndex((w, k) => k > 7 && !w.light && p.weeks[k + 1]?.light), g = p.weeks[i].sessions.map(x => gymDay(p, a, x.d, '2027-02-15')).filter(x => x != null); expect(g.map(x => [x.part, x.sets, x.calm])).toEqual([['upper', 3, false], ['lower', 2, true]])
  })
})

describe('gym days in the rest of the app', () => {
  it('move with their day, and into a free day when you are busy', () => {
    const a = mixed(); swapGym(a.plan, a.settings, '2027-01-06', '2027-01-07'); expect([gymOn(a.settings, a.plan, '2027-01-06'), gymOn(a.settings, a.plan, '2027-01-07')]).toEqual([null, 'lower'])
    const b = mixed(), p = plan(b), fit = fitWeek(p, b.plan, '2027-01-04', new Set(['2027-01-06']), today, () => false, false, d => gymOn(b.settings, b.plan, d)); expect(fit.gyms).toEqual({ '2027-01-06': 'off', '2027-01-05': 'lower' }); expect(fit.set).toEqual({})
    const run = fitWeek(p, b.plan, '2027-01-04', new Set(['2027-01-07']), today, () => false, false, d => gymOn(b.settings, b.plan, d)); expect(run.set['2027-01-05']?.km).toBeGreaterThan(0); expect(run.gyms).toEqual({})
  })
  it('are not rest days, but earn the same points once logged', () => {
    const now = '2027-01-11', a = mixed(), c = () => ({ data: { activities: [], days: [], profile: {}, lastSync: null }, state: a, plan: plan(a, now), today: now })
    expect(restKept(c(), [], '2027-01-06')).toBe(false); expect(restKept(c(), [], '2027-01-05')).toBe(true); const before = points(c()).rest; a.gym = [log('2027-01-06', 'lower')]; expect(points(c()).rest).toBe(before + 10)
    expect(weekTasks(c(), weekStart('2027-01-06')).find(t => t.icon === 'gym')).toMatchObject({ goal: 2, now: 1 })
  })
  it('are in the morning and evening message and in the calendar file', () => {
    const a = mixed(), p = plan(a), c = (d: string) => ({ acts: [], days: [], state: a, plan: p, today: d }); expect(weekday('2027-01-06')).toBe(3)
    expect(morning(c('2027-01-06'))).toMatchObject({ title: 'Lower body today', url: '/#/gym' }); expect(morning(c('2027-01-05'))!.title).toBe('Day off today'); expect(evening(c('2027-01-05')).body).toContain('Tomorrow: lower body at the gym.')
    const text = ics(p, sessions(p, a.settings, a.plan), gearOf([], [], a.settings, today), a.plan, '2027-01-04', '2027-01-10', undefined, [gymDay(p, a, '2027-01-06', today)!]); expect(text).toContain('SUMMARY:Gym: lower body'); expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(5)
  })
})
