import type { Activity, AppState, GymPart, GymSession, GymSet, PlanEdits, Settings } from './types.ts'
import { addDays, diffDays, range, weekday, weekStart } from './dates.ts'
import { buildPlan, freeze, outlook, type Plan } from './plan.ts'

/* ---- muscles ---- */

export type Muscle = 'chest' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques' | 'upperback' | 'lats' | 'lowerback' | 'hips' | 'glutes' | 'quads' | 'hams' | 'inner' | 'calves'
/** Name, and what a runner has from it. */
export const MUSCLES: Record<Muscle, [string, string]> = {
  chest: ['Chest', 'Pushing strength, and a balance to all the pulling'],
  shoulders: ['Shoulders', 'Keep your arm swing loose late in a long run'],
  biceps: ['Front of the arm', 'Hold your elbows bent for hours'],
  triceps: ['Back of the arm', 'Pushing strength for daily life'],
  forearms: ['Forearms and grip', 'Let you hold heavier weights later'],
  abs: ['Belly', 'Keeps your hips level when you get tired'],
  obliques: ['Side of the trunk', 'Stops your body from twisting at every step'],
  upperback: ['Upper back', 'Holds you upright when you get tired'],
  lats: ['Wide back', 'Links your arm swing to your hips'],
  lowerback: ['Lower back', 'Carries your trunk on hills and long runs'],
  hips: ['Outer hip', 'Keeps knee and hip in line on one leg'],
  glutes: ['Buttocks', 'The motor that pushes you forward'],
  quads: ['Front of the thigh', 'Catches your weight at every landing'],
  hams: ['Back of the thigh', 'Pulls the leg back and protects at speed'],
  inner: ['Inner thigh', 'Steadies the leg under your body'],
  calves: ['Calves and Achilles', 'Give back the most energy at every step'],
}
export const MUSCLE_IDS = Object.keys(MUSCLES) as Muscle[]
/** What a run works, most first. */
export const RUN_MUSCLES: Muscle[] = ['calves', 'quads', 'glutes', 'hams', 'hips']

/* ---- the two workouts ---- */

export interface Move {
  ex: string; how: string; instead: string
  main: Muscle[]; help: Muscle[]
  low: number; high: number // reps, or seconds when `sec`
  from?: number // first stage that has it
  extra?: boolean // always two sets
  heavy?: boolean // fewer reps with more weight in the last stage
  free?: boolean // your own body weight
  sec?: boolean; each?: boolean // `each`: per leg or side
  hint?: string // which weight to write down
  start?: string // a weight to try first
}
const ONE = 'Write the weight of one dumbbell'
export const MOVES: Record<GymPart, Move[]> = {
  lower: [
    { ex: 'Goblet squat', main: ['quads', 'glutes', 'inner'], help: ['abs', 'lowerback'], low: 8, high: 12, heavy: true, hint: 'One dumbbell, held at the chest', start: '6 to 10 kg', how: 'Sit down between your heels, chest up, then stand tall.', instead: 'Leg press' },
    { ex: 'Romanian deadlift', main: ['hams', 'glutes', 'lowerback'], help: ['forearms', 'upperback'], low: 8, high: 12, heavy: true, hint: ONE, start: '5 to 8 kg', how: 'Push your hips back with a flat back until you feel the back of your legs.', instead: 'Leg curl machine' },
    { ex: 'Step-up', main: ['quads', 'glutes', 'hips'], help: ['hams', 'calves', 'inner'], low: 8, high: 12, each: true, hint: ONE, start: 'no weight, later 4 kg', how: 'Use a knee-high box or lower. Push through the whole foot and step down slowly.', instead: 'Split squat, holding on to something' },
    { ex: 'Calf raise', main: ['calves'], help: [], low: 10, high: 15, hint: ONE, start: 'no weight, later 5 kg', how: 'Up for one second, down for three.', instead: 'Calf raise machine' },
    { ex: 'Side plank', main: ['obliques', 'hips'], help: ['abs', 'shoulders'], low: 15, high: 40, extra: true, sec: true, each: true, free: true, how: 'On your elbow, body in one line. Bend your knees if it is too hard.', instead: 'Side-lying leg raise' },
    { ex: 'Push-up', main: ['chest', 'triceps'], help: ['shoulders', 'abs'], low: 5, high: 12, from: 1, extra: true, free: true, how: 'Hands on a bench at first, on the floor when 12 are easy.', instead: 'Chest press machine, light' },
    { ex: 'One-arm row', main: ['lats', 'upperback'], help: ['biceps', 'shoulders'], low: 8, high: 12, from: 2, extra: true, each: true, hint: ONE, start: '6 to 8 kg', how: 'One hand on a bench, pull the elbow to your hip.', instead: 'Seated row, light' },
  ],
  upper: [
    { ex: 'Dumbbell bench press', main: ['chest', 'triceps'], help: ['shoulders'], low: 8, high: 12, heavy: true, hint: ONE, start: '5 to 8 kg', how: 'Feet flat, shoulder blades together. Lower slowly to chest height.', instead: 'Chest press machine or push-ups' },
    { ex: 'Lat pulldown', main: ['lats', 'biceps'], help: ['upperback', 'forearms'], low: 8, high: 12, heavy: true, start: '20 to 25 kg', how: 'Palms towards you. Pull the bar to your upper chest and lead with the elbows.', instead: 'Assisted chin-up' },
    { ex: 'Seated row', main: ['upperback', 'lats'], help: ['biceps', 'shoulders', 'forearms'], low: 8, high: 12, heavy: true, start: '15 to 25 kg', how: 'Sit tall, pull to your belly and squeeze your shoulder blades.', instead: 'One-arm dumbbell row' },
    { ex: 'Dumbbell shoulder press', main: ['shoulders', 'triceps'], help: ['upperback'], low: 8, high: 12, heavy: true, hint: ONE, start: '4 to 6 kg', how: 'Press up without leaning back. Sit if your lower back moves.', instead: 'Shoulder press machine' },
    { ex: 'Dead bug', main: ['abs'], help: ['obliques'], low: 6, high: 12, extra: true, each: true, free: true, how: 'On your back, lower the opposite arm and leg. Your lower back stays on the floor.', instead: 'Plank' },
    { ex: 'Glute bridge', main: ['glutes'], help: ['hams', 'hips'], low: 10, high: 15, from: 1, extra: true, free: true, how: 'On your back, feet flat. Lift your hips and hold for one second. Light, so your runs stay fresh.', instead: 'Clamshell with a band' },
    { ex: 'Farmer carry', main: ['forearms', 'upperback'], help: ['obliques', 'abs'], low: 20, high: 40, from: 2, extra: true, sec: true, hint: ONE, start: '10 to 12 kg', how: 'A dumbbell in each hand. Walk tall and slowly.', instead: 'Hold the dumbbells and stand still' },
  ],
}
export const PART_NAME: Record<GymPart, string> = { lower: 'Lower body', upper: 'Upper body' }
/** An exercise inside a sentence. */
export const exLow = (ex: string) => ex.toLowerCase().replace('romanian', 'Romanian')
const PARTS: GymPart[] = ['lower', 'upper']
export const moveOf = (ex: string) => [...MOVES.lower, ...MOVES.upper].find(m => m.ex === ex)

/** From slow to hard, for somebody new to lifting. The steps follow the workouts you finished, not the calendar. */
export const STAGES = [
  { from: 0, name: 'Learn the moves', short: 'Learn', sets: 2, spare: 4, text: 'Five exercises, two light sets. Stop when you could still do four more. Slow and clean counts more than weight.' },
  { from: 2, name: 'Build the habit', short: 'Habit', sets: 2, spare: 3, text: 'One more exercise for the other half of the body, and a little more each week. Stop with three left.' },
  { from: 6, name: 'Get stronger', short: 'Stronger', sets: 3, spare: 2, text: 'Seven exercises, three sets of the big ones. Stop when you could still do two more.' },
  { from: 16, name: 'Lift heavy', short: 'Heavy', sets: 3, spare: 2, text: 'The big lifts get heavier: 5 to 8 repetitions, with two to three minutes of rest. Still never until you fail.' },
]
export const HEAVY = 3
export const stageOf = (n: number) => STAGES.findLastIndex(x => n >= x.from)
export const movesAt = (part: GymPart, stage: number) => MOVES[part].filter(m => (m.from ?? 0) <= stage)
/** Lowest and highest number for a stage. */
export const span = (m: Move, stage: number): [number, number] => (m.heavy && stage >= HEAVY ? [5, 8] : [m.low, m.high])
/** Small exercises always have two sets, the big ones follow the stage. */
export const setsOf = (m: Move, g: { sets: number }) => (m.extra ? Math.min(2, g.sets) : g.sets)
/** After this many days without a workout you start a little lighter. */
export const BREAK_DAYS = 21
/** Warm-up and rests included. */
export const minutesOf = (moves: Move[], sets: number, stage: number) => Math.round((6 + moves.reduce((n, m) => n + setsOf(m, { sets }) * (m.heavy && stage >= HEAVY ? 3 : m.extra ? 1.8 : 2.3), 0)) / 5) * 5

/** Sets a muscle gets: one for the muscles an exercise is made for, half for those that help. */
export function setsPer(days: { moves: Move[]; sets: number }[]): Record<Muscle, number> {
  const out = Object.fromEntries(MUSCLE_IDS.map(m => [m, 0])) as Record<Muscle, number>
  for (const g of days) for (const m of g.moves) { const n = setsOf(m, g); for (const x of m.main) out[x] += n; for (const x of m.help) out[x] += n / 2 }
  return out
}

/** One workout a week counts for its day, even when you did it a day earlier or later. */
export const doneFor = (gym: GymSession[], part: GymPart, d: string) => gym.some(g => g.part === part && weekStart(g.d) === weekStart(d))
export const doneBefore = (gym: GymSession[], part: GymPart, d: string) => gym.filter(g => g.part === part && g.d < d).length

/** Weight and reps for the next time: more reps first, then 2.5 kg more and back to the low number. A light day repeats the last one. */
export function nextSets(gym: GymSession[], part: GymPart, d: string, stage: number, sets: number, light = false): GymSet[] {
  const past = gym.filter(g => g.d < d).sort((a, b) => b.d.localeCompare(a.d)), last = past.find(g => g.part === part), back = !!last && diffDays(last.d, d) > BREAK_DAYS
  return movesAt(part, stage).flatMap(m => {
    const old = past.map(g => g.sets.filter(x => x.ex === m.ex)).find(x => x.length), [low, high] = span(m, stage), up = (kg: number) => Math.ceil(kg / 2.5 - 1e-6) * 2.5
    let reps = low, kg = 0
    if (old) {
      const least = Math.min(...old.map(x => x.reps)); kg = Math.min(...old.map(x => x.kg))
      if (back) kg = Math.floor((kg * 0.9) / 2.5) * 2.5
      else if (light) reps = Math.min(high, Math.max(1, least))
      else if (least > high && !m.free) kg = Math.max(kg + 2.5, up(kg * 1.1)) // the step from many reps to heavy ones
      else if (least >= high && !m.free) kg += 2.5
      else reps = Math.min(high, least + (m.sec ? 5 : 1))
    }
    return Array.from({ length: setsOf(m, { sets }) }, () => ({ ex: m.ex, reps, kg }))
  })
}

/* ---- gym days in the running week ---- */

/** What you train on a day: your weekly pattern, or your own change for that day. */
export function gymOn(s: Settings, edits: PlanEdits, d: string): GymPart | null {
  if (!s.gym || d < (s.gymFrom ?? s.started)) return null
  const mine = edits.gyms?.[d]
  if (mine) return mine === 'off' ? null : mine
  const i = s.gymDays.indexOf(weekday(d))
  return i < 0 ? null : PARTS[i % 2]
}
/** `sets`: of the big exercises. `calm`: your biggest running week, so the legs do one set less. */
export interface GymDay { d: string; part: GymPart; name: string; stage: number; moves: Move[]; sets: number; min: number; light: boolean; calm: boolean; done: boolean }
export function gymDay(plan: Plan, state: AppState, d: string, today: string): GymDay | null {
  const s = state.settings, part = gymOn(s, state.plan, d), x = plan.byDate.get(d)
  if (!part || !x || x.paused || x.kind === 'race' || d > `${s.year}-12-31`) return null
  const wk = plan.weeks.find(w => w.start === weekStart(d))
  if (wk?.near === 'race' && part === 'lower') return null // fresh legs for the race
  let n = doneBefore(state.gym, part, d <= today ? d : addDays(today, 1))
  // Days ahead count the workouts planned before them.
  if (d > today) for (const y of range(today, addDays(d, -1))) if (gymOn(s, state.plan, y) === part && !plan.byDate.get(y)?.paused && !doneFor(state.gym, part, y)) n++
  const stage = stageOf(n), light = !!wk?.light || !!wk?.near, calm = !light && part === 'lower' && STAGES[stage].sets > 2 && plan.weeks.indexOf(wk!) % 4 === 3, sets = light || calm ? 2 : STAGES[stage].sets, moves = movesAt(part, stage)
  return { d, part, name: PART_NAME[part], stage, moves, sets, min: minutesOf(moves, sets, stage), light, calm, done: doneFor(state.gym, part, d) }
}
/** The next workout from a day on that is not done yet. */
export function nextGym(plan: Plan, state: AppState, from: string, today: string, part?: GymPart): GymDay | null {
  for (let i = 0; i < 42; i++) { const g = gymDay(plan, state, addDays(from, i), today); if (g && !g.done && (!part || g.part === part)) return g }
  return null
}

/* ---- four runs, two gym days, one rest day ---- */

export interface Mix { rest: number; lower: number; upper: number; long: number }
const cyc = (a: number, b: number) => (b - a + 7) % 7
/** Finds the best two gym days for a rest day and a long-run day (0 = Sunday). Leg day stays away from the long run and has no run right after it, and runs come in short rows. */
export const mix = (rest: number, long: number): Mix => search(rest, long).m
/** The best week around a long run, with the rest day chosen too. */
export const bestMix = (long: number): Mix => [1, 2, 3, 4, 5, 6, 0].filter(d => d !== long).map(rest => search(rest, long)).reduce((a, b) => (b.cost < a.cost - 1e-9 ? b : a)).m
function search(rest: number, long: number) {
  let best: { m: Mix; cost: number } | null = null
  for (const lower of [1, 2, 3, 4, 5, 6, 0]) for (const upper of [1, 2, 3, 4, 5, 6, 0]) {
    if (new Set([rest, long, lower, upper]).size < 4) continue
    const rows: number[] = []; let row = 0 // runs in a row, starting after the rest day
    for (let i = 1; i <= 7; i++) { const d = (rest + i) % 7; if (d === rest || d === lower || d === upper) { if (row) rows.push(row); row = 0 } else row++ }
    const gap = Math.min(cyc(lower, upper), cyc(upper, lower))
    // In people new to lifting, running is harder for up to two days after leg training.
    const next = (lower + 1) % 7, sore = next !== rest && next !== upper ? 3 : 0
    const cost = sore + [0, 9, 4, 1, 0, 0, 3][cyc(lower, long)] + [0, 2, 0, 0, 0, 0, 0.5][cyc(upper, long)] + (gap < 2 ? 3 : 0) + rows.reduce((n, r) => n + Math.max(0, r - 2) * 1.5 + r * r * 0.1, 0)
    if (!best || cost < best.cost - 1e-9) best = { m: { rest, lower, upper, long }, cost }
  }
  return best!
}
/** The pattern in your settings, when it is one of four runs, two gym days and one rest day. */
export function mixOf(s: Settings): Mix | null {
  const [lower, upper] = s.gymDays
  if (!s.gym || s.gymDays.length !== 2 || s.offDays.length !== 3 || !s.offDays.includes(lower) || !s.offDays.includes(upper) || s.offDays.includes(s.longDay)) return null
  return { rest: s.offDays.find(d => d !== lower && d !== upper)!, lower, upper, long: s.longDay }
}
/** Puts the pattern into the plan. Runs you set by hand on days that are now for the gym or for rest are taken out. */
export function setMix(a: AppState, m: Mix, runs: Activity[], today: string) {
  const s = a.settings, was = mixOf(s)
  s.gym = true; s.gymDays = [m.lower, m.upper]; s.offDays = [m.rest, m.lower, m.upper]; s.longDay = m.long
  if (!was) s.gymFrom = today
  for (const d of Object.keys(a.plan.overrides)) if (d > today && a.plan.overrides[d].km > 0 && a.plan.overrides[d].kind !== 'race' && s.offDays.includes(weekday(d))) { delete a.plan.overrides[d]; if (a.plan.works) delete a.plan.works[d] }
  for (const d of Object.keys(a.plan.gyms ?? {})) if (d > today) delete a.plan.gyms![d]
  // With fixed run distances the year target follows from the plan, as it does when you change the distances.
  if (!was && a.plan.rhythm) s.yearTarget = Math.max(50, Math.floor(outlook(buildPlan(s, a.plan, runs, today), s, a.plan, runs, today).forecast / 50) * 50)
}
/** Everything in one: the year target, the week with runs, gym and rest, and growth of at most 10% a week. */
export function setPlan(a: AppState, plan: Plan, m: Mix, target: number, runs: Activity[], today: string) {
  const p = a.plan, was = p.climb ? p.climb.was : p.rhythm
  freeze(plan, p, a.settings, today)
  // Distances you set by hand ahead, or took over from other plans, give way. Days off and races stay.
  for (const d of Object.keys(p.overrides)) if (d >= today && p.overrides[d].km > 0 && p.overrides[d].kind !== 'race' && !runs.some(r => r.start.startsWith(d))) { delete p.overrides[d]; if (p.works) delete p.works[d] }
  delete p.rhythm; delete p.block; delete p.rate; p.spreads = []; p.settled = 0
  p.climb = { from: p.climb?.from ?? today, ...(was ? { was } : {}) }
  setMix(a, m, runs, today); a.settings.yearTarget = target
  if (!a.gym.length && runs.some(r => r.start.startsWith(today))) a.settings.gymFrom = addDays(today, 1) // you already trained today
}
/** Gives a role another weekday. The day that had it takes over what the new day did. */
export function moveRole(m: Mix, role: 'lower' | 'upper' | 'rest', d: number): Mix {
  const out = { ...m }, other = (['lower', 'upper', 'rest'] as const).find(r => m[r] === d)
  if (d === m.long) return m
  if (other) out[other] = m[role]
  out[role] = d
  return out
}
/** Two days change places, with their workouts. */
export function swapGym(edits: PlanEdits, s: Settings, a: string, b: string) {
  const x = gymOn(s, edits, a), y = gymOn(s, edits, b)
  if (x !== y) edits.gyms = { ...edits.gyms, [a]: y ?? 'off', [b]: x ?? 'off' }
}
