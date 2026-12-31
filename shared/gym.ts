import type { Activity, AppState, GymPart, GymSession, GymSet, PlanEdits, Settings } from './types.ts'
import { addDays, diffDays, range, weekday, weekStart } from './dates.ts'
import { buildPlan, freeze, outlook, type Plan } from './plan.ts'

/* ---- muscles ---- */

export type Muscle = 'chest' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques' | 'upperback' | 'lats' | 'lowerback' | 'hips' | 'glutes' | 'quads' | 'hams' | 'inner' | 'calves' | 'shins'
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
  shins: ['Shins', 'Lift your toes and soften every landing'],
}
export const MUSCLE_IDS = Object.keys(MUSCLES) as Muscle[]
/** What a run works, most first. */
export const RUN_MUSCLES: Muscle[] = ['calves', 'quads', 'glutes', 'hams', 'hips', 'shins']

/* ---- the two workouts ---- */

export interface Move {
  ex: string; how: string; instead: string
  main: Muscle[]; help: Muscle[]
  low: number; high: number // reps, or seconds when `sec`
  extra?: boolean // a small one: fewer sets at first, short rests
  cap?: number // never more sets than this
  open?: boolean // as many as you can
  heavy?: boolean // fewer reps with more weight in the last stage
  free?: boolean // your own body weight
  sec?: boolean; each?: boolean // `each`: per leg or side
  hint?: string // which weight to write down
  start?: string // a weight to try first
  set: string; avoid: string // how to get ready, and the usual mistake
}
const ONE = 'Write the weight of one dumbbell'
/** Two plans that take turns, a week each. Exercises, sets and repetitions follow PureGym's upper lower split:
 *  plan 1 is its day 1 and 2, plan 2 its day 3 and 4. The toe raise is added, because nothing in it trains the shins. */
export const SOURCE = 'https://www.puregym.com/blog/upper-lower-split/'
export type PlanNo = 1 | 2
const TOE: Move = { ex: 'Toe raise', set: 'Back on a wall, feet one foot length in front of it, legs straight.', avoid: 'Bending your knees to help', main: ['shins'], help: [], low: 10, high: 20, extra: true, cap: 2, free: true, how: 'Lean your back on a wall and lift your toes as high as you can.', instead: 'Walk on your heels for 30 seconds' }
export const PLANS: Record<PlanNo, Record<GymPart, Move[]>> = {
  1: {
    upper: [
      { ex: 'Barbell bench press', set: 'Lie down, eyes under the bar, feet flat. Hands a little wider than your shoulders.', avoid: 'Bouncing the bar, or training alone without safety bars', main: ['chest', 'triceps'], help: ['shoulders'], low: 10, high: 12, heavy: true, hint: 'Write the whole bar. An empty one is mostly 20 kg', start: 'the empty bar', how: 'Lower the bar slowly to the middle of your chest, then press it up.', instead: 'Dumbbell bench press or chest press machine' },
      { ex: 'Pull-up', set: 'Use the assisted machine or a band at first. Hang with long arms.', avoid: 'Swinging, or dropping down fast', main: ['lats', 'biceps'], help: ['upperback', 'forearms', 'abs'], low: 3, high: 12, open: true, free: true, how: 'As many clean ones as you can. Pull your chin over the bar, go down slowly.', instead: 'Lat pulldown, 10 to 12 times' },
      { ex: 'Overhead press', set: 'Stand tall, bar at your collarbones, belly and buttocks tight.', avoid: 'Leaning back', main: ['shoulders', 'triceps'], help: ['upperback', 'abs'], low: 10, high: 12, heavy: true, hint: 'Write the whole bar. An empty one is mostly 20 kg', start: 'a light bar of 10 to 15 kg', how: 'Press the bar straight up past your face until your arms are long.', instead: 'Dumbbell shoulder press' },
      { ex: 'Biceps curl', set: 'Dumbbells at your sides, palms forward, elbows close to your body.', avoid: 'Swinging your back', main: ['biceps'], help: ['forearms'], low: 8, high: 10, extra: true, hint: ONE, start: '4 to 6 kg', how: 'Only your forearms move. Lift, then lower slowly.', instead: 'Curl machine' },
      { ex: 'Triceps pushdown', set: 'Cable up high, elbows at your sides.', avoid: 'Elbows moving forward', main: ['triceps'], help: ['forearms'], low: 8, high: 10, extra: true, start: '10 kg', how: 'Push the bar or rope down until your arms are straight.', instead: 'Bench dips with bent knees' },
    ],
    lower: [
      { ex: 'Barbell squat', set: 'Bar on your upper back, feet as wide as your shoulders. Set the safety bars.', avoid: 'Knees falling inwards, or heels coming up', main: ['quads', 'glutes', 'inner'], help: ['hams', 'abs', 'lowerback'], low: 10, high: 12, heavy: true, hint: 'Write the whole bar. An empty one is mostly 20 kg', start: 'the empty bar', how: 'Sit down between your heels, chest up, then stand tall.', instead: 'Goblet squat with a dumbbell' },
      { ex: 'Romanian deadlift', set: 'Stand tall, dumbbells in front of your thighs, knees a little bent.', avoid: 'A round back. Stop lowering when your hips stop moving back', main: ['hams', 'glutes', 'lowerback'], help: ['forearms', 'upperback'], low: 10, high: 12, heavy: true, hint: ONE, start: '5 to 8 kg', how: 'Push your hips back with a flat back until you feel the back of your legs.', instead: 'Leg curl machine' },
      { ex: 'Walking lunge', set: 'Stand tall with some room in front of you.', avoid: 'Tiny steps, so the front heel comes up', main: ['quads', 'glutes', 'hips'], help: ['hams', 'inner', 'calves'], low: 8, high: 10, each: true, hint: ONE, start: 'no weight, later 4 kg', how: 'Take a long step, lower the back knee close to the floor, step through.', instead: 'Step-up on a low box' },
      { ex: 'Leg curl', set: 'The pad sits just above your heels, knees in line with the hinge.', avoid: 'Hips lifting off the bench', main: ['hams'], help: ['calves'], low: 8, high: 10, extra: true, start: '15 to 20 kg', how: 'Pull your heels to your buttocks, then lower for three seconds.', instead: 'Glute bridge with your feet far away' },
      { ex: 'Calf raise', set: 'Feet as wide as your hips. Hold on to something if you need to.', avoid: 'Bouncing at the bottom', main: ['calves'], help: [], low: 12, high: 15, extra: true, hint: ONE, start: 'no weight, later 5 kg', how: 'Up for one second, down for three.', instead: 'Calf raise machine' },
      { ex: 'Plank', set: 'Elbows under your shoulders, toes on the floor.', avoid: 'Hips sagging or sticking up', main: ['abs'], help: ['obliques', 'shoulders', 'glutes'], low: 20, high: 45, extra: true, sec: true, free: true, how: 'Body in one line, belly tight. Keep breathing.', instead: 'Plank on your knees' },
      TOE,
    ],
  },
  2: {
    upper: [
      { ex: 'Incline dumbbell press', set: 'Bench at about 30 to 45 degrees, feet flat, dumbbells above your chest.', avoid: 'Elbows straight out to the sides', main: ['chest', 'shoulders'], help: ['triceps'], low: 10, high: 12, heavy: true, hint: ONE, start: '5 to 8 kg', how: 'Lower slowly to your upper chest, then press up.', instead: 'Incline chest press machine' },
      { ex: 'One-arm row', set: 'One hand on a bench, back flat, the dumbbell hanging down.', avoid: 'Turning your body to lift the weight', main: ['lats', 'upperback'], help: ['biceps', 'shoulders'], low: 10, high: 12, heavy: true, each: true, hint: ONE, start: '6 to 8 kg', how: 'One hand on a bench, pull the elbow to your hip.', instead: 'Seated row, light' },
      { ex: 'Arnold press', set: 'Sit or stand tall, dumbbells in front of your shoulders, palms towards you.', avoid: 'Leaning back', main: ['shoulders'], help: ['triceps', 'upperback', 'chest'], low: 10, high: 12, hint: ONE, start: '4 to 6 kg', how: 'Open your elbows and turn your palms forward while you press up.', instead: 'Dumbbell shoulder press' },
      { ex: 'Face pull', set: 'Cable at face height. One step back, arms long.', avoid: 'Too much weight, so your body leans back', main: ['shoulders', 'upperback'], help: ['biceps', 'forearms'], low: 10, high: 12, extra: true, start: '5 to 10 kg', how: 'Pull the rope to your eyes, elbows high and wide.', instead: 'Rear shoulder raise with light dumbbells' },
      { ex: 'Hammer curl', set: 'Dumbbells at your sides, palms facing each other.', avoid: 'Swinging your back', main: ['biceps', 'forearms'], help: [], low: 8, high: 10, extra: true, hint: ONE, start: '4 to 6 kg', how: 'Lift with your thumbs up, elbows close to your body.', instead: 'Rope curl on the cable' },
      { ex: 'Skull crusher', set: 'Lie on a bench, arms straight up, palms facing each other.', avoid: 'Elbows opening, or going too heavy', main: ['triceps'], help: ['shoulders'], low: 8, high: 10, extra: true, hint: ONE, start: '3 to 5 kg', how: 'Only your forearms move. Lower beside your head, then straighten.', instead: 'Triceps pushdown' },
    ],
    lower: [
      { ex: 'Deadlift', set: 'Bar over the middle of your feet, back flat, shoulders just in front of it. Light bars start higher, on blocks.', avoid: 'A round back, or the bar drifting away from your legs', main: ['hams', 'glutes', 'lowerback'], help: ['quads', 'upperback', 'forearms'], low: 10, high: 12, heavy: true, hint: 'Write the whole bar. An empty one is mostly 20 kg', start: 'the empty bar', how: 'Push the floor away and stand tall. Lower with your hips going back.', instead: 'Kettlebell deadlift, 12 to 16 kg' },
      { ex: 'Leg press', set: 'Back and buttocks on the seat, feet as wide as your hips.', avoid: 'Buttocks rolling up, or locking your knees hard', main: ['quads', 'glutes'], help: ['hams', 'inner'], low: 10, high: 12, heavy: true, start: '30 to 40 kg', how: 'Bend your knees until your thighs come close to you, then push through your heels.', instead: 'Goblet squat' },
      { ex: 'Bulgarian split squat', set: 'Back foot on a bench, front foot one big step ahead.', avoid: 'Pushing off with the back foot', main: ['quads', 'glutes', 'hips'], help: ['hams', 'inner'], low: 8, high: 10, each: true, hint: ONE, start: 'no weight, later 4 kg', how: 'Go straight down on the front leg, then push up through the whole foot.', instead: 'Split squat with both feet on the floor' },
      { ex: 'Hip thrust', set: 'Upper back on a bench, feet flat, a pad between bar and hips.', avoid: 'Arching your lower back at the top', main: ['glutes'], help: ['hams', 'hips'], low: 10, high: 12, hint: 'Write the whole bar. An empty one is mostly 20 kg', start: 'no weight, later the empty bar', how: 'Lift your hips until your body is flat, hold for one second.', instead: 'Glute bridge on the floor' },
      { ex: 'Seated calf raise', set: 'Balls of your feet on the plate, pad on your knees.', avoid: 'Bouncing', main: ['calves'], help: [], low: 12, high: 15, extra: true, start: '10 kg', how: 'Up for one second, down for three.', instead: 'Sit on a bench with a dumbbell on each knee' },
      { ex: 'Side plank', set: 'Elbow under your shoulder, legs on top of each other.', avoid: 'Hips sinking or rolling back', main: ['obliques', 'hips'], help: ['abs', 'shoulders'], low: 15, high: 30, extra: true, sec: true, each: true, free: true, how: 'On your elbow, body in one line. Bend your knees if it is too hard.', instead: 'Side-lying leg raise' },
      TOE,
    ],
  },
}
/** Other exercises with a figure, for your own log or in place of one above. */
export const MORE: Move[] = [
  { ex: 'Goblet squat', set: 'Feet as wide as your shoulders, toes a little out. Hold one dumbbell upright at your chest.', avoid: 'Knees falling inwards, or heels coming up', main: ['quads', 'glutes', 'inner'], help: ['abs', 'lowerback'], low: 8, high: 12, heavy: true, hint: 'One dumbbell, held at the chest', start: '6 to 10 kg', how: 'Sit down between your heels, chest up, then stand tall.', instead: 'Leg press' },
  { ex: 'Step-up', set: 'One whole foot on the box, dumbbells at your sides.', avoid: 'Pushing off with the foot on the floor', main: ['quads', 'glutes', 'hips'], help: ['hams', 'calves', 'inner'], low: 8, high: 12, each: true, hint: ONE, start: 'no weight, later 4 kg', how: 'Use a knee-high box or lower. Push through the whole foot and step down slowly.', instead: 'Split squat, holding on to something' },
  { ex: 'Bird dog', set: 'Hands under your shoulders, knees under your hips.', avoid: 'A sagging lower back, or hips that turn', main: ['lowerback', 'glutes'], help: ['abs', 'shoulders', 'hams'], low: 6, high: 10, extra: true, each: true, free: true, how: 'Reach one arm forward and the opposite leg back. Hold for two seconds.', instead: 'Lie on your belly and lift one arm and the opposite leg' },
  { ex: 'Push-up', set: 'Hands a little wider than your shoulders, body straight from head to heels.', avoid: 'Hips sagging, or elbows straight out to the sides', main: ['chest', 'triceps'], help: ['shoulders', 'abs'], low: 5, high: 12, extra: true, free: true, how: 'Hands on a bench at first, on the floor when 12 are easy.', instead: 'Chest press machine, light' },
  { ex: 'Dumbbell bench press', set: 'Lie down, feet flat on the floor, dumbbells above your chest.', avoid: 'Elbows straight out to the sides', main: ['chest', 'triceps'], help: ['shoulders'], low: 8, high: 12, heavy: true, hint: ONE, start: '5 to 8 kg', how: 'Feet flat, shoulder blades together. Lower slowly to chest height.', instead: 'Chest press machine or push-ups' },
  { ex: 'Lat pulldown', set: 'Thighs under the pads, arms long, chest up.', avoid: 'Swinging back to pull the weight', main: ['lats', 'biceps'], help: ['upperback', 'forearms'], low: 8, high: 12, heavy: true, start: '20 to 25 kg', how: 'Palms towards you. Pull the bar to your upper chest and lead with the elbows.', instead: 'Assisted chin-up' },
  { ex: 'Seated row', set: 'Feet on the plate, knees a little bent, back tall.', avoid: 'Rocking with your body', main: ['upperback', 'lats'], help: ['biceps', 'shoulders', 'forearms'], low: 8, high: 12, heavy: true, start: '15 to 25 kg', how: 'Sit tall, pull to your belly and squeeze your shoulder blades.', instead: 'One-arm dumbbell row' },
  { ex: 'Dumbbell shoulder press', set: 'Dumbbells beside your shoulders, belly tight.', avoid: 'Leaning back', main: ['shoulders', 'triceps'], help: ['upperback'], low: 8, high: 12, heavy: true, hint: ONE, start: '4 to 6 kg', how: 'Press up without leaning back. Sit if your lower back moves.', instead: 'Shoulder press machine' },
  { ex: 'Dead bug', set: 'On your back, arms up, knees above your hips.', avoid: 'Your lower back leaving the floor', main: ['abs'], help: ['obliques'], low: 6, high: 12, extra: true, each: true, free: true, how: 'On your back, lower the opposite arm and leg. Your lower back stays on the floor.', instead: 'Plank' },
  { ex: 'Glute bridge', set: 'On your back, heels close to your buttocks.', avoid: 'Pushing up with your lower back instead of your buttocks', main: ['glutes'], help: ['hams', 'hips'], low: 10, high: 15, extra: true, free: true, how: 'On your back, feet flat. Lift your hips and hold for one second. Light, so your runs stay fresh.', instead: 'Clamshell with a band' },
  { ex: 'Farmer carry', set: 'Lift the dumbbells with a flat back, shoulders down.', avoid: 'Leaning to one side, or big steps', main: ['forearms', 'upperback'], help: ['obliques', 'abs'], low: 20, high: 40, extra: true, sec: true, hint: ONE, start: '10 to 12 kg', how: 'A dumbbell in each hand. Walk tall and slowly.', instead: 'Hold the dumbbells and stand still' },
]
/** Everything the two plans have for a part of the body. */
export const MOVES: Record<GymPart, Move[]> = { lower: [...new Set([...PLANS[1].lower, ...PLANS[2].lower])], upper: [...PLANS[1].upper, ...PLANS[2].upper] }
export const PART_NAME: Record<GymPart, string> = { lower: 'Lower body', upper: 'Upper body' }
/** An exercise inside a sentence. */
export const exLow = (ex: string) => ex.toLowerCase().replace(/^(romanian|bulgarian|arnold)/, x => x[0].toUpperCase() + x.slice(1))
const PARTS: GymPart[] = ['lower', 'upper']
export const moveOf = (ex: string) => [...MOVES.lower, ...MOVES.upper, ...MORE].find(m => m.ex === ex)

/** Seconds of rest after a set. */
export const restOf = (m: Move, stage: number) => (m.heavy && stage >= HEAVY ? 150 : m.extra ? 45 : 90)

/* ---- before and after ---- */

/** A move without weight: a number of repetitions, or seconds. `each`: per leg or side. */
export interface Prep { ex: string; how: string; n: number; sec?: boolean; each?: boolean; main: Muscle[] }
const WALK: Prep = { ex: 'Easy walk', how: 'On a treadmill, around the gym or on the spot. A bike or a rowing machine is fine too.', n: 180, sec: true, main: ['calves', 'quads', 'glutes'] }
const CAT: Prep = { ex: 'Cat and cow', how: 'On hands and knees, round your back, then let it sink. Slowly, with your breath.', n: 8, main: ['lowerback', 'abs'] }
const CALF: Prep = { ex: 'Calf stretch', how: 'Hands on a wall, back leg straight, heel down.', n: 30, sec: true, each: true, main: ['calves'] }
const HIP: Prep = { ex: 'Kneeling hip stretch', how: 'One knee on the floor. Tighten your buttocks and move your hips forward a little.', n: 30, sec: true, each: true, main: ['quads', 'hips'] }
const HAM: Prep = { ex: 'Back of thigh stretch', how: 'One heel in front, leg straight. Bend at the hips with a flat back.', n: 30, sec: true, each: true, main: ['hams'] }
const CHILD: Prep = { ex: 'Child’s pose', how: 'Sit back on your heels and reach your hands far forward.', n: 45, sec: true, main: ['lats', 'lowerback'] }
export const WARM: Record<GymPart, Prep[]> = {
  lower: [
    WALK,
    { ex: 'Leg swing', how: 'Hold on to something and swing one leg loosely forward and back.', n: 10, each: true, main: ['hips', 'hams'] },
    { ex: 'Ankle rock', how: 'Push your knee over your toes towards a wall. The heel stays down.', n: 8, each: true, main: ['calves', 'shins'] },
    { ex: 'Hip hinge', how: 'Hands on your hips. Push them back with a flat back, then stand tall.', n: 10, main: ['hams', 'glutes'] },
    { ex: 'Squat without weight', how: 'Arms forward, sit down as deep as feels good.', n: 10, main: ['quads', 'glutes'] },
  ],
  upper: [
    WALK,
    { ex: 'Arm circle', how: 'Big, slow circles with straight arms. Half of them forward, half back.', n: 10, main: ['shoulders'] },
    CAT,
    { ex: 'Wall push-up', how: 'Hands on a wall at chest height, body straight.', n: 10, main: ['chest', 'triceps'] },
  ],
}
export const COOL: Record<GymPart, Prep[]> = {
  lower: [CALF, { ex: 'Front of thigh stretch', how: 'Hold your foot behind you, knees side by side. A hand on the wall helps.', n: 30, sec: true, each: true, main: ['quads'] }, HIP, HAM],
  upper: [{ ex: 'Chest stretch', how: 'Hand on a door frame behind you. Turn your chest away gently.', n: 30, sec: true, each: true, main: ['chest', 'shoulders'] }, { ex: 'Arm across', how: 'Pull one straight arm across your chest with the other.', n: 30, sec: true, each: true, main: ['shoulders', 'upperback'] }, CHILD],
}
/** Easy stretches for the rest day. */
export const EASE: Prep[] = [CAT, CALF, HIP, HAM, { ex: 'Knee to chest', how: 'On your back, pull one knee to your chest. The other leg stays long.', n: 30, sec: true, each: true, main: ['glutes', 'lowerback'] }, CHILD]
/** Minutes for a row of these, with time to change sides. */
export const prepMin = (ps: Prep[]) => Math.max(1, Math.round(ps.reduce((n, p) => n + (p.sec ? p.n : p.n * 3) * (p.each ? 2 : 1) + 10, 0) / 60))

/** From slow to hard, for somebody new to lifting. The steps follow the workouts you finished, not the calendar. */
export const STAGES = [
  { from: 0, name: 'Learn the moves', short: 'Learn', sets: 2, small: 2, spare: 4, text: 'Every exercise of both plans once, two light sets. Stop when you could still do four more. Slow and clean counts more than weight.' },
  { from: 2, name: 'Build the habit', short: 'Habit', sets: 3, small: 2, spare: 3, text: 'Three sets of the big exercises, two of the small ones. Stop with three left.' },
  { from: 6, name: 'The full plan', short: 'Full', sets: 3, small: 3, spare: 2, text: 'Three sets of everything, as PureGym has it. Stop when you could still do two more.' },
  { from: 16, name: 'Lift heavy', short: 'Heavy', sets: 3, small: 3, spare: 2, text: 'The big lifts get heavier: 5 to 8 repetitions, with two to three minutes of rest. Still never until you fail.' },
]
export const HEAVY = 3
export const stageOf = (n: number) => STAGES.findLastIndex(x => n >= x.from)
export const movesAt = (part: GymPart, no: PlanNo) => PLANS[no][part]
/** Lowest and highest number for a stage. */
export const span = (m: Move, stage: number): [number, number] => (m.heavy && stage >= HEAVY ? [5, 8] : [m.low, m.high])
/** The big exercises follow `sets`, the small ones `small`. */
export const setsOf = (m: Move, g: { sets: number; small?: number }) => Math.min(m.cap ?? 9, m.extra ? Math.min(g.small ?? 2, g.sets) : g.sets)
/** After this many days without a workout you start a little lighter. */
export const BREAK_DAYS = 21
/** Warm-up, rests and cool-down included. */
export const minutesOf = (moves: Move[], sets: number, stage: number) => Math.round((10 + moves.reduce((n, m) => n + setsOf(m, { sets, small: STAGES[stage].small }) * (m.heavy && stage >= HEAVY ? 3 : m.extra ? 1.8 : 2.3), 0)) / 5) * 5

/** Sets a muscle gets: one for the muscles an exercise is made for, half for those that help. */
export function setsPer(days: { moves: Move[]; sets: number; small?: number }[]): Record<Muscle, number> {
  const out = Object.fromEntries(MUSCLE_IDS.map(m => [m, 0])) as Record<Muscle, number>
  for (const g of days) for (const m of g.moves) { const n = setsOf(m, g); for (const x of m.main) out[x] += n; for (const x of m.help) out[x] += n / 2 }
  return out
}

/** One workout a week counts for its day, even when you did it a day earlier or later. */
export const doneFor = (gym: GymSession[], part: GymPart, d: string) => gym.some(g => g.part === part && weekStart(g.d) === weekStart(d))
export const doneBefore = (gym: GymSession[], part: GymPart, d: string) => gym.filter(g => g.part === part && g.d < d).length

/** Weight and reps for the next time: more reps first, then 2.5 kg more and back to the low number. A light day repeats the last one. */
export function nextSets(gym: GymSession[], part: GymPart, d: string, stage: number, sets: number, light = false, no: PlanNo = 1): GymSet[] {
  const past = gym.filter(g => g.d < d).sort((a, b) => b.d.localeCompare(a.d)), last = past.find(g => g.part === part), back = !!last && diffDays(last.d, d) > BREAK_DAYS
  return movesAt(part, no).flatMap(m => {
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
    return Array.from({ length: setsOf(m, { sets, small: STAGES[stage].small }) }, () => ({ ex: m.ex, reps, kg }))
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
/** The two plans take turns by the calendar week, starting with plan 1 in the first week that has a workout. */
export function planNo(s: Settings, d: string): PlanNo {
  const from = s.gymFrom ?? s.started, first = range(from, addDays(from, 6)).find(x => s.gymDays.includes(weekday(x))) ?? from
  return Math.abs(Math.round(diffDays(weekStart(first), weekStart(d)) / 7)) % 2 ? 2 : 1
}
/** `no`: plan 1 or 2. `sets`: of the big exercises, `small`: of the others. `calm`: your biggest running week, so the legs do one set less. */
export interface GymDay { d: string; part: GymPart; name: string; no: PlanNo; stage: number; moves: Move[]; sets: number; small: number; min: number; light: boolean; calm: boolean; done: boolean }
export function gymDay(plan: Plan, state: AppState, d: string, today: string): GymDay | null {
  const s = state.settings, part = gymOn(s, state.plan, d), x = plan.byDate.get(d)
  if (!part || !x || x.paused || x.kind === 'race' || d > `${s.year}-12-31`) return null
  const wk = plan.weeks.find(w => w.start === weekStart(d))
  if (wk?.near === 'race' && part === 'lower') return null // fresh legs for the race
  let n = doneBefore(state.gym, part, d <= today ? d : addDays(today, 1))
  // Days ahead count the workouts planned before them.
  if (d > today) for (const y of range(today, addDays(d, -1))) if (gymOn(s, state.plan, y) === part && !plan.byDate.get(y)?.paused && !doneFor(state.gym, part, y)) n++
  const stage = stageOf(n), light = !!wk?.light || !!wk?.near, calm = !light && part === 'lower' && STAGES[stage].sets > 2 && plan.weeks.indexOf(wk!) % 4 === 3, sets = light || calm ? 2 : STAGES[stage].sets, small = Math.min(sets, STAGES[stage].small), no = planNo(s, d), moves = movesAt(part, no)
  return { d, part, name: PART_NAME[part], no, stage, moves, sets, small, min: minutesOf(moves, sets, stage), light, calm, done: doneFor(state.gym, part, d) }
}
/** The next workout from a day on that is not done yet. */
export function nextGym(plan: Plan, state: AppState, from: string, today: string, part?: GymPart, no?: PlanNo): GymDay | null {
  for (let i = 0; i < 42; i++) { const g = gymDay(plan, state, addDays(from, i), today); if (g && !g.done && (!part || g.part === part) && (!no || g.no === no)) return g }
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
