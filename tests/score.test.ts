import { describe, expect, it } from 'vitest'
import type { Activity, Feel, Stream } from '../shared/types.ts'
import { effortWord, overs, pains, scoreRun, serious } from '../shared/score.ts'

/** A run with so many minutes below, inside and above the band of a 143 ceiling. */
const run = (below: number, band: number, above: number, o: Partial<Activity> = {}): Activity => {
  const s = Array(80).fill(0); s[120 - 100] = below * 60; s[138 - 100] = band * 60; s[155 - 100] = above * 60
  return { id: 1, name: 'Run', sport: 'run', typeKey: 'running', start: '2027-01-06 06:00:00', km: 5, sec: (below + band + above) * 60, hr: 138, hist: { f: 100, s }, ...o } as Activity
}
const work = (over = {}) => ({ id: 'easy', easy: 1, min: 40, ...over }) as never

describe('run score', () => {
  it('gives full marks to a calm run of the planned distance', () => {
    const s = scoreRun(run(15, 25, 0), 143, { km: 5, done: 5, work: work() })!
    expect(s.total).toBe(100); expect(s.word).toBe('Excellent'); expect(s.planned).toBe(5)
  })
  it('falls as more of the run is over the ceiling', () => {
    const t = [0, 10, 20, 40].map(a => scoreRun(run(0, 40 - a, a), 143, { km: 5, done: 5, work: work() })!.total)
    expect(t).toEqual([...t].sort((a, b) => b - a)); expect(t[3]).toBeLessThan(50)
  })
  it('counts all kilometres of the day, short and long', () => {
    const at = (done: number) => scoreRun(run(15, 25, 0), 143, { km: 5, done, work: work() })!.parts.find(p => p.id === 'km')!.got
    expect(at(5)).toBe(25); expect(at(2.5)).toBeLessThan(15); expect(at(9)).toBeLessThan(5)
  })
  it('scores heart rate alone when nothing was planned', () => {
    const s = scoreRun(run(15, 25, 0), 143, null)!
    expect(s.parts.map(p => p.id)).toEqual(['heart', 'band']); expect(s.total).toBe(100); expect(s.planned).toBeNull()
  })
  it('wants the hard minutes on a faster day', () => {
    const w = work({ id: 'tempo', easy: 0.5, min: 40 })
    expect(scoreRun(run(10, 10, 20), 143, { km: 5, done: 5, work: w })!.total).toBeGreaterThan(scoreRun(run(20, 20, 0), 143, { km: 5, done: 5, work: w })!.total)
  })
  it('gives no score to races, other sports or runs without heart rate', () => {
    expect(scoreRun(run(5, 5, 30), 143, { km: 5, done: 5, work: work({ id: 'race' }) })).toBeNull()
    expect(scoreRun(run(5, 5, 5, { sport: 'football' as never }), 143)).toBeNull()
    expect(scoreRun(run(5, 5, 5, { hist: undefined, hr: undefined }), 143)).toBeNull()
  })
})

describe('stretches over the ceiling', () => {
  const stream = (hr: (number | null)[]) => ({ t: hr.map((_, i) => i * 10), hr, v: hr.map(() => 3), dist: hr.map((_, i) => i * 30), alt: [] }) as unknown as Stream
  it('joins short dips, drops blips and tells the pace before', () => {
    const xs = overs(stream([...Array(12).fill(135), 146, 150, 141, 147, 148, ...Array(8).fill(138), 145, ...Array(8).fill(138)]), 143)
    expect(xs).toHaveLength(1); expect(xs[0].from).toBe(120); expect(xs[0].top).toBe(150); expect(xs[0].pace).toBeCloseTo(333, 0)
  })
  it('finds nothing in an easy or empty run', () => { expect(overs(stream(Array(20).fill(130)), 143)).toEqual([]); expect(overs(stream(Array(20).fill(null)), 143)).toEqual([]) })
})

describe('how it felt', () => {
  const at = (id: number, d: string) => ({ ...run(1, 1, 0), id, start: `${d} 06:00:00` }), acts = [at(1, '2027-01-04'), at(2, '2027-01-06'), at(3, '2027-01-08')]
  it('adds up pain by place, worst first', () => {
    const feels: Record<string, Feel> = { 1: { effort: 4, pain: 'knee', level: 1 }, 2: { effort: 5, pain: 'knee', level: 1 }, 3: { effort: 5, pain: 'calf', level: 3 } }
    const p = pains(acts, feels, '2027-01-01', '2027-01-10')
    expect(p.map(x => [x.spot, x.n])).toEqual([['calf', 1], ['knee', 2]]); expect(p.every(serious)).toBe(true)
    expect(pains(acts, feels, '2027-01-07', '2027-01-10')).toHaveLength(1); expect(pains(acts, undefined, '2027-01-01', '2027-01-10')).toEqual([])
  })
  it('does not worry about one mild ache', () => expect(pains(acts, { 1: { pain: 'foot', level: 1 } }, '2027-01-01', '2027-01-10').some(serious)).toBe(false))
  it('has a word for every effort', () => expect([1, 4, 6, 8, 10].map(effortWord)).toEqual(['Very easy', 'Easy', 'Medium', 'Hard', 'All out']))
})
