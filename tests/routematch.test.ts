import { describe, expect, it } from 'vitest'
import { beats, cells, changeOn, routes, sameRoute, signature } from '../shared/routematch.ts'
import type { Activity } from '../shared/types.ts'

const flat = (ps: number[][]) => ps.flat().map(Math.round)
const loop = (dx = 0, wave = 0.2, n = 200) => flat(Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI, k = 400 * (1 + wave * Math.sin(3 * t)); return [500 + dx + k * Math.cos(t), 500 + dx + k * 0.9 * Math.sin(t)] }))
const back = (s: number[]) => flat(Array.from({ length: s.length / 2 }, (_, i) => [s[s.length - 2 - i * 2], s[s.length - 1 - i * 2]]))
const line = flat(Array.from({ length: 60 }, (_, i) => [i * 17, i * 6]))
let id = 0
const run = (o: Partial<Activity> = {}): Activity => ({ id: ++id, name: 'r', sport: 'run', typeKey: 'running', start: `2026-${String((id % 12) + 1).padStart(2, '0')}-05 07:00:00`, km: 5, sec: 2000, hr: 150, sig: signature(loop()), ...o })

describe('same route', () => {
  it('finds a loop again when GPS moves it a little, and in the other direction', () => {
    expect(signature(loop())).toHaveLength(100); expect(sameRoute(signature(loop()), signature(loop(18)))).toBe(true); expect(signature(back(loop()))).toBe(signature(loop()))
  })
  it('tells other shapes apart, and never matches a run without an outline', () => {
    expect(sameRoute(signature(loop()), signature(line))).toBe(false); expect(sameRoute(signature(loop()), signature(loop(0, 0.75)))).toBe(false)
    for (const x of [null, undefined, [], [1, 2]]) expect(signature(x)).toBe(''); expect(sameRoute('', '')).toBe(false)
  })
  it('draws the same with few or many points', () => { expect(sameRoute(signature(loop(0, 0.2, 60)), signature(loop(0, 0.2, 300)))).toBe(true); expect(cells(signature(line)).every(([x, y]) => x >= 0 && x < 20 && y >= 0 && y < 20)).toBe(true) })
})
describe('groups', () => {
  it('keeps length and place apart, old to new, the most used first', () => {
    const a = [run({ start: '2026-03-01 07:00:00', place: undefined }), run({ start: '2025-01-01 07:00:00', km: 5.3 }), run({ start: '2026-05-01 07:00:00', place: 'Here' })], far = [run({ km: 10 }), run({ km: 10.4 })], there = run({ place: 'There' })
    const g = routes([...a, ...far, there, run({ sig: signature(line) }), run({ sig: undefined }), run({ sig: '' })])
    expect(g.map(x => x.runs.length)).toEqual([3, 2]); expect(g[0].runs.map(r => r.start.slice(0, 4))).toEqual(['2025', '2026', '2026']); expect(g[0].place).toBe('Here'); expect(g[1].km).toBeGreaterThan(9)
  })
  it('is quick with 700 runs', () => { const xs = Array.from({ length: 700 }, (_, i) => run({ sig: signature(loop(0, (i % 60) / 60)), km: 3 + (i % 9) })), t = performance.now(); routes(xs); expect(performance.now() - t).toBeLessThan(400) })
})
describe('then and now', () => {
  it('counts heartbeats per kilometre', () => { expect(beats(run())).toBeCloseTo(1000); expect(beats(run({ hr: undefined }))).toBe(null); expect(beats(run({ km: 0 }))).toBe(null) })
  it('compares the first and latest runs by their middle value', () => {
    const c = changeOn([150, 150, 220, 150, 150, 160, 135, 135, 135, 60, 135].map(hr => run({ hr })))!
    expect(c.then.n).toBe(5); expect(c.then.beats).toBeCloseTo(1000); expect(c.now.beats).toBeCloseTo(900); expect(c.pct).toBeCloseTo(-10)
  })
  it('needs two runs with heart rate', () => { expect(changeOn([run(), run({ hr: undefined })])).toBe(null); expect(changeOn([run(), run({ hr: 135 })])!.pct).toBeCloseTo(-10) })
})
