import type { AppState, Day } from './types.ts'
import type { Plan } from './plan.ts'
import { gearOf, INFO, nearRace, sessions, workOn } from './coach.ts'
import { addDays, weekday } from './dates.ts'
import { exLow, gymDay } from './gym.ts'
import { kmOn } from './plan.ts'
import { runsOf } from './maf.ts'
import { sleepHabit } from './track.ts'
import type { Activity } from './types.ts'

export interface Message { title: string; body: string; url: string; tag: string }
export interface RemindCtx { acts: Activity[]; days: Day[]; state: AppState; plan: Plan; today: string }
export function morning(c: RemindCtx): Message | null {
  const s = c.state.settings, x = c.plan.byDate.get(c.today), tag = 'morning', url = '/#/today'
  if (!x || x.paused || c.today < s.started) return null
  const g = gymDay(c.plan, c.state, c.today, c.today)
  if (!x.km && g?.done) return null
  if (!x.km && g) return { tag, url: '/#/gym', title: `${g.name} today`, body: `About ${g.min} minutes, ${g.moves.length} exercises: ${g.moves.slice(0, 3).map(m => exLow(m.ex)).join(', ')} and more.` }
  if (!x.km) return { tag, url, title: 'Day off today', body: 'Walk or stretch if you like. You get fitter while you rest.' }
  if (kmOn(runsOf(c.acts), c.today) > 0.5) return null // already done
  const w = workOn(x, sessions(c.plan, s, c.state.plan), gearOf(c.acts, c.days, s, c.today), c.state.plan)
  return { tag, url, title: `${nearRace(c.state.plan, c.today)?.name ?? INFO[w.id].name}, ${x.km} km`, body: `About ${w.min} minutes, ${Math.round(w.lo)} to ${Math.round(w.hi)} bpm.` }
}
export function evening(c: RemindCtx): Message {
  const s = c.state.settings, h = sleepHabit(c.days, s.sleepGoal, c.today), next = c.plan.byDate.get(addDays(c.today, 1)), gym = gymDay(c.plan, c.state, addDays(c.today, 1), c.today), then = next && !next.paused && next.km ? ` Tomorrow: ${next.km} km.` : gym ? ` Tomorrow: ${gym.name.toLowerCase()} at the gym.` : ''
  if (weekday(c.today) === 0) return { tag: 'evening', url: '/#/review', title: 'Your week is ready', body: 'Look back for one minute, and wear your watch tonight.' }
  return { tag: 'evening', url: '/#/today', title: 'Wear your watch tonight', body: `Your goal is ${s.sleepGoal} hours. ${h.row > 1 ? `${h.row} nights in a row so far.` : `${h.got} of the last 30 nights are recorded.`}${then}` }
}
/** Day and time in your own time zone, wherever the server runs. */
export function clockIn(tz: string, now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }
}
/** A time of day in your time zone as a daily GitHub schedule, which counts in UTC. */
export function cronAt(tz: string, time: string, now = new Date()) {
  const [h, m] = time.split(':').map(Number), min = (((h * 60 + m - clockIn(tz, now).min + clockIn('UTC', now).min) % 1440) + 1440) % 1440
  return `${min % 60} ${Math.floor(min / 60)} * * *`
}
const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export type Kind = 'morning' | 'evening'
/** What should go out now: from its time until two hours later, once a day. */
export const due = (r: { morning?: string; evening?: string } | undefined, at: { day: string; min: number }, sent: Partial<Record<Kind, string>>): Kind[] =>
  (['morning', 'evening'] as const).filter(k => { const t = r?.[k]; return !!t && at.min >= minutes(t) && at.min < minutes(t) + 120 && sent[k] !== at.day })
