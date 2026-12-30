import type { Activity, AppState, Day, Kind, PlanEdits, Sport } from './types.ts'
import { addDays, diffDays, range, weekday, weekStart } from './dates.ts'
import { ceilingOf, dateOf, isUnder, runsOf, split } from './maf.ts'
import { kmOn, type Plan } from './plan.ts'
import { gearOf, sessions } from './coach.ts'
import { limits, loadDays } from './stats.ts'
import { hm } from './recovery.ts'
import { pains, scoreOf, serious, spotName, type Pain } from './score.ts'
import { weighed } from './track.ts'

/** The week to look back on: this one on Sunday, else the one before. */
export const reviewWeek = (today: string) => (weekday(today) === 0 ? weekStart(today) : addDays(weekStart(today), -7))

export interface Shift { d: string; kind: Kind; km: number; was: { kind: Kind; km: number } }
/** `days` change with your yes. `kept` are days you set by hand, which stay. `begun` = the week is already running. */
export interface Offer { title: string; text: string; days: Shift[]; kept: { d: string; kind: Kind; km: number }[]; from: number; to: number; begun: boolean; race?: string }
export interface Review {
  week: string; end: string
  /** The last day is not over yet. `past` = days that count so far. */
  open: boolean; past: number
  /** Kilometres due so far, and in the whole week. */
  planned: number; whole: number
  done: number; runs: number; toRun: number
  days: { d: string; plan: number; did: number; others: Sport[] }[]
  score: number | null; under: number; known: number; band: number
  sleep: number | null; nights: number; good: number
  load: number; usual: number; effort: number | null; pains: Pain[]; weight: number | null
  others: [Sport, number][]
  well: string[]; fix: { id: string; title: string; text: string }; offer: Offer | null
}
export interface ReviewCtx { acts: Activity[]; days: Day[]; state: AppState; plan: Plan; today: string }

/** What a shorter week would change, from today on. Races stay, faster runs become easy, and days you set by hand stay unless something hurts. `rest` = that many of the first runs become days off. */
export function shorter(plan: Plan, from: string, f: number, today: string, o: { hurt?: boolean; rest?: number; edits?: PlanEdits; runs?: Activity[] } = {}): Pick<Offer, 'days' | 'kept'> {
  const out: Pick<Offer, 'days' | 'kept'> = { days: [], kept: [] }; let rest = o.rest ?? 0
  for (const d of range(from, addDays(from, 6))) {
    const x = plan.byDate.get(d)
    if (!x || d < today || x.paused || !x.km || x.kind === 'race' || kmOn(o.runs ?? [], d) > 0.5) continue
    if (rest-- > 0) { out.days.push({ d, kind: 'off', km: 0, was: { kind: x.kind, km: x.km } }); continue }
    const kind: Kind = x.kind === 'tempo' || (o.hurt && x.kind === 'test') ? 'easy' : x.kind, km = kind === 'test' ? x.km : Math.min(x.km, Math.max(2, Math.round(x.km * f * 2) / 2))
    if (kind === x.kind && km >= x.km) continue
    if (o.edits?.overrides[d] && !o.hurt) out.kept.push({ d, kind: x.kind, km: x.km })
    else out.days.push({ d, kind, km, was: { kind: x.kind, km: x.km } })
  }
  return out
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null), one = (v: number) => String(+v.toFixed(1))

export function review(c: ReviewCtx, week: string): Review {
  const { state, plan, today } = c, s = state.settings, ceil = ceilingOf(s), end = addDays(week, 6), open = today <= end, stop = open ? today : end
  const runs = runsOf(c.acts), within = (d: string) => d >= week && d <= end, mine = runs.filter(r => within(dateOf(r)) && r.km >= 0.5), rest = c.acts.filter(a => a.sport !== 'run' && a.sec >= 600 && within(dateOf(a)))
  const session = (d: string) => { const x = d >= s.started ? plan.byDate.get(d) : undefined; return x && !x.paused ? x : undefined }
  const days = range(week, end).map(d => ({ d, plan: session(d)?.km ?? 0, did: kmOn(runs, d), others: [...new Set(rest.filter(a => dateOf(a) === d).map(a => a.sport))] }))
  // Today counts once you ran, or when it is a day off, so a morning look never says you missed something.
  const due = days.filter(x => x.d < today || (x.d === today && x.did > 0.5)), planned = due.reduce((n, x) => n + x.plan, 0), done = days.reduce((n, x) => n + x.did, 0)
  const o = { s, plan, edits: state.plan, ids: sessions(plan, s, state.plan), gear: gearOf(c.acts, c.days, s, today), runs }, scores = mine.map(r => scoreOf(r, o)?.total).filter(v => v != null)
  // Faster runs and races are meant to go over the ceiling.
  const easy = mine.filter(r => !['tempo', 'race'].includes(session(dateOf(r))?.kind ?? '')).map(r => isUnder(r, ceil)).filter(v => v != null)
  const past = Math.max(0, Math.min(7, diffDays(week, stop) + 1)), slept = c.days.filter(d => within(d.d) && d.sleep).map(d => d.sleep!), avg = mean(slept)
  const l = loadDays(c.acts, limits(c.acts, c.days, s.age, today), stop), load = l.filter(x => x.d >= week).reduce((n, x) => n + x.load, 0), usual = l.filter(x => x.d < week && x.d >= addDays(week, -28)).reduce((n, x) => n + x.load, 0) / 4
  const felt = c.acts.filter(a => within(dateOf(a))).map(a => state.feels?.[a.id]?.effort).filter(v => v != null), hurt = pains(c.acts, state.feels, addDays(end, -13), end).filter(p => p.last >= week)
  const ws = weighed(c.days, state.weights), at = (d: string) => ws.filter(w => w.d <= d).at(-1), w1 = at(end), w0 = at(addDays(week, -1)), others = new Map<Sport, number>(); for (const a of rest) others.set(a.sport, (others.get(a.sport) ?? 0) + 1)
  const r: Review = {
    week, end, open, past, planned, whole: days.reduce((n, x) => n + x.plan, 0), done, runs: mine.length, toRun: due.filter(x => x.plan > 0).length, days, score: scores.length ? Math.round(mean(scores)!) : null,
    under: easy.filter(Boolean).length, known: easy.length, band: Math.round(mine.reduce((n, a) => n + (split(a, ceil)?.band ?? 0), 0) / 60),
    sleep: avg, nights: slept.length, good: slept.filter(v => v >= s.sleepGoal * 3600).length, load, usual, effort: mean(felt), pains: hurt,
    weight: w1 && w0 && w1.d >= week && w0.d >= addDays(week, -14) ? w1.trend - w0.trend : null, others: [...others], well: [], fix: { id: 'keep', title: 'Keep going', text: 'Nothing needs fixing. Do the same again next week.' }, offer: null,
  }
  const still = !r.runs && !r.others.length

  if (planned > 0 && done >= planned * 0.9 && done <= planned * 1.2) r.well.push(open ? 'You are on plan so far' : 'You ran what you planned')
  if (r.known >= 2 && r.under / r.known >= 0.7) r.well.push(`${r.under} of ${r.known} runs stayed easy`)
  if (r.good >= 4) r.well.push(`${r.good} nights at your sleep goal`)
  else if (r.nights >= 5) r.well.push(`${r.nights} nights recorded`)
  if (r.well.length < 2 && r.runs >= 2) r.well.push(`${r.runs} runs and ${one(done)} km done`)
  if (r.well.length < 2 && r.others.length && !still) r.well.push(r.runs ? 'You did other sports too' : 'You stayed active')
  if (!r.well.length && r.runs) r.well.push('You went out and ran')

  const next = addDays(week, 7), can = week === reviewWeek(today)
  const make = (f: number, title: string, text: string, sore = false, rest = 0) => {
    if (!can) return
    const x = shorter(plan, next, f, today, { hurt: sore, rest, edits: state.plan, runs }); if (!x.days.length) return
    const all = range(next, addDays(next, 6)), from = all.reduce((n, d) => n + (session(d)?.km ?? 0), 0), race = all.map(session).find(v => v?.kind === 'race' && v.d >= today)
    r.offer = { title, text, ...x, from, to: from - x.days.reduce((n, d) => n + d.was.km - d.km, 0), begun: next < today, race: race && (state.plan.races?.find(q => q.d === race.d)?.name ?? 'Race') }
  }
  const bad = hurt.find(serious)
  if (bad) {
    r.fix = { id: 'pain', title: `Look after your ${bad.spot === 'other' ? 'body' : spotName(bad.spot).toLowerCase()}`, text: `${bad.level >= 3 ? 'You wrote down strong pain.' : `It hurt ${bad.n} times in two weeks.`} Do not run through it. If it hurts when you walk, or is still there after a week, see a doctor or physio.` }
    if (bad.level >= 3) make(0.6, 'Rest first', 'Your next two runs become days off. After that, short and easy, and only if nothing hurts.', true, 2)
    else make(0.6, 'Short and easy', 'Every run is short and easy. Take a day off whenever it hurts.', true)
  } else if (usual > 40 && load / usual > 1.4) {
    r.fix = { id: 'load', title: 'You did much more than usual', text: `The load was ${Math.round((load / usual - 1) * 100)}% above your usual week${r.others.length ? ', other sports included' : ''}. Fast jumps are a common way to get hurt.` }
    make(0.8, 'A lighter week', 'About a fifth shorter, so your body catches up.')
  } else if (r.known >= 2 && r.under / r.known < 0.5) {
    r.fix = { id: 'easy', title: 'Run slower', text: `${r.known - r.under} of ${r.known} ${r.known < r.runs ? 'easy ' : ''}runs went over ${ceil} bpm. Slow down or walk for a minute when the watch passes it.` }
    make(0.85, 'Same time, slower pace', 'A little less distance, so you can go slower without running longer.')
  } else if (planned >= 4 && done < planned * 0.6) {
    r.fix = { id: 'miss', title: 'Get back to your days', text: `You ran ${one(done)} of ${one(planned)} km. Do not catch up. Begin again with short runs.` }
    make(0.8, 'An easier start', 'About a fifth shorter, so every run is easy to finish.')
  } else if (avg != null && r.nights >= 3 && avg < 6.5 * 3600) r.fix = { id: 'sleep', title: 'Sleep more', text: `You slept ${hm(avg)} a night. Go to bed half an hour earlier. It helps more than an extra run.` }
  else if (still && !r.nights) r.fix = { id: 'none', title: 'A quiet week', text: open ? 'Nothing is recorded yet.' : 'Nothing was recorded. Start again with one short, easy run.' }
  else if (past >= 3 && r.nights < 3) r.fix = { id: 'watch', title: 'Wear your watch at night', text: `${r.nights ? `Only ${r.nights} of ${past} nights` : 'No night'} ${r.nights === 1 || !r.nights ? 'was' : 'were'} recorded. With more nights, the app knows when you need rest.` }
  else if (open) r.fix = { ...r.fix, text: 'Nothing needs fixing so far.' }
  return r
}
/** Kinds of advice that ask you to change something. */
export const asks = (r: Review) => !['keep', 'none'].includes(r.fix.id)
