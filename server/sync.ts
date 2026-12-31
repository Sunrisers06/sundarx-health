import type { Activity, Day, Stream } from '../shared/types.ts'
import { addDays, localToday, range } from '../shared/dates.ts'
import { byYear, meta, sportOf } from '../shared/data.ts'
import * as garmin from './garmin.ts'
import type { Store } from '../shared/store.ts'
import { signature } from '../shared/routematch.ts'
import { FLOW_V, flowOf } from '../shared/mafview.ts'

const HISTORY = 400 // days of health data to import
export interface Progress { step: 'activities' | 'health' | 'runs' | 'done'; done: number; total: number; lastSync: string | null }

async function merge<T>(s: Store, prefix: string, items: T[], id: (x: T) => string | number, year: (x: T) => string) {
  const groups = Map.groupBy(items, year)
  for (const [y, xs] of groups) {
    const old = new Map((await s.get<T[]>(prefix + y) ?? []).map(x => [id(x), x]))
    for (const x of xs) old.set(id(x), { ...old.get(id(x)), ...x })
    await s.put(prefix + y, [...old.values()])
  }
}
const saveActs = (s: Store, xs: Activity[]) => merge(s, 'acts_', xs, a => a.id, a => a.start.slice(0, 4))
const saveDays = (s: Store, xs: Day[]) => merge(s, 'days_', xs, x => x.d, x => x.d.slice(0, 4))

/** Works for a few seconds, saves, and reports. The page calls again until it is done, so a page can show how far it is. */
async function step(s: Store, today: string, fresh: number): Promise<Progress> {
  const m = await meta(s), until = Date.now() + 8000
  if (!m.lastSync || !m.full || Date.now() - Date.parse(m.lastSync) > fresh) {
    const known = new Set((await byYear<Activity>(s, 'acts_')).map(a => a.id))
    for (let start = 0; ; start += 100) {
      const p = await garmin.activities(start)
      await saveActs(s, p.items)
      if (p.fullName) m.profile.fullName = p.fullName
      if (p.count < 100 || (m.full && p.items.some(a => known.has(a.id)))) break
    }
    m.full = true; m.lastSync = new Date().toISOString()
    m.profile.age = await garmin.age(addDays(today, -1)) ?? m.profile.age
    await s.put('meta', m)
  }
  const first = addDays(today, -HISTORY)
  let from = m.daysThrough ? addDays(m.daysThrough, -2) : first // the last days may still change
  if (m.daysThrough !== today || !(await s.get('healthAt')) || Date.now() - (await s.get<number>('healthAt'))! > fresh) {
    while (from <= today) {
      const to = addDays(from, 27) < today ? addDays(from, 27) : today
      await saveDays(s, await garmin.dayWindow(from, to))
      m.daysThrough = to; await s.put('meta', m)
      from = addDays(to, 1)
      if (Date.now() > until && from <= today) return { step: 'health', done: range(first, to).length, total: HISTORY + 1, lastSync: m.lastSync }
    }
    await saveDays(s, await garmin.weights(first, today))
    await s.put('healthAt', Date.now())
  }
  if (!(await fillSigs(s, until))) return { step: 'runs', done: 0, total: 0, lastSync: m.lastSync }
  const want = (await byYear<Activity>(s, 'acts_')).filter(a => a.sport === 'run').sort((a, b) => b.start.localeCompare(a.start))
  const todo = want.filter(a => a.hist === undefined || (a.hist && a.hist.v !== garmin.HIST_V) || a.paces === undefined)
  let n = 0, rest = Date.now() < (await s.get<number>('filesAfter') ?? 0)
  // When Garmin asks for a break, everything else is already saved. The files go on after twenty minutes.
  for (const a of rest ? [] : todo) {
    if (Date.now() > until) break
    try { await readRun(s, a); n++ } catch (e) {
      if (!(e instanceof garmin.GarminError) || e.status !== 429) throw e
      await s.put('filesAfter', Date.now() + 20 * 60_000); rest = true; break
    }
  }
  const left = todo.length - n
  return { step: left && !rest ? 'runs' : 'done', done: want.length - left, total: want.length, lastSync: m.lastSync }
}
async function readRun(s: Store, a: Activity) {
  const { stream, ...found } = await garmin.fit(a.id)
  await s.put(`stream_${a.id}`, stream)
  await saveActs(s, [{ ...a, ...found, sig: signature(stream.shape), flow: flowOf(stream) }])
  return stream
}
/** Marks the route and the heart-rate flow of runs read by an older version, from the recording already stored. Asks Garmin for nothing. True when none is left. */
async function fillSigs(s: Store, until: number) {
  const todo = (await byYear<Activity>(s, 'acts_')).filter(a => sportOf(a.typeKey) === 'run' && a.hist !== undefined && (a.sig === undefined || a.flow === undefined || (a.flow && a.flow.v !== FLOW_V)))
  const got: Activity[] = []
  for (let i = 0; i < todo.length && Date.now() < until; i += 20) got.push(...await Promise.all(todo.slice(i, i + 20).map(async a => { const st = await s.get<Stream>(`stream_${a.id}`); return { ...a, sig: a.sig ?? signature(st?.shape), flow: flowOf(st) } })))
  if (got.length) await saveActs(s, got)
  return got.length === todo.length
}

let running: Promise<unknown> = Promise.resolve()
/** One job at a time. */
export const queue = <T>(job: () => Promise<T>): Promise<T> => { const p = running.then(job, job); running = p.catch(() => {}); return p }
/** Runs once after the server starts on your own computer, in short steps so a sync can go in between. */
export async function catchUp(s: Store) { while (!(await queue(() => fillSigs(s, Date.now() + 1500)))); }
/** `fresh`: how old the last look may be, in ms, to still count as up to date. `today` is given because the GitHub job runs in another time zone. */
export const syncOn = (s: Store, today: string, fresh: number) => queue(() => step(s, today, fresh))
export const sync = (s: Store, now = false) => syncOn(s, localToday(), now ? 5_000 : 60_000)
export async function stream(s: Store, id: number, shape = false): Promise<Stream | null> {
  const have = await s.get<Stream>(`stream_${id}`)
  // Files read before routes were kept are read once more, only when a picture needs the route.
  if (have && !(shape && have.shape === undefined)) return have
  const a = (await byYear<Activity>(s, 'acts_')).find(x => x.id === id)
  if (!a) return have
  return queue(() => readRun(s, a)).catch(e => { if (have) return have; throw e })
}
