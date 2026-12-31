import type { Activity, AppData, AppState, Day } from './types.ts'
import { addDays, diffDays, iso, monthOf, MONTHS_LONG, range, weekStart } from './dates.ts'
import { ceilingOf, dateOf, isUnder, mafPace, runsOf, split } from './maf.ts'
import { GUARD, kmBetween, kmOn, monthGoal, type Plan } from './plan.ts'
import { gymDay } from './gym.ts'
import { challengePoints } from './challenges.ts'
import { hm, quantile } from './recovery.ts'

/** Points and tasks begin in the week that leads into the 2027 plan. */
export const gameStart = (year: number) => weekStart(`${year}-01-01`)

export interface Task { id: string; title: string; now: number; goal: number; unit: string; pts: number; done: boolean; icon: 'band' | 'under' | 'sleep' | 'rest' | 'long' | 'gym' | 'km' | 'test' }
export interface Ctx { data: AppData; state: AppState; plan: Plan; today: string }

const daysOf = (days: Day[], a: string, b: string) => days.filter(x => x.d >= a && x.d <= b)
export const bandMin = (runs: Activity[], ceil: number, a: string, b: string) =>
  runs.reduce((n, r) => (dateOf(r) >= a && dateOf(r) <= b ? n + (split(r, ceil)?.band ?? 0) / 60 : n), 0)

/** Rest is honoured once the day is over and no run was recorded. A gym day is not a rest day. */
export const restKept = (c: Ctx, runs: Activity[], d: string) => {
  const x = c.plan.byDate.get(d)
  return !!x && x.kind === 'off' && !x.paused && d >= c.state.settings.started && d < c.today && kmOn(runs, d) < 0.5 && !gymDay(c.plan, c.state, d, c.today)
}

/** This week's sleep step: half an hour above your recent usual night, rising toward the full goal. In hours. */
export function sleepStep(days: Day[], week: string, goal: number) {
  const xs = daysOf(days, addDays(week, -28), addDays(week, -1)).map(x => x.sleep).filter((v): v is number => !!v)
  if (xs.length < 5) return goal
  return Math.min(goal, Math.max(5, Math.ceil((quantile(xs, 0.5) / 3600) * 2) / 2 + 0.5))
}
export const hours = (h: number) => (h % 1 ? `${Math.floor(h)}½` : String(h))

/** Three tasks a week. Goals come only from the weeks before, so they stay fixed once the week starts. */
export function weekTasks(c: Ctx, week: string): Task[] {
  const s = c.state.settings, ceil = ceilingOf(s), runs = runsOf(c.data.activities), end = addDays(week, 6)
  const wk = c.plan.weeks.find(w => w.start === week)
  const inWeek = runs.filter(r => dateOf(r) >= week && dateOf(r) <= end)
  const n = Math.round(diffDays(gameStart(s.year), week) / 7)
  const task = (t: Omit<Task, 'done' | 'pts'>, pts = 50): Task => ({ ...t, pts, done: t.now >= t.goal })

  const avg = bandMin(runs, ceil, addDays(week, -28), addDays(week, -1)) / 4
  const plannedMin = ((wk?.sessions.reduce((a, x) => a + (x.paused ? 0 : x.km), 0) ?? 20) * 8)
  const goal = Math.max(30, Math.round(Math.min(plannedMin * 0.65, Math.max(avg * 1.25, 45)) / 5) * 5)
  const out = [task({ id: `${week}-band`, icon: 'band', title: `Run ${goal} minutes between ${ceil - 10} and ${ceil} bpm`, now: Math.round(bandMin(runs, ceil, week, end)), goal, unit: 'min' })]

  const past = runs.filter(r => dateOf(r) < week && dateOf(r) >= addDays(week, -28) && isUnder(r, ceil)).length / 4
  const ug = Math.min(4, Math.max(2, Math.floor(past) + 1))
  out.push(task({ id: `${week}-under`, icon: 'under', title: `Finish ${ug} runs under your ceiling`, now: inWeek.filter(r => r.km >= 1.5 && isUnder(r, ceil)).length, goal: ug, unit: 'runs' }))

  if (s.gym && n % 2 === 1) {
    const now = c.state.gym.filter(g => g.d >= week && g.d <= end).length
    const goal = Math.max(1, wk?.sessions.filter(x => gymDay(c.plan, c.state, x.d, c.today)).length ?? 0)
    out.push(task({ id: `${week}-gym`, icon: 'gym', title: goal === 1 ? 'Log one gym session' : `Log ${goal} gym sessions`, now, goal, unit: goal === 1 ? 'session' : 'sessions' }))
  } else if (n % 3 === 1) {
    const offs = wk?.sessions.filter(x => x.kind === 'off' && !x.paused).map(x => x.d) ?? []
    out.push(task({ id: `${week}-rest`, icon: 'rest', title: 'Take your day off as a real day off', now: offs.filter(d => restKept(c, runs, d)).length ? 1 : 0, goal: 1, unit: 'day' }))
  } else if (n % 3 === 2) {
    const l = wk?.sessions.find(x => x.kind === 'long')
    const km = l?.km ?? 5
    out.push(task({ id: `${week}-long`, icon: 'long', title: `Finish one run of ${km} km`, now: Math.round(inWeek.reduce((m, r) => Math.max(m, r.km), 0) * 10) / 10, goal: km, unit: 'km' }))
  } else {
    const nights = 4, step = sleepStep(c.data.days, week, s.sleepGoal)
    out.push(task({ id: `${week}-sleep`, icon: 'sleep', title: `Sleep ${hours(step)} hours on ${nights} nights`, now: daysOf(c.data.days, week, end).filter(x => (x.sleep ?? 0) >= step * 3600).length, goal: nights, unit: 'nights' }))
  }
  return out
}

const QUESTS = ['Lay the first stones', 'Patience month', 'Base camp', 'Go a little longer', 'Steady as rain', 'Halfway there', 'Keep it cool', 'Long and easy', 'Sharpen quietly', 'The big month', 'Hold the line', 'Finish smiling']

export interface Quest { month: number; name: string; parts: Task[]; done: boolean; pts: number }
export function monthQuest(c: Ctx, m: number): Quest {
  const s = c.state.settings, ceil = ceilingOf(s), runs = runsOf(c.data.activities)
  const a = iso(s.year, m, 1), b = iso(s.year, m + 1, 0)
  const mine = runs.filter(r => dateOf(r) >= a && dateOf(r) <= b)
  const km = c.state.bank?.goals[m] ?? monthGoal(c.plan, s, m, c.state.plan.rate)
  const test = range(a, b).find(d => c.plan.byDate.get(d)?.kind === 'test')
  const testDone = mine.some(r => r.km >= 4 && (!test || Math.abs(diffDays(dateOf(r), test)) <= 3) && mafPace([r], ceil) != null)
  const t = (id: string, icon: Task['icon'], title: string, now: number, goal: number, unit: string, pts: number): Task => ({ id: `${a}-${id}`, icon, title, now, goal, unit, pts, done: now >= goal })
  const step = sleepStep(c.data.days, a, s.sleepGoal)
  const parts = [
    t('km', 'km', `Run ${km} km in ${MONTHS_LONG[m]}`, Math.round(kmBetween(runs, a, b) * 10) / 10, km, 'km', 100),
    t('test', 'test', 'Do the monthly MAF test', testDone ? 1 : 0, 1, 'test', 50),
    m % 2 === 0
      ? t('under', 'under', `Finish ${8 + Math.floor(m / 3) * 2} runs under your ceiling`, mine.filter(r => r.km >= 1.5 && isUnder(r, ceil)).length, 8 + Math.floor(m / 3) * 2, 'runs', 50)
      : t('sleep', 'sleep', `Sleep ${hours(step)} hours on 12 nights`, daysOf(c.data.days, a, b).filter(x => (x.sleep ?? 0) >= step * 3600).length, 12, 'nights', 50),
  ]
  return { month: m, name: QUESTS[m], parts, done: parts.every(p => p.done), pts: 200 }
}

export interface Points { band: number; rest: number; sleep: number; tasks: number; challenges: number; earned: number; spent: number; balance: number }

export function monthPoints(c: Ctx, m: number) {
  const q = monthQuest(c, m)
  return q.parts.filter(t => t.done).reduce((n, t) => n + t.pts, 0) + (q.done ? q.pts : 0)
}

/** Points are always recomputed from the data, so a corrected activity corrects the points. */
export function points(c: Ctx): Points {
  const s = c.state.settings, ceil = ceilingOf(s), runs = runsOf(c.data.activities), from = c.state.bank ? addDays(c.state.bank.through, 1) : s.started > gameStart(s.year) ? s.started : gameStart(s.year)
  const b = c.state.bank, p = { band: b?.band ?? 0, rest: b?.rest ?? 0, sleep: b?.sleep ?? 0, tasks: b?.tasks ?? 0 }
  const last = c.today < `${s.year}-12-31` ? c.today : `${s.year}-12-31`
  if (last >= from) for (const d of range(from, last)) {
    const todays = runs.filter(r => dateOf(r) === d)
    if (todays.length) {
      let best = 0
      for (const r of runs) if (dateOf(r) < d && dateOf(r) >= addDays(d, -30)) best = Math.max(best, r.km)
      const cap = Math.max(best * GUARD, 3), km = todays.reduce((n, r) => n + r.km, 0)
      const min = todays.reduce((n, r) => n + (split(r, ceil)?.band ?? 0) / 60, 0)
      // Distance beyond the safe limit earns nothing. At most 90 points a day.
      p.band += Math.round(Math.min(90, min * Math.min(1, cap / km)))
    }
    if (restKept(c, runs, d) || c.state.gym.some(g => g.d === d && g.part)) p.rest += 10
    if ((c.data.days.find(x => x.d === d)?.sleep ?? 0) >= sleepStep(c.data.days, weekStart(d), s.sleepGoal) * 3600) p.sleep += 10
  }
  for (let w = weekStart(from); w <= last; w = addDays(w, 7)) p.tasks += weekTasks(c, w).filter(t => t.done).reduce((n, t) => n + t.pts, 0)
  for (let m = 0; m < 12 && iso(s.year, m, 1) <= last; m++) {
    if (b && iso(s.year, m + 1, 0) <= b.through) continue
    p.tasks += monthPoints(c, m)
  }
  const won = challengePoints(c), earned = p.band + p.rest + p.sleep + p.tasks + won, spent = c.state.claims.reduce((n, x) => n + x.cost, 0)
  return { ...p, challenges: won, earned, spent, balance: earned - spent }
}

export function streakWeek(c: Ctx, w: string) {
  const kept = c.state.bank?.weeks[w]
  if (kept !== undefined) return kept
  const planned = c.plan.weeks.find(x => x.start === w)?.sessions.reduce((n, x) => n + x.km, 0) ?? 0
  const km = kmBetween(runsOf(c.data.activities), w, addDays(w, 6))
  return (planned > 0 && km >= planned * 0.8) || weekTasks(c, w).filter(t => t.done).length >= 2
}
export const PASSES = 2
/** Weeks in a row with 80% of the planned distance or two tasks done. Two rest passes per quarter; paused weeks do not count. */
export function streak(c: Ctx) {
  const s = c.state.settings
  const used = new Map<number, number>()
  let count = 0, best = 0
  const thisWeek = weekStart(c.today)
  const good = (w: string) => streakWeek(c, w)
  for (let w = gameStart(s.year); w < thisWeek && w <= `${s.year}-12-31`; w = addDays(w, 7)) {
    const wk = c.plan.weeks.find(x => x.start === w)
    if (wk && wk.sessions.filter(x => x.paused).length >= 4) continue
    const q = Math.floor(monthOf(w) / 3)
    if (good(w)) count++
    else if (count > 0 && (used.get(q) ?? 0) < PASSES) used.set(q, (used.get(q) ?? 0) + 1)
    else count = 0
    best = Math.max(best, count)
  }
  if (c.today >= gameStart(s.year) && good(thisWeek)) count++
  return { count, best: Math.max(best, count), passesLeft: PASSES - (used.get(Math.floor(monthOf(c.today) / 3)) ?? 0) }
}

export interface Badge { id: string; name: string; detail: string; got: string | null }
/** Badges read your whole history, so years already run count too. */
export function badges(c: Ctx): Badge[] {
  const s = c.state.settings, ceil = ceilingOf(s)
  const runs = runsOf(c.data.activities).slice().sort((a, b) => a.start.localeCompare(b.start))
  const firstRun = (f: (r: Activity) => boolean) => { const r = runs.find(f); return r ? dateOf(r) : null }
  let sum = 0; const total = (goal: number) => { sum = 0; for (const r of runs) { sum += r.km; if (sum >= goal) return dateOf(r) } return null }
  const yearly = (goal: number) => { const m = new Map<string, number>(); for (const r of runs) { const y = r.start.slice(0, 4); m.set(y, (m.get(y) ?? 0) + r.km); if (m.get(y)! >= goal) return dateOf(r) } return null }
  const season = runs.filter(r => dateOf(r) >= `${s.year}-01-01` && dateOf(r) <= `${s.year}-12-31`)
  const seasonKm = (goal: number) => { let n = 0; for (const r of season) { n += r.km; if (n >= goal) return dateOf(r) } return null }
  const coolRow = () => { let n = 0; for (const r of season) { const u = isUnder(r, ceil); if (u === null) continue; n = u ? n + 1 : 0; if (n >= 10) return dateOf(r) } return null }
  const sleepRow = () => { let n = 0; for (const x of c.data.days) { if (x.d < gameStart(s.year)) continue; n = (x.sleep ?? 0) >= s.sleepGoal * 3600 ? n + 1 : 0; if (n >= 7) return x.d } return null }
  const p1 = (m0: number) => mafPace(season.filter(r => monthOf(dateOf(r)) === m0), ceil)
  const faster = () => { const jan = p1(0); if (!jan) return null; for (let m = 1; m < 12; m++) { const x = p1(m); if (x && x <= jan - 30) return iso(s.year, m, 28) } return null }
  return [
    { id: 'half', name: 'Half marathon legs', detail: 'One run of 21.1 km', got: firstRun(r => r.km >= 21.09) },
    { id: 'k1000', name: 'Thousand-kilometre year', detail: '1,000 km in one year', got: yearly(1000) },
    { id: 'life5000', name: 'Five thousand club', detail: '5,000 km in total', got: total(5000) },
    { id: 'cool', name: 'Cool head', detail: '10 runs in a row under the ceiling', got: coolRow() },
    { id: 'sleep7', name: 'Well rested', detail: `7 nights in a row of ${s.sleepGoal} hours`, got: sleepRow() },
    { id: 'faster', name: 'Same heart, faster feet', detail: 'MAF pace 30 seconds faster than January', got: faster() },
    { id: 'q300', name: 'First 300', detail: `300 km in ${s.year}`, got: seasonKm(300) },
    { id: 'q600', name: 'Halfway', detail: `${Math.round(s.yearTarget / 2)} km in ${s.year}`, got: seasonKm(s.yearTarget / 2) },
    { id: 'goal', name: `The ${s.year} finisher`, detail: `${s.yearTarget.toLocaleString('en')} km in ${s.year}`, got: seasonKm(s.yearTarget) },
  ]
}
export { hm }
