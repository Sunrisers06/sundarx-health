import type { AppState, Joined } from './types.ts'
import { addDays, iso, MONTHS_LONG, monthOf, range, short, weekday } from './dates.ts'
import { ceilingOf, dateOf, runsOf, split } from './maf.ts'
import { monthGoal } from './plan.ts'
import type { Ctx } from './game.ts'

/**
 * Monthly challenges, in the style of the ones in Garmin Connect: a fresh set each month, you join the ones
 * you want, and each finished one leaves a badge. Distances come from your plan, so none asks for more than it.
 */
export type ChallengeKind = Joined['kind']
export interface Challenge extends Joined {
  month: number; name: string; detail: string; unit: string
  joined: boolean; status: 'soon' | 'open' | 'ended'
  now: number; got: string | null
}

/** One day a month to be active on, whatever the plan says. A walk counts. */
export const SPECIAL: [day: number, name: string][] = [
  [1, "New Year's Day"], [14, "Valentine's Day"], [8, "Women's Day"], [22, 'Earth Day'], [1, 'Labour Day'], [21, 'Yoga Day'],
  [29, 'Tiger Day'], [15, 'Independence Day'], [5, "Teachers' Day"], [2, 'Gandhi Jayanti'], [14, "Children's Day"], [31, 'Last day of the year'],
]
const PTS: Record<ChallengeKind, number> = { distance: 50, steps: 50, band: 100, active: 50, five: 25, long: 25, day: 25, gym: 50 }
export const STEP_GOAL = 300_000, ACTIVE_SEC = 1200

function words(j: Joined): Pick<Challenge, 'name' | 'detail' | 'unit'> {
  const m = MONTHS_LONG[monthOf(j.from)], window = `${short(j.from)} to ${short(j.to)}`
  switch (j.kind) {
    case 'distance': return { name: `${m} distance`, detail: `Run ${j.goal} km in ${m}`, unit: 'km' }
    case 'steps': return { name: `${m} steps`, detail: `Take ${j.goal.toLocaleString('en')} steps in ${m}`, unit: 'steps' }
    case 'band': return { name: 'Slow burn', detail: `Run ${j.goal} minutes between ${j.ceil - 10} and ${j.ceil} bpm`, unit: 'min' }
    case 'active': return { name: 'Twenty active days', detail: `Be active for 20 minutes on ${j.goal} days, any sport`, unit: 'days' }
    case 'five': return { name: 'Weekend 5K', detail: `Run 5 km in one go, ${window}`, unit: 'km' }
    case 'long': return { name: `Weekend ${j.goal}K`, detail: `Run ${j.goal} km in one go, ${window}`, unit: 'km' }
    case 'day': return { name: SPECIAL[monthOf(j.from)][1], detail: `Be active for 20 minutes on ${short(j.from)}. A walk counts`, unit: 'day' }
    case 'gym': return { name: 'Iron month', detail: `Do strength on ${j.goal} days`, unit: 'days' }
  }
}

/** What counted, day by day. Totals add up; the weekend ones need a single run. */
function measure(c: Ctx, j: Joined): { now: number; got: string | null } {
  const inside = (d: string) => d >= j.from && d <= j.to
  const acts = c.data.activities.filter(a => inside(dateOf(a))), runs = runsOf(acts)
  const days = (ds: string[]): [string, number][] => [...new Set(ds)].map(d => [d, 1])
  const active = () => days(acts.filter(a => a.sec >= ACTIVE_SEC).map(dateOf))
  const got: [string, number][] =
    j.kind === 'steps' ? c.data.days.filter(x => inside(x.d) && x.steps).map(x => [x.d, x.steps!])
    : j.kind === 'band' ? runs.map(r => [dateOf(r), (split(r, j.ceil)?.band ?? 0) / 60])
    : j.kind === 'active' || j.kind === 'day' ? active()
    : j.kind === 'gym' ? days([...acts.filter(a => a.sport === 'gym').map(dateOf), ...c.state.gym.map(g => g.d).filter(inside)])
    : runs.map(r => [dateOf(r), r.km])
  const single = j.kind === 'five' || j.kind === 'long'
  let now = 0, when: string | null = null
  for (const [d, v] of got.sort((a, b) => a[0].localeCompare(b[0]))) {
    now = single ? Math.max(now, v) : now + v
    if (!when && now + 0.005 >= j.goal) when = d
  }
  // Rounded down until it is reached, so 7.98 km never reads as 8 of 8.
  return { now: when && now < j.goal ? j.goal : j.unitWhole ? Math.floor(now + 1e-6) : Math.floor(now * 10 + 1e-6) / 10, got: when }
}

/** The set on offer. Once you join one, its goal is kept as it was, whatever happens to the plan. */
function offers(c: Ctx, m: number): Joined[] {
  const s = c.state.settings, a = iso(s.year, m, 1), b = iso(s.year, m + 1, 0), ceil = ceilingOf(s)
  const km = c.state.bank?.goals[m] ?? monthGoal(c.plan, s, m, c.state.plan.rate)
  const make = (kind: ChallengeKind, goal: number, from = a, to = b): Joined => ({ id: `${a.slice(0, 7)}-${kind}`, kind, goal, from, to, pts: PTS[kind], ceil, unitWhole: kind !== 'distance' && kind !== 'five' && kind !== 'long' })
  const weekends = range(a, addDays(b, -2)).filter(d => weekday(d) === 5)
    .map(d => ({ d, best: Math.max(0, ...range(d, addDays(d, 2)).map(x => c.plan.byDate.get(x)).map(x => (x && !x.paused ? x.km : 0))) }))
  const five = weekends[1], long = weekends.filter(w => w !== five).reduce((x, w) => (w.best > x.best ? w : x)), far = Math.floor(long.best)
  const out = [
    make('distance', Math.max(10, Math.min(80, Math.floor(km / 5) * 5))),
    make('steps', STEP_GOAL),
    make('band', Math.min(480, 180 + 30 * m)),
    make('active', 20),
    make('five', 5, five.d, addDays(five.d, 2)),
  ]
  if (far >= 6) out.push(make('long', far, long.d, addDays(long.d, 2)))
  const day = iso(s.year, m, SPECIAL[m][0])
  out.push(make('day', 1, day, day))
  if (s.gym) out.push(make('gym', 8))
  return out
}

export function challenges(c: Ctx, m: number): Challenge[] {
  const key = iso(c.state.settings.year, m, 1).slice(0, 7), mine = new Map((c.state.joined ?? []).filter(j => j.id.startsWith(key)).map(j => [j.id, j]))
  const all = offers(c, m).map(o => mine.get(o.id) ?? o)
  for (const j of mine.values()) if (!all.some(x => x.id === j.id)) all.push(j)
  return all.map(j => ({ ...j, ...words(j), ...measure(c, j), month: m, joined: mine.has(j.id), status: c.today < j.from ? 'soon' : c.today > j.to ? 'ended' : 'open' }))
}

/** Finished challenges you joined, oldest first. */
export const earned = (c: Ctx): (Joined & { name: string; got: string })[] =>
  (c.state.joined ?? []).map(j => ({ ...j, ...words(j), ...measure(c, j) })).filter((j): j is typeof j & { got: string } => !!j.got).sort((a, b) => a.got.localeCompare(b.got))
export const challengePoints = (c: Ctx) => earned(c).reduce((n, j) => n + j.pts, 0)

/** Days start counting on the first of the window, so joining late loses nothing. */
export function join(s: AppState, xs: Challenge[]) {
  const have = new Set((s.joined ?? []).map(j => j.id))
  s.joined = [...(s.joined ?? []), ...xs.filter(x => x.status !== 'ended' && !have.has(x.id)).map(({ id, kind, goal, from, to, pts, ceil, unitWhole }) => ({ id, kind, goal, from, to, pts, ceil, unitWhole }))]
}
export const leave = (s: AppState, id: string) => { s.joined = (s.joined ?? []).filter(j => j.id !== id) }
/** The month on show: this one, or January while the year has not begun. */
export const challengeMonth = (c: Ctx) => { const y = c.state.settings.year; return c.today < `${y}-01-01` ? 0 : c.today > `${y}-12-31` ? 11 : monthOf(c.today) }
