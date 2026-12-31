import { useMemo, useState } from 'react'
import { ArrowRight, Barbell, Bed, CheckCircle, FlagCheckered, Heartbeat, Mountains, Path, Shield, Timer, Warning } from '@phosphor-icons/react'
import type { Kind, WorkId } from '../../shared/types.ts'
import type { Task } from '../../shared/game.ts'
import { addDays, DAYS, DAYS_LONG, short, weekday, weekStart } from '../../shared/dates.ts'
import { buildPlan, KIND_NAME, outlook, type Session } from '../../shared/plan.ts'
import { CHOICES, INFO, workout } from '../../shared/coach.ts'
import { Profile, useCoach } from '../coach.tsx'
import { gymOn, PART_NAME, swapGym } from '../../shared/gym.ts'
import { useApp } from '../store.tsx'
import { Btn, cx, Modal, Stepper, Switch } from '../ui.tsx'
import { km } from '../format.ts'

export const KIND_HUE: Record<Kind, string> = { easy: 'green', long: 'blue', test: 'yellow', tempo: 'coral', race: 'pink', off: 'aqua' }
export const KIND_ICON: Record<Kind, typeof Path> = { easy: Path, long: Mountains, test: Timer, tempo: Heartbeat, race: FlagCheckered, off: Bed }
const TASK_ICON: Record<Task['icon'], typeof Path> = { band: Heartbeat, under: Shield, sleep: Bed, rest: Bed, long: Mountains, gym: Barbell, km: Path, test: Timer }
const TASK_HUE: Record<Task['icon'], string> = { band: 'blue', under: 'green', sleep: 'pink', rest: 'aqua', long: 'blue', gym: 'yellow', km: 'coral', test: 'yellow' }

export function TaskRow({ t }: { t: Task }) {
  const I = TASK_ICON[t.icon]
  return <li className={cx('task', t.done && 'done')}><span className={cx('blob', TASK_HUE[t.icon])}>{t.done ? <CheckCircle /> : <I />}</span>
    <div><p>{t.title}</p><div className="bar"><i style={{ width: `${Math.min(100, (t.now / t.goal) * 100)}%` }} /></div><small><span>{km(t.now)} of {km(t.goal)} {t.unit}</span><span>{t.done ? `${t.pts} points earned` : `${t.pts} points`}</span></small></div></li>
}
export const dayLong = (d: string) => `${DAYS_LONG[weekday(d)]} ${short(d)}`

/** Change one day. Shows what the week and the year become before anything is saved. */
export function DaySheet({ d, onClose }: { d: string; onClose: () => void }) {
  const { state, plan, runs, today, update } = useApp(), x = plan.byDate.get(d)!, { gear, ids } = useCoach()
  const [kind, setKind] = useState<Kind>(x.kind), [dist, setDist] = useState(x.km || 3), [to, setTo] = useState(d), [share, setShare] = useState(false), [pick, setPick] = useState<WorkId | undefined>(state.plan.works?.[d])
  const ways = CHOICES[kind], id = pick && ways?.includes(pick) ? pick : kind === x.kind ? ids.get(d)! : ways?.[0] ?? (kind as WorkId), w = workout(kind === 'off' ? 'off' : id, dist, gear)
  const s = state.settings, off = kind === 'off'
  const last = `${s.year}-12-31`
  const options = Array.from({ length: 14 }, (_, i) => addDays(weekStart(d), i)).filter(q => q >= today && q >= s.started && q <= last && plan.byDate.get(q)?.kind !== 'race')
  const next = useMemo(() => {
    const p = structuredClone(state.plan), dest = plan.byDate.get(to)
    if (to !== d && dest) { // the two days change places
      swapGym(p, s, d, to)
      p.overrides[to] = { kind, km: off ? 0 : dist }
      p.overrides[d] = { kind: dest.kind, km: dest.km }
    } else p.overrides[d] = { kind, km: off ? 0 : dist }
    const works = { ...p.works }; delete works[d]
    if (pick && ways?.includes(pick)) works[to] = pick
    p.works = works
    const missing = x.km - (off ? 0 : dist)
    if (share && to === d && missing > 0) {
      const w = plan.weeks.find(v => v.start === weekStart(d)), rest = w?.sessions.filter(v => v.d > d && v.d >= today && v.kind !== 'off' && v.kind !== 'test' && v.kind !== 'race' && !v.paused) ?? []
      let left = missing
      for (let turn = 0; left >= 0.5 && turn < 20; turn++) for (const v of rest) {
        const now = p.overrides[v.d]?.km ?? v.km
        if (left < 0.5) break
        const trial = { ...p, overrides: { ...p.overrides, [v.d]: { kind: v.kind, km: now + 0.5 } } }
        if (now + 0.5 <= v.km * 1.35 && !buildPlan(s, trial, runs, today).byDate.get(v.d)!.overGuard) { p.overrides[v.d] = trial.overrides[v.d]; left -= 0.5 }
      }
    }
    return p
  }, [kind, dist, to, share, pick]) // eslint-disable-line
  const after = useMemo(() => buildPlan(s, next, runs, today), [next]) // eslint-disable-line
  const wk = (p: typeof plan) => p.weeks.find(w => w.start === weekStart(d))?.sessions.reduce((n, v) => n + v.km, 0) ?? 0
  const year = (p: typeof plan, e: typeof next) => outlook(p, s, e, runs, today).forecast
  const guard = after.byDate.get(to)!.overGuard
  const save = (fn: () => void) => { fn(); onClose() }
  return <Modal title={dayLong(d)} onClose={onClose} foot={<>
    {(state.plan.overrides[d] || state.plan.works?.[d] || state.plan.gyms?.[d]) && <Btn onClick={() => save(() => update('Back to the original plan', a => { delete a.plan.overrides[d]; if (a.plan.works) delete a.plan.works[d]; if (a.plan.gyms) delete a.plan.gyms[d] }))}>Back to plan</Btn>}
    <Btn kind="main" onClick={() => save(() => update(to !== d ? `Moved to ${dayLong(to)}` : off ? 'Day off saved' : 'Day changed', a => { a.plan = next }))}>Save day</Btn></>}>
    <div className="kinds" role="group" aria-label="What to do">{(['easy', 'long', 'test', 'tempo', 'off'] as Kind[]).map(k => { const I = KIND_ICON[k]; return <button type="button" key={k} aria-pressed={k === kind} className={KIND_HUE[k]} onClick={() => setKind(k)}><I />{KIND_NAME[k]}</button> })}</div>
    {off && gymOn(s, state.plan, d) && <p className="small muted">{PART_NAME[gymOn(s, state.plan, d)!]} at the gym on this day.</p>}
    {!off && <div className="field"><div><b>Distance</b><small>About {w.min} min, {Math.round(w.lo)} to {Math.round(w.hi)} bpm</small></div><Stepper label="distance" value={dist} onChange={setDist} step={0.5} min={1} max={60} unit="km" /></div>}
    {ways && <div className="field col"><b>How to run it</b><div className="chips">{ways.map(k => <button type="button" key={k} aria-pressed={k === id} onClick={() => setPick(k)}>{INFO[k].name}</button>)}</div><Profile w={w} g={gear} /><small>{w.why}</small></div>}
    {options.length > 1 && <div className="field col"><b>Day</b><div className="chips">{options.map(q => <button type="button" key={q} aria-pressed={q === to} onClick={() => setTo(q)}>{DAYS[weekday(q)]} {Number(q.slice(8))}</button>)}</div>{to !== d && <small>{(() => { const v = plan.byDate.get(to)!, g = gymOn(s, state.plan, to); return !v.km && g ? PART_NAME[g] : KIND_NAME[v.kind] })()} on {dayLong(to)} moves here instead.</small>}</div>}
    {to === d && x.km > (off ? 0 : dist) && !x.pre && <div className="field"><div><b>Share the rest this week</b><small>Adds {km(x.km - (off ? 0 : dist))} km to later runs, inside the safe limit</small></div><Switch label="Share the rest this week" on={share} onChange={setShare} /></div>}
    {guard && <p className="warnline"><Warning /> More than 10% beyond your longest run of the past 30 days. Distance past that limit earns no points.</p>}
    <dl className="change"><div><dt>This week</dt><dd>{km(wk(plan))} km<ArrowRight weight="bold" size={14} /><b>{km(wk(after))} km</b></dd></div><div><dt>Year forecast</dt><dd>{km(year(plan, state.plan))} km<ArrowRight weight="bold" size={14} /><b>{km(year(after, next))} km</b></dd></div></dl>
  </Modal>
}
export const sessionLine = (x: Session) => (x.paused ? 'Paused' : x.kind === 'off' ? 'Day off' : `${KIND_NAME[x.kind]}, ${km(x.km)} km`)
