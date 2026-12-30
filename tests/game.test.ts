import { describe, expect, it } from 'vitest'
import { badges, gameStart, monthQuest, points, streak, weekTasks, type Ctx } from '../shared/game.ts'
import { buildPlan } from '../shared/plan.ts'
import { defaultState } from '../shared/defaults.ts'
import { recovery } from '../shared/recovery.ts'
import { progress, ROUTES } from '../shared/routes.ts'
import { sampleData } from '../shared/sample.ts'
import { addDays, range, weekStart } from '../shared/dates.ts'
import type { Activity, AppState, Day } from '../shared/types.ts'

const run = (d: string, km: number, bpm = 138): Activity => {
  const sec = km * 480, z = () => Array(80).fill(0), s = z(), w = z(), m = z()
  s[bpm - 100] = sec; w[bpm - 100] = sec - 360; m[bpm - 100] = (km * 1000 * (sec - 360)) / sec
  return { id: Number(d.replaceAll('-', '')) + km, name: 'r', sport: 'run', typeKey: 'running', start: d + ' 07:00:00', km, sec, hr: bpm, hist: { f: 100, s, w, m } }
}
const ctx = (runs: Activity[], days: Day[], today: string, st: AppState = defaultState()): Ctx =>
  ({ data: { activities: runs, days, profile: {}, lastSync: null }, state: st, today, plan: buildPlan(st.settings, st.plan, runs, today) })
const old = run('2026-12-20', 5)

describe('points', () => {
  it('starts in the week that leads into the year', () => expect(gameStart(2027)).toBe('2026-12-28'))
  it('gives one point a minute in the band', () => {
    expect(points(ctx([old, run('2027-01-05', 3)], [], '2027-01-05')).band).toBe(24)
    expect(points(ctx([old, run('2027-01-05', 3, 155)], [], '2027-01-05')).band).toBe(0)
  })
  it('gives nothing for distance beyond the safe limit', () => {
    expect(points(ctx([old, run('2027-01-05', 5.5)], [], '2027-01-05')).band).toBe(44)
    expect(points(ctx([old, run('2027-01-05', 10)], [], '2027-01-05')).band).toBe(44)
  })
  it('rewards a kept day off only once the day is over', () => {
    expect(points(ctx([old], [], '2027-01-04')).rest).toBe(0)
    expect(points(ctx([old], [], '2027-01-05')).rest).toBe(10)
    expect(points(ctx([old, run('2027-01-04', 3)], [], '2027-01-05')).rest).toBe(0)
  })
  it('claims come out of the balance', () => {
    const st = defaultState(); st.claims = [{ id: '1', name: 'x', cost: 15, d: '2027-01-05' }]
    const p = points(ctx([old], [], '2027-01-05', st)); expect(p.balance).toBe(p.earned - 15)
  })
})
describe('tasks', () => {
  it('goals do not move while the week is running', () => {
    const w = '2027-01-11', before = weekTasks(ctx([old], [], w), w).map(t => t.goal)
    const after = weekTasks(ctx([old, run('2027-01-12', 3), run('2027-01-13', 3)], [], '2027-01-14'), w)
    expect(after.map(t => t.goal)).toEqual(before); expect(after[1].now).toBe(2)
  })
  it('gym tasks appear only when gym is on', () => {
    const st = defaultState(), ids = (s: AppState) => range('2027-01-01', '2027-03-01').flatMap(d => weekTasks(ctx([old], [], d, s), weekStart(d)).map(t => t.icon))
    expect(ids(st)).not.toContain('gym'); st.settings.gym = true; expect(ids(st)).toContain('gym')
  })
  it('month quest asks for the month plan and a test near its date', () => {
    const q = monthQuest(ctx([old, run('2027-01-03', 5)], [], '2027-01-10'), 0)
    expect(q.parts[0].goal).toBe(85); expect(q.parts[1].done).toBe(true)
    expect(monthQuest(ctx([old, run('2027-01-20', 5)], [], '2027-01-21'), 0).parts[1].done).toBe(false)
  })
})
describe('streak, badges, route, recovery', () => {
  it('two passes per quarter, then the streak ends', () => {
    const good = (w: string) => [1, 2, 3, 4, 5, 6].map(i => run(addDays(w, i), 4))
    const runs = [old, ...good('2026-12-28'), ...good('2027-01-04')]
    expect(streak(ctx(runs, [], '2027-01-12')).count).toBe(2)
    expect(streak(ctx(runs, [], '2027-01-26'))).toMatchObject({ count: 2 })
    expect(streak(ctx(runs, [], '2027-02-02')).count).toBe(0)
  })
  it('counts past years for lifetime badges', () => {
    const b = badges(ctx([run('2021-01-03', 21.6), old], [], '2026-12-30')); expect(b.find(x => x.id === 'half')!.got).toBe('2021-01-03')
    expect(b.find(x => x.id === 'goal')!.got).toBe(null)
  })
  it('route landmarks rise and 1,200 km nearly finishes the Himalaya', () => {
    for (const r of ROUTES) r.marks.forEach((m, i) => i && expect(m.km).toBeGreaterThan(r.marks[i - 1].km))
    expect(progress(ROUTES[0], 1200).next!.name).toBe('Gulmarg'); expect(progress(ROUTES[0], 0).last.name).toBe('Chandigarh')
  })
  it('recovery says unknown without data and eases off when two signs are low', () => {
    const days: Day[] = range('2026-11-01', '2026-12-29').map((d, i) => ({ d, sleep: 25200, hrv: 60 + (i % 7), rhr: 58 + (i % 3) }))
    expect(recovery(days, '2026-12-30', 7).level).toBe('unknown')
    expect(recovery([...days, { d: '2026-12-30', sleep: 26000, hrv: 63, rhr: 58 }], '2026-12-30', 7).level).toBe('ready')
    expect(recovery([...days, { d: '2026-12-30', sleep: 16000, hrv: 45, rhr: 58 }], '2026-12-30', 7).level).toBe('rest')
  })
  it('sample data is the same every time', () => expect(sampleData('2026-12-30')).toEqual(sampleData('2026-12-30')))
})
