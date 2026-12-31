import type { GymPart, Override, PlanEdits, WorkId } from './types.ts'
import { addDays, diffDays, iso, monthOf, weekStart } from './dates.ts'
import type { Plan, Session } from './plan.ts'

/* Small changes to the plan: a surprise on an easy day, and a week that has to fit around work. */

/* ---- surprise runs ---- */

export interface Surprise { id: string; name: string; text: string; how: string[] }
/** All of them are easy runs under the ceiling, with the distance the plan already has. */
export const SURPRISES: Surprise[] = [
  { id: 'new', name: 'New street run', text: 'Run where you have never run before.', how: ['Turn into the first street you do not know', 'Take three turns you would not normally take', 'Keep your phone with you for the way back'] },
  { id: 'blind', name: 'Blind run', text: 'Run without looking at your pace.', how: ['Show only heart rate on your watch', 'Guess your average pace at the end, then check', 'Within 10 seconds is a win'] },
  { id: 'photo', name: 'Photo hunt', text: 'Find three things and take a picture of each.', how: ['Something red, something old, something that makes you smile', 'Stopping for a photo is allowed', 'Share the best one from Today'] },
  { id: 'nose', name: 'Nose breathing run', text: 'Breathe only through your nose.', how: ['Slow down when you need your mouth', 'Walk for a minute when that is not enough', 'It keeps the run honestly easy'] },
  { id: 'back', name: 'Faster way home', text: 'Come back a little faster than you went out.', how: ['Turn around at half the time', 'Hold back on the way out', 'Stay under your ceiling on the way home'] },
  { id: 'wrong', name: 'Route in reverse', text: 'Your usual route, the other way round.', how: ['Everything looks different', 'Notice which part feels easier now', 'Same easy effort'] },
  { id: 'five', name: 'Five and one', text: 'Run five minutes, walk one, again and again.', how: ['Walk before you need it', 'Every run part feels fresh', 'Your heart rate stays low by itself'] },
  { id: 'guess', name: 'Guess the time', text: 'Write down your finish time before you start.', how: ['Cover the time on your watch', 'Run by feel, under your ceiling', 'Within one minute is a win'] },
  { id: 'green', name: 'Green run', text: 'As much park, field or river as you can find.', how: ['Soft ground is kind to your legs', 'Leave the headphones at home', 'Count five kinds of birds or trees'] },
  { id: 'talk', name: 'Talking run', text: 'Take a friend along, or call one.', how: ['Full sentences all the way', 'The slower runner sets the pace', 'Use one earphone near traffic'] },
  { id: 'light', name: 'Sunrise or sunset run', text: 'Start so that you see the sun come up or go down.', how: ['Look up the time the evening before', 'Wear something bright', 'Stop for a minute when it happens'] },
  { id: 'treat', name: 'Run to a treat', text: 'Finish at a tea stall, a fruit shop or a café.', how: ['Take a little money', 'Plan the distance to end there', 'Walk home as your cool-down'] },
]
const seed = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0 }
const fits = (x: Session | undefined, from: string): x is Session => !!x && x.kind === 'easy' && x.km >= 2.5 && !x.paused && !x.pre && x.d >= from

/** The surprise of a day, or null. One easy day a week or a month is drawn, always the same one until the plan changes. */
export function surpriseOn(plan: Plan, edits: PlanEdits, d: string): Surprise | null {
  const o = edits.surprise; if (!o || !fits(plan.byDate.get(d), o.from)) return null
  const first = o.every === 'week' ? weekStart(d) : `${d.slice(0, 7)}-01`, len = o.every === 'week' ? 7 : Number(iso(Number(d.slice(0, 4)), monthOf(d) + 1, 0).slice(8))
  const days = Array.from({ length: len }, (_, i) => addDays(first, i)).filter(x => fits(plan.byDate.get(x), o.from))
  if (days[seed(`day ${first}`) % days.length] !== d) return null
  // Goes through a shuffled list, so nothing repeats before every run had its turn.
  const turn = o.every === 'week' ? Math.floor(diffDays('2024-01-01', first) / 7) : Number(d.slice(0, 4)) * 12 + monthOf(d), n = turn + (o.more?.[d] ?? 0), lap = Math.floor(n / SURPRISES.length)
  return [...SURPRISES].sort((a, b) => seed(a.id + lap) - seed(b.id + lap))[n % SURPRISES.length]
}
/** Hidden until its day comes, unless you looked. */
export const isOpen = (edits: PlanEdits, d: string, today: string) => d <= today || !!edits.surprise?.open?.includes(d)

/* ---- a busy week ---- */

export interface Moved { d: string; to: string | null; kind: Session['kind']; km: number }
export interface Fit { set: Record<string, Override>; works: Record<string, WorkId | undefined>; moved: Moved[]; gyms: Record<string, GymPart | 'off'>; gymMoved: { d: string; to: string | null; part: GymPart }[]; before: number; after: number }
const WEIGHT: Partial<Record<Session['kind'], number>> = { long: 4, test: 3, tempo: 2, easy: 1 }, KEY = (k?: string) => k === 'long' || k === 'test' || k === 'tempo' || k === 'race'
/** Fits one week around the days you cannot run. Runs move to free days, the important ones first; what does not fit is left out,
 *  not squeezed in. `shorter` takes a quarter off the easy and long runs that stay. Days behind you, races and pauses are not touched. */
export function fitWeek(plan: Plan, edits: PlanEdits, start: string, busy: Set<string>, today: string, done: (d: string) => boolean, shorter = false, gym: (d: string) => GymPart | null = () => null): Fit {
  const all = plan.weeks.find(w => w.start === weekStart(start))?.sessions ?? [], free = (x: Session) => x.d >= today && !x.paused && x.kind !== 'race' && !done(x.d)
  const now = new Map(all.map(x => [x.d, { kind: x.kind, km: x.km, from: x.d }])), moved: Moved[] = [], open = new Set(all.filter(free).map(x => x.d))
  const gap = (d: string, key: boolean) => { let s = 0; for (const [q, x] of now) if (q !== d && x.km > 0) { const n = Math.abs(diffDays(q, d)); s += 1 / n ** 2; if (n === 1 && key && KEY(x.kind)) s += 3 } return s }
  for (const x of all.filter(q => open.has(q.d) && busy.has(q.d) && q.km > 0).sort((a, b) => (WEIGHT[b.kind] ?? 0) - (WEIGHT[a.kind] ?? 0) || a.d.localeCompare(b.d))) {
    const mine = now.get(x.d)!; now.set(x.d, { kind: 'off', km: 0, from: x.d })
    const can = [...open].filter(d => !busy.has(d)), rest = can.filter(d => !now.get(d)!.km).sort((a, b) => Number(!!gym(a)) - Number(!!gym(b)) || gap(a, KEY(x.kind)) - gap(b, KEY(x.kind)) || Math.abs(diffDays(a, x.d)) - Math.abs(diffDays(b, x.d)))[0]
    // Without a free day an important run takes the place of the shortest easy one.
    const to = rest ?? (KEY(x.kind) ? can.filter(d => now.get(d)!.kind === 'easy').sort((a, b) => now.get(a)!.km - now.get(b)!.km)[0] : undefined)
    if (to && !rest) { const y = now.get(to)!, i = moved.findIndex(m => m.d === y.from); if (i >= 0) moved[i].to = null; else moved.push({ d: y.from, to: null, kind: y.kind, km: y.km }) }
    if (to) now.set(to, { ...mine, from: x.d })
    moved.push({ d: x.d, to: to ?? null, kind: x.kind, km: x.km })
  }
  if (shorter) for (const d of open) { const x = now.get(d)!; if (x.km > 2 && x.kind !== 'test') now.set(d, { ...x, km: Math.max(2, Math.round(x.km * 1.5) / 2), kind: x.kind === 'tempo' ? 'easy' : x.kind }) }
  // A workout on a busy day goes to the nearest free day without a run. Legs never on the day before an important run.
  const gyms: Fit['gyms'] = {}, gymMoved: Fit['gymMoved'] = [], has = (d: string) => { const g = gyms[d] ?? gym(d); return g === 'off' ? null : g }
  for (const d of [...open].filter(q => busy.has(q))) {
    const part = has(d); if (!part) continue
    const to = [...open].filter(q => !busy.has(q) && !now.get(q)!.km && !has(q) && !(part === 'lower' && KEY(now.get(addDays(q, 1))?.kind ?? 'off'))).sort((a, b) => Math.abs(diffDays(a, d)) - Math.abs(diffDays(b, d)))[0]
    gyms[d] = 'off'; if (to) gyms[to] = part
    gymMoved.push({ d, to: to ?? null, part })
  }
  const set: Fit['set'] = {}, works: Fit['works'] = {}
  for (const x of all) { const n = now.get(x.d)!; if (open.has(x.d) && (n.from !== x.d || n.km !== x.km || n.kind !== x.kind)) { set[x.d] = { kind: n.kind, km: n.km }; works[x.d] = n.km && n.kind === plan.byDate.get(n.from)?.kind ? edits.works?.[n.from] : undefined } }
  return { set, works, moved, gyms, gymMoved, before: all.reduce((n, x) => n + (x.paused ? 0 : x.km), 0), after: all.reduce((n, x) => n + (x.paused ? 0 : now.get(x.d)!.km), 0) }
}
