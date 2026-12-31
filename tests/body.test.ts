import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Day } from '../shared/types.ts'
import { addDays, range } from '../shared/dates.ts'
import { BODY, bodyRows, byWeekday, compare, latest, smooth, topDay } from '../shared/body.ts'
import { sampleData } from '../shared/sample.ts'

const today = '2026-12-31'
const days = (from: string, to: string, f: (d: string, i: number) => Partial<Day>): Day[] => range(from, to).map((d, i) => ({ d, ...f(d, i) }))

describe('health statistics', () => {
  it('averages per week and month, and says nothing from too few readings', () => {
    const xs = days('2026-11-30', '2026-12-13', (_, i) => (i < 7 ? { rhr: 50 + i } : i === 7 ? { rhr: 90 } : {})), w = bodyRows(xs, ['rhr'], 'week', '2026-11-30', '2026-12-13')
    expect(w.map(r => [r.from, r.v.rhr])).toEqual([['2026-11-30', 53], ['2026-12-07', null]])
    const m = bodyRows(xs, ['rhr'], 'month', '2026-11-30', today); expect(m.map(r => [r.key, r.v.rhr])).toEqual([['2026-11', null], ['2026-12', (51 + 52 + 53 + 54 + 55 + 56 + 90) / 7]])
  })
  it('one reading is enough for VO2 max and weight', () => expect(bodyRows([{ d: '2026-12-02', vo2: 41.5, kg: 80 }], ['vo2', 'kg'], 'month', '2026-12-01', today)[0].v).toEqual({ vo2: 41.5, kg: 80 }))
  it('leaves today out where the day is not over', () => {
    const xs = days('2026-12-30', today, d => ({ steps: d === today ? 12 : 9000, rhr: d === today ? 50 : 54 }))
    expect(latest(xs, 'steps', today)).toMatchObject({ d: '2026-12-30', v: 9000 }); expect(latest(xs, 'rhr', today)).toMatchObject({ d: today, v: 50 })
    expect(bodyRows(xs, ['steps'], 'day', '2026-12-30', today).map(r => r.v.steps)).toEqual([9000, null])
  })
  it('usual range is the 60 days before the reading, from ten readings on', () => {
    expect(latest(days(addDays(today, -9), today, () => ({ hrv: 60 })), 'hrv', today)!.lo).toBe(null)
    const x = latest(days(addDays(today, -100), today, (_, i) => ({ hrv: i < 40 ? 200 : i === 100 ? 10 : 60 })), 'hrv', today)!; expect([x.v, x.lo, x.hi]).toEqual([10, 60, 60])
  })
  it('compares with the same number of days before', () => {
    const xs = days(addDays(today, -59), today, (_, i) => ({ rhr: i < 30 ? 60 : 55 })); expect(compare(xs, 'rhr', addDays(today, -29), today)).toEqual({ now: 55, n: 30, was: 60 })
    expect(compare(xs, 'rhr', addDays(today, -59), today).was).toBe(null)
    expect(compare(xs.slice(20), 'rhr', addDays(today, -29), today).was).toBe(null)
  })
  it('vigorous minutes count twice, total calories need both parts', () => {
    const r = bodyRows([{ d: '2026-12-01', mod: 10, vig: 20, kRest: 2000 }], ['im', 'kAll'], 'day', '2026-12-01', '2026-12-02')[0].v; expect(r).toEqual({ im: 50, kAll: null })
  })
  it('weekdays start on Monday, records keep their day, the smooth line waits for three readings', () => {
    const xs = days('2026-12-21', '2026-12-27', (_, i) => ({ steps: 1000 * (i + 1) })); expect(byWeekday(xs, 'steps', '2026-12-21', today).map(x => [x.w, x.v])[0]).toEqual([1, 1000])
    expect(topDay(xs, 'steps', today)).toEqual({ d: '2026-12-27', v: 7000 }); expect(topDay(xs, 'steps', today, true)!.v).toBe(1000); expect(smooth([1, null, 3, 5])).toEqual([null, null, null, 3])
  })
  it('sample data fills every number', () => { const xs = sampleData(today).days; expect(BODY.filter(m => !latest(xs, m.id, today)).map(m => m.id)).toEqual(['nap']) })
})

describe('days from Garmin', async () => {
  const { dayOf, nightOf } = await import('../server/garmin.ts')
  it('reads a full day', () => expect(dayOf({
    calendarDate: '2027-03-10', movement: { steps: { goal: 8000, value: 9100, distanceInMeters: 7000 }, floorsAscended: { value: 6 } }, calories: { burnedResting: 1800, burnedActive: 400 }, heartRate: { minValue: 45, maxValue: 150, restingValue: 50 }, intensityMinutes: { goal: 150, moderate: 10, vigorous: 20 },
    stress: { avgLevel: 25, maxLevel: 80, restDurationInMillis: 30000000, lowStressDurationInMillis: 12000000, mediumStressDurationInMillis: 6000000, highStressDurationInMillis: 1000000 }, bodyBattery: { minValue: 20, maxValue: 90, chargedValue: 70, drainedValue: 65 }, respiration: { avgValue: 13, maxValue: 20, minValue: 9 }, pulseOx: { avgValue: 97, minValue: 88 },
  })).toEqual({ d: '2027-03-10', rhr: 50, hrMin: 45, hrMax: 150, stress: 25, stressMax: 80, calm: 30000, low: 12000, mid: 6000, high: 1000, bbMax: 90, bbMin: 20, bbUp: 70, bbDown: 65, resp: 13, respMin: 9, respMax: 20, spo2: 97, spo2Min: 88, steps: 9100, stepGoal: 8000, walked: 7000, floors: 6, kRest: 1800, kAct: 400, mod: 10, vig: 20, imGoal: 150 }))
  it('a day without the watch gives no zeros as readings', () => {
    const x = dayOf({ calendarDate: '2021-01-01', stress: { avgLevel: -1, maxLevel: -1, restDurationInMillis: 0 }, respiration: { avgValue: -1 }, movement: {}, pulseOx: {} }); expect(Object.entries(x).filter(([, v]) => v != null)).toEqual([['d', '2021-01-01']])
  })
  it('bedtime counts from midnight of the morning', () => {
    const at = (s: string) => Date.parse(`${s}:00Z`), n = (a: string) => nightOf({ calendarDate: '2026-12-30', sleepTimeSeconds: 1, sleepStartTimestampLocal: at(a), sleepEndTimestampLocal: at('2026-12-30T06:15') })
    expect(n('2026-12-29T23:30')).toMatchObject({ bed: -30, up: 375 }); expect(n('2026-12-30T01:10').bed).toBe(70)
  })
})

describe('older years', () => {
  beforeEach(() => { vi.resetModules() })
  const setup = async (fail?: () => boolean) => {
    const asked: [string, string][] = [], real = await vi.importActual<typeof import('../server/garmin.ts')>('../server/garmin.ts')
    vi.doMock('../server/garmin.ts', () => ({ ...real, activities: async () => ({ count: 1, items: [{ id: 1, name: 'Walk', sport: 'walk', typeKey: 'walking', start: '2025-01-15 07:00:00', km: 1, sec: 900 }] }), ages: async () => ({ age: 30 }), weights: async () => [],
      dayWindow: async (a: string, b: string) => { if (fail?.()) throw new real.GarminError('wait', 429); asked.push([a, b]); return range(a, b).map(d => ({ d, resp: 14 })) } }))
    const { syncOn } = await import('../server/sync.ts'), docs = new Map<string, unknown>()
    const s = { get: async <T,>(k: string) => (docs.has(k) ? structuredClone(docs.get(k)) as T : null), put: async (k: string, v: unknown) => { docs.set(k, structuredClone(v)) }, list: async (p: string) => [...docs.keys()].filter(k => k.startsWith(p)) }
    const all = async () => { for (let i = 0; i < 20; i++) if ((await syncOn(s, today, 60_000)).step === 'done') return; throw new Error('never done') }
    const stored = () => [...docs].filter(([k]) => k.startsWith('days_')).flatMap(([, v]) => v as Day[]).sort((a, b) => a.d.localeCompare(b.d))
    return { s, asked, all, stored, docs }
  }
  it('a new start reads back to the first activity, each day once', async () => {
    const t = await setup(); await t.all(); const xs = t.stored()
    expect(xs[0].d).toBe('2025-01-15'); expect(xs.length).toBe(range('2025-01-15', today).length); expect(t.asked.flatMap(([a, b]) => range(a, b)).length).toBe(xs.length)
    const n = t.asked.length; await t.all(); expect(t.asked.length).toBe(n)
  })
  it('days stored by an older version get the new numbers and keep the old ones', async () => {
    const t = await setup(); await t.s.put('meta', { full: true, daysThrough: today, lastSync: new Date().toISOString(), profile: {} }); await t.s.put('healthAt', Date.now()); await t.s.put('days_2026', [{ d: '2026-05-05', rhr: 51 }]); await t.s.put('acts_2026', [])
    await t.all(); expect(t.stored().find(d => d.d === '2026-05-05')).toEqual({ d: '2026-05-05', rhr: 51, resp: 14 })
  })
  it('stops when Garmin asks for a break and goes on later from there', async () => {
    let n = 0; const t = await setup(() => ++n === 17); await t.all() // 15 pieces for the first 400 days, then one older, then a refusal
    const back = (t.docs.get('meta') as { back: string }).back; expect(back > '2025-01-15').toBe(true)
    await t.all(); expect((t.docs.get('meta') as { back: string }).back).toBe(back)
    t.docs.delete('daysAfter'); await t.all(); expect(t.stored()[0].d).toBe('2025-01-15')
  })
})
