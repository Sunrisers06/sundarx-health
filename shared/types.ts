export type Sport = 'run' | 'walk' | 'ride' | 'gym' | 'football' | 'other'

/** Heart-rate histogram. Index 0 is `f` bpm. `s` = all seconds; `w`/`m` = running seconds/metres after warm-up. */
export interface Hist { v?: number; f: number; s: number[]; w: number[]; m: number[] }

/** `bests`: seconds for the fastest stretch of N metres inside the run, keys from BEST_M. `paces`: seconds spent in each pace zone, slowest first, PACE_FROM. */
export const BEST_M = [400, 1000, 1609, 3000, 5000, 10000, 15000, 21097] as const
/** Upper pace limit of each zone in seconds per km: slower than 6:30, 6:30 to 6:00, … faster than 3:30. */
export const PACE_FROM = [Infinity, 390, 360, 330, 300, 270, 240, 210] as const
export interface Activity {
  id: number; name: string; sport: Sport; typeKey: string
  start: string // local "YYYY-MM-DD HH:MM:SS"
  km: number; sec: number; hr?: number; maxHr?: number; cad?: number; elev?: number; kcal?: number
  vo2?: number; place?: string; hist?: Hist | null // null = file read, no heart rate in it
  form?: Form; bests?: Record<string, number>; paces?: number[]
  /** Outline of the route on a 20 by 20 grid, to find the same route again. '' = no outline. */
  sig?: string
  flow?: Flow | null // null = file read, no heart rate in it
}
/** How the heart rate went through a run. `up` = average bpm in each of the first 15 minutes, 0 = not recorded.
 *  `drift` = % more heartbeats per metre in the second half than in the first, after the warm-up. Only for 20 minutes of running or more. */
export interface Flow { v: number; up: number[]; drift?: number }
/** Averages over the running part of one file. Only what the watch recorded; nothing is estimated. */
export interface Form { power?: number; contact?: number; bounce?: number; ratio?: number; stride?: number; balance?: number; temp?: number } // W, ms, cm, %, m, % left, °C

export interface Day {
  d: string
  own?: true // some or all of the sleep was written down by you, see withSleep
  sleep?: number; deep?: number; light?: number; rem?: number; awake?: number; score?: number // seconds
  hrv?: number; rhr?: number; stress?: number; bbMax?: number; bbMin?: number; steps?: number; kg?: number; vo2?: number
  hrvHigh?: number // best five minutes of the night, ms
  hrMin?: number; hrMax?: number
  stressMax?: number; calm?: number; low?: number; mid?: number; high?: number // seconds at rest and in low, medium and high stress
  bbUp?: number; bbDown?: number // Body Battery charged and drained
  resp?: number; respMin?: number; respMax?: number; spo2?: number; spo2Min?: number // breaths a minute, %
  stepGoal?: number; walked?: number; floors?: number // metres on foot all day, floors climbed
  kRest?: number; kAct?: number; mod?: number; vig?: number; imGoal?: number // kcal, intensity minutes, goal for a week
  nap?: number; need?: number; wakes?: number; bed?: number; up?: number // seconds, seconds, times, minutes from midnight of `d` (bed can be below zero)
  sleepHr?: number; sleepStress?: number; sleepResp?: number; sleepSpo2?: number
  fitAge?: number; fitBest?: number // fitness age and the one Garmin says you can reach
  // Only from the Garmin export, see server/backup.ts
  ready?: number; load?: number; loadLong?: number // training readiness 1 to 100, load of the last days, usual load of the last weeks
  p5?: number; p10?: number; p21?: number; p42?: number // race times Garmin predicts, seconds
  ltHr?: number; ltPace?: number // lactate threshold, bpm and seconds per km
}

/** One point every few seconds: seconds, bpm, metres/second, metres, altitude */
export interface Stream {
  t: number[]; hr: (number | null)[]; v: number[]; dist: number[]; alt: (number | null)[]
  /** Outline of the route as x, y pairs in a 0 to 1000 box. No coordinates and no real size. null = no GPS. */
  shape?: number[] | null
}

export type Kind = 'easy' | 'long' | 'test' | 'tempo' | 'race' | 'off'
/** The session behind a kind of day: how the kilometres are run. */
export type WorkId = 'easy' | 'recovery' | 'strides' | 'hills' | 'progress' | 'long' | 'longup' | 'reps' | 'blocks' | 'steady' | 'test' | 'race' | 'off'
/** A race you add. Weeks that began before `added` keep their plan. `goal` in seconds. */
export interface RaceDay { d: string; name: string; km: number; goal?: number; added: string }
export interface Override { kind: Kind; km: number }
export interface Pause { from: string; to: string }
export interface Spread { from: string; km: number; weeks: number; race?: string } // race = made for the race on that day

export interface Settings {
  name: string; age: number; adj: -5 | 0 | 5
  started: string // the day you began using the plan
  year: number; yearTarget: number; monthKm: number[]
  offDays: number[]; longDay: number // 0 = Sunday
  sleepGoal: number; route: string
  gym: boolean; gymDays: number[] // lower body first, then upper body
  gymFrom?: string // first day with workouts in the plan
  extras?: boolean // strength and mobility in the plan, on unless false
  keyExpires: string; theme: 'light' | 'dark' | 'system'
  /** Blocks of the Today page in your order, and what you hid. */
  home?: { order: string[]; off: string[] }
  /** Times as "HH:MM". Missing = that reminder is off. */
  remind?: { morning?: string; evening?: string }
}
export interface PlanEdits {
  overrides: Record<string, Override>; pauses: Pause[]; spreads: Spread[]; settled: number
  /** What the plan said on days already behind you, kept when a setting changes. */
  frozen?: Record<string, Override>
  /** Yearly rate for the days still ahead, after the target changed mid-year. */
  rate?: number
  races?: RaceDay[]
  /** Sessions you picked yourself, by date. */
  works?: Record<string, WorkId>
  /** Workouts you moved or skipped, by date. */
  gyms?: Record<string, GymPart | 'off'>
  /** Four weeks taken over from the MAF progress page, and the days they changed. */
  block?: { from: string; to: string; days: string[] }
  /** Long-run goal: grow to `km`, then run it every 1, 2 or 4 weeks. */
  big?: { km: number; every: 1 | 2 | 4; from: string }
  /** Fixed distances in place of a share of the year target: most runs, recovery runs and the longest long run. `was` = the year target before. */
  rhythm?: { main: number; easy: number; long: number; from: string; was?: number }
  /** Grow to the year target from what you run now: no week more than 10% bigger. `was` = the plan before it. */
  climb?: { from: string; was?: PlanEdits['rhythm'] }
  /** Surprise runs: one easy day a week or a month gets a small game. `more` = how often you asked for another, `open` = looked at early. */
  surprise?: { every: 'week' | 'month'; from: string; more?: Record<string, number>; open?: string[] }
}
/** Points and streak weeks already closed when a setting last changed. */
export interface Bank { through: string; band: number; rest: number; sleep: number; tasks: number; weeks: Record<string, boolean>; goals: Record<number, number> }
export type GymPart = 'lower' | 'upper'
export interface GymSet { ex: string; reps: number; kg: number }
export interface GymSession { id: string; d: string; name: string; sets: GymSet[]; part?: GymPart }
export interface Treat { id: string; name: string; cost: number; icon: string }
export interface Claim { id: string; name: string; cost: number; d: string }
/** A monthly challenge you joined, with its goal as it stood that day. */
export interface Joined {
  id: string; kind: 'distance' | 'steps' | 'band' | 'active' | 'five' | 'long' | 'day' | 'gym'
  goal: number; from: string; to: string; pts: number; ceil: number; unitWhole: boolean
}
export interface AppState {
  rev: number; settings: Settings; plan: PlanEdits
  bank?: Bank
  gym: GymSession[]; treats: Treat[]; claims: Claim[]
  joined?: Joined[]
  /** How activities felt, by activity id. */
  feels?: Record<string, Feel>
  shoes?: Shoe[]
  /** Which pair you run in from a day on, and single runs in another pair. '' = no pair. */
  wear?: { d: string; id: string }[]; wore?: Record<string, string>
  weights?: { d: string; kg: number }[]
  /** Sleep you wrote down, by the day you woke up. Minutes from that day's midnight, `bed` can be below zero. `over` = you chose it over the watch. */
  sleeps?: { id: string; d: string; bed: number; up: number; over?: true }[]
  aim?: Aim
  /** Weeks you looked back on, by their Monday. */
  reviews?: Record<string, { d: string; yes: boolean }>
}
export type Spot = 'foot' | 'ankle' | 'achilles' | 'calf' | 'shin' | 'knee' | 'thigh' | 'hamstring' | 'hip' | 'back' | 'other'
export interface Feel { effort?: number; pain?: Spot; level?: 1 | 2 | 3 } // level 1 mild, 2 clear, 3 strong
export interface Shoe { id: string; name: string; start: number; limit: number; gone?: string } // km before the app, km to change at, day you stopped
export interface Aim { goal: number; from: number; d: string; rate: number } // kg, kg at the start, start day, kg a week
export interface Profile { fullName?: string; age?: number }
export interface AppData { activities: Activity[]; days: Day[]; profile: Profile; lastSync: string | null }
