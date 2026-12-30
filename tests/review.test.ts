import { describe, expect, it } from 'vitest'
import type { Activity, AppState, Day } from '../shared/types.ts'
import { addDays, range } from '../shared/dates.ts'
import { defaultState } from '../shared/defaults.ts'
import { runsOf } from '../shared/maf.ts'
import { buildPlan } from '../shared/plan.ts'
import { asks, review, reviewWeek } from '../shared/review.ts'

// Monday 10 to Sunday 16 May 2027 is the week looked at. `slow` runs stay under the ceiling of 143.
const W = '2027-05-10', SUN = '2027-05-16', MON = '2027-05-17'
let id = 0
const act = (d: string, o: Partial<Activity> = {}): Activity => {
  const sec = o.sec ?? (o.km ?? 5) * 450, s = Array(80).fill(0); s[(o.hr ?? 138) - 100] = sec
  return { id: ++id, name: 'x', sport: 'run', typeKey: 'running', start: `${d} 06:00:00`, km: 5, sec, hr: 138, maxHr: 150, hist: { f: 100, s, w: s, m: s.map(v => v / 0.45) }, ...o } as Activity
}
const make = (today: string, o: { set?: (s: AppState) => void; acts?: Activity[]; days?: Day[] } = {}) => {
  const state = defaultState(); Object.assign(state.settings, { year: 2027, goalKm: 1200, started: '2027-01-01', offDays: [2], longDay: 0, sleepGoal: 7 }); o.set?.(state)
  const acts = [...(o.acts ?? [])].sort((a, b) => b.start.localeCompare(a.start)), plan = buildPlan(state.settings, state.plan, runsOf(acts), today)
  return { state, acts, days: o.days ?? [], plan, today }
}
/** Runs exactly as planned from `from` until the day before `to`. */
const follow = (from: string, to: string, hr = 138, f = 1) => { const p = make('2027-12-31').plan; return range(from, addDays(to, -1)).filter(d => p.byDate.get(d)?.km).map(d => act(d, { km: +(p.byDate.get(d)!.km * f).toFixed(1), hr })) }
const before = () => follow('2027-03-01', W)
const nights = (n: number, h = 7.5, to = SUN) => range(addDays(to, 1 - n), to).map(d => ({ d, sleep: h * 3600 }) as Day)

describe('which week', () => {
  it('is this week on Sunday, else the one before', () => {
    expect(reviewWeek(SUN)).toBe(W); expect(reviewWeek(MON)).toBe(W); expect(reviewWeek('2027-05-15')).toBe('2027-05-03'); expect(reviewWeek('2026-12-30')).toBe('2026-12-21')
  })
})

describe('one thing to fix', () => {
  it('keeps going after a good week', () => {
    const r = review(make(MON, { acts: [...before(), ...follow(W, MON)], days: nights(7) }), W)
    expect(r.fix.id).toBe('keep'); expect(asks(r)).toBe(false); expect(r.offer).toBeNull(); expect(r.well).toContain('You ran what you planned'); expect(r.under).toBe(r.runs); expect(r.open).toBe(false)
  })
  it('puts pain first and makes everything easy', () => {
    const acts = [...before(), ...follow(W, MON, 155)], ids = acts.filter(a => a.start.slice(0, 10) >= W).slice(0, 2).map(a => a.id)
    const r = review(make(MON, { acts, set: s => { s.feels = { [ids[0]]: { pain: 'knee', level: 3 } } as never } }), W)
    expect(r.fix.id).toBe('pain'); expect(r.offer!.to).toBeLessThan(r.offer!.from * 0.7); expect(r.offer!.days.every(x => !['tempo', 'test'].includes(x.kind))).toBe(true); expect(r.offer!.days.map(x => x.kind === 'off')).toEqual(r.offer!.days.map((_, i) => i < 2))
    const m = review(make(MON, { acts, set: s => { s.feels = { [ids[0]]: { pain: 'knee', level: 1 }, [ids[1]]: { pain: 'knee', level: 1 } } as never } }), W); expect(m.fix.id).toBe('pain'); expect(m.offer!.days.some(x => x.kind === 'off')).toBe(false)
  })
  it('sees a jump in load', () => {
    const r = review(make(MON, { acts: [...before(), ...follow(W, MON), act('2027-05-12', { sport: 'football', km: 0, sec: 9000, hr: 165 }), act('2027-05-14', { sport: 'football', km: 0, sec: 9000, hr: 165 })], days: nights(7) }), W)
    expect(r.load / r.usual).toBeGreaterThan(1.4); expect(r.fix.id).toBe('load'); expect(r.fix.text).toContain('other sports included'); expect(r.offer!.to).toBeLessThan(r.offer!.from)
  })
  it('asks for slower runs', () => {
    const r = review(make(MON, { acts: [...follow('2027-03-01', W, 155), ...follow(W, MON, 155)] }), W)
    expect(r.fix.id).toBe('easy'); expect(r.under).toBe(0); expect(r.offer!.title).toBe('Same time, slower pace')
  })
  it('starts gently after missed days', () => {
    const r = review(make(MON, { acts: [...before(), act(W, { km: 3 })] }), W)
    expect(r.fix.id).toBe('miss'); expect(r.offer).not.toBeNull()
  })
  it('asks for sleep, then for the watch, without touching the plan', () => {
    const acts = [...before(), ...follow(W, MON)]
    const a = review(make(MON, { acts, days: nights(6, 5.5) }), W); expect(a.fix.id).toBe('sleep'); expect(a.offer).toBeNull()
    const b = review(make(MON, { acts, days: nights(1) }), W); expect(b.fix.id).toBe('watch'); expect(b.fix.text).toContain('Only 1 of 7 nights was')
    expect(review(make(MON, { acts }), W).fix.text).toContain('No night was')
  })
  it('does not count a faster run or a race as too fast', () => {
    const acts = [...before(), act(W, { hr: 138 }), act('2027-05-12', { hr: 165 }), act('2027-05-13', { hr: 165 })]
    const r = review(make(MON, { acts, set: s => { s.plan.overrides['2027-05-12'] = { kind: 'tempo', km: 5 }; s.plan.overrides['2027-05-13'] = { kind: 'tempo', km: 5 } } }), W)
    expect(r.known).toBe(1); expect(r.fix.id).not.toBe('easy')
  })
})

describe('the offer', () => {
  const lazy = (today: string, set?: (s: AppState) => void, more: Activity[] = []) => make(today, { acts: [...before(), act(W, { km: 3 }), ...more], set })
  it('adds up, skips days off and starts today', () => {
    const c = lazy(MON), r = review(c, W), o = r.offer!, km = (d: string) => c.plan.byDate.get(d)!.km
    expect(o.from).toBeCloseTo(range(MON, addDays(MON, 6)).reduce((n, d) => n + km(d), 0)); expect(o.from - o.to).toBeCloseTo(o.days.reduce((n, x) => n + x.was.km - x.km, 0))
    expect(o.days.some(x => x.d === '2027-05-18')).toBe(false); expect(o.days.every(x => x.km < x.was.km && x.km >= 2)).toBe(true); expect(o.begun).toBe(false)
    const late = review(lazy('2027-05-20'), W).offer!; expect(late.begun).toBe(true); expect(late.days.every(x => x.d >= '2027-05-20')).toBe(true)
  })
  it('gives the plan the promised total', () => {
    const c = lazy(MON), o = review(c, W).offer!; for (const x of o.days) c.state.plan.overrides[x.d] = { kind: x.kind, km: x.km }
    const p = buildPlan(c.state.settings, c.state.plan, runsOf(c.acts), MON); expect(range(MON, addDays(MON, 6)).reduce((n, d) => n + p.byDate.get(d)!.km, 0)).toBeCloseTo(o.to)
  })
  it('leaves out a day already run', () => expect(review(lazy(MON, undefined, [act(MON)]), W).offer!.days.some(x => x.d === MON)).toBe(false))
  it('keeps days you set by hand and shows them', () => {
    const o = review(lazy(MON, s => { s.plan.overrides['2027-05-20'] = { kind: 'easy', km: 6 } }), W).offer!
    expect(o.kept).toEqual([{ d: '2027-05-20', kind: 'easy', km: 6 }]); expect(o.days.some(x => x.d === '2027-05-20')).toBe(false)
  })
  it('still knows the offer after a No, so you can look again', () => {
    const c = lazy(MON); c.state.reviews = { [W]: { d: MON, yes: false } }; expect(review(c, W).offer).not.toBeNull()
  })
  it('never shortens a race and names it', () => {
    const o = review(lazy(MON, s => { s.plan.races = [{ d: '2027-05-23', name: 'City 10K', km: 10, added: '2027-04-01' }] as never }), W).offer
    if (o) { expect(o.race).toBe('City 10K'); expect(o.days.some(x => x.d === '2027-05-23')).toBe(false) }
    const p = review(lazy(MON, s => { s.plan.races = [{ d: '2027-05-23', name: 'City 10K', km: 10, added: '2027-04-01' }] as never; s.plan.overrides['2027-05-19'] = { kind: 'easy', km: 5 } }), W).offer
    expect(p?.days.some(x => x.d === '2027-05-23') ?? false).toBe(false)
  })
  it('offers nothing in a paused week or for an older week', () => {
    expect(review(lazy(MON, s => { s.plan.pauses = [{ from: MON, to: addDays(MON, 6) }] }), W).offer).toBeNull()
    expect(review(lazy('2027-05-25'), W).offer).toBeNull()
  })
  it('works for the first days before the plan year', () => {
    const c = make('2026-12-30', { set: s => { s.settings.started = '2026-12-30' }, acts: [act('2026-12-22', { hr: 152 }), act('2026-12-25', { hr: 150 })] }), r = review(c, '2026-12-21')
    expect(r.whole).toBe(0); expect(r.planned).toBe(0); expect(r.fix.id).toBe('easy'); expect(r.offer!.begun).toBe(true); expect(r.offer!.days.map(x => x.d)).toContain('2026-12-31')
  })
})

describe('a week that is not over', () => {
  it('counts only days behind you', () => {
    const c = make('2027-05-13', { acts: [...before(), ...follow(W, '2027-05-13')], days: nights(3, 7.5, '2027-05-13') }), r = review(c, W)
    expect(r.open).toBe(true); expect(r.past).toBe(4); expect(r.planned).toBeLessThan(r.whole); expect(r.fix.id).toBe('keep'); expect(r.offer).toBeNull(); expect(r.well).toContain('You are on plan so far')
  })
  it('does not call the Sunday run missed before you go', () => {
    const r = review(make(SUN, { acts: [...before(), ...follow(W, SUN)], days: nights(6) }), W); expect(r.fix.id).toBe('keep'); expect(r.planned).toBeLessThan(r.whole)
  })
  it('stays silent on an empty first day', () => { const r = review(make(W), W); expect(r.fix.id).toBe('none'); expect(r.well).toEqual([]); expect(r.sleep).toBeNull(); expect(r.weight).toBeNull() })
})

describe('no data', () => {
  it('has no praise and no zeros for a week without anything', () => {
    const r = review(make('2027-01-02'), '2026-12-21'); expect(r.fix.id).toBe('none'); expect(asks(r)).toBe(false); expect(r.well).toEqual([]); expect(r.score).toBeNull(); expect(r.offer).toBeNull()
  })
})
