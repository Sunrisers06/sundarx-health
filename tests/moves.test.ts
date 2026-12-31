import { describe, expect, it } from 'vitest'
import { COOL, EASE, MORE, MOVES, WARM } from '../shared/gym.ts'
import { ACTS, draw, film } from '../src/moveposes.ts'

describe('animated exercises', () => {
  const names = [...MOVES.lower, ...MOVES.upper, ...MORE, ...WARM.lower, ...WARM.upper, ...COOL.lower, ...COOL.upper, ...EASE].map(x => x.ex)
  it('there is one for every exercise, warm-up and stretch, and none too many', () => { expect(names.filter(n => !ACTS[n])).toEqual([]); expect(Object.keys(ACTS).filter(n => !names.includes(n))).toEqual([]) })
  it('hands and feet reach their places, and nothing goes through the floor', () => {
    const bad = Object.entries(ACTS).flatMap(([ex, act]) => { const all = film(act).poses.map(p => draw(p, act)), miss = Math.max(...all.map(x => x.miss)), low = Math.max(...all.map(x => x.low)); return miss > 1.2 || low > 159.6 ? [`${ex}: short by ${miss.toFixed(1)}, lowest ${low.toFixed(1)}`] : [] }); expect(bad).toEqual([])
  })
  it('every round ends where it began, with times that only go up', () => { for (const [ex, act] of Object.entries(ACTS)) { const f = film(act); expect(f.times[0]).toBe(0); expect(f.times.at(-1)).toBe(1); expect(f.times.every((t, i) => !i || t >= f.times[i - 1]), ex).toBe(true); expect(f.poses.at(-1)).toEqual(f.poses[0]) } })
})
