import { describe, expect, it } from 'vitest'
import { buildPlan, freeze } from '../shared/plan.ts'
import { CHOICES, coachNotes, extraOn, gearOf, ics, INFO, lighter, loadOf, paceAt, phaseOf, project, sessions, stepLine, weekSums, workOn, workout, type Gear } from '../shared/coach.ts'
import { defaultState } from '../shared/defaults.ts'
import { sampleData } from '../shared/sample.ts'
import { addDays, diffDays, weekStart, weekday } from '../shared/dates.ts'
import { mafTrend, runsOf } from '../shared/maf.ts'
import type { Activity, PlanEdits, RaceDay, Settings, WorkId } from '../shared/types.ts'

const st = defaultState(), today = '2026-12-30', g: Gear = { ceil: 143, pace: 450, guess: false, rest: 53, max: 189 }
const run = (d: string, km: number, bpm = 138): Activity => { const sec = km * 450, n = 80, s = Array(n).fill(0), m = Array(n).fill(0); s[bpm - 100] = sec; m[bpm - 100] = km * 1000; return { id: Number(d.replaceAll('-', '')), name: 'r', sport: 'run', typeKey: 'running', start: d + ' 07:00:00', km, sec, hr: bpm, hist: { f: 100, s, w: [...s], m } } }
const hist = [run('2026-12-08', 6), run('2026-12-22', 5), run('2026-12-25', 5)]
const make = (p: Partial<PlanEdits> = {}, o: Partial<Settings> = {}, runs = hist, t = today) => { const s = { ...st.settings, ...o }, e = { ...st.plan, ...p }, plan = buildPlan(s, e, runs, t); return { s, e, plan, ids: sessions(plan, s, e) } }
const race = (d: string, km = 10, o: Partial<RaceDay> = {}): RaceDay => ({ d, km, name: 'City run', added: today, ...o })

describe('sessions', () => {
  it('steps always add up to the planned distance, for every kind and length', () => {
    for (const id of Object.keys(INFO) as WorkId[]) if (id !== 'off') for (const km of [2, 2.5, 3, 3.5, 5, 8, 12, 21.1]) {
      const w = workout(id, km, g)
      expect(w.steps.reduce((n, t) => n + t.km, 0), `${id} ${km}`).toBeCloseTo(km, 1)
      for (const t of w.steps) { expect(t.km, `${id} ${km} ${t.name}`).toBeGreaterThan(0); expect(t.min).toBeGreaterThan(0); expect(t.hi).toBeGreaterThan(t.lo) }
      expect(w.min).toBe(w.steps.reduce((n, t) => n + t.min, 0))
    }
  })
  it('only faster runs and races go over the ceiling', () => {
    for (const id of Object.keys(INFO) as WorkId[]) for (const km of [2, 3.5, 9]) { const top = Math.max(0, ...workout(id, km, g).steps.map(t => t.hi)); if (['reps', 'blocks', 'steady', 'race'].includes(id)) expect(top).toBeGreaterThan(143); else expect(top, id).toBeLessThanOrEqual(143) }
  })
  it('pace gets faster and load gets higher with the heart rate', () => {
    expect(paceAt(g, 138)).toBeCloseTo(450); expect(paceAt(g, 150)).toBeLessThan(450); expect(paceAt(g, 125)).toBeGreaterThan(450); expect(loadOf(g, 150, 30)).toBeGreaterThan(loadOf(g, 130, 30))
  })
  it('a race follows the time you want', () => { const w = workout('race', 10, g, 3600); expect(Math.abs(w.min - 60)).toBeLessThanOrEqual(1) })
  it('an off day has no steps', () => { expect(workout('off', 0, g)).toMatchObject({ min: 0, load: 0, steps: [] }) })
})

describe('the coach plan', () => {
  const { s, e, plan, ids } = make(), days = [...plan.byDate.values()]
  it('names a fitting session for every day and never changes a distance', () => {
    for (const x of days) { const id = ids.get(x.d)!; expect(id, x.d).toBeTruthy(); const can = CHOICES[x.kind]; if (can) expect(can).toContain(id); else expect(id).toBe(x.kind) }
    expect(Math.abs(plan.total - 1200)).toBeLessThan(6)
  })
  it('puts a recovery run after every long run and test, and keeps lighter weeks plain', () => {
    for (const x of days.filter(v => !v.pre && v.kind === 'easy')) if (['long', 'test'].includes(plan.byDate.get(addDays(x.d, -1))?.kind ?? '')) expect(ids.get(x.d), x.d).toBe('recovery')
    for (const w of plan.weeks.filter(v => v.light)) for (const x of w.sessions) expect(['easy', 'recovery', 'long', 'test', 'off']).toContain(ids.get(x.d))
  })
  it('has at most one special easy run a week', () => { for (const w of plan.weeks) expect(w.sessions.filter(x => ['strides', 'hills', 'progress'].includes(ids.get(x.d)!)).length).toBeLessThanOrEqual(1) })
  it('keeps a session you picked, and drops it when the kind of day changes', () => {
    const d = days.find(x => x.kind === 'easy' && x.d > '2027-02-01')!.d
    expect(make({ works: { [d]: 'hills' } }).ids.get(d)).toBe('hills'); expect(make({ works: { [d]: 'steady' } }).ids.get(d)).not.toBe('steady')
    expect(make({ works: { [d]: 'hills' }, overrides: { [d]: { kind: 'off', km: 0 } } }).ids.get(d)).toBe('off')
  })
  it('sums weeks to the same distance as the planner', () => {
    const sums = weekSums(plan, ids, g, s, e); expect(sums.length).toBe(plan.weeks.length)
    for (const w of sums.slice(1, -1)) { expect(w.km).toBeCloseTo(w.week.km, 5); expect(w.min).toBeGreaterThan(0); expect(w.easy).toBeLessThanOrEqual(1) }
    expect(phaseOf(plan.weeks[0].start, 2027)).toBe(0); expect(phaseOf(plan.weeks.at(-1)!.start, 2027)).toBe(3)
  })
  it('places strength away from hard runs, twice in a normal week', () => {
    for (const w of plan.weeks.slice(1, -1)) {
      const strong = w.sessions.filter(x => extraOn(w, x.d, s)?.name.startsWith('Strength')); expect(strong.length, w.start).toBe(w.light ? 1 : 2)
      for (const x of strong) expect(['long', 'test', 'race']).not.toContain(plan.byDate.get(addDays(x.d, 1))?.kind)
    }
    expect(extraOn(plan.weeks[3], plan.weeks[3].sessions[0].d, { ...s, extras: false })).toBe(null)
  })
  it('carries fitness on from today and stays finite', () => {
    const p = project([{ d: today, load: 0, fitness: 24, fatigue: 6, form: 18 }], plan, ids, g, e, hist, today, '2027-12-31')
    expect(p.length).toBe(diffDays(today, '2027-12-31')); expect(p.every(x => Number.isFinite(x.fitness) && x.fitness > 0)).toBe(true); expect(project([], plan, ids, g, e, hist, '2027-12-31', '2027-12-31')).toEqual([])
  })
})

describe('races', () => {
  const free = make()
  it('sets the race day and makes the weeks around it lighter, nothing else', () => {
    const r = race('2027-06-13'), n = make({ races: [r] }), at = (p: typeof n, d: string) => p.plan.weeks.find(w => w.start === weekStart(d))!
    expect(n.plan.byDate.get(r.d)).toMatchObject({ kind: 'race', km: 10 }); expect(n.ids.get(r.d)).toBe('race')
    expect(at(n, r.d).near).toBe('race'); expect(at(n, r.d).km - 10).toBeLessThan(at(free, r.d).km * 0.6); expect(at(n, r.d).sessions.some(x => x.kind === 'long' || x.kind === 'test')).toBe(false)
    expect(at(n, '2027-06-02').near).toBe('taper'); expect(at(n, '2027-06-02').km).toBeLessThan(at(free, '2027-06-02').km * 0.8); expect(at(n, '2027-06-16').near).toBe('after')
    for (const w of n.plan.weeks.filter(v => v.start < '2027-05-31')) expect(w.sessions.map(x => [x.kind, x.km])).toEqual(at(free, w.start).sessions.map(x => [x.kind, x.km]))
  })
  it('can stand on a day off, and disappears while the plan is paused', () => {
    const d = [...free.plan.byDate.values()].find(x => x.kind === 'off' && x.d > '2027-05-01')!.d
    expect(make({ races: [race(d, 5)] }).plan.byDate.get(d)!.kind).toBe('race')
    expect(make({ races: [race(d, 5)], pauses: [{ from: addDays(d, -2), to: addDays(d, 2) }] }).plan.byDate.get(d)!.kind).toBe('off')
  })
  it('added or removed mid-year, never rewrites the days behind you', () => {
    const now = '2027-06-09', runs = sampleData(now).activities, e = structuredClone(st.plan), before = buildPlan(st.settings, e, runs, now), shape = (p: typeof before) => [...p.byDate.values()].filter(x => x.d < now).map(x => [x.d, x.kind, x.km])
    const a = structuredClone(e); freeze(before, a, st.settings, now); a.races = [race('2027-06-12', 21.1, { added: now }), race('2027-06-27', 10, { added: now })]
    const mid = buildPlan(st.settings, a, runs, now); expect(shape(mid)).toEqual(shape(before)); expect(mid.byDate.get('2027-06-12')!.kind).toBe('race')
    const later = '2027-07-08', done = buildPlan(st.settings, a, runs, later), b = structuredClone(a); freeze(done, b, st.settings, later); b.races = []
    const past = (p: typeof done) => [...p.byDate.values()].filter(x => x.d < later).map(x => [x.d, x.kind, x.km]); expect(past(buildPlan(st.settings, b, runs, later))).toEqual(past(done))
  })
  it('warns when the long run is too short for it', () => {
    const n = make({ races: [race('2027-04-11', 42.2)] }), notes = coachNotes({ acts: hist, days: [], s: n.s, edits: n.e, plan: n.plan, today }); expect(notes[0]).toMatchObject({ id: 'race', tone: 'watch' })
  })
})

describe('coach notes and calendar', () => {
  it('sees runs that were too hard, and ones that were easy', () => {
    const f = (bpm: number) => coachNotes({ acts: ['2026-12-20', '2026-12-22', '2026-12-25'].map(d => run(d, 5, bpm)), days: [], s: st.settings, edits: st.plan, plan: make().plan, today }).find(n => n.id === 'easy')!
    expect(f(155).tone).toBe('watch'); expect(f(138).tone).toBe('good')
  })
  it('makes no claim about MAF pace from a few minutes in the band', () => { expect(mafTrend([run('2026-12-22', 1), run('2026-11-10', 5)], 143, today)).toMatchObject({ now: null, improving: false }) })
  it('shortens only the days ahead', () => { const now = '2027-02-11', p = make({}, {}, hist, now).plan, xs = lighter(p, now); expect(xs.length).toBeGreaterThan(1); for (const x of xs) { expect(x.d >= now).toBe(true); expect(x.km).toBeLessThanOrEqual(p.byDate.get(x.d)!.km) } })
  it('writes a calendar file other apps accept', () => {
    const n = make({ races: [race('2027-01-17', 5, { name: 'Run; fast, far' })] }), text = ics(n.plan, n.ids, g, n.e, today, '2027-01-31'), lines = text.split('\r\n')
    expect(lines[0]).toBe('BEGIN:VCALENDAR'); expect(lines.at(-2)).toBe('END:VCALENDAR'); expect(Math.max(...lines.map(l => new TextEncoder().encode(l).length))).toBeLessThanOrEqual(75)
    expect(text.match(/BEGIN:VEVENT/g)!.length).toBe([...n.plan.byDate.values()].filter(x => x.d >= today && x.d <= '2027-01-31' && x.km > 0).length); expect(text).toContain('SUMMARY:Run\\; fast\\, far\\, 5 km')
    expect(stepLine(workout('easy', 3, g).steps[0])).toMatch(/^Warm-up: \d+ min, 113–133 bpm, about \d+:\d\d \/km$/)
  })
  it('can give runs a time and an alarm', () => {
    const n = make({}), text = ics(n.plan, n.ids, g, n.e, today, '2027-01-31', '06:30'), runs = text.match(/BEGIN:VEVENT/g)!.length
    expect(text.match(/DTSTART:\d{8}T063000\r\n/g)).toHaveLength(runs); expect(text.match(/TRIGGER:-PT15M/g)).toHaveLength(runs); expect(text).not.toContain('VALUE=DATE'); expect(text.match(/BEGIN:VALARM/g)).toHaveLength(runs)
    expect(text.indexOf('SUMMARY')).toBeLessThan(text.indexOf('BEGIN:VALARM'))
  })
  it('reads its numbers from the runner', () => { const x = gearOf(sampleData(today).activities, [], st.settings, today); expect(x.ceil).toBe(143); expect(x.pace).toBeGreaterThan(200); expect(workOn(make().plan.byDate.get('2027-01-01')!, make().ids, x, st.plan).min).toBeGreaterThan(5); expect(runsOf(hist).length).toBe(3); expect(weekday('2027-01-03')).toBe(0) })
})
