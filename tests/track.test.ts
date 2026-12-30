import { describe, expect, it } from 'vitest'
import type { Activity, Day } from '../shared/types.ts'
import { addDays, range } from '../shared/dates.ts'
import { goalRange, planAt, reachOn, shoeOf, shoeUse, sleepHabit, tooFast, wearAgain, wearFrom, wearStop, weighed, weightRate } from '../shared/track.ts'

const run = (id: number, d: string, km = 5) => ({ id, name: 'Run', sport: 'run', typeKey: 'running', start: `${d} 07:00:00`, km, sec: 1800 }) as Activity
const A = { id: 'a', name: 'A', start: 100, limit: 600 }, B = { id: 'b', name: 'B', start: 0, limit: 500 }

describe('shoes', () => {
  const runs = [run(1, '2026-01-05'), run(2, '2026-02-10', 10), run(3, '2026-03-01', 8), run(4, '2026-03-20', 6)], wear = [{ d: '2026-02-01', id: 'a' }, { d: '2026-03-01', id: 'b' }]
  it('gives a run the pair worn from the latest day on, whatever the order they were written', () => {
    expect(runs.map(r => shoeOf({ wear }, r))).toEqual(['', 'a', 'b', 'b']); expect(runs.map(r => shoeOf({ wear: [...wear].reverse() }, r))).toEqual(['', 'a', 'b', 'b'])
  })
  it('lets one run have its own pair, or none', () => { expect(shoeOf({ wear, wore: { 4: 'a' } }, runs[3])).toBe('a'); expect(shoeOf({ wear, wore: { 4: '' } }, runs[3])).toBe('') })
  it('the later choice of the same day wins', () => expect(shoeOf({ wear: [{ d: '2026-02-01', id: 'a' }, { d: '2026-02-01', id: 'b' }] }, runs[1])).toBe('b'))
  it('adds the distance before the app, and leaves nothing out after a switch', () => {
    const u = shoeUse({ wear, shoes: [A, B] }, runs, '2026-03-21'); expect(u.map(x => [x.shoe.id, x.km, x.runs, x.now])).toEqual([['b', 14, 2, true], ['a', 110, 1, false]]); expect(u[0].last).toBe('2026-03-20'); expect(u[0].weeks).toBe(Math.round(486 / (14 / 6)))
  })
  it('puts a retired pair last, keeps its distance and never calls it worn', () => {
    const u = shoeUse({ wear: [{ d: '2026-01-01', id: 'b' }, { d: '2026-03-21', id: '' }], shoes: [{ ...B, gone: '2026-03-20' }, A] }, [...runs, run(5, '2026-03-25', 50)], '2026-03-26')
    expect(u.map(x => x.shoe.id)).toEqual(['a', 'b']); expect(u[1]).toMatchObject({ km: 29, now: false })
  })
  it('gives no weeks past the limit or without recent runs', () => { expect(shoeUse({ shoes: [{ ...A, start: 700 }], wear: [{ d: '2026-01-01', id: 'a' }] }, runs, '2026-03-21')[0].weeks).toBe(null); expect(shoeUse({ shoes: [A] }, [], '2026-03-21')[0]).toMatchObject({ km: 100, runs: 0, last: null, weeks: null }) })
  it('stops, starts again and moves to another pair without losing later runs', () => {
    const today = '2026-03-20', next = run(9, '2026-04-01'), w = [{ d: '2026-01-01', id: 'a' }], off = wearStop(w, 'a', today)
    expect(shoeOf({ wear: off }, run(8, today))).toBe('a'); expect(shoeOf({ wear: off }, next)).toBe('')
    expect(wearAgain(off, 'a', today)).toEqual(w); expect(shoeOf({ wear: wearFrom(off, 'b', today) }, next)).toBe('b')
    expect(wearStop(w, 'b', today)).toEqual(w); expect(shoeOf({ wear: wearAgain(wearFrom(off, 'b', today), 'a', today) }, next)).toBe('b')
  })
  it('works with nothing saved', () => { expect(shoeUse({}, runs, '2026-03-21')).toEqual([]); expect(shoeOf({}, runs[0])).toBe('') })
})

describe('weight', () => {
  const day = (d: string, kg?: number) => ({ d, kg }) as Day
  it('puts your own reading over the watch and sorts by day', () => { const w = weighed([day('2026-03-02', 80), day('2026-03-01', 81), day('2026-03-03')], [{ d: '2026-03-02', kg: 79 }]); expect(w.map(x => [x.d, x.kg, x.mine])).toEqual([['2026-03-01', 81, false], ['2026-03-02', 79, true]]) })
  it('is empty without readings', () => { expect(weighed([], undefined)).toEqual([]); expect(weightRate([], '2026-03-01')).toBe(null) })
  it('smooths daily noise but follows after a long gap', () => { const w = weighed([day('2026-01-01', 80), day('2026-01-02', 83), day('2026-06-01', 76)], []); expect(w[1].trend).toBeLessThan(80.5); expect(w[2].trend).toBeCloseTo(76, 1) })
  it('stays close to steady weekly readings', () => { const w = weighed([], [0, 7, 14, 21, 28].map(n => ({ d: addDays('2026-01-01', n), kg: 86 - (n / 7) * 0.5 }))); expect(w.at(-1)!.trend - w.at(-1)!.kg).toBeLessThan(0.3) })
  it('finds the pace over uneven gaps', () => { const at = [0, 1, 9, 10, 30, 35], w = weighed([], at.map(n => ({ d: addDays('2026-01-01', n), kg: 80 - (n / 7) * 0.4 }))); expect(weightRate(w, '2026-02-05')).toBeCloseTo(-0.4, 5) })
  it('says nothing with too few, too close or old readings', () => {
    const w = (ns: number[]) => weighed([], ns.map(n => ({ d: addDays('2026-01-01', n), kg: 80 }))); expect(weightRate(w([0, 30]), '2026-02-01')).toBe(null); expect(weightRate(w([0, 5, 9]), '2026-01-20')).toBe(null); expect(weightRate(w([0, 10, 20]), '2026-08-01')).toBe(null)
  })
  it('keeps a goal within a tenth and warns above 1% a week', () => { expect(goalRange(86.2)).toEqual({ min: 78, max: 94.5 }); expect(tooFast(-0.9, 86)).toBe(true); expect(tooFast(-0.8, 86)).toBe(false); expect(tooFast(1.5, 86)).toBe(false); expect(tooFast(null, 86)).toBe(false) })
  it('draws the plan up to the goal and not past it', () => {
    const a = { goal: 84, from: 86, d: '2026-01-01', rate: 0.5 }; expect(planAt(a, '2025-12-31')).toBe(null); expect(planAt(a, '2026-01-08')).toBe(85.5); expect(planAt(a, '2026-12-01')).toBe(84); expect(planAt({ ...a, goal: 88 }, '2026-12-01')).toBe(88)
    expect(reachOn(86, 84, 0.5, '2026-01-01')).toBe('2026-01-29'); expect(reachOn(84, 84, 0.5, '2026-01-01')).toBe('2026-01-01'); expect(reachOn(86, 84, 0, '2026-01-01') > '2026-06-01').toBe(true)
  })
})

describe('sleep habit', () => {
  const today = '2026-12-30', nights = (ds: string[], h = 7) => ds.map(d => ({ d, sleep: h * 3600 }) as Day)
  it('shows five whole weeks and the days still ahead', () => { const h = sleepHabit([], 7, today); expect(h.nights.length).toBe(35); expect(h.nights[0].d).toBe('2026-11-30'); expect(h.nights.filter(n => n.state === 'ahead').length).toBe(4); expect(h).toMatchObject({ got: 0, good: 0, row: 0, week: 0, of: 3 }) })
  it('counts nights in a row, also before today is synced', () => { expect(sleepHabit(nights(range('2026-12-27', '2026-12-30')), 7, today).row).toBe(4); expect(sleepHabit(nights(range('2026-12-27', '2026-12-29')), 7, today).row).toBe(3); expect(sleepHabit(nights(['2026-12-28']), 7, today).row).toBe(0) })
  it('tells good from short nights', () => { const h = sleepHabit([...nights(['2026-12-29']), ...nights(['2026-12-30'], 5)], 7, today); expect(h).toMatchObject({ got: 2, good: 1, week: 2 }); expect(h.nights.at(-5)!.state).toBe('short') })
})
