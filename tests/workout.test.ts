import { describe, expect, it } from 'vitest'
import { COOL, EASE, movesAt, nextSets, STAGES, WARM, type GymDay } from '../shared/gym.ts'
import { clockAt, easeSteps, keep, resume, steps, SWAP, weigh } from '../shared/workout.ts'

const d = '2027-01-07', day = (part: 'lower' | 'upper', stage: number): GymDay => ({ d, part, name: part, stage, no: 1, moves: movesAt(part, 1), sets: STAGES[stage].sets, small: STAGES[stage].small, min: 40, light: false, calm: false, done: false })
describe('guided workout', () => {
  it('goes through warm-up, every set once and cool-down, with no rest after the last set', () => {
    for (const part of ['lower', 'upper'] as const) for (let s = 0; s < STAGES.length; s++) {
      const g = day(part, s), sets = nextSets([], part, d, s, g.sets), all = steps(g, sets), mine = all.flatMap(x => (x.kind === 'set' ? [x] : []))
      expect(all.slice(0, WARM[part].length).every(x => x.kind === 'prep' && x.when === 'warm')).toBe(true); expect(all.slice(-COOL[part].length).every(x => x.kind === 'prep' && x.when === 'cool')).toBe(true)
      expect(mine.map(x => x.i)).toEqual(sets.map((_, i) => i)); expect(mine.every(x => sets[x.i].ex === x.m.ex && x.no <= x.of)).toBe(true); expect(mine.at(-1)!.rest).toBe(0); expect(mine.slice(0, -1).every(x => x.rest >= 45)).toBe(true)
      expect(all).toHaveLength(WARM[part].length + sets.length + COOL[part].length)
    }
    expect(easeSteps()).toHaveLength(EASE.length)
  })
  it('leaves out exercises it does not know', () => { const g = day('lower', 0); expect(steps(g, [{ ex: 'Leg press', reps: 8, kg: 40 }, { ex: 'Barbell squat', reps: 8, kg: 20 }]).filter(x => x.kind === 'set')).toMatchObject([{ i: 1, no: 1, of: 1 }]) })
  it('times both sides from the start alone', () => {
    const at = (s: number, each = true) => clockAt(30, each, 1000, 1000 + s * 1000)
    expect(at(0)).toEqual({ phase: 'one', left: 30 }); expect(at(29.5)).toEqual({ phase: 'one', left: 1 }); expect(at(30)).toEqual({ phase: 'swap', left: SWAP }); expect(at(30 + SWAP)).toEqual({ phase: 'two', left: 30 }); expect(at(60 + SWAP).phase).toBe('done')
    expect(at(30, false).phase).toBe('done'); expect(at(9999).phase).toBe('done'); expect(clockAt(30, false, 5000, 1000).left).toBe(30)
  })
  it('carries a weight to later sets that had the same one', () => {
    const s = (kg: number, ex = 'Goblet squat') => ({ ex, reps: 8, kg }); expect(weigh([s(5), s(5), s(7.5), s(5), s(5, 'Calf raise')], 1, 10).map(x => x.kg)).toEqual([5, 10, 7.5, 10, 5])
  })
  it('logs only the sets you did, and keeps the rest of an older log', () => {
    const s = nextSets([], 'upper', d, 0, 2); expect(keep(s, [])).toEqual([]); expect(keep(s, [0, 2])).toEqual([s[0], s[2]]); expect(keep(s, [0], true)).toEqual(s)
  })
  it('goes on only with the same day, the same workout and the same exercises', () => {
    const s = nextSets([], 'lower', d, 0, 2), x = JSON.stringify({ day: d, part: 'lower', id: 'a', at: 7, sets: s, did: [0], rest: null, ms: 1 }); expect(resume(x, d, 'lower', s)).toMatchObject({ at: 7, did: [0] })
    expect(resume(x, '2027-01-08', 'lower', s)).toBe(null); expect(resume(x, d, 'upper', s)).toBe(null); expect(resume(x, d, 'lower', s.slice(1))).toBe(null); expect(resume('{', d, 'lower', s)).toBe(null); expect(resume(null, d, 'lower', s)).toBe(null)
  })
})
