import type { Activity, Kind, PlanEdits, Settings } from './types.ts'
import { addDays, diffDays, iso, monthOf, range, weekday, weekStart } from './dates.ts'
import { ceilingOf, dateOf, mafTrend } from './maf.ts'

export const GUARD = 1.1
export interface Session {
  d: string; kind: Kind; km: number
  base: { kind: Kind; km: number } // what the planner chose before your edits
  edited: boolean; paused: boolean; pre: boolean
  fasterLocked: boolean // the one faster run a week, still waiting for MAF pace to improve
  overGuard: boolean
}
export interface Week { start: string; km: number; light: boolean; near?: 'taper' | 'race' | 'after'; sessions: Session[] }
export interface Plan { weeks: Week[]; byDate: Map<string, Session>; total: number; climb?: boolean }

const half = (n: number) => Math.round(n * 2) / 2

export function monthTargets(s: Settings, rate = s.yearTarget) {
  const sum = s.monthKm.reduce((a, b) => a + b, 0)
  return s.monthKm.map(k => (k / sum) * rate)
}

/** The day of the monthly MAF test: the last running day before the long run. */
function testDates(s: Settings) {
  let wd = (s.longDay + 6) % 7
  while (s.offDays.includes(wd)) wd = (wd + 6) % 7
  // With leg training in the week, the test moves to the running day with the freshest legs: the last one before leg day.
  if (s.gym && s.gymDays.length === 2 && s.offDays.includes(s.gymDays[0])) { wd = (s.gymDays[0] + 6) % 7; while (s.offDays.includes(wd) || wd === s.longDay) wd = (wd + 6) % 7 }
  return new Set(s.monthKm.map((_, m) => {
    let d = iso(s.year, m, 1)
    while (weekday(d) !== wd) d = addDays(d, 1)
    return d
  }))
}

/** Long-run goals, one after the other. Each is kept for four weeks before the next one is started. */
export const BIG_STEPS = [10, 15, 21.1]
/** `BIG_SHARE`: a long run is at most this part of its week, so the week grows with it. */
export const BIG_HOLD = 4, BIG_SHARE = 0.6
/** The long run of each week on the way to a goal and after it. Call it once a week, in order. */
function bigRuns(big: NonNullable<PlanEdits['big']>, limit: (d: string) => number, ran: (d: string, km: number) => boolean) {
  const down = (x: number) => Math.floor(x * 10 + 1e-6) / 10
  let steps: number[] | null = null, at = 0, held = -1, since = 0 // held < 0 = still growing
  return (d: string, light: boolean): number => {
    const lim = limit(d)
    steps ??= [...BIG_STEPS.filter(k => k < big.km && lim / GUARD < k * 0.95), big.km]
    if (held >= 0) {
      held++; since++
      if (at < steps.length - 1 && held >= BIG_HOLD && !light) { at++; held = -1 }
      else if (light) return half(steps[at] * 0.7)
      else if (since < big.every) return half(steps[at] * 0.65)
      else if (lim >= steps[at]) { if (ran(d, steps[at])) since = 0; return steps[at] }
      else held = -1 // the distance was lost, so grow back to it
    }
    if (light) return Math.max(3, half((lim / GUARD) * 0.7))
    const x = lim >= steps[at] ? steps[at] : down(lim)
    if (x === steps[at] && ran(d, x)) { held = 0; since = 0 }
    return x
  }
}

/** Which easy days of a week are recovery runs: first the day after the long run, then the ones furthest apart, best on the day before a test. */
function restful(easy: string[], n: number, longDay: number, test?: string): Set<string> {
  const at = (d: string) => (weekday(d) + 6 - longDay) % 7, out: string[] = [] // 0 = the day after the long run
  for (const left = [...easy]; out.length < Math.min(n, easy.length);) {
    const gap = (d: string) => (out.length ? Math.min(...out.map(x => { const k = Math.abs(at(x) - at(d)); return Math.min(k, 7 - k) })) : 7 - at(d)) + (test && diffDays(d, test) === 1 && out.length ? 0.5 : 0)
    const best = left.reduce((a, d) => (gap(d) > gap(a) ? d : a)); out.push(best); left.splice(left.indexOf(best), 1)
  }
  return new Set(out)
}
/** With fixed distances a week may be 10% bigger than the one before, or 70% of the fullest of the past eight. `SLACK` keeps whole runs possible. */
export const BACK = 0.7, SLACK = 1.05

/** Growing to the year target. A lighter week has `EASE` of the week before; after it you go back to your last full week, not beyond.
 *  After a quiet week you may start at `AGAIN` of the fullest of the past four. No week is more than `PEAK` times the average one. */
export const EASE = 0.78, AGAIN = 0.75, PEAK = 1.45
/** What each run gets of its week, before the limits. */
const PART = { long: 1.5, easy: 1, legs: 0.85, after: 0.65 }

const longShare = (m: number) => (m < 3 ? 0.3 : m < 6 ? 0.34 : m < 9 ? 0.32 : 0.36)
export const TEST_KM = 5

export function buildPlan(s: Settings, edits: PlanEdits, runs: Activity[], today: string): Plan {
  const first = `${s.year}-01-01`, last = `${s.year}-12-31`
  const months = monthTargets(s, edits.rate), frozen = edits.frozen ?? {}
  const isPaused = (d: string) => edits.pauses.some(p => d >= p.from && d <= p.to)
  const tests = testDates(s)
  const improving = mafTrend(runs, ceilingOf(s), today).improving

  const starts: string[] = []
  for (let w = weekStart(first); w <= last; w = addDays(w, 7)) starts.push(w)
  const inYear = (d: string) => d >= first && d <= last

  // Light weeks take a smaller share of their month, so every month still adds up to its own target.
  const isLight = (i: number) => i > 0 && i % 4 === 0
  const weight = (d: string) => (isLight(diffDays(starts[0], weekStart(d)) / 7) ? 0.74 : 1)
  const weights = months.map((_, m) => range(iso(s.year, m, 1), iso(s.year, m + 1, 0)).reduce((n, d) => n + weight(d), 0))
  const quota = (d: string) => (months[monthOf(d)] * weight(d)) / weights[monthOf(d)]
  const targets = starts.map(w => range(w, addDays(w, 6)).filter(inYear).reduce((n, d) => n + quota(d), 0))
  for (const sp of edits.spreads) starts.forEach((w, i) => {
    const n = diffDays(weekStart(sp.from), w) / 7
    if (n >= 0 && n < sp.weeks) targets[i] += sp.km / sp.weeks
  })
  for (const p of edits.pauses) starts.forEach((w, i) => { // gentler return
    const n = diffDays(weekStart(addDays(p.to, 1)), w) / 7
    if (n === 0) targets[i] *= 0.7
    if (n === 1) targets[i] *= 0.85
  })

  // A race makes the week before it, its own week and the week after shorter. Weeks that had begun when you added it stay.
  const races = (edits.races ?? []).filter(r => inYear(r.d) && !isPaused(r.d)), near = new Map<string, Week['near']>()
  for (const r of races) starts.forEach((w, i) => {
    const n = diffDays(w, weekStart(r.d)) / 7, cut = n === 0 ? 0.5 : n === 1 && r.km >= 10 ? 0.7 : n === -1 ? (r.km >= 15 ? 0.5 : 0.7) : 1
    if (cut === 1 || w <= r.added) return
    targets[i] *= isLight(i) ? Math.min(1, cut / 0.74) : cut
    if (n === 0 || !near.has(w)) near.set(w, n === 0 ? 'race' : n === 1 ? 'taper' : 'after')
  })

  const actual = new Map<string, number>()
  for (const r of runs) actual.set(dateOf(r), Math.max(actual.get(dateOf(r)) ?? 0, r.km))
  const byDate = new Map<string, Session>()
  /** Longest allowed run on d. `real` looks at what you actually ran; without it, only at the plan. */
  const limit = (d: string, real: boolean) => {
    let best = 0
    for (let i = 1; i <= 30; i++) {
      const x = addDays(d, -i)
      best = Math.max(best, x < first || (real && x < today) ? actual.get(x) ?? 0 : byDate.get(x)?.km ?? 0)
    }
    return Math.max(best * GUARD, 3) // 3 km is always allowed, so a long break can restart
  }

  // Days left in the old year: gentle, and not counted.
  for (const d of s.started < first ? range(s.started, addDays(first, -1)) : []) {
    const off = s.offDays.includes(weekday(d))
    const base = frozen[d] ?? { kind: (off ? 'off' : 'easy') as Kind, km: off ? 0 : 3 }
    const o = edits.overrides[d]
    byDate.set(d, { d, ...(o ?? base), base, edited: !!o, paused: false, pre: true, fasterLocked: false, overGuard: false })
  }

  // On days behind you only a run you really did counts as reaching the distance.
  const grow = edits.big && bigRuns(edits.big, d => limit(d, true), (d, k) => d >= today || Math.max(0, ...range(weekStart(d), addDays(weekStart(d), 6)).map(x => actual.get(x) ?? 0)) >= k * 0.95)
  const ran = new Map<string, number>()
  for (const r of runs) ran.set(dateOf(r), (ran.get(dateOf(r)) ?? 0) + r.km)
  /** What a week was: really run on the days behind you, planned on the days ahead. */
  const was = (w: string) => range(w, addDays(w, 6)).reduce((n, d) => { const p = byDate.get(d), k = p && !p.paused ? p.km : 0; return n + (d < today ? ran.get(d) ?? 0 : d === today ? Math.max(k, ran.get(d) ?? 0) : k) }, 0)
  let carry = 0
  const before = (w: string) => { let n = 0; for (let d = first; d < w; d = addDays(d, 1)) { const p = byDate.get(d); n += d < today ? ran.get(d) ?? 0 : p && !p.paused ? Math.max(p.km, d === today ? ran.get(d) ?? 0 : 0) : 0 } return n }
  /** The day after leg training: the run is shorter and never a fast one. */
  const legs = (d: string) => s.gym && d > (s.gymFrom ?? s.started) && weekday(addDays(d, -1)) === s.gymDays[0]
  /** Days between a run and the nearest long run, before or after. */
  const clear = (d: string) => { const n = (s.longDay - weekday(d) + 7) % 7; return Math.min(n, 7 - n) }
  const cut = (w: string, i: number) => (isLight(i) ? EASE : 1) * ({ taper: 0.7, race: 0.5, after: 0.6 }[near.get(w) as string] ?? 1)
  const share = (d: string) => (weekday(d) === s.longDay ? PART.long : (weekday(d) + 6) % 7 === s.longDay ? PART.after : legs(d) ? PART.legs : PART.easy)
  const load = starts.map((w, i) => range(w, addDays(w, 6)).filter(d => inYear(d) && !isPaused(d) && !s.offDays.includes(weekday(d))).reduce((n, d) => n + s.monthKm[monthOf(d)] * share(d), 0) * cut(w, i))
  /** The size of a week on the way to the year target: its share of what is still open, inside the 10%. */
  const climbTo = (w: string, i: number) => {
    const open = s.yearTarget + 1 - before(w), rest = load.slice(i).reduce((a, b) => a + b, 0), last = was(addDays(w, -7)), full = Math.max(...[1, 2, 3, 4].map(k => was(addDays(w, -7 * k))))
    const eased = i > 0 && (isLight(i - 1) || !!near.get(starts[i - 1])), roof = isLight(i) || near.get(w) ? Math.max(last, full * AGAIN) * cut(w, i) : Math.max(last * GUARD, eased ? was(addDays(w, -14)) : 0, full * AGAIN)
    // A week cut by New Year gets only the part of its days.
    const days = range(w, addDays(w, 6)).filter(d => !s.offDays.includes(weekday(d))), part = (xs: string[]) => xs.reduce((n, d) => n + share(d), 0), cutBy = part(days.filter(inYear)) / Math.max(1, part(days))
    return rest > 0 ? Math.max(0, Math.min((open * load[i]) / rest, Math.max(roof, 8) * cutBy, (s.yearTarget / 52) * PEAK)) : 0
  }
  const weeks: Week[] = starts.map((start, i) => {
    const dates = range(start, addDays(start, 6))
    const raced = races.find(r => dates.includes(r.d) && !frozen[r.d])
    const normal = dates.filter(d => inYear(d) && !s.offDays.includes(weekday(d)))
    const kept = dates.filter(d => inYear(d) && frozen[d]), runsKept = kept.filter(d => frozen[d].km > 0).length
    const open = normal.filter(d => !isPaused(d) && !frozen[d] && d !== raced?.d)
    // With days already behind you, the days left take only their own share of the week.
    const size = kept.length ? runsKept + open.length : normal.length
    const want = (size ? targets[i] * (open.length / size) : 0) + carry
    const km = new Map(kept.map(d => [d, frozen[d].km])), kind = new Map(kept.map(d => [d, frozen[d].kind]))
    let left = want
    if (raced) { km.set(raced.d, raced.km); kind.set(raced.d, 'race') }
    // Runs may differ within one week, so the guard also sees the days already placed.
    const capFor = (d: string, real: boolean) => {
      const inWeek = [...km].filter(([x]) => x < d && x !== raced?.d && !(real && x < today)).reduce((n, [, v]) => Math.max(n, v * GUARD), 0)
      return Math.floor(Math.max(limit(d, real), inWeek) * 10 + 1e-6) / 10
    }
    const put = (d: string, k: Kind, x: number) => { const v = Math.max(2, Math.min(half(x), capFor(d, false))); km.set(d, v); kind.set(d, k); left -= v }
    const beat = edits.rhythm && dates[6] >= edits.rhythm.from ? edits.rhythm : undefined, climb = !beat && edits.climb && dates[6] >= edits.climb.from ? edits.climb : undefined, own = !!beat || !!climb, spot = near.get(start)
    const long = raced || (own && spot === 'after') ? undefined : open.find(d => weekday(d) === s.longDay && normal.length >= 3)
    const test = raced ? undefined : open.find(d => tests.has(d))
    if (beat) {
      const rest = open.filter(d => d !== long && d !== test), pool = [...rest, ...kept.filter(d => frozen[d].kind === 'easy')].sort(), n = pool.length, light = isLight(i) || i === 0 || spot === 'taper', first = (i - 1) % 4 === 0
      const goal = grow && long && long >= edits.big!.from && !spot ? grow(long, isLight(i)) : undefined
      const level = Math.max(was(addDays(start, -7)) * GUARD, BACK * Math.max(...[1, 2, 3, 4, 5, 6, 7, 8].map(k => was(addDays(start, -7 * k))))) * SLACK
      let top = goal ?? Math.max(beat.main, beat.long - (light ? 2 : first ? 1 : 0)), short = spot === 'race' || spot === 'after' ? n : Math.ceil(n * (light ? 0.6 : first ? 0.35 : 0.2))
      const fixed = [...km.values()].reduce((a, b) => a + b, 0) + (test ? TEST_KM : 0), calm = () => restful(pool, short, s.longDay, test), all = () => { const c = calm(); return fixed + (long ? Math.min(top, limit(long, true)) : 0) + rest.reduce((a, d) => a + (c.has(d) ? beat.easy : beat.main), 0) }
      while (short < n && all() > level) short++
      if (short === n && !goal && all() > level) top = Math.min(top, beat.main)
      const quiet = calm()
      for (const d of [...open].sort()) {
        const x = d === long ? top : d === test ? TEST_KM : quiet.has(d) ? beat.easy : beat.main, c = capFor(d, true), h = Math.floor(c * 2 + 1e-6) / 2
        km.set(d, Math.max(2, x <= c ? x : h > c / GUARD + 0.05 ? h : c)); kind.set(d, d === long ? 'long' : d === test ? 'test' : 'easy')
      }
      left = edits.spreads.reduce((a, sp) => { const k = diffDays(weekStart(sp.from), start) / 7; return a + (k >= 0 && k < sp.weeks ? sp.km / sp.weeks : 0) }, 0)
    }
    if (climb && open.length) {
      const goal = grow && long && long >= edits.big!.from && !spot ? grow(long, isLight(i)) : undefined, size = climbTo(start, i), part = (d: string) => (d !== long && weekday(d) === s.longDay ? PART.easy : share(d))
      const days = [...open].sort(), fixed = [...km].filter(([d]) => d !== raced?.d).reduce((n, [, v]) => n + v, 0)
      let pot = size - fixed
      const half2 = (x: number) => Math.floor(x * 2 + 1e-6) / 2, 
        // Ten percent of a short run is less than the half kilometre the plan counts in, so runs under 5 km may always take that step.
        most = (d: string) => { const c = capFor(d, true), was = c / GUARD; return Math.max(half2(c) || c, was < 5 ? half2(was + 0.55) : 0) },
        set = (d: string, x: number) => { const v = Math.max(2, Math.min(half2(x), most(d))); km.set(d, v); pot -= v }
      for (const d of days) kind.set(d, d === long ? 'long' : d === test ? 'test' : 'easy')
      const free = days.filter(d => d !== test), sum = (ds: string[]) => ds.reduce((n, d) => n + part(d), 0), whole = pot, far = goal ?? (long ? (whole * PART.long) / sum(days) : 0), others = free.filter(d => d !== long)
      const wish = new Map(free.map(d => [d, d === long ? far : (Math.max(0, whole - far - (test ? TEST_KM : 0)) * part(d)) / sum(others)]))
      for (const d of days) set(d, d === test ? TEST_KM : wish.get(d)!)
      // What rounding and the limits left over goes to the run that is furthest below its share.
      while (pot >= 0.5) {
        const d = free.filter(x => !(goal && x === long) && km.get(x)! + 0.5 <= most(x) + 0.01 && km.get(x)! + 0.5 <= wish.get(x)! * 1.3 + 0.5).sort((a, b) => wish.get(b)! - km.get(b)! - (wish.get(a)! - km.get(a)!))[0]
        if (!d) break
        km.set(d, km.get(d)! + 0.5); pot -= 0.5
      }
      left = 0
    }
    if (test && !own) put(test, 'test', TEST_KM)
    const goal = !own && grow && long && long !== test && dates.filter(inYear).length >= 5 && long >= edits.big!.from && !near.get(start) ? grow(long, isLight(i)) : undefined
    if (goal && long) { if (!kept.length) left = Math.max(left, goal / BIG_SHARE - [...km.values()].reduce((n, x) => n + x, 0)); km.set(long, goal); kind.set(long, 'long'); left -= goal }
    else if (!own && long && long !== test && dates.filter(inYear).length >= 5) put(long, 'long', (kept.length ? targets[i] : want) * (normal.length <= 3 ? 0.44 : normal.length === 4 ? 0.38 : longShare(monthOf(long))))
    const easy = open.filter(d => (own ? kind.get(d) === 'easy' : !km.has(d)))
    const shape = [1, 0.9, 1.1, 0.95, 1.05]
    if (!own) easy.forEach((d, j) => {
      const rest = easy.slice(j).reduce((n, _, k) => n + shape[(j + k) % 5], 0)
      put(d, 'easy', (left * shape[j % 5]) / rest)
    })
    /** Whatever the guard cut goes to the shorter runs still open, at most a third longer. */
    const spreadOut = (ds: string[], real: boolean) => {
      const top = new Map(ds.map(d => [d, Math.min(capFor(d, real), km.get(d)! * 1.35)]))
      for (;;) {
        if (left < 0.5) return
        const d = ds.filter(x => km.get(x)! + 0.5 <= top.get(x)!).sort((a, b) => km.get(a)! - km.get(b)!)[0]
        if (!d) return
        km.set(d, km.get(d)! + 0.5); left -= 0.5
      }
    }
    if (!climb) spreadOut(easy, !!beat)
    // Days still ahead also respect what you really ran lately. Days behind you never change.
    if (!own && dates[6] >= today) {
      for (const d of open.filter(x => x >= today)) { const c = Math.max(2, capFor(d, true)); if (km.get(d)! > c) { left += km.get(d)! - c; km.set(d, c) } }
      spreadOut(easy.filter(d => d >= today), true)
    }
    if (own) carry = 0
    else if (open.length) carry = Math.max(-2, Math.min(left, targets[i] * 0.1))
    const faster = easy.length && !raced && near.get(start) !== 'after' && start >= `${s.year}-07-01` && start < `${s.year}-10-01` ? (s.gym ? easy.filter(d => !legs(d)).sort((a, b) => clear(b) - clear(a))[0] : easy[Math.floor(easy.length / 2)]) : undefined

    const sessions = dates.map(d => {
      const pre = byDate.get(d)
      if (pre?.pre) return pre
      const base = { kind: kind.get(d) ?? ('off' as Kind), km: km.get(d) ?? 0 }
      if (d === faster && improving && d >= today) base.kind = 'tempo'
      const o = edits.overrides[d]
      const v = o ?? base
      const x: Session = {
        d, kind: v.kind, km: v.km, base, edited: !!o && (o.km !== base.km || o.kind !== base.kind),
        paused: isPaused(d), pre: !inYear(d), fasterLocked: d === faster && !improving,
        overGuard: !!o && o.km > limit(d, d >= today) + 0.05,
      }
      byDate.set(d, x)
      return x
    })
    return { start, light: isLight(i), near: near.get(start), sessions, km: sessions.reduce((n, x) => n + (inYear(x.d) ? x.km : 0), 0) }
  })
  return { weeks, byDate, total: weeks.reduce((n, w) => n + w.km, 0), climb: !!edits.climb }
}

/** Writes down the plan of the days behind you, so a race you add or remove shapes only the days ahead. */
export function freeze(plan: Plan, edits: PlanEdits, s: Settings, today: string) {
  if (today <= s.started) return
  const frozen = { ...edits.frozen }
  for (const d of range(s.started, addDays(today, -1))) { const x = plan.byDate.get(d); if (x && !frozen[d]) frozen[d] = { kind: x.base.kind, km: x.base.km } }
  edits.frozen = frozen
}

export const longestRecent = (runs: Activity[], d: string) =>
  runs.filter(r => dateOf(r) < d && dateOf(r) >= addDays(d, -30)).reduce((n, r) => Math.max(n, r.km), 0)

export const kmOn = (runs: Activity[], d: string) => runs.reduce((n, r) => (dateOf(r) === d ? n + r.km : n), 0)
export const kmBetween = (runs: Activity[], a: string, b: string) =>
  runs.reduce((n, r) => (dateOf(r) >= a && dateOf(r) <= b ? n + r.km : n), 0)

export type Status = 'done' | 'partial' | 'missed' | 'todo' | 'rest' | 'extra' | 'paused'
export function statusOf(x: Session, runs: Activity[], today: string): Status {
  const km = kmOn(runs, x.d)
  if (x.paused) return 'paused'
  if (!x.km) return km > 0.5 ? 'extra' : 'rest'
  if (km >= x.km * 0.85) return 'done'
  if (x.d >= today) return 'todo'
  return km > 0.5 ? 'partial' : 'missed'
}

export function outlook(plan: Plan, s: Settings, edits: PlanEdits, runs: Activity[], today: string) {
  const first = `${s.year}-01-01`, last = `${s.year}-12-31`
  const actual = kmBetween(runs, first, last)
  let due = 0, ahead = 0
  for (const w of plan.weeks) for (const x of w.sessions) {
    if (x.d < first || x.d > last) continue
    if (x.d < today) due += x.km
    else ahead += Math.max(0, x.km - kmOn(runs, x.d))
  }
  const before = kmBetween(runs, first, addDays(today, -1))
  // On the way to a year target, the weeks ahead already take in what you missed.
  return { actual, due, behind: plan.climb ? 0 : due - before - edits.settled, forecast: actual + ahead }
}

/** Spread missed distance so no week grows by more than about 10%. */
export function spreadFor(km: number, s: Settings, today: string) {
  const from = addDays(weekStart(today < `${s.year}-01-01` ? `${s.year}-01-01` : today), 7)
  const left = Math.max(1, Math.floor(diffDays(from, `${s.year}-12-31`) / 7) + 1)
  return { from, km, weeks: Math.min(left, Math.max(2, Math.ceil(km / ((s.yearTarget / 52) * 0.1)))) }
}

export const KIND_NAME: Record<Kind, string> = { easy: 'Easy run', long: 'Long run', test: 'MAF test', tempo: 'Faster run', race: 'Race', off: 'Day off' }

/** Month goal: the target, or a little less when the week pattern puts a long run just outside the month. */
export function monthGoal(plan: Plan, s: Settings, m: number, rate?: number) {
  const key = `${s.year}-${String(m + 1).padStart(2, '0')}`
  let base = 0
  const target = monthTargets(s, rate)[m]
  for (const w of plan.weeks) for (const x of w.sessions) if (x.d.startsWith(key)) base += x.base.km
  return Math.max(1, Math.round(plan.climb ? base : Math.min(target, base)))
}
