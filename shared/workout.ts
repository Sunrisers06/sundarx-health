import type { GymSet } from './types.ts'
import { COOL, EASE, restOf, WARM, type GymDay, type Move, type Prep } from './gym.ts'

/* A workout as one row of steps: warm-up, every set, cool-down. */

export type When = 'warm' | 'cool' | 'ease'
export type Step = { kind: 'prep'; when: When; p: Prep } | { kind: 'set'; m: Move; i: number; no: number; of: number; rest: number } // `i`: place in the sets, `rest`: seconds after it
const prep = (when: When, ps: Prep[]): Step[] => ps.map(p => ({ kind: 'prep', when, p }))
/** Sets of exercises the app does not know, from a changed log, have no step. */
export function steps(g: GymDay, sets: GymSet[]): Step[] {
  const mine = g.moves.flatMap(m => { const at = sets.flatMap((x, i) => (x.ex === m.ex ? [i] : [])); return at.map((i, k): Step => ({ kind: 'set', m, i, no: k + 1, of: at.length, rest: restOf(m, g.stage) })) }), last = mine.at(-1)
  if (last?.kind === 'set') last.rest = 0
  return [...prep('warm', WARM[g.part]), ...mine, ...prep('cool', COOL[g.part])]
}
export const easeSteps = () => prep('ease', EASE)

/** Seconds to change sides. */
export const SWAP = 5
export interface Clock { phase: 'one' | 'swap' | 'two' | 'done'; left: number }
/** Where a timed move is, from its start alone, so it stays right after the app was in the background. */
export function clockAt(sec: number, each: boolean | undefined, start: number, now: number): Clock {
  const t = Math.max(0, now - start) / 1000, left = (end: number) => Math.ceil(end - t)
  if (t < sec) return { phase: 'one', left: left(sec) }
  if (!each) return { phase: 'done', left: 0 }
  if (t < sec + SWAP) return { phase: 'swap', left: left(sec + SWAP) }
  return t < sec * 2 + SWAP ? { phase: 'two', left: left(sec * 2 + SWAP) } : { phase: 'done', left: 0 }
}
/** A weight also fills the later sets of the exercise that had the same one. */
export const weigh = (sets: GymSet[], i: number, kg: number): GymSet[] => sets.map((x, j) => (j === i || (j > i && x.ex === sets[i].ex && x.kg === sets[i].kg) ? { ...x, kg } : x))
/** What goes into the log: the sets you did. A log that was there before keeps its other sets. */
export const keep = (sets: GymSet[], did: number[], logged = false) => sets.filter((_, i) => logged || did.includes(i))

/** What the phone remembers, so a closed app goes on where it was. */
export interface Going { day: string; part: string; id: string; at: number; sets: GymSet[]; did: number[]; rest: number | null; ms: number }
/** The saved progress, when it belongs to this day and this workout. */
export function resume(text: string | null, day: string, part: string, sets: GymSet[]): Going | null {
  try {
    const x = JSON.parse(text ?? 'null') as Going | null
    return x && x.day === day && x.part === part && Number.isInteger(x.at) && x.at >= 0 && Array.isArray(x.did) && x.sets?.length === sets.length && x.sets.every((v, i) => v.ex === sets[i].ex && v.reps > 0 && v.kg >= 0) ? x : null
  } catch { return null }
}
