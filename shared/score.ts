import type { Activity, Feel, Settings, Spot, Stream } from './types.ts'
import { BAND, ceilingOf, dateOf, OVER_LIMIT, split } from './maf.ts'
import { kmOn, type Plan } from './plan.ts'
import { workOn, type Gear, type Work } from './coach.ts'
import type { PlanEdits, WorkId } from './types.ts'

/* How close a run came to what the day asked for. 100 = exactly the session, not the fastest run. */
export interface Part { id: 'heart' | 'km' | 'band'; name: string; got: number; max: number; text: string }
export interface Score { total: number; word: string; hue: 'green' | 'yellow' | 'coral'; parts: Part[]; planned: number | null }
const clamp = (v: number) => Math.min(1, Math.max(0, v)), min = (sec: number) => Math.round(sec / 60)

/** `day` = what was planned that day, and all the kilometres run on it. Null for races and runs without heart rate. */
export function scoreRun(a: Activity, ceil: number, day?: { km: number; done: number; work: Work } | null): Score | null {
  const s = split(a, ceil)
  if (!s || a.sport !== 'run' || a.km < 0.5 || day?.work.id === 'race') return null
  const over = s.above / s.total, parts: Part[] = [], fast = day ? (1 - day.work.easy) * day.work.min : 0
  if (fast >= 1) {
    const r = s.above / 60 / fast
    parts.push({ id: 'heart', name: 'Faster part', max: 60, got: 60 * (r < 0.6 ? clamp(r / 0.6) : clamp(1 - (r - 1.3) / 1.4)), text: `${min(s.above)} min over ${ceil}, planned ${Math.round(fast)}` })
  } else parts.push({ id: 'heart', name: 'Under your ceiling', max: 60, got: 60 * clamp(1 - (over - OVER_LIMIT) / 0.7), text: s.above < 30 ? `Never over ${ceil} bpm` : `${min(s.above)} of ${min(s.total)} min over ${ceil}` })
  if (day && day.km > 0) {
    const r = day.done / day.km
    parts.push({ id: 'km', name: 'Distance', max: 25, got: 25 * (r < 0.9 ? clamp(r / 0.9) : clamp(1 - (r - 1.15) / 0.6)), text: `${+day.done.toFixed(1)} of ${day.km} km` })
  }
  const calm = day?.work.id === 'recovery'
  parts.push({ id: 'band', name: calm ? 'Kept calm' : 'Time in your band', max: 15, got: 15 * clamp(calm ? (s.below + s.band) / s.total / 0.9 : s.band / s.total / 0.45), text: calm ? `${min(s.below + s.band)} min easy` : `${min(s.band)} min at ${ceil - BAND}–${ceil}` })
  const total = Math.round((parts.reduce((n, p) => n + p.got, 0) / parts.reduce((n, p) => n + p.max, 0)) * 100)
  return { total, parts, planned: day?.km || null, word: total >= 85 ? 'Excellent' : total >= 70 ? 'Good' : total >= 50 ? 'Fair' : parts[0].name !== 'Faster part' && parts[0].got < 30 ? 'Too hard' : 'Off plan', hue: total >= 70 ? 'green' : total >= 50 ? 'yellow' : 'coral' }
}
/** The score with the plan of its day, when the day was already in your plan. */
export function scoreOf(a: Activity, o: { s: Settings; plan: Plan; edits: PlanEdits; ids: Map<string, WorkId>; gear: Gear; runs: Activity[] }): Score | null {
  const d = dateOf(a), x = d >= o.s.started ? o.plan.byDate.get(d) : undefined
  return scoreRun(a, ceilingOf(o.s), x && !x.paused && x.km > 0 ? { km: x.km, done: kmOn(o.runs, d), work: workOn(x, o.ids, o.gear, o.edits) } : null)
}

export interface Over { from: number; to: number; top: number; km: number; pace: number | null } // seconds; pace in the minute before
/** Stretches above the ceiling, at least 20 seconds long. Short dips below do not end one. */
export function overs(s: Stream, ceil: number): Over[] {
  const out: Over[] = []; let now: { from: number; to: number; top: number; i: number } | null = null
  const close = () => { if (now && now.to - now.from >= 20) { const { from, to, top, i } = now, j = s.t.findIndex(t => t >= from - 60), d = s.dist[i] - s.dist[j]; out.push({ from, to, top, km: s.dist[i] / 1000, pace: d > 60 ? (s.t[i] - s.t[j]) / (d / 1000) : null }) } now = null }
  s.hr.forEach((h, i) => {
    if (h == null) return
    if (h > ceil) { if (!now) now = { from: s.t[i], to: s.t[i], top: h, i }; now.to = s.t[i]; now.top = Math.max(now.top, h) }
    else if (now && s.t[i] - now.to > 30) close()
  })
  close()
  return out
}
const mmss = (v: number) => `${Math.floor(Math.round(v / 5) * 5 / 60)}:${String((Math.round(v / 5) * 5) % 60).padStart(2, '0')}`
/** One thing to do next time. */
export function nextTime(sc: Score, xs: Over[], g: Gear): string {
  const part = (id: Part['id']) => sc.parts.find(p => p.id === id), heart = part('heart')!, dist = part('km'), first = xs[0]
  if (heart.name === 'Faster part') return heart.got >= 48 ? 'The faster part was right. Keep the next days easy.' : 'Stay closer to the planned minutes in the faster part.'
  if (heart.got < 51 && first) {
    const at = `You passed ${g.ceil} bpm after ${Math.max(1, Math.round(first.from / 60))} min`
    return first.pace && first.pace < g.pace * 0.97 && !g.guess ? `${at}, at ${mmss(first.pace)} per km. Next time start near ${mmss(g.pace)} and walk for a minute when the watch passes ${g.ceil}.` : `${at}. Next time slow down or walk for a minute when that happens.`
  }
  if (heart.got < 51) return `Slow down, or walk for a minute when the watch passes ${g.ceil} bpm.`
  if (dist && dist.got < 20) return sc.planned && dist.text.startsWith(String(sc.planned)) ? '' : dist.got < 25 && Number.parseFloat(dist.text) < sc.planned! ? 'Shorter than planned. That is fine once; do not add it to the next run.' : 'Longer than planned. Save that energy for the next run.'
  if (part('band')!.got < 8) return `Easy and controlled. You can go a little closer to ${g.ceil} bpm.`
  return 'Exactly what this day asked for.'
}

/* ---- how it felt ---- */
export const SPOTS: [Spot, string][] = [['foot', 'Foot'], ['ankle', 'Ankle'], ['achilles', 'Achilles'], ['calf', 'Calf'], ['shin', 'Shin'], ['knee', 'Knee'], ['thigh', 'Thigh'], ['hamstring', 'Hamstring'], ['hip', 'Hip'], ['back', 'Back'], ['other', 'Other']]
export const spotName = (s: Spot) => SPOTS.find(x => x[0] === s)![1]
export const LEVELS = ['Mild', 'Clear', 'Strong'] as const
export const effortWord = (n: number) => (n <= 2 ? 'Very easy' : n <= 4 ? 'Easy' : n <= 6 ? 'Medium' : n <= 8 ? 'Hard' : 'All out')
export interface Pain { spot: Spot; n: number; level: number; last: string }
/** Pain you wrote down between two days, the worst first. */
export function pains(acts: Activity[], feels: Record<string, Feel> | undefined, from: string, to: string): Pain[] {
  const by = new Map<Spot, Pain>()
  if (feels) for (const a of acts) {
    const f = feels[a.id], d = dateOf(a); if (!f?.pain || d < from || d > to) continue
    const p = by.get(f.pain) ?? { spot: f.pain, n: 0, level: 0, last: d }
    p.n++; p.level = Math.max(p.level, f.level ?? 1); if (d > p.last) p.last = d; by.set(f.pain, p)
  }
  return [...by.values()].sort((a, b) => b.level - a.level || b.n - a.n)
}
/** Strong once, or the same place twice: time to act. */
export const serious = (p: Pain) => p.level >= 3 || p.n >= 2
