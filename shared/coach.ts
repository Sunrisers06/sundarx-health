import type { Activity, Day, Feel, PlanEdits, Settings, WorkId } from './types.ts'
import { addDays, diffDays, monthOf, range, short, weekday, weekStart } from './dates.ts'
import { pains, serious, spotName } from './score.ts'
import { BAND, ceilingOf, dateOf, isUnder, mafPace, mafTrend, runsOf } from './maf.ts'
import { kmOn, type Plan, type Session, type Week } from './plan.ts'
import { hm, recovery } from './recovery.ts'
import { setsOf, type GymDay } from './gym.ts'
import { limits, loadDays, type LoadDay } from './stats.ts'

/* The coach: turns the distances of the planner into full sessions, weeks and training blocks. Distances never change here. */

/** What the coach knows about your running engine. `guess` = no recent run inside the band, so the pace is a gentle default. */
export interface Gear { ceil: number; pace: number; guess: boolean; rest: number; max: number }
export function gearOf(acts: Activity[], days: Day[], s: Settings, today: string): Gear {
  const ceil = ceilingOf(s), p = mafPace(runsOf(acts).filter(r => dateOf(r) > addDays(today, -60)), ceil), l = limits(acts, days, s.age, today)
  return { ceil, pace: p ?? 480, guess: p == null, rest: l.rest, max: l.max }
}
/** Expected seconds per km at a heart rate, from your MAF pace. The 0.6 was fitted to recent easy and harder runs. */
export const paceAt = (g: Gear, bpm: number) => g.pace * ((g.ceil - BAND / 2 - g.rest) / Math.max(20, bpm - g.rest)) ** 0.6
/** Training load (TRIMP) of some minutes at a heart rate, the same unit as on the Statistics page. */
export const loadOf = (g: Gear, bpm: number, min: number) => { const x = Math.min(1, Math.max(0, (bpm - g.rest) / (g.max - g.rest))); return min * x * 0.64 * Math.exp(1.92 * x) }

export interface Step { part: 'warm' | 'easy' | 'main' | 'fast' | 'cool'; name: string; min: number; km: number; lo: number; hi: number; pace: number; reps?: { n: number; on: number; off: number }; note?: string }
export interface Work { id: WorkId; name: string; why: string; how: string[]; steps: Step[]; min: number; load: number; lo: number; hi: number; easy: number }

export const INFO: Record<WorkId, { name: string; why: string; how: string[] }> = {
  easy: { name: 'Easy run', why: 'Builds the heart, the small blood vessels and the habit. Most of your fitness comes from these runs.', how: ['You can speak in full sentences', 'Slow down or walk when the watch passes your ceiling', 'Short, light steps'] },
  recovery: { name: 'Recovery run', why: 'Brings blood to tired legs after a harder day, without adding new stress.', how: ['Slower than feels natural', 'Stay at the bottom of your band', 'Flat, soft ground if you have it', 'Stop early if something hurts'] },
  strides: { name: 'Easy with strides', why: 'A few short, quick runs keep your legs fast and your running form tidy, with almost no fatigue.', how: ['Run the strides fast but relaxed, never a sprint', 'Walk or jog until you breathe calmly again', 'A short jump in heart rate during a stride is fine'] },
  hills: { name: 'Easy hill run', why: 'Climbing makes calves, hips and hamstrings stronger, while the heart still works easy.', how: ['Take small steps uphill', 'Walk the climb when you reach your ceiling', 'Run down softly, do not brake'] },
  progress: { name: 'Progression run', why: 'Teaches you to start patiently and finish strong, all under your ceiling.', how: ['Start slower than you want to', 'Speed up a little in each third', 'Finish near the ceiling, not over it'] },
  long: { name: 'Long run', why: 'The key run of the week. More time on your feet makes you last longer at every distance.', how: ['Start very easy', 'Your heart rate will drift up. Slow down with it', 'Walk for one minute whenever you need it'] },
  longup: { name: 'Long run, strong finish', why: 'The last part at the top of your band trains you to run well on tired legs.', how: ['Save energy for the last quarter', 'Lift the pace gently, not suddenly', 'Still under your ceiling at the end'] },
  reps: { name: 'Short faster repeats', why: 'Short work above the ceiling raises your speed, now that your easy base carries it.', how: ['Comfortably hard: a few words, not sentences', 'Keep every repeat equally fast', 'Skip it after a bad night. Run easy instead'] },
  blocks: { name: 'Longer faster repeats', why: 'Longer blocks raise the speed you can hold for a long time.', how: ['Controlled, never all out', 'Jog slowly between the blocks', 'Skip it after a bad night. Run easy instead'] },
  steady: { name: 'Steady tempo', why: 'One unbroken block teaches a steady, honest effort, like in a race.', how: ['Start the block a little slower than you think', 'Hold the same effort to the end', 'Skip it after a bad night. Run easy instead'] },
  test: { name: 'MAF test', why: 'The monthly check. Same route, same heart rate: a faster time means a better engine.', how: ['Same route, same time of day', 'Hold your heart rate just under the ceiling', 'Write down heat, wind and sleep. They change the result', 'No hard run the day before'] },
  race: { name: 'Race', why: 'The day you trained for. Trust the easy kilometres in your legs.', how: ['Warm up for 10 minutes first', 'Hold back in the first tenth', 'Eat and drink only what you tried in training'] },
  off: { name: 'Day off', why: 'You get fitter while you rest. The day off is part of the training.', how: ['Walk or stretch if you like', 'Go to bed early'] },
}
/** Other sessions you can pick for the same kind of day. */
export const CHOICES: Partial<Record<Session['kind'], WorkId[]>> = { easy: ['easy', 'recovery', 'strides', 'hills', 'progress'], long: ['long', 'longup'], tempo: ['reps', 'blocks', 'steady'] }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** Minutes spent at a mean heart rate, with repeats taken apart. */
export function pieces(t: Step): { min: number; bpm: number; part: Step['part'] }[] {
  const mid = (t.lo + t.hi) / 2
  if (!t.reps) return [{ min: t.min, bpm: mid, part: t.part }]
  const { n, on, off } = t.reps, down = Math.min(mid - 12, t.lo - 5)
  return Array.from({ length: n * 2 - (t.part === 'fast' ? 1 : 0) }, (_, i) => (i % 2 ? { min: off, bpm: down, part: 'easy' as const } : { min: on, bpm: mid, part: t.part }))
}

/** One session, split into steps. The distances add up to `km`. `raceSec` = expected or wanted race time. */
export function workout(id: WorkId, km: number, g: Gear, raceSec?: number): Work {
  const top = g.ceil, low = top - BAND, info = INFO[id], steps: Step[] = []
  const done = (): Work => {
    const min = steps.reduce((n, t) => n + t.min, 0), core = [...steps].sort((a, b) => Number(b.part === 'fast') - Number(a.part === 'fast') || Number(b.part === 'main') - Number(a.part === 'main') || b.min - a.min)[0]
    const all = steps.flatMap(pieces), hard = all.filter(p => p.bpm > top).reduce((n, p) => n + p.min, 0)
    return { id, ...info, steps, min: Math.round(min), load: Math.round(all.reduce((n, p) => n + loadOf(g, p.bpm, p.min), 0)), lo: core?.lo ?? 0, hi: core?.hi ?? 0, easy: min ? 1 - hard / min : 1 }
  }
  if (id === 'off' || km <= 0) return done()
  const speed = (lo: number, hi: number) => paceAt(g, (lo + hi) / 2)
  /** A step of fixed minutes; takes its distance out of what is left. */
  let left = km
  const timed = (part: Step['part'], name: string, min: number, lo: number, hi: number, note?: string, reps?: Step['reps']) => {
    const off = reps ? Math.min((lo + hi) / 2 - 12, lo - 5) : 0, offMin = reps ? reps.off * (reps.n - 1) : 0
    const d = reps && part === 'fast' ? (reps.n * reps.on * 60) / speed(lo, hi) + (offMin * 60) / paceAt(g, off) : (min * 60) / speed(lo, hi)
    left -= d
    return { part, name, min, km: d, lo, hi, pace: speed(lo, hi), note, reps } as Step
  }
  const dist = (part: Step['part'], name: string, d: number, lo: number, hi: number, note?: string): Step => ({ part, name, km: d, min: Math.max(1, Math.round((d * speed(lo, hi)) / 60)), lo, hi, pace: speed(lo, hi), note })
  const T = (km * g.pace) / 60, w = clamp(Math.round(T * 0.3), 4, 12), c = clamp(Math.round(T * 0.12), 2, 8)
  const warm = () => timed('warm', 'Warm-up', w, top - 30, low, 'Start with a slow jog, let the heart rate rise by itself'), cool = () => timed('cool', 'Cool-down', c, top - 30, low, 'Jog slowly, then walk for two minutes')

  if (id === 'race') {
    const add = km <= 10.1 ? [10, 25] : km <= 21.2 ? [5, 18] : [0, 10], lo = top + add[0], hi = top + add[1], p = raceSec ? raceSec / km : speed(lo, hi)
    const part = (name: string, share: number, a: number, b: number, f: number, note: string): Step => ({ part: 'fast', name, km: km * share, min: Math.max(1, Math.round((km * share * p * f) / 60)), lo: a, hi: b, pace: p * f, note })
    steps.push(part('Hold back', 0.1, lo - 5, hi - 7, 1.03, 'Everyone starts too fast. You do not'), part('Settle', 0.7, lo, hi, 1, 'Same effort all the way, slower uphill'), part('Give what is left', 0.2, lo + 3, hi + 5, 0.985, 'Now you may push'))
    return done()
  }
  if (id === 'test') {
    const a = Math.min(1.5, km * 0.3), b = Math.min(0.5, km * 0.1)
    steps.push(dist('warm', 'Warm-up', a, top - 30, low, 'Ten minutes or more, slowly up to your band'), dist('main', 'The test', km - a - b, top - 3, top, 'Hold this heart rate. The pace is your result'), dist('cool', 'Cool-down', b, top - 30, low))
    return done()
  }
  if (id === 'recovery') { steps.push(dist('easy', 'Very easy', km, low - 5, top - 5, 'No warm-up needed. The whole run is one')); return done() }

  const a = warm(), z = cool()
  if (id === 'strides') {
    const n = T < 20 ? 4 : T < 32 ? 6 : 8, s = timed('main', 'Strides', Math.round(n * 1.25), low, top, `${n} times 15 seconds quick and light, one minute easy after each`, { n, on: 0.25, off: 1 })
    steps.push(a, dist('main', 'Easy running', Math.max(0.2, left), low, top), s, z)
  } else if (id === 'hills') {
    steps.push(a, dist('main', 'Up and down', left, low, top, `${clamp(Math.round((T - w - c) / 4), 3, 10)} climbs of about one minute. No hill? Use a bridge or stairs`), z)
  } else if (id === 'progress') {
    const third = left / 3; steps.push(a, dist('main', 'First third', third, low, low + 4), dist('main', 'Second third', third, low + 3, low + 7), dist('main', 'Last third', third, low + 6, top), z)
  } else if (id === 'longup') {
    const end = left * 0.27; steps.push(a, dist('main', 'Easy running', left - end, low, top - 3), dist('main', 'Strong finish', end, top - 4, top, 'Top of the band, smooth and tall'), z)
  } else if (id === 'reps' || id === 'blocks' || id === 'steady') {
    const room = T * 0.95 - w - c, fit = (on: number, off: number) => clamp(Math.floor((room + off) / (on + off)), 1, 6)
    let on = id === 'blocks' ? 5 : 3, off = id === 'blocks' ? 2 : 1.5, n = fit(on, off)
    if (n < 2) { on = 3; off = 1.5; n = Math.max(2, fit(on, off)) }
    const f = id === 'steady' ? timed('fast', 'Steady block', clamp(Math.round(room * 0.8), 6, 20), top, top + 12, 'One effort, no breaks') : timed('fast', `${n} × ${on} min faster`, Math.round(n * on + (n - 1) * off), top, top + 15, `${off === 1.5 ? '90 seconds' : '2 minutes'} of slow jogging between`, { n, on, off })
    const rest = dist('easy', 'Easy running', Math.max(0, left), low, top)
    if (rest.km >= 0.4) steps.push(a, rest, f, z)
    else { a.km += Math.max(0, left); a.min = Math.round((a.km * a.pace) / 60); steps.push(a, f, z) }
  } else steps.push(a, dist('main', id === 'long' ? 'Long and easy' : 'Easy running', left, low, top), z)
  return done()
}

/* ---- the season ---- */

export interface Phase { name: string; aim: string; text: string; keys: WorkId[]; sign: string }
export const PHASES: Phase[] = [
  { name: 'Base', aim: 'Build the engine', text: 'Many short, easy runs under your ceiling. The body learns to use fat, and tendons get time to grow strong.', keys: ['easy', 'strides', 'long'], sign: 'Your March test is faster than January, at the same heart rate' },
  { name: 'Build', aim: 'Go longer', text: 'The long run grows step by step. Easy hills make the legs stronger without extra impact.', keys: ['hills', 'longup', 'strides'], sign: 'The long run feels like a normal day' },
  { name: 'Sharpen', aim: 'Add speed', text: 'One faster session a week, only when your MAF pace has improved. Everything else stays easy.', keys: ['reps', 'blocks', 'steady'], sign: 'Easy pace drops while the heart rate stays the same' },
  { name: 'Peak', aim: 'Use it all', text: 'Your biggest weeks and longest runs, then an easy finish to the year.', keys: ['longup', 'progress', 'long'], sign: 'Your longest run of the year feels under control' },
]
const middle = (w: string, year: number) => { const d = addDays(w, 3); return d < `${year}-01-01` ? `${year}-01-01` : d > `${year}-12-31` ? `${year}-12-31` : d }
export const phaseOf = (week: string, year: number) => Math.floor(monthOf(middle(week, year)) / 3)
/** Place in the four-week cycle: 1 start, 2 build, 3 biggest, 4 lighter. The opening week is 0. */
export const cycleOf = (i: number) => (i === 0 ? 0 : ((i - 1) % 4) + 1)

/** Picks a session for every day: one special easy run a week, recovery after hard days, and your own choices. */
export function sessions(plan: Plan, s: Settings, edits: PlanEdits): Map<string, WorkId> {
  const out = new Map<string, WorkId>(), hard = (d: string) => ['long', 'test', 'tempo', 'race'].includes(plan.byDate.get(d)?.kind ?? 'off')
  for (const [d, x] of plan.byDate) if (x.pre) out.set(d, x.kind === 'off' ? 'off' : 'easy')
  plan.weeks.forEach((w, i) => {
    const phase = phaseOf(w.start, s.year), turn = cycleOf(i), quiet = w.light || i === 0 || !!w.near
    const legs = (d: string) => s.gym && weekday(addDays(d, -1)) === s.gymDays[0], free = w.sessions.filter(x => x.kind === 'easy' && !hard(addDays(x.d, -1)) && !legs(x.d) && x.km >= (edits.rhythm ? edits.rhythm.main - 0.5 : 2.5)), tempo = w.sessions.some(x => x.kind === 'tempo')
    const star = quiet || tempo || (phase === 0 && i < 3) ? undefined : free[Math.floor((free.length - 1) / 2)]
    const special: WorkId = phase === 0 ? 'strides' : phase === 1 ? (turn % 2 ? 'hills' : 'strides') : phase === 2 ? 'strides' : turn % 2 ? 'progress' : 'hills'
    for (const x of w.sessions) {
      if (x.pre) continue
      const mine = edits.works?.[x.d], can = CHOICES[x.kind]
      out.set(x.d, mine && can?.includes(mine) ? mine
        : x.kind === 'off' || x.kind === 'test' || x.kind === 'race' ? x.kind
        : x.kind === 'tempo' ? (turn === 2 ? 'blocks' : turn === 3 ? 'steady' : 'reps')
        : x.kind === 'long' ? (!edits.big && !quiet && (phase === 1 || phase === 3) && turn === 3 ? 'longup' : 'long')
        : x === star ? special : (edits.rhythm && x.d >= edits.rhythm.from ? x.km <= edits.rhythm.easy : hard(addDays(x.d, -1))) ? 'recovery' : 'easy')
    }
  })
  return out
}
export const nearRace = (edits: PlanEdits, d: string) => (edits.races ?? []).find(r => r.d === d)
export function workOn(x: Session, ids: Map<string, WorkId>, g: Gear, edits: PlanEdits, guess?: (km: number) => number | undefined): Work {
  const r = x.kind === 'race' ? nearRace(edits, x.d) : undefined
  return workout(ids.get(x.d) ?? x.kind as WorkId, x.paused ? 0 : x.km, g, r ? r.goal ?? guess?.(r.km) : undefined)
}

export interface WeekSum { week: Week; i: number; phase: number; turn: number; km: number; min: number; load: number; long: number; easy: number; key: WorkId | null; change: number | null }
export function weekSums(plan: Plan, ids: Map<string, WorkId>, g: Gear, s: Settings, edits: PlanEdits): WeekSum[] {
  let before: number | null = null
  return plan.weeks.map((week, i) => {
    const xs = week.sessions.filter(x => x.km > 0 && !x.paused), ws = xs.map(x => workOn(x, ids, g, edits)), min = ws.reduce((n, w) => n + w.min, 0), km = xs.reduce((n, x) => n + x.km, 0)
    const rank: WorkId[] = ['race', 'test', 'steady', 'blocks', 'reps', 'longup', 'hills', 'progress', 'strides', 'long'], key = rank.find(k => xs.some(x => ids.get(x.d) === k)) ?? null
    const change = before && i > 1 ? km / before - 1 : null; before = km
    return { week, i, phase: phaseOf(week.start, s.year), turn: cycleOf(i), km, min, load: ws.reduce((n, w) => n + w.load, 0), long: xs.reduce((n, x) => Math.max(n, x.km), 0), easy: min ? ws.reduce((n, w) => n + w.easy * w.min, 0) / min : 1, key, change }
  })
}

/** What this week is for, in one line and a few plain facts. */
export function weekFocus(w: WeekSum): { title: string; text: string } {
  const p = PHASES[w.phase]
  if (w.week.near === 'race') return { title: 'Race week', text: 'Very little running and a lot of sleep. The work is done. Nothing you do now makes you fitter, but it can make you tired.' }
  if (w.week.near === 'taper') return { title: 'Taper week', text: 'Less distance, same rhythm. Your legs collect strength for the race.' }
  if (w.week.near === 'after') return { title: 'Recovery after the race', text: 'Short and very easy. Sore legs come back first, deeper tiredness takes longer.' }
  if (w.i === 0) return { title: 'Opening week', text: 'Find your rhythm. Keep every run short and easy, and get used to looking at your heart rate.' }
  if (w.week.light) return { title: 'Lighter week', text: 'Less distance than usual. This is when the last three weeks turn into fitness. Do not fill the free time with extra runs.' }
  return { title: `${p.aim}, week ${w.turn} of 4`, text: w.turn === 1 ? `A fresh start after the easier days. ${p.text}` : w.turn === 2 ? `Steady work. ${p.text}` : `The biggest week of this block. Protect your sleep, and a lighter week follows. ${w.phase === 2 ? 'Do not push the easy days.' : ''}`.trim() }
}

/* ---- fuel, strength, sleep ---- */

/** Sports-nutrition guidance: carbohydrate during exercise matters from about an hour on, 30 to 60 g per hour. */
export const fuelFor = (min: number, race = false) => min < 1 ? '' : min < 60 ? 'Water when you are thirsty. No gel or drink mix needed.' : min < 75 && !race ? 'Take water. A banana before is enough.' : `Take water and 30 to 60 g of carbohydrate per hour, about ${Math.max(1, Math.round((min / 60) * 1.8))} gels. Try them in training first.`

export interface Extra { name: string; min: number; moves: string[] }
const STRENGTH: Extra[] = [
  { name: 'Strength A', min: 15, moves: ['Squat, 3 × 10', 'Calf raise on one leg, 3 × 12', 'Glute bridge, 3 × 12', 'Side plank, 2 × 30 s each side'] },
  { name: 'Strength B', min: 15, moves: ['Split squat, 3 × 8 each leg', 'One-leg deadlift, 3 × 8', 'Calf raise, bent knee, 3 × 15', 'Dead bug, 2 × 10 each side'] },
]
const MOBILITY: Extra = { name: 'Mobility', min: 8, moves: ['Hip flexor stretch, 1 min each side', 'Calf stretch, 1 min each side', 'Ankle circles and rocks', 'Slow leg swings, 10 each way'] }
/** Two short strength days at home and mobility after the long run. With the gym on, the workouts there replace the ones at home. */
export function extraOn(week: Week, d: string, s: Settings): Extra | null {
  const x = week.sessions.find(v => v.d === d)
  if (!x || x.paused || x.pre || s.extras === false) return null
  const big = (v?: Session) => !!v && ['long', 'test', 'race', 'tempo'].includes(v.kind)
  if (x.kind === 'long' || x.kind === 'race') return MOBILITY
  if (week.near === 'race' || s.gym) return null
  const next = (v: Session) => week.sessions[week.sessions.indexOf(v) + 1]
  let days = week.sessions.filter(v => v.kind === 'easy' && !big(next(v)))
  if (days.length > 2) days = [days[0], days.at(-1)!]
  const i = days.slice(0, week.light || week.near ? 1 : 2).indexOf(x)
  return i < 0 ? null : STRENGTH[i]
}

/* ---- load ahead ---- */

/** Fitness and fatigue if you follow the plan, continued from today with the same weights as Statistics. */
export function project(past: LoadDay[], plan: Plan, ids: Map<string, WorkId>, g: Gear, edits: PlanEdits, runs: Activity[], today: string, to: string): LoadDay[] {
  const now = past.at(-1), out: LoadDay[] = []
  let fitness = now?.fitness ?? 0, fatigue = now?.fatigue ?? 0
  const x0 = plan.byDate.get(today)
  if (x0 && kmOn(runs, today) < 0.5) { const add = workOn(x0, ids, g, edits).load; fitness += (2 / 43) * add; fatigue += (2 / 8) * add }
  for (const d of today < to ? range(addDays(today, 1), to) : []) {
    const x = plan.byDate.get(d), load = x && !x.paused ? workOn(x, ids, g, edits).load : 0, form = fitness - fatigue
    fitness += (2 / 43) * (load - fitness); fatigue += (2 / 8) * (load - fatigue)
    out.push({ d, load, fitness, fatigue, form })
  }
  return out
}

/* ---- what the coach says now ---- */

export interface Note { id: string; tone: 'good' | 'info' | 'watch'; title: string; text: string; act?: 'rest' | 'lighter' | 'race' }
export function coachNotes(o: { acts: Activity[]; days: Day[]; s: Settings; edits: PlanEdits; plan: Plan; today: string; feels?: Record<string, Feel> }): Note[] {
  const { acts, days, s, edits, plan, today } = o, ceil = ceilingOf(s), runs = runsOf(acts), out: Note[] = [], x = plan.byDate.get(today)
  const rec = recovery(days, today, s.sleepGoal), left = !!x && x.km > 2 && !x.paused && kmOn(runs, today) < 0.5
  if (rec.level === 'rest' && left) out.push({ id: 'rest', tone: 'watch', title: 'Your body asks for rest today', text: 'Sleep, HRV and resting heart rate: at least two are worse than usual for you.', act: 'rest' })

  const hurt = pains(acts, o.feels, addDays(today, -13), today).find(serious)
  if (hurt) out.push({ id: 'pain', tone: 'watch', title: hurt.level >= 3 ? `Strong ${spotName(hurt.spot).toLowerCase()} pain on ${short(hurt.last)}` : `${spotName(hurt.spot)} pain on ${hurt.n} days in two weeks`, text: 'Run less, or not at all, until it is gone. If it hurts when you walk, or stays for a week, see a doctor or physio.', act: 'lighter' })
  const felt = runs.filter(r => dateOf(r) > addDays(today, -14) && dateOf(r) <= today && ['easy', 'long'].includes(plan.byDate.get(dateOf(r))?.kind ?? '')).map(r => o.feels?.[r.id]?.effort).filter(v => v != null), tough = felt.filter(v => v >= 7).length
  if (tough >= 2) out.push({ id: 'effort', tone: 'watch', title: `${tough} easy runs felt hard`, text: 'Easy days should feel like 2 to 4 of 10. Heat, short sleep or too much running can be behind it. Make the next days shorter.', act: 'lighter' })

  const l = loadDays(acts, limits(acts, days, s.age, today), today), week = l.slice(-7).reduce((n, v) => n + v.load, 0), month = l.slice(-28).reduce((n, v) => n + v.load, 0) / 4
  if (l.length >= 28 && month > 40) {
    const r = week / month
    if (r > 1.3) out.push({ id: 'load', tone: 'watch', title: `Load is ${Math.round((r - 1) * 100)}% above your usual week`, text: 'A fast jump is a common way to get hurt. Make the days ahead shorter.', act: 'lighter' })
    else if (r < 0.7) out.push({ id: 'fresh', tone: 'info', title: 'You are fresh', text: `The last seven days were ${Math.round((1 - r) * 100)}% lighter than your usual week. Start again gently, not with a catch-up run.` })
  }
  const recent = runs.filter(r => dateOf(r) > addDays(today, -28) && dateOf(r) <= today).map(r => isUnder(r, ceil)).filter(v => v != null), over = recent.filter(v => !v).length
  if (recent.length >= 3) out.push(over / recent.length > 0.3
    ? { id: 'easy', tone: 'watch', title: `${over} of your last ${recent.length} runs went over ${ceil} bpm`, text: 'Easy days only work when they are easy. Slow down, or walk for a minute when the watch passes your ceiling.' }
    : { id: 'easy', tone: 'good', title: 'Your easy runs are really easy', text: `${recent.length - over} of your last ${recent.length} runs stayed under ${ceil} bpm.` })

  const t = mafTrend(runs, ceil, today)
  if (!t.now && recent.length >= 3) out.push({ id: 'maf', tone: 'info', title: 'Too little time in your band to see progress', text: `Run 30 minutes or more between ${ceil - BAND} and ${ceil} bpm this month. Then your MAF pace can be compared.` })
  if (t.now && t.before) {
    const pct = Math.abs(1 - t.now / t.before) * 100, by = pct.toFixed(pct < 10 ? 1 : 0)
    if (t.improving) out.push({ id: 'maf', tone: 'good', title: `MAF pace is ${by}% faster`, text: 'Same heart rate, more speed than in the eight weeks before. Your base is growing.' })
    else if (t.now > t.before * 1.02) out.push({ id: 'maf', tone: 'info', title: `MAF pace is ${by}% slower`, text: 'Heat, stress, short sleep or a break can do this. Stay easy and look again in two weeks.' })
  }
  const nights = days.filter(d => d.d > addDays(today, -7) && d.d <= today && d.sleep).map(d => d.sleep!), avg = nights.reduce((a, b) => a + b, 0) / nights.length
  if (nights.length >= 4 && avg < 6.5 * 3600) out.push({ id: 'sleep', tone: 'watch', title: `You slept ${hm(avg)} a night this week`, text: 'Adults need seven hours or more. For a runner, sleep is where the training pays off.' })

  const race = [...(edits.races ?? [])].filter(r => r.d >= today).sort((a, b) => a.d.localeCompare(b.d))[0]
  if (race) {
    const n = diffDays(today, race.d), long = [...plan.byDate.values()].filter(v => v.d >= today && v.d < race.d && !v.paused).reduce((m, v) => Math.max(m, v.km), 0)
    out.unshift(long < race.km * 0.7
      ? { id: 'race', tone: 'watch', title: `${race.name}: the long run is too short`, text: `Your longest planned run before it is ${long} km. For ${race.km} km, get to about ${Math.round(race.km * 0.75)} km first: raise the year target, or pick a shorter race.`, act: 'race' }
      : { id: 'race', tone: 'info', title: n === 0 ? `${race.name} is today` : `${race.name} in ${n < 14 ? `${n} ${n === 1 ? 'day' : 'days'}` : `${Math.floor(n / 7)} weeks`}`, text: `Your longest planned run before it is ${long} km. The last days get lighter by themselves.`, act: 'race' })
  }
  const order = { watch: 0, info: 1, good: 2 }
  return out.sort((a, b) => Number(b.id === 'pain') - Number(a.id === 'pain') || Number(b.id === 'race') - Number(a.id === 'race') || order[a.tone] - order[b.tone]).slice(0, 4)
}

/** The rest of this week, a quarter shorter. */
export const lighter = (plan: Plan, today: string) => (plan.weeks.find(w => w.start === weekStart(today))?.sessions ?? []).filter(x => x.d >= today && x.km > 2 && !x.paused && x.kind !== 'race').map(x => ({ d: x.d, kind: x.kind === 'tempo' ? 'easy' as const : x.kind, km: Math.max(2, Math.round(x.km * 0.75 * 2) / 2) }))

/* ---- calendar file ---- */

const esc = (t: string) => t.replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n')
const fold = (line: string) => { const out: string[] = []; let cur = '', size = 0; for (const ch of line) { const n = new TextEncoder().encode(ch).length; if (size + n > 73) { out.push(cur); cur = ' '; size = 1 } cur += ch; size += n } return [...out, cur].join('\r\n') }
const mmss = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
export const stepLine = (t: Step) => `${t.name}: ${t.min} min, ${Math.round(t.lo)}–${Math.round(t.hi)} bpm, about ${mmss(t.pace)} /km`
/** All-day events any calendar can import. */
/** With `at` ("06:30") every run has a clock time and an alarm 15 minutes before; without it, runs are all-day entries. */
export function ics(plan: Plan, ids: Map<string, WorkId>, g: Gear, edits: PlanEdits, from: string, to: string, at?: string, gyms: GymDay[] = []): string {
  const day = (d: string) => d.replaceAll('-', ''), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SundarX Health//Plan//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Running plan']
  for (const x of [...plan.byDate.values()].filter(v => v.d >= from && v.d <= to && v.km > 0 && !v.paused).sort((a, b) => a.d.localeCompare(b.d))) {
    const w = workOn(x, ids, g, edits), name = nearRace(edits, x.d)?.name ?? w.name
    out.push('BEGIN:VEVENT', `UID:${x.d}@maf-year`, `DTSTAMP:${day(from)}T000000Z`, ...(at ? [`DTSTART:${day(x.d)}T${at.replace(':', '')}00`, `DURATION:PT${Math.max(10, Math.round(w.min))}M`] : [`DTSTART;VALUE=DATE:${day(x.d)}`, `DTEND;VALUE=DATE:${day(addDays(x.d, 1))}`]), `SUMMARY:${esc(`${name}, ${x.km} km`)}`, `DESCRIPTION:${esc([`About ${w.min} min`, ...w.steps.map(stepLine), '', w.why].join('\n'))}`, 'TRANSP:TRANSPARENT', ...(at ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`${name}, ${x.km} km`)}`, 'TRIGGER:-PT15M', 'END:VALARM'] : []), 'END:VEVENT')
  }
  for (const x of gyms) out.push('BEGIN:VEVENT', `UID:${x.d}-gym@maf-year`, `DTSTAMP:${day(from)}T000000Z`, `DTSTART;VALUE=DATE:${day(x.d)}`, `DTEND;VALUE=DATE:${day(addDays(x.d, 1))}`, `SUMMARY:${esc(`Gym: ${x.name.toLowerCase()}`)}`, `DESCRIPTION:${esc([`About ${x.min} min`, ...x.moves.map(m => `${m.ex}: ${setsOf(m, x)} sets`)].join('\n'))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT')
  return [...out, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}
