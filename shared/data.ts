import type { Activity, AppData, AppState, Day, Profile, Sport } from './types.ts'
import { defaultState } from './defaults.ts'
import type { Store } from './store.ts'

export interface Meta { full: boolean; daysThrough: string | null; lastSync: string | null; profile: Profile
  /** Which version of the health fields is stored, and the first day read with it. Older days are read a piece at a time. */
  healthV?: number; back?: string }
const META: Meta = { full: false, daysThrough: null, lastSync: null, profile: {} }
export const meta = async (s: Store): Promise<Meta> => { const m = { ...META, ...(await s.get<Meta>('meta')) }; return { ...m, profile: { ...m.profile } } }
export async function byYear<T>(s: Store, prefix: string) { return (await Promise.all((await s.list(prefix)).map(k => s.get<T[]>(k)))).flatMap(x => x ?? []) }

export const sportOf = (k: string): Sport =>
  /running|run$/.test(k) ? 'run' : /walk|hiking/.test(k) ? 'walk' : /cycling|biking/.test(k) ? 'ride' : /soccer|football/.test(k) ? 'football' : /strength|cardio|hiit|yoga|pilates/.test(k) ? 'gym' : 'other'

export async function load(s: Store): Promise<AppData> {
  const [m, acts, days] = await Promise.all([meta(s), byYear<Activity>(s, 'acts_'), byYear<Day>(s, 'days_')])
  // The sport is worked out again, so activities saved by an older version get the newer names.
  return { activities: acts.map(a => ({ ...a, sport: sportOf(a.typeKey) })).sort((a, b) => b.start.localeCompare(a.start)), days: days.sort((a, b) => a.d.localeCompare(b.d)), profile: m.profile, lastSync: m.lastSync }
}
export async function readState(s: Store): Promise<AppState> {
  const d = defaultState(), x = await s.get<AppState>('state')
  return x ? { ...d, ...x, settings: { ...d.settings, ...x.settings }, plan: { ...d.plan, ...x.plan } } : d
}
export async function writeState(s: Store, next: AppState) {
  const now = await readState(s)
  if (next.rev !== now.rev) return null
  const saved = { ...next, rev: now.rev + 1 }
  await s.put('state', saved)
  return saved
}
